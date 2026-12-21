// Dashboard do ano (aba DASHBOARD + INVESTIMENTOS da planilha) e resumo da renda passiva.
import { dashboard } from '../calc.js';
import { carteira } from '../invest.js';
import { fmt, MESES, MESES_CURTOS, html, raw } from '../util.js';
import { barras, anel, barra } from '../charts.js';
import { tomClasse, segmentado } from '../ui.js';
import { redesenhar } from '../store.js';

let visaoCat = 'realizado';

export function render(dados) {
  const d = dashboard(dados);
  const c = carteira(dados);
  const aj = dados.ajustes;
  const indices = d.meses.map((m, i) => (m.realizado ? i : null)).filter((x) => x !== null);

  const kpis = [
    ['Receita realizada', fmt.brl(d.receita), `${d.nReal} mês(es) com receita lançada`, ''],
    ['Despesa realizada', fmt.brl(d.despesa), `${fmt.pct(d.pctGasto, 0)} da receita (limite ${fmt.pct(aj.limiteGastos, 0)})`, d.pctGasto > aj.limiteGastos ? 'vermelho' : ''],
    ['Investido no ano', fmt.brl(d.investido), `BTG ${fmt.brl0(d.investidoBtg)} · XP ${fmt.brl0(d.investidoXp)}`, ''],
    ['Saldo livre', fmt.brl(d.saldoLivre), 'Receita − despesa − investimento', d.saldoLivre < 0 ? 'vermelho' : ''],
    ['Taxa de investimento', fmt.pct(d.taxaInvest), `Meta: ${fmt.pct(aj.metaInvest, 0)} da receita`, d.taxaInvest >= aj.metaInvest ? 'verde' : 'laranja'],
    ['Patrimônio investido', fmt.brl(d.patrimonio), `BTG ${fmt.brl0(d.saldoBtg)} · XP ${fmt.brl0(d.saldoXp)}`, ''],
    ['Reserva de emergência', fmt.pct(d.reservaPct, 0), `${fmt.brl0(d.reservaAtual)} de ${fmt.brl0(d.reservaMeta)}`, d.reservaPct >= 1 ? 'verde' : ''],
    ['Previsto nos meses sem receita', fmt.brl(d.previsto), 'Fixos, assinaturas e parcelas já cadastrados', 'cinza']
  ];

  const indicadores = [
    ['Receita média mensal', fmt.brl(d.receitaMedia)],
    ['Despesa média mensal', fmt.brl(d.despesaMedia)],
    ['Aporte médio mensal', fmt.brl(d.aporteMedio)],
    ['Maior despesa em um mês', d.nReal ? `${fmt.brl(d.maiorDespesa)} (${MESES[d.mesMaior - 1]})` : '–'],
    ['Menor despesa em um mês', d.nReal ? fmt.brl(d.menorDespesa) : '–'],
    ['Reserva: meta', fmt.brl(d.reservaMeta)],
    ['Reserva: atual (XP renda fixa)', fmt.brl(d.reservaAtual)],
    ['Reserva: quanto falta', fmt.brl(d.reservaFalta)],
    ['Rendimento dos investimentos', d.rendimento ? fmt.brl(d.rendimento) : '–'],
    ['Parcelas do cartão no ano', fmt.brl(d.parcelasAno)],
    ['Parcelas que passam para o ano seguinte', d.parcelasDepois ? fmt.brl(d.parcelasDepois) : '–'],
    ['Meses acima do limite de gastos', String(d.mesesAcimaLimite)]
  ];

  const tabelaMensal = d.meses.map((m) => html`<tr class="${m.realizado ? '' : 'previsto'} clicavel" data-acao="abrirMes" data-m="${m.m}">
    <td>${MESES[m.m - 1]}</td><td class="esq"><span class="etiqueta ${m.realizado ? 'verde' : ''}">${m.realizado ? 'Realizado' : 'Previsto'}</span></td>
    <td>${m.realizado ? fmt.num(m.receita) : '–'}</td><td>${fmt.num(m.fixos)}</td><td>${fmt.num(m.cartao)}</td><td>${fmt.num(m.despesa)}</td>
    <td>${m.realizado ? fmt.num(m.aporteBtg) : '–'}</td><td>${m.realizado ? fmt.num(m.aporteXp) : '–'}</td>
    <td>${m.realizado ? fmt.pct(m.pctInvestido, 0) : '–'}</td><td>${m.realizado ? fmt.num(m.saldoLivre) : ''}</td>
    <td class="${m.realizado && m.despesa > m.limite ? 'vermelho' : ''}">${m.realizado ? fmt.pct(m.pctGasto, 0) : '–'}</td></tr>`);

  const catLinhas = d.categorias.map((cat) => {
    const valores = visaoCat === 'realizado' ? cat.porMes.map((v, i) => (d.meses[i].realizado ? v : 0)) : cat.porMes;
    return { ...cat, valores };
  }).filter((x) => x.anoComPrevisao || x.orcPeriodo);

  return html`
  <header class="cabecalho">
    <div><h1>Início</h1><div class="sub">Resumo de ${dados.ano}. Os totais consideram os meses com receita lançada.</div></div>
    <div class="acoes"><span class="sync"><i></i><span></span></span></div>
  </header>

  <a class="cartao meta-renda" href="#/carteira" style="color:inherit">
    ${raw(anel(c.renda.progresso, { texto: fmt.pct(c.renda.progresso, 1), tamanho: 108 }))}
    <div class="info">
      <div class="kpi"><span class="r">Renda passiva mensal (método Barsi)</span>
        <span class="v">${fmt.brl(c.renda.mensal)} <span class="cinza" style="font-size:17px;font-weight:500">de ${fmt.brl0(c.renda.alvo)}</span></span>
        <span class="d">Carteira BESST de ${fmt.brl(c.total)} · faltam ${fmt.brl0(Math.max(0, c.renda.alvo - c.renda.mensal))} por mês</span></div>
      ${raw(barra(c.renda.progresso, 'verde grossa'))}
    </div>
  </a>

  <section class="grade g4 mt">
    ${kpis.map(([r, v, s, tom]) => html`<div class="cartao kpi"><span class="r">${r}</span><span class="v ${tom === 'vermelho' || tom === 'verde' ? tom : ''}">${v}</span><span class="d ${tom}">${s}</span></div>`)}
  </section>

  <h2 class="secao">Consolidado mensal</h2>
  <div class="lado">
    <div class="cartao">
      <h3>Receita, despesa e aportes por mês</h3>
      ${raw(barras(MESES_CURTOS, [
        { nome: 'Receita', cor: '#34c759', valores: d.meses.map((m) => m.receita) },
        { nome: 'Despesa', cor: '#ff3b30', valores: d.meses.map((m) => m.despesa) },
        { nome: 'Aporte BTG', cor: '#0a84ff', valores: d.meses.map((m) => Math.max(0, m.aporteBtg)) },
        { nome: 'Aporte XP', cor: '#ff9f0a', valores: d.meses.map((m) => Math.max(0, m.aporteXp)) }
      ], { destaque: indices.length ? indices : null }))}
    </div>
    <div class="cartao">
      <h3>Composição da despesa por mês</h3>
      ${raw(barras(MESES_CURTOS, [
        { nome: 'Custo fixo', cor: '#5856d6', valores: d.tipos['Custo fixo'] },
        { nome: 'Cartão: compras', cor: '#0a84ff', valores: d.tipos['Cartão: compras'] },
        { nome: 'Cartão: parcelas', cor: '#ff9f0a', valores: d.tipos['Cartão: parcelas'] }
      ], { empilhar: true, destaque: indices.length ? indices : null }))}
    </div>
  </div>

  <div class="cartao mt">
    <div class="tabela-rolagem"><table class="tabela">
      <thead><tr><th>Mês</th><th class="esq">Situação</th><th>Receita</th><th>Custo fixo</th><th>Cartão</th><th>Despesa</th><th>Aporte BTG</th><th>Aporte XP</th><th>% invest.</th><th>Saldo</th><th>% gasto</th></tr></thead>
      <tbody>${tabelaMensal}
      <tr class="total"><td>Realizado</td><td class="esq">${d.nReal} mês(es)</td><td>${fmt.num(d.receita)}</td><td>${fmt.num(d.meses.filter((m) => m.realizado).reduce((t, m) => t + m.fixos, 0))}</td><td>${fmt.num(d.meses.filter((m) => m.realizado).reduce((t, m) => t + m.cartao, 0))}</td><td>${fmt.num(d.despesa)}</td><td>${fmt.num(d.investidoBtg)}</td><td>${fmt.num(d.investidoXp)}</td><td>${fmt.pct(d.taxaInvest, 0)}</td><td>${fmt.num(d.saldoLivre)}</td><td>${fmt.pct(d.pctGasto, 0)}</td></tr>
      </tbody></table></div>
  </div>

  <div class="lado">
    <section>
      <h2 class="secao">Indicadores</h2>
      <div class="lista">${indicadores.map(([r, v]) => html`<div class="item"><div class="principal"><div class="t">${r}</div></div><div class="valor">${v}</div></div>`)}</div>
    </section>
    <section>
      <h2 class="secao">Investimentos</h2>
      <div class="cartao">
        <h3>Patrimônio no fim de cada mês</h3>
        ${raw(barras(MESES_CURTOS, [
          { nome: 'BTG', cor: '#0a84ff', valores: d.investimentos.meses.map((l) => (l.ativo ? l.btg.saldo : 0)) },
          { nome: 'XP', cor: '#ff9f0a', valores: d.investimentos.meses.map((l) => (l.ativo ? l.xp.saldo : 0)) }
        ], { empilhar: true }))}
      </div>
      <div class="cartao mt"><div class="tabela-rolagem"><table class="tabela">
        <thead><tr><th>Mês</th><th>Aporte BTG</th><th>Saldo BTG</th><th>Rend. BTG</th><th>Aporte XP</th><th>Saldo XP</th><th>Rend. XP</th></tr></thead>
        <tbody>${d.investimentos.meses.filter((l) => l.ativo).map((l) => html`<tr><td>${MESES_CURTOS[l.m - 1]}</td>
          <td>${fmt.num(l.btg.aporte - l.btg.resgate)}</td><td>${fmt.num(l.btg.saldo)}</td><td>${l.btg.rendimento !== null ? fmt.pct(l.btg.rentabilidade) : '–'}</td>
          <td>${fmt.num(l.xp.aporte - l.xp.resgate)}</td><td>${fmt.num(l.xp.saldo)}</td><td>${l.xp.rendimento !== null ? fmt.pct(l.xp.rentabilidade) : '–'}</td></tr>`)}</tbody>
      </table></div><p class="nota" style="margin:8px 0 0">Informe o saldo no fim do mês (tela Mês) para calcular o rendimento.</p></div>
    </section>
  </div>

  <h2 class="secao">Gasto por categoria</h2>
  <div class="cartao">
    <div class="linha-flex" style="margin-bottom:8px">${raw(segmentado('visaoCat', [['realizado', 'Realizado'], ['previsao', 'Ano com previsão']], visaoCat))}</div>
    <div class="tabela-rolagem"><table class="tabela">
      <thead><tr><th>Categoria</th>${MESES_CURTOS.map((m) => html`<th>${m}</th>`)}<th>Total</th><th>Orçamento</th><th>Uso</th></tr></thead>
      <tbody>${catLinhas.map((cat) => html`<tr><td>${cat.nome}</td>${cat.valores.map((v, i) => html`<td class="${d.meses[i].realizado ? '' : 'cinza'}">${v ? fmt.num(v) : '–'}</td>`)}
        <td><b>${fmt.num(visaoCat === 'realizado' ? cat.totalReal : cat.anoComPrevisao)}</b></td><td>${fmt.num(visaoCat === 'realizado' ? cat.orcPeriodo : cat.orcamento * 12)}</td>
        <td><span class="etiqueta ${tomClasse(cat.tom)}">${cat.uso !== null ? fmt.pct(cat.uso, 0) : '–'}</span></td></tr>`)}</tbody>
    </table></div>
  </div>`;
}

export const acoes = {
  abrirMes: (el) => { location.hash = `#/mes/${el.dataset.m}`; },
  visaoCat: () => {}
};

export function depois(main) {
  main.querySelectorAll('[data-seg="visaoCat"] button').forEach((b) => b.addEventListener('click', () => {
    visaoCat = b.dataset.valor;
    redesenhar();
  }));
}
