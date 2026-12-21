// Ajustes: regras do orçamento, categorias, metas do método Barsi, saldos e conexão.
import { estado, alterar, ops, config, carregar, esquecerConfig, pendentes } from '../store.js';
import { fmt, html, raw, SETORES, COR_SETOR, soma } from '../util.js';
import { folha, aviso, confirmar } from '../ui.js';
import { icone } from '../icons.js';

export function render(dados) {
  const aj = dados.ajustes;
  const m = dados.metas;
  const somaPesos = soma(SETORES, (s) => m.pesos[s] || 0);
  const cfg = config();
  return html`
  <header class="cabecalho"><div><h1>Ajustes</h1><div class="sub">Regras usadas em todas as telas</div></div></header>

  <h3 class="rotulo">Regras do orçamento</h3>
  <div class="lista">
    ${[['Ano da planilha', String(dados.ano)], ['Limite de gastos', fmt.pct(aj.limiteGastos, 0) + ' da receita'], ['Meta de investimento', fmt.pct(aj.metaInvest, 0) + ' da receita'],
      ['Alerta de orçamento', 'a partir de ' + fmt.pct(aj.alertaOrcamento, 0)], ['Reserva de emergência', aj.reservaMeses + ' meses de despesa']]
      .map(([r, v], i) => html`<button class="item" data-acao="${i ? 'regras' : ''}"><div class="principal"><div class="t">${r}</div></div><div class="valor cinza">${v}</div>${i ? raw(icone.chevron) : ''}</button>`)}
  </div>

  <h3 class="rotulo">Orçamento mensal por categoria · ${fmt.brl(soma(aj.categorias, (c) => c.orcamento))}</h3>
  <div class="lista">${aj.categorias.map((c, i) => html`<button class="item" data-acao="orcamento" data-i="${i}"><div class="principal"><div class="t">${c.nome}</div></div><div class="valor cinza">${fmt.brl(c.orcamento)}</div>${raw(icone.chevron)}</button>`)}</div>
  <p class="nota">Os nomes das categorias ficam na aba AJUSTES da planilha, porque alimentam as fórmulas dela.</p>

  <h3 class="rotulo">Método Barsi</h3>
  <div class="lista">
    <button class="item" data-acao="metas"><div class="principal"><div class="t">Renda passiva desejada</div></div><div class="valor cinza">${fmt.brl(m.salarioAlvo)}/mês</div>${raw(icone.chevron)}</button>
    <button class="item" data-acao="metas"><div class="principal"><div class="t">DY do preço-teto</div></div><div class="valor cinza">${fmt.pct(m.dyTeto, 1)}</div>${raw(icone.chevron)}</button>
    <button class="item" data-acao="metas"><div class="principal"><div class="t">Anos na média de dividendos</div></div><div class="valor cinza">${m.anosMedia}</div>${raw(icone.chevron)}</button>
  </div>

  <h3 class="rotulo">Pesos-alvo por setor · soma ${fmt.pct(somaPesos, 0)}</h3>
  <div class="lista">${SETORES.map((s) => html`<button class="item" data-acao="pesos">
    <div class="icone" style="background:${COR_SETOR[s]}"></div><div class="principal"><div class="t">${s}</div></div><div class="valor cinza">${fmt.pct(m.pesos[s] || 0, 0)}</div>${raw(icone.chevron)}</button>`)}</div>
  ${Math.abs(somaPesos - 1) > 0.001 ? raw('<p class="nota laranja">A soma dos pesos deveria ser 100%.</p>') : ''}

  <h3 class="rotulo">Saldos em 1º de janeiro</h3>
  <div class="lista">
    <button class="item" data-acao="saldos"><div class="principal"><div class="t">BTG · renda variável</div></div><div class="valor cinza">${dados.saldoInicial.btg !== null ? fmt.brl(dados.saldoInicial.btg) : 'não informado'}</div>${raw(icone.chevron)}</button>
    <button class="item" data-acao="saldos"><div class="principal"><div class="t">XP · renda fixa</div></div><div class="valor cinza">${dados.saldoInicial.xp !== null ? fmt.brl(dados.saldoInicial.xp) : 'não informado'}</div>${raw(icone.chevron)}</button>
  </div>

  <h3 class="rotulo">Planilha</h3>
  <div class="lista">
    <div class="item"><div class="principal"><div class="t">Situação</div><div class="s">${estado.demo ? 'Modo demonstração: nada é salvo' : cfg ? 'Conectado ao Google Sheets' : 'Não conectado'}${pendentes() ? ` · ${pendentes()} alteração(ões) a enviar` : ''}</div></div><span class="sync"><i></i><span></span></span></div>
    <div class="item"><div class="principal"><div class="t">Última leitura</div></div><div class="valor cinza">${dados.atualizadoEm ? new Date(dados.atualizadoEm).toLocaleString('pt-BR') : '–'}</div></div>
    <button class="item adicionar" data-acao="atualizar">${raw(icone.atualizar)} Atualizar agora</button>
    <button class="item adicionar" data-acao="desconectar" style="color:var(--vermelho)">Desconectar este aparelho</button>
  </div>

  <h3 class="rotulo">Instalar como app</h3>
  <div class="cartao">
    <ol class="passos" style="margin:0">
      <li>No iPhone ou iPad, abra este endereço no Safari.</li>
      <li>Toque em Compartilhar e depois em "Adicionar à Tela de Início".</li>
      <li>No Mac, no Safari: Arquivo › Adicionar ao Dock. No Chrome: ícone de instalar na barra de endereço.</li>
    </ol>
  </div>
  <p class="nota centro">Carteira BESST · seus dados ficam na sua planilha do Google.</p>`;
}

