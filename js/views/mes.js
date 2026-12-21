// Tela do mês: receitas, gastos fixos, cartão, parcelas, investimentos e orçamento.
import { estado, alterar, ops } from '../store.js';
import { resumoMes, parcelasDoMes } from '../calc.js';
import { fmt, MESES, MESES_CURTOS, html, raw, hojeISO, soma } from '../util.js';
import { folha, confirmar, aviso, tomClasse } from '../ui.js';
import { icone } from '../icons.js';
import { barra, rosca } from '../charts.js';

const ESSENCIALIDADE = ['Essencial', 'Supérfluo', 'Imprevisto'];
const CORES_CAT = ['#007aff', '#34c759', '#ff9500', '#ff2d55', '#5856d6', '#30b0c7', '#ffcc00', '#af52de', '#a2845e', '#64d2ff', '#ff6482', '#8e8e93', '#32ade6', '#c7c7cc'];

export function mesPadrao(dados) {
  const hoje = new Date();
  if (hoje.getFullYear() === dados.ano) return hoje.getMonth() + 1;
  if (hoje.getFullYear() < dados.ano) return 1;
  return 12;
}

export function render(dados, params) {
  if (params[0] === 'parcelas') return renderParcelas(dados);
  const m = Math.min(12, Math.max(1, Number(params[0]) || mesPadrao(dados)));
  const r = resumoMes(dados, m);
  const mes = dados.meses[m - 1];
  const aj = dados.ajustes;

  const seletor = MESES_CURTOS.map((nome, i) => {
    const real = dados.meses[i].receitas.some((x) => x.valor > 0);
    return `<button data-acao="irMes" data-m="${i + 1}" class="${i + 1 === m ? 'ativo' : ''}">${nome}${real ? '<span class="ponto"></span>' : ''}</button>`;
  }).join('');

  const fatias = r.categorias.filter((c) => c.realizado > 0).map((c, i) => ({ nome: c.nome, valor: c.realizado, cor: CORES_CAT[i % CORES_CAT.length] }));

  return html`
  <header class="cabecalho">
    <div><h1>${MESES[m - 1]}</h1><div class="sub">${dados.ano} · ${r.realizado ? 'Realizado: entra nos totais' : 'Previsto: lance a receita para realizar'}</div></div>
  </header>
  <div class="seletor-mes" id="seletor-mes">${raw(seletor)}</div>

  <section class="grade g4">
    <div class="cartao kpi"><span class="r">Receita</span><span class="v">${fmt.brl(r.receita)}</span><span class="d">Limite de gastos ${fmt.brl0(r.limite)}</span></div>
    <div class="cartao kpi"><span class="r">Despesa total</span><span class="v">${fmt.brl(r.despesa)}</span><span class="d ${r.realizado ? (r.despesa > r.limite ? 'vermelho' : 'verde') : ''}">${r.realizado ? `${fmt.pct(r.pctGasto, 0)} da receita` : 'Previsão'}</span></div>
    <div class="cartao kpi"><span class="r">Investido</span><span class="v">${fmt.brl(r.investido)}</span><span class="d">BTG ${fmt.brl0(r.aporteBtg)} · XP ${fmt.brl0(r.aporteXp)}</span></div>
    <div class="cartao kpi"><span class="r">Saldo livre</span><span class="v ${r.saldoLivre < 0 ? 'vermelho' : ''}">${fmt.brl(r.saldoLivre)}</span><span class="d">Receita − despesa − investimento</span></div>
  </section>

  <section class="cartao mt">
    <div class="titulo-linha"><h3>Regra ${Math.round(aj.limiteGastos * 100)}/${Math.round(aj.metaInvest * 100)}</h3><span class="etiqueta ${tomClasse(r.tom)}">${r.situacao}</span></div>
    <div class="grade g2">
      <div><div class="linha-flex"><span class="cinza">Gastos</span><span class="num">${fmt.pct(r.pctGasto)} de ${fmt.pct(aj.limiteGastos, 0)}</span></div>
        ${raw(barra(aj.limiteGastos ? r.pctGasto / aj.limiteGastos : 0, r.pctGasto > aj.limiteGastos ? 'vermelho' : 'verde'))}</div>
      <div><div class="linha-flex"><span class="cinza">Investimento</span><span class="num">${fmt.pct(r.pctInvestido)} de ${fmt.pct(aj.metaInvest, 0)}</span></div>
        ${raw(barra(aj.metaInvest ? r.pctInvestido / aj.metaInvest : 0, r.pctInvestido >= aj.metaInvest ? 'verde' : 'laranja'))}</div>
    </div>
  </section>

  <div class="lado">
    <div>
      <h3 class="rotulo">Receitas · ${fmt.brl(r.receita)}</h3>
      <div class="lista">
        ${mes.receitas.map((x, i) => html`<button class="item" data-acao="editarReceita" data-i="${i}">
          <div class="principal"><div class="t">${x.tipo || 'Receita'}</div><div class="s">${fmt.data(x.data)}</div></div>
          <div class="valor verde">${fmt.brl(x.valor)}</div>${raw(icone.chevron)}</button>`)}
        ${mes.receitas.length < 5 ? raw(`<button class="item adicionar" data-acao="novaReceita">${icone.maisSimples} Adicionar receita</button>`) : ''}
      </div>

      <h3 class="rotulo">Gastos fixos · ${fmt.brl(r.fixos)}</h3>
      <div class="lista">
        ${mes.fixos.map((x, i) => html`<div class="item">
          <button class="check ${x.pago ? 'on' : ''}" data-acao="alternarPago" data-i="${i}" aria-label="${x.pago ? 'Marcar como não pago' : 'Marcar como pago'}">${x.pago ? raw(icone.ok) : ''}</button>
          <button class="principal" data-acao="editarFixo" data-i="${i}" style="text-align:left"><div class="t">${x.item}</div><div class="s">${x.categoria}${x.pago ? ' · Pago' : ''}</div></button>
          <div class="valor">${fmt.brl(x.valor)}</div></div>`)}
        ${mes.fixos.length < 18 ? raw(`<button class="item adicionar" data-acao="novoFixo">${icone.maisSimples} Adicionar gasto fixo</button>`) : ''}
        ${!mes.fixos.length && m > 1 ? raw('<button class="item adicionar" data-acao="copiarFixos">Copiar os fixos do mês anterior</button>') : ''}
      </div>

      <h3 class="rotulo">Investimentos do mês</h3>
      <div class="lista">
        ${['btg', 'xp'].map((k) => {
          const x = mes.invest[k];
          return html`<button class="item" data-acao="editarInvest" data-k="${k}">
            <div class="icone" style="background:${k === 'btg' ? '#0a84ff' : '#1c1c1e'}">${k.toUpperCase()}</div>
            <div class="principal"><div class="t">${k === 'btg' ? 'BTG · renda variável' : 'XP · renda fixa'}</div>
              <div class="s">Aporte ${fmt.brl0(x.aporte)}${x.resgate ? ' · Resgate ' + fmt.brl0(x.resgate) : ''}</div></div>
            <div class="valor"><div>${x.saldo !== null ? fmt.brl(x.saldo) : '–'}</div><div class="s">saldo no fim do mês</div></div>${raw(icone.chevron)}</button>`;
        })}
      </div>
    </div>

    <div>
      <h3 class="rotulo">Cartão de crédito · ${fmt.brl(r.cartao)}</h3>
      <div class="lista">
        <button class="item adicionar" data-acao="novaCompra">${raw(icone.maisSimples)} Adicionar compra</button>
        ${mes.cartao.map((x, i) => ({ x, i })).sort((a, b) => (b.x.data || '').localeCompare(a.x.data || '')).map(({ x, i }) => html`<button class="item" data-acao="editarCompra" data-i="${i}">
          <div class="principal"><div class="t">${x.item}</div><div class="s">${fmt.dataCurta(x.data)} · ${x.categoria}${x.essencialidade && x.essencialidade !== 'Essencial' ? ' · ' + x.essencialidade : ''}</div></div>
          <div class="valor">${fmt.brl(x.valor)}</div>${raw(icone.chevron)}</button>`)}
      </div>

      <h3 class="rotulo">Parcelas do cartão · ${fmt.brl(r.totalParcelas)}</h3>
      <div class="lista">
        ${r.parcelas.length ? r.parcelas.map((p) => html`<div class="item"><div class="principal"><div class="t">${p.item}</div><div class="s">${p.categoria} · ${p.numero}/${p.total}</div></div><div class="valor">${fmt.brl(p.valor)}</div></div>`) : raw('<div class="item vazio">Nenhuma parcela neste mês</div>')}
        <a class="item adicionar" href="#/mes/parcelas">Gerenciar compras parceladas</a>
      </div>
    </div>
  </div>

  <div class="lado">
    <section>
      <h3 class="rotulo">Orçamento por categoria</h3>
      <div class="lista">
        ${r.categorias.map((c) => html`<div class="item"><div class="principal">
          <div class="linha-flex"><span class="t">${c.nome}</span><span class="s num">${fmt.brl0(c.realizado)} de ${fmt.brl0(c.orcamento)}</span></div>
          ${raw(barra(c.uso ?? (c.realizado ? 1 : 0), tomClasse(c.tom)))}</div>
          <span class="etiqueta ${tomClasse(c.tom)}" style="min-width:74px;text-align:center">${c.status || '—'}</span></div>`)}
        ${r.semCategoria > 0 ? raw(`<div class="item"><div class="principal"><div class="t">Sem categoria</div></div><div class="valor laranja">${fmt.brl(r.semCategoria)}</div></div>`) : ''}
      </div>
    </section>
    <section>
      <h3 class="rotulo">Para onde foi o dinheiro</h3>
      <div class="cartao">
        <div class="rosca-bloco">${raw(rosca(fatias, { centro: fmt.brl0(r.despesa), sub: 'despesa do mês', tamanho: 170 }))}
          <div class="itens">${fatias.map((f) => html`<div><span><i style="background:${f.cor}"></i>${f.nome}</span><span class="num cinza">${fmt.brl0(f.valor)}</span></div>`)}</div></div>
      </div>
      <h3 class="rotulo">Essencialidade do cartão</h3>
      <div class="lista">
        ${Object.entries(r.essencialidade).filter(([k, v]) => v || k !== 'Sem classificação').map(([k, v]) => html`<div class="item"><div class="principal"><div class="t">${k}</div></div><div class="valor"><div>${fmt.brl(v)}</div><div class="s">${fmt.pct(r.cartao ? v / r.cartao : 0)}</div></div></div>`)}
      </div>
    </section>
  </div>`;
}

export function depois(main) {
  const ativo = main.querySelector('.seletor-mes .ativo');
  if (ativo) ativo.scrollIntoView({ inline: 'center', block: 'nearest' });
}

/* ------------------------- Parcelas ------------------------- */

function renderParcelas(dados) {
  const linhas = dados.parcelas.map((p, i) => {
    const ultima = p.mesInicio + (p.total - p.parcelaNoMes);
    const noAno = [...Array(12)].reduce((t, _, k) => t + (parcelasDoMes([p], k + 1).length ? p.valor : 0), 0);
    return { p, i, ultima, noAno };
  });
  return html`
  <header class="cabecalho"><div><a href="#/mes" class="link">${raw(icone.voltar.replace('<svg', '<svg style="width:18px;height:18px;vertical-align:-3px"'))} Mês</a><h1>Parcelas</h1>
    <div class="sub">Cadastre cada compra parcelada uma vez. Ela aparece sozinha nos meses certos.</div></div></header>
  <div class="lista">
    <button class="item adicionar" data-acao="novaParcela">${raw(icone.maisSimples)} Adicionar compra parcelada</button>
    ${linhas.map(({ p, i, ultima, noAno }) => html`<button class="item" data-acao="editarParcela" data-i="${i}">
      <div class="principal"><div class="t">${p.item}</div><div class="s">${p.categoria} · ${p.parcelaNoMes}/${p.total} em ${MESES_CURTOS[p.mesInicio - 1]} · última em ${ultima <= 12 ? MESES_CURTOS[ultima - 1] + '/' + dados.ano : 'depois de ' + dados.ano}</div></div>
      <div class="valor"><div>${fmt.brl(p.valor)}</div><div class="s">${fmt.brl0(noAno)} no ano</div></div>${raw(icone.chevron)}</button>`)}
  </div>
  <p class="nota">Total no ano: ${fmt.brl(soma(linhas, (l) => l.noAno))}</p>`;
}