export const acoes = {
  regras: async () => {
    const aj = estado.dados.ajustes;
    const v = await folha({
      titulo: 'Regras do orçamento',
      campos: [
        { nome: 'limiteGastos', rotulo: 'Limite de gastos', tipo: 'pct', valor: aj.limiteGastos },
        { nome: 'metaInvest', rotulo: 'Meta de investimento', tipo: 'pct', valor: aj.metaInvest },
        { nome: 'alertaOrcamento', rotulo: 'Alerta de orçamento', tipo: 'pct', valor: aj.alertaOrcamento },
        { nome: 'reservaMeses', rotulo: 'Reserva (meses)', tipo: 'numero', valor: aj.reservaMeses }
      ]
    });
    if (!v || v === 'excluir') return;
    alterar(ops.ajustes(), (d) => Object.assign(d.ajustes, v));
    aviso('Salvo');
  },
  orcamento: async (el) => {
    const i = Number(el.dataset.i);
    const c = estado.dados.ajustes.categorias[i];
    const v = await folha({ titulo: c.nome, campos: [{ nome: 'orcamento', rotulo: 'Orçamento mensal', tipo: 'moeda', valor: c.orcamento }] });
    if (!v || v === 'excluir') return;
    alterar(ops.ajustes(), (d) => { d.ajustes.categorias[i].orcamento = v.orcamento; });
    aviso('Salvo');
  },
  metas: async () => {
    const m = estado.dados.metas;
    const v = await folha({
      titulo: 'Método Barsi',
      nota: 'O preço-teto usa a média dos dividendos por ação dos últimos anos dividida pelo DY desejado.',
      campos: [
        { nome: 'salarioAlvo', rotulo: 'Renda mensal desejada', tipo: 'moeda', valor: m.salarioAlvo },
        { nome: 'dyTeto', rotulo: 'DY do preço-teto', tipo: 'pct', valor: m.dyTeto },
        { nome: 'anosMedia', rotulo: 'Anos na média', tipo: 'numero', valor: m.anosMedia }
      ]
    });
    if (!v || v === 'excluir') return;
    alterar(ops.metas(), (d) => Object.assign(d.metas, v));
    aviso('Salvo');
  },
  pesos: async () => {
    const m = estado.dados.metas;
    const v = await folha({
      titulo: 'Pesos-alvo por setor',
      nota: 'A soma deve dar 100%. "Outros setores" recebe os ativos fora do BESST, como a KLBN4.',
      campos: SETORES.map((s) => ({ nome: s, rotulo: s, tipo: 'pct', valor: m.pesos[s] || 0 }))
    });
    if (!v || v === 'excluir') return;
    const total = soma(Object.values(v));
    if (Math.abs(total - 1) > 0.001) aviso(`Os pesos somam ${fmt.pct(total, 0)}`, 'erro');
    alterar(ops.metas(), (d) => { d.metas.pesos = v; });
  },
  saldos: async () => {
    const s = estado.dados.saldoInicial;
    const v = await folha({
      titulo: 'Saldos em 1º de janeiro',
      campos: [
        { nome: 'btg', rotulo: 'BTG', tipo: 'moeda', valor: s.btg ?? '', vazio: null },
        { nome: 'xp', rotulo: 'XP', tipo: 'moeda', valor: s.xp ?? '', vazio: null }
      ]
    });
    if (!v || v === 'excluir') return;
    alterar(ops.saldoInicial(), (d) => { d.saldoInicial = v; });
    aviso('Salvo');
  },
  atualizar: async () => { await carregar({ forcar: true }); aviso(estado.sync === 'erro' ? 'Não consegui ler a planilha' : 'Atualizado'); },
  desconectar: async () => {
    if (!(await confirmar('Desconectar este aparelho? Os dados continuam na planilha.', 'Desconectar'))) return;
    esquecerConfig();
    location.hash = '#/config';
    location.reload();
  }
};