/* ------------------------- Ações ------------------------- */

const mesDaTela = () => {
  const p = location.hash.split('/')[2];
  return Number(p) || mesPadrao(estado.dados);
};
const categorias = () => estado.dados.ajustes.categorias.map((c) => c.nome);

async function formReceita(x = {}) {
  return folha({
    titulo: x.tipo ? 'Receita' : 'Nova receita', excluir: !!x.tipo,
    campos: [
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'texto', valor: x.tipo || 'Salário', lista: ['Salário', '13º salário', 'Férias', 'Bônus', 'Dividendos', 'Outros'], obrigatorio: true },
      { nome: 'data', rotulo: 'Data', tipo: 'data', valor: x.data || hojeISO() },
      { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', valor: x.valor, obrigatorio: true }
    ]
  });
}

async function formFixo(x = {}) {
  return folha({
    titulo: x.item ? 'Gasto fixo' : 'Novo gasto fixo', excluir: !!x.item,
    campos: [
      { nome: 'item', rotulo: 'Item', tipo: 'texto', valor: x.item, obrigatorio: true },
      { nome: 'categoria', rotulo: 'Categoria', tipo: 'select', opcoes: categorias(), valor: x.categoria },
      { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', valor: x.valor, obrigatorio: true },
      { nome: 'pago', rotulo: 'Pago', tipo: 'check', valor: x.pago }
    ]
  });
}

async function formCompra(x = {}) {
  return folha({
    titulo: x.item ? 'Compra no cartão' : 'Nova compra', excluir: !!x.item,
    campos: [
      { nome: 'item', rotulo: 'Item', tipo: 'texto', valor: x.item, obrigatorio: true },
      { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', valor: x.valor, obrigatorio: true },
      { nome: 'data', rotulo: 'Data', tipo: 'data', valor: x.data || hojeISO() },
      { nome: 'categoria', rotulo: 'Categoria', tipo: 'select', opcoes: categorias(), valor: x.categoria },
      { nome: 'essencialidade', rotulo: 'Essencialidade', tipo: 'select', opcoes: ESSENCIALIDADE, valor: x.essencialidade || 'Essencial' }
    ]
  });
}

async function formParcela(x = {}, mesAtual = 1) {
  return folha({
    titulo: x.item ? 'Compra parcelada' : 'Nova compra parcelada', excluir: !!x.item,
    nota: 'Informe qual parcela cai no mês escolhido. Ex.: em março cai a 3ª de 10.',
    campos: [
      { nome: 'item', rotulo: 'Item', tipo: 'texto', valor: x.item, obrigatorio: true },
      { nome: 'valor', rotulo: 'Valor da parcela', tipo: 'moeda', valor: x.valor, obrigatorio: true },
      { nome: 'categoria', rotulo: 'Categoria', tipo: 'select', opcoes: categorias(), valor: x.categoria },
      { nome: 'essencialidade', rotulo: 'Essencialidade', tipo: 'select', opcoes: ESSENCIALIDADE, valor: x.essencialidade || 'Essencial' },
      { nome: 'mesInicio', rotulo: 'Mês de referência', tipo: 'select', opcoes: MESES.map((n, i) => [i + 1, n]), valor: x.mesInicio || mesAtual },
      { nome: 'parcelaNoMes', rotulo: 'Nº da parcela nesse mês', tipo: 'numero', valor: x.parcelaNoMes || 1 },
      { nome: 'total', rotulo: 'Total de parcelas', tipo: 'numero', valor: x.total, obrigatorio: true }
    ]
  });
}

async function editarLista({ m, secao, i, form, limite }) {
  const lista = estado.dados.meses[m - 1][secao];
  const atual = i === undefined ? {} : lista[i];
  const v = await form(atual);
  if (!v) return;
  if (v === 'excluir') {
    if (!(await confirmar('Excluir este lançamento?'))) return;
    alterar(ops.mes(m, secao), (d) => { d.meses[m - 1][secao].splice(i, 1); });
    aviso('Excluído');
    return;
  }
  if (i === undefined && lista.length >= limite) { aviso(`Limite de ${limite} linhas da planilha`, 'erro'); return; }
  alterar(ops.mes(m, secao), (d) => {
    const l = d.meses[m - 1][secao];
    if (i === undefined) l.push(v); else l[i] = { ...l[i], ...v };
  });
  aviso('Salvo');
}

export const acoes = {
  irMes: (el) => { location.hash = `#/mes/${el.dataset.m}`; },
  novaReceita: () => editarLista({ m: mesDaTela(), secao: 'receitas', form: formReceita, limite: 5 }),
  editarReceita: (el) => editarLista({ m: mesDaTela(), secao: 'receitas', i: Number(el.dataset.i), form: formReceita, limite: 5 }),
  novoFixo: () => editarLista({ m: mesDaTela(), secao: 'fixos', form: formFixo, limite: 18 }),
  editarFixo: (el) => editarLista({ m: mesDaTela(), secao: 'fixos', i: Number(el.dataset.i), form: formFixo, limite: 18 }),
  novaCompra: () => editarLista({ m: mesDaTela(), secao: 'cartao', form: formCompra, limite: 391 }),
  editarCompra: (el) => editarLista({ m: mesDaTela(), secao: 'cartao', i: Number(el.dataset.i), form: formCompra, limite: 391 }),
  alternarPago: (el) => {
    const m = mesDaTela(), i = Number(el.dataset.i);
    alterar(ops.mes(m, 'fixos'), (d) => { d.meses[m - 1].fixos[i].pago = !d.meses[m - 1].fixos[i].pago; });
  },
  copiarFixos: () => {
    const m = mesDaTela();
    alterar(ops.mes(m, 'fixos'), (d) => {
      d.meses[m - 1].fixos = d.meses[m - 2].fixos.map((f) => ({ ...f, pago: false }));
    });
    aviso('Fixos copiados');
  },
  editarInvest: async (el) => {
    const m = mesDaTela(), k = el.dataset.k;
    const x = estado.dados.meses[m - 1].invest[k];
    const v = await folha({
      titulo: k === 'btg' ? 'BTG · renda variável' : 'XP · renda fixa',
      nota: 'O saldo no fim do mês é opcional. Quando informado, o app calcula o rendimento do mês.',
      campos: [
        { nome: 'aporte', rotulo: 'Aporte', tipo: 'moeda', valor: x.aporte || '' },
        { nome: 'resgate', rotulo: 'Resgate', tipo: 'moeda', valor: x.resgate || '' },
        { nome: 'saldo', rotulo: 'Saldo no fim do mês', tipo: 'moeda', valor: x.saldo ?? '', vazio: null }
      ]
    });
    if (!v) return;
    alterar(ops.mes(m, 'invest'), (d) => { d.meses[m - 1].invest[k] = v; });
    aviso('Salvo');
  },
  novaParcela: async () => {
    const v = await formParcela({}, mesPadrao(estado.dados));
    if (!v || v === 'excluir') return;
    if (estado.dados.parcelas.length >= 100) { aviso('Limite de 100 parcelas da planilha', 'erro'); return; }
    v.mesInicio = Number(v.mesInicio);
    alterar(ops.parcelas(), (d) => { d.parcelas.push(v); });
    aviso('Salvo');
  },
  editarParcela: async (el) => {
    const i = Number(el.dataset.i);
    const v = await formParcela(estado.dados.parcelas[i]);
    if (!v) return;
    if (v === 'excluir') {
      if (!(await confirmar('Excluir esta compra parcelada?'))) return;
      alterar(ops.parcelas(), (d) => { d.parcelas.splice(i, 1); });
      return;
    }
    v.mesInicio = Number(v.mesInicio);
    alterar(ops.parcelas(), (d) => { d.parcelas[i] = v; });
    aviso('Salvo');
  }
};
