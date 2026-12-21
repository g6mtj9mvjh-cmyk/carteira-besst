// Carteira BESST: posições, proventos, operações, renda fixa e cadastro de ativos.
import { estado, alterar, ops, redesenhar } from '../store.js';
import { carteira, proventosPorMes, indicadoresAtivo, historico, rendaFixa, quantidadeEm } from '../invest.js';
import { fmt, html, raw, MESES_CURTOS, SETORES, COR_SETOR, hojeISO, soma } from '../util.js';
import { barras, anel, barra, rosca } from '../charts.js';
import { folha, confirmar, aviso, segmentado } from '../ui.js';
import { icone } from '../icons.js';

let aba = 'posicoes';

const corRes = (v) => (v > 0.0005 ? 'verde' : v < -0.0005 ? 'vermelho' : 'cinza');
const sinal = (v) => (v > 0 ? '+' : '') + fmt.pct(v, 2);

export function render(dados, params) {
  if (params[0] === 'ativo' && params[1]) return renderAtivo(dados, params[1]);
  const c = carteira(dados);
  const meses = proventosPorMes(c.provs);
  const conteudo = {
    posicoes: () => renderPosicoes(dados, c),
    proventos: () => renderProventos(dados, c),
    operacoes: () => renderOperacoes(dados),
    rendafixa: () => renderRendaFixa(dados),
    ativos: () => renderAtivos(dados)
  }[aba]();

  return html`
  <header class="cabecalho">
    <div><h1>Carteira</h1><div class="sub">BTG · método Barsi com os setores BESST</div></div>
  </header>

  <section class="lado">
    <div class="cartao meta-renda">
      ${raw(anel(c.renda.progresso, { texto: fmt.pct(c.renda.progresso, 1), tamanho: 112 }))}
      <div class="info">
        <div class="kpi"><span class="r">Renda passiva mensal</span><span class="v">${fmt.brl(c.renda.mensal)}</span>
          <span class="d">Meta ${fmt.brl0(c.renda.alvo)} por mês (salário)</span></div>
        ${raw(barra(c.renda.progresso, 'verde grossa'))}
        <div class="s cinza" style="font-size:13px">Projeção pela média de dividendos: ${fmt.brl(c.renda.projetadaAnual)}/ano · Recebido em 12 meses: ${fmt.brl(c.renda.recebidos12m)}</div>
      </div>
    </div>
    <div class="grade g2">
      <div class="cartao kpi"><span class="r">Patrimônio em ações</span><span class="v">${fmt.brl(c.total)}</span><span class="d ${corRes(c.resultado)}">${sinal(c.resultado)} sobre o custo</span></div>
      <div class="cartao kpi"><span class="r">Proventos recebidos</span><span class="v">${fmt.brl(c.recebidosTotal)}</span><span class="d">desde o início</span></div>
      <div class="cartao kpi"><span class="r">DY da carteira</span><span class="v">${fmt.pct(c.renda.dyCarteira)}</span><span class="d">média histórica ÷ cotação</span></div>
      <div class="cartao kpi"><span class="r">Patrimônio para a meta</span><span class="v">${fmt.brl0(c.renda.patrimonioNecessario)}</span><span class="d">com DY de ${fmt.pct(dados.metas.dyTeto, 0)}</span></div>
    </div>
  </section>
  ${c.renda.semHistorico.length ? html`<p class="nota">Sem histórico de dividendos para ${c.renda.semHistorico.join(', ')}: a projeção desses ativos fica em zero. Cadastre o histórico na ficha do ativo.</p>` : ''}

  <div class="lado mt">
    <div class="cartao">
      <h3>Proventos recebidos por mês</h3>
      ${raw(barras(meses.map((m) => MESES_CURTOS[m.mes]), [{ nome: 'Proventos', cor: '#34c759', valores: meses.map((m) => m.valor) }], { altura: 170 }))}
    </div>
    <div class="cartao">
      <h3>Setores: atual × alvo</h3>
      ${c.setores.filter((s) => s.valor || s.alvo).map((s) => html`<div style="margin-bottom:10px">
        <div class="linha-flex"><span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${COR_SETOR[s.setor]};margin-right:6px"></i>${s.setor}</span>
          <span class="num cinza" style="font-size:14px">${fmt.pct(s.peso, 0)} de ${fmt.pct(s.alvo, 0)} · ${fmt.brl0(s.valor)}</span></div>
        ${raw(barra(s.alvo ? s.peso / s.alvo : (s.peso ? 1 : 0), s.besst ? (s.peso > s.alvo + 0.05 ? 'laranja' : '') : 'laranja'))}</div>`)}
    </div>
  </div>

  <div class="espaco"></div>
  ${raw(segmentado('abaCarteira', [['posicoes', 'Posições'], ['proventos', 'Proventos'], ['operacoes', 'Operações'], ['rendafixa', 'Renda fixa'], ['ativos', 'Ativos']], aba))}
  ${conteudo}`;
}

function renderPosicoes(dados, c) {
  if (!c.linhas.length) return html`<div class="lista mt"><div class="item vazio">Nenhuma posição. Lance uma compra em Operações.</div></div>`;
  return html`${c.setores.filter((s) => s.linhas.length).map((s) => html`
    <h3 class="rotulo">${s.setor} · ${fmt.brl(s.valor)}${s.besst ? '' : ' · fora do método BESST'}</h3>
    <div class="lista">${s.linhas.map((l) => html`<a class="item" href="#/carteira/ativo/${l.ticker}">
      <div class="icone" style="background:${COR_SETOR[s.setor]}">${l.ticker.slice(0, 4)}</div>
      <div class="principal"><div class="t">${l.ticker} <span class="cinza" style="font-size:13px">${l.ativo.nome || ''}</span></div>
        <div class="s">${fmt.num(l.quantidade)} × PM ${fmt.brl(l.precoMedio)} · ${l.cotacao ? 'cotação ' + fmt.brl(l.cotacao) : 'sem cotação'}</div>
        <div class="s">${l.ind.precoTeto ? raw(`Teto ${fmt.brl(l.ind.precoTeto)} · <span class="${l.ind.abaixoDoTeto ? 'verde' : 'laranja'}">${l.ind.abaixoDoTeto ? 'abaixo do teto' : 'acima do teto'}</span>`) : 'Sem preço-teto (falta histórico)'}</div></div>
      <div class="valor"><div>${fmt.brl(l.valor)}</div><div class="s ${corRes(l.resultadoComProventos)}">${sinal(l.resultadoComProventos)} c/ proventos</div><div class="s">${fmt.pct(l.peso, 1)} da carteira</div></div>
      ${raw(icone.chevron)}</a>`)}</div>`)}
    <p class="nota">Cotações do Google Finanças, com atraso de até 20 minutos. Resultado com proventos = (valor atual + proventos recebidos − custo) ÷ custo.</p>`;
}

function renderProventos(dados, c) {
  const aReceber = c.aReceber;
  const recebidos = c.provs.filter((p) => p.status === 'Recebido').sort((a, b) => ((b.pagamento || b.dataCom) || '').localeCompare((a.pagamento || a.dataCom) || ''));
  const linha = (p) => html`<button class="item" data-acao="editarProvento" data-i="${dados.proventos.indexOf(dados.proventos.find((x) => x.ticker === p.ticker && x.dataCom === p.dataCom && x.tipo === p.tipo && x.pagamento === p.pagamento))}">
    <div class="principal"><div class="t">${p.ticker} · ${p.tipo}</div><div class="s">Data-com ${fmt.data(p.dataCom) || '–'} · pagamento ${fmt.data(p.pagamento) || 'a definir'}</div>
    <div class="s">${fmt.num(p.quantidade)} ações × ${fmt.brl(p.valorPorAcao)}</div></div>
    <div class="valor ${p.status === 'Recebido' ? 'verde' : ''}">${fmt.brl(p.valor)}</div>${raw(icone.chevron)}</button>`;
  return html`
  <h3 class="rotulo">A receber · ${fmt.brl(soma(aReceber, (p) => p.valor))}</h3>
  <div class="lista"><button class="item adicionar" data-acao="novoProvento">${raw(icone.maisSimples)} Lançar provento</button>${aReceber.map(linha)}</div>
  <h3 class="rotulo">Recebidos · ${fmt.brl(soma(recebidos, (p) => p.valor))}</h3>
  <div class="lista">${recebidos.length ? recebidos.map(linha) : raw('<div class="item vazio">Nenhum provento recebido lançado</div>')}</div>
  <p class="nota">Se a quantidade ficar em branco, o app usa a posição que você tinha na data-com. Para JCP, informe o valor líquido (já com o imposto descontado).</p>`;
}

function renderOperacoes(dados) {
  const lista = dados.operacoes.map((o, i) => ({ o, i })).sort((a, b) => (b.o.data || '').localeCompare(a.o.data || ''));
  return html`<div class="lista mt">
    <button class="item adicionar" data-acao="novaOperacao">${raw(icone.maisSimples)} Lançar compra ou venda</button>
    ${lista.map(({ o, i }) => html`<button class="item" data-acao="editarOperacao" data-i="${i}">
      <div class="icone" style="background:${/venda/i.test(o.tipo) ? 'var(--vermelho)' : 'var(--verde)'}">${/venda/i.test(o.tipo) ? 'V' : 'C'}</div>
      <div class="principal"><div class="t">${o.ticker}</div><div class="s">${fmt.data(o.data)} · ${fmt.num(o.quantidade)} × ${fmt.brl(o.preco)}${o.nota ? ' · ' + o.nota : ''}</div></div>
      <div class="valor">${fmt.brl(o.quantidade * o.preco + (/venda/i.test(o.tipo) ? -1 : 1) * (o.custos || 0))}</div>${raw(icone.chevron)}</button>`)}
  </div>`;
}

function renderRendaFixa(dados) {
  const itens = dados.rendaFixa.map((t, i) => ({ t, i, r: rendaFixa(dados, t) }));
  const ativos = itens.filter((x) => x.r && !x.r.resgatado);
  return html`
  <section class="grade g3 mt">
    <div class="cartao kpi"><span class="r">Aplicado</span><span class="v">${fmt.brl(soma(ativos, (x) => x.t.valor))}</span></div>
    <div class="cartao kpi"><span class="r">Valor bruto hoje</span><span class="v">${fmt.brl(soma(ativos, (x) => x.r.bruto))}</span></div>
    <div class="cartao kpi"><span class="r">Líquido se resgatar hoje</span><span class="v verde">${fmt.brl(soma(ativos, (x) => x.r.liquido))}</span></div>
  </section>
  <div class="lista mt">
    <button class="item adicionar" data-acao="novoTitulo">${raw(icone.maisSimples)} Adicionar aplicação</button>
    ${itens.map(({ t, i, r }) => html`<button class="item" data-acao="editarTitulo" data-i="${i}">
      <div class="principal"><div class="t">${t.titulo}${t.emissor ? ' · ' + t.emissor : ''}</div>
        <div class="s">${fmt.brl(t.valor)} em ${fmt.data(t.dataAplicacao)} · ${descricaoTaxa(t)}${t.isento ? ' · isento' : ''}</div>
        ${r ? html`<div class="s">${r.dias} dias · IR ${fmt.pct(r.aliquota, 1)}${r.iof ? ' · IOF ' + fmt.brl(r.iof) : ''}${r.aproximado ? ' · estimado' : ''}</div>` : ''}</div>
      <div class="valor">${r ? html`<div>${fmt.brl(r.liquido)}</div><div class="s">bruto ${fmt.brl(r.bruto)}</div><div class="s verde">${sinal(r.rentLiquida)} líquido</div>` : '–'}</div>
      ${raw(icone.chevron)}</button>`)}
  </div>
  <p class="nota">Cálculo com o CDI diário e o IPCA do Banco Central, IR regressivo (22,5% até 180 dias, 20% até 360, 17,5% até 720, 15% acima) e IOF nos primeiros 30 dias. É uma estimativa: o valor oficial é o do extrato da XP.</p>`;
}

function descricaoTaxa(t) {
  const idx = String(t.indexador || '').toLowerCase();
  const taxa = t.taxa > 2 ? t.taxa / 100 : t.taxa;
  if (idx.includes('cdi')) return `${fmt.pct(taxa, 0)} do CDI`;
  if (idx.includes('ipca')) return `IPCA + ${fmt.pct(taxa, 2)}`;
  return `Prefixado ${fmt.pct(taxa, 2)} a.a.`;
}

function renderAtivos(dados) {
  const porSetor = SETORES.map((s) => ({ s, l: dados.ativos.filter((a) => (SETORES.includes(a.setor) ? a.setor : 'Outros setores') === s) }));
  return html`
  <div class="lista mt"><button class="item adicionar" data-acao="novoAtivo">${raw(icone.maisSimples)} Cadastrar ativo</button></div>
  ${porSetor.filter((x) => x.l.length).map(({ s, l }) => html`<h3 class="rotulo">${s}</h3><div class="lista">${l.map((a) => {
    const ind = indicadoresAtivo(dados, a);
    return html`<a class="item" href="#/carteira/ativo/${a.ticker}">
      <div class="principal"><div class="t">${a.ticker} <span class="cinza" style="font-size:13px">${a.nome}</span>${a.acompanhar ? raw(' <span class="etiqueta azul">acompanhando</span>') : ''}</div>
      <div class="s">${a.cotacao ? fmt.brl(a.cotacao) : 'sem cotação'} · DY médio ${fmt.pct(ind.dyMedio)} · teto ${ind.precoTeto ? fmt.brl(ind.precoTeto) : '–'}</div></div>
      ${raw(icone.chevron)}</a>`;
  })}</div>`)}
  <p class="nota">A cotação vem do GOOGLEFINANCE na aba ATIVOS. LPA e VPA (para Graham, P/L e P/VP) são preenchidos por você.</p>`;
}

/* ---------------- Ficha do ativo ---------------- */

function renderAtivo(dados, ticker) {
  const a = dados.ativos.find((x) => x.ticker === ticker) || { ticker, nome: '', setor: 'Outros setores' };
  const ind = indicadoresAtivo(dados, a);
  const hist = historico(dados, ticker);
  const qtd = quantidadeEm(dados, ticker, hojeISO());
  const opsT = dados.operacoes.map((o, i) => ({ o, i })).filter((x) => x.o.ticker === ticker);
  const anos = hist.map((h) => String(h.ano));
  return html`
  <header class="cabecalho"><div>
    <a href="#/carteira" class="link">${raw(icone.voltar.replace('<svg', '<svg style="width:18px;height:18px;vertical-align:-3px"'))} Carteira</a>
    <h1>${ticker}</h1><div class="sub">${a.nome || ''} · ${a.setor}${qtd ? ` · ${fmt.num(qtd)} ações` : ''}</div></div>
    <div class="acoes"><button class="botao secundario pequeno" data-acao="editarAtivo" data-t="${ticker}">Editar</button></div>
  </header>
  <section class="grade g4">
    <div class="cartao kpi"><span class="r">Cotação</span><span class="v">${a.cotacao ? fmt.brl(a.cotacao) : '–'}</span><span class="d ${corRes(a.variacao || 0)}">${a.variacao !== null && a.variacao !== undefined ? sinal(a.variacao) + ' hoje' : ''}</span></div>
    <div class="cartao kpi"><span class="r">Preço-teto (Barsi)</span><span class="v">${ind.precoTeto ? fmt.brl(ind.precoTeto) : '–'}</span>
      <span class="d ${ind.abaixoDoTeto ? 'verde' : 'laranja'}">${ind.margemTeto !== null ? (ind.abaixoDoTeto ? 'Margem de ' : 'Acima do teto: ') + fmt.pct(Math.abs(ind.margemTeto)) : 'Cadastre o histórico'}</span></div>
    <div class="cartao kpi"><span class="r">DY médio (${ind.anosNaMedia} anos)</span><span class="v">${fmt.pct(ind.dyMedio)}</span><span class="d">DPA médio ${ind.dpaMedio !== null ? fmt.brl(ind.dpaMedio) : '–'}</span></div>
    <div class="cartao kpi"><span class="r">Graham</span><span class="v">${ind.graham ? fmt.brl(ind.graham) : '–'}</span><span class="d">${ind.graham ? 'P/L ' + fmt.dec(ind.pl) + ' · P/VP ' + fmt.dec(ind.pvp) : 'Informe LPA e VPA'}</span></div>
  </section>
  <div class="lado">
    <section>
      <h3 class="rotulo">Dividendos por ação por ano</h3>
      <div class="cartao">${hist.length ? raw(barras(anos, [{ nome: 'DPA', cor: '#34c759', valores: hist.map((h) => h.dpa) }], { altura: 160, formato: fmt.brl })) : raw('<p class="cinza" style="margin:0">Sem histórico ainda.</p>')}</div>
      <div class="lista mt">
        <button class="item adicionar" data-acao="novoHist" data-t="${ticker}">${raw(icone.maisSimples)} Adicionar ano</button>
        ${hist.slice().reverse().map((h) => html`<button class="item" data-acao="editarHist" data-i="${dados.divHist.indexOf(h)}">
          <div class="principal"><div class="t">${h.ano}</div><div class="s">${h.meses ? 'Pagou em: ' + String(h.meses).split(/[,;\s]+/).filter(Boolean).map((m) => MESES_CURTOS[Number(m) - 1]).filter(Boolean).join(', ') : ''}${h.fonte ? ' · ' + h.fonte : ''}</div></div>
          <div class="valor">${fmt.brl(h.dpa)}</div>${raw(icone.chevron)}</button>`)}
      </div>
    </section>
    <section>
      <h3 class="rotulo">Indicadores</h3>
      <div class="lista">
        ${[['LPA', a.lpa ? fmt.brl(a.lpa) : '–'], ['VPA', a.vpa ? fmt.brl(a.vpa) : '–'], ['P/L', ind.pl ? fmt.dec(ind.pl) : '–'], ['P/VP', ind.pvp ? fmt.dec(ind.pvp) : '–'], ['ROE (LPA ÷ VPA)', fmt.pct(ind.roe)],
          ['Anos seguidos pagando', String(ind.anosSeguidos)], ['Mínima 52 semanas', a.min52 ? fmt.brl(a.min52) : '–'], ['Máxima 52 semanas', a.max52 ? fmt.brl(a.max52) : '–']]
          .map(([r, v]) => html`<div class="item"><div class="principal"><div class="t">${r}</div></div><div class="valor">${v}</div></div>`)}
      </div>
      <h3 class="rotulo">Operações</h3>
      <div class="lista">${opsT.length ? opsT.map(({ o, i }) => html`<button class="item" data-acao="editarOperacao" data-i="${i}"><div class="principal"><div class="t">${o.tipo} · ${fmt.num(o.quantidade)} × ${fmt.brl(o.preco)}</div><div class="s">${fmt.data(o.data)}</div></div>${raw(icone.chevron)}</button>`) : raw('<div class="item vazio">Nenhuma operação</div>')}</div>
    </section>
  </div>
  ${a.notas ? html`<h3 class="rotulo">Notas</h3><div class="cartao">${a.notas}</div>` : ''}`;
}

/* ---------------- Formulários ---------------- */

const tickers = () => estado.dados.ativos.map((a) => a.ticker);

async function formAtivo(a = {}) {
  return folha({
    titulo: a.ticker ? a.ticker : 'Novo ativo', excluir: !!a.ticker,
    nota: 'LPA e VPA estão no site de RI da empresa ou em sites de análise. São usados no preço justo de Graham.',
    campos: [
      { nome: 'ticker', rotulo: 'Ticker', tipo: 'texto', valor: a.ticker, dica: 'BBAS3', obrigatorio: true },
      { nome: 'nome', rotulo: 'Nome', tipo: 'texto', valor: a.nome, dica: 'Banco do Brasil' },
      { nome: 'setor', rotulo: 'Setor', tipo: 'select', opcoes: SETORES, valor: a.setor || 'Bancos' },
      { nome: 'lpa', rotulo: 'LPA', tipo: 'moeda', valor: a.lpa ?? '', vazio: null },
      { nome: 'vpa', rotulo: 'VPA', tipo: 'moeda', valor: a.vpa ?? '', vazio: null },
      { nome: 'acompanhar', rotulo: 'Acompanhar (carteira-modelo)', tipo: 'check', valor: a.acompanhar ?? true },
      { nome: 'notas', rotulo: 'Notas', tipo: 'texto', valor: a.notas }
    ]
  });
}

async function salvarAtivo(ticker) {
  const i = estado.dados.ativos.findIndex((a) => a.ticker === ticker);
  const atual = i >= 0 ? estado.dados.ativos[i] : (ticker ? { ticker } : {});
  const v = await formAtivo(atual);
  if (!v) return false;
  if (v === 'excluir') {
    if (!(await confirmar(`Excluir ${ticker} da lista de ativos? Operações e proventos continuam.`))) return false;
    alterar(ops.tabela('ATIVOS'), (d) => { d.ativos.splice(i, 1); });
    location.hash = '#/carteira';
    return true;
  }
  v.ticker = v.ticker.toUpperCase().trim();
  alterar(ops.tabela('ATIVOS'), (d) => {
    if (i >= 0) d.ativos[i] = { ...d.ativos[i], ...v };
    else d.ativos.push({ cotacao: null, variacao: null, min52: null, max52: null, ...v });
  });
  aviso(i >= 0 ? 'Salvo' : 'Ativo cadastrado. A cotação aparece na próxima atualização.');
  return true;
}

async function formOperacao(o = {}) {
  return folha({
    titulo: o.ticker ? 'Operação' : 'Nova operação', excluir: !!o.ticker,
    campos: [
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: ['Compra', 'Venda'], valor: o.tipo || 'Compra' },
      { nome: 'ticker', rotulo: 'Ticker', tipo: 'texto', valor: o.ticker, lista: tickers(), obrigatorio: true },
      { nome: 'data', rotulo: 'Data', tipo: 'data', valor: o.data || hojeISO() },
      { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'numero', valor: o.quantidade, obrigatorio: true },
      { nome: 'preco', rotulo: 'Preço', tipo: 'moeda', valor: o.preco, obrigatorio: true },
      { nome: 'custos', rotulo: 'Custos e taxas', tipo: 'moeda', valor: o.custos || '' },
      { nome: 'nota', rotulo: 'Observação', tipo: 'texto', valor: o.nota }
    ]
  });
}

async function formProvento(p = {}) {
  return folha({
    titulo: p.ticker ? 'Provento' : 'Novo provento', excluir: !!p.ticker,
    campos: [
      { nome: 'ticker', rotulo: 'Ticker', tipo: 'texto', valor: p.ticker, lista: tickers(), obrigatorio: true },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: ['Dividendo', 'JCP', 'Rendimento', 'Bonificação'], valor: p.tipo || 'Dividendo' },
      { nome: 'dataCom', rotulo: 'Data-com', tipo: 'data', valor: p.dataCom || hojeISO() },
      { nome: 'pagamento', rotulo: 'Pagamento', tipo: 'data', valor: p.pagamento || '' },
      { nome: 'valorPorAcao', rotulo: 'Valor por ação', tipo: 'moeda', valor: p.valorPorAcao || '' },
      { nome: 'quantidade', rotulo: 'Quantidade (opcional)', tipo: 'numero', valor: p.quantidade || '' },
      { nome: 'valorLiquido', rotulo: 'Valor líquido (opcional)', tipo: 'moeda', valor: p.valorLiquido || '' },
      { nome: 'status', rotulo: 'Situação', tipo: 'select', opcoes: [['', 'Automática pela data'], ['A receber', 'A receber'], ['Recebido', 'Recebido']], valor: p.status || '' }
    ]
  });
}

async function formTitulo(t = {}) {
  return folha({
    titulo: t.titulo ? 'Aplicação' : 'Nova aplicação', excluir: !!t.titulo,
    nota: 'Ex.: CDB, R$ 1.000,00, 100% do CDI, aplicado em 02/01/2027. Para CDI informe o % (100); para prefixado e IPCA+, a taxa ao ano (12 ou 6,5).',
    campos: [
      { nome: 'titulo', rotulo: 'Título', tipo: 'texto', valor: t.titulo, lista: ['CDB', 'LCI', 'LCA', 'Tesouro Selic', 'Tesouro IPCA+', 'Tesouro Prefixado', 'CRI', 'CRA', 'Debênture'], obrigatorio: true },
      { nome: 'emissor', rotulo: 'Emissor', tipo: 'texto', valor: t.emissor },
      { nome: 'indexador', rotulo: 'Indexador', tipo: 'select', opcoes: [['CDI', '% do CDI'], ['Prefixado', 'Prefixado'], ['IPCA+', 'IPCA +']], valor: t.indexador || 'CDI' },
      { nome: 'taxa', rotulo: 'Taxa', tipo: 'numero', valor: t.taxa > 2 ? t.taxa : t.taxa ? t.taxa * 100 : 100, obrigatorio: true },
      { nome: 'valor', rotulo: 'Valor aplicado', tipo: 'moeda', valor: t.valor, obrigatorio: true },
      { nome: 'dataAplicacao', rotulo: 'Data da aplicação', tipo: 'data', valor: t.dataAplicacao || hojeISO() },
      { nome: 'vencimento', rotulo: 'Vencimento', tipo: 'data', valor: t.vencimento || '' },
      { nome: 'isento', rotulo: 'Isento de IR (LCI, LCA…)', tipo: 'check', valor: t.isento },
      { nome: 'resgatadoEm', rotulo: 'Resgatado em', tipo: 'data', valor: t.resgatadoEm || '' },
      { nome: 'valorResgatado', rotulo: 'Valor resgatado (bruto)', tipo: 'moeda', valor: t.valorResgatado || '' }
    ]
  });
}

function editarTabela({ aba: nomeAba, campo, i, form, depois }) {
  return async () => {
    const lista = estado.dados[campo];
    const v = await form(i === undefined ? {} : lista[i]);
    if (!v) return;
    if (v === 'excluir') {
      if (!(await confirmar('Excluir este lançamento?'))) return;
      alterar(ops.tabela(nomeAba), (d) => { d[campo].splice(i, 1); });
      return;
    }
    if (v.ticker) v.ticker = v.ticker.toUpperCase().trim();
    alterar(ops.tabela(nomeAba), (d) => { if (i === undefined) d[campo].push(v); else d[campo][i] = { ...d[campo][i], ...v }; });
    aviso('Salvo');
    if (depois) await depois(v);
  };
}

async function garantirAtivo(v) {
  if (v.ticker && !estado.dados.ativos.some((a) => a.ticker === v.ticker)) {
    aviso(`Cadastre o setor de ${v.ticker}`);
    await salvarAtivo(v.ticker);
  }
}

export const acoes = {
  novoAtivo: () => salvarAtivo(''),
  editarAtivo: (el) => salvarAtivo(el.dataset.t),
  novaOperacao: (el) => editarTabela({ aba: 'OPERACOES', campo: 'operacoes', form: formOperacao, depois: garantirAtivo })(el),
  editarOperacao: (el) => editarTabela({ aba: 'OPERACOES', campo: 'operacoes', i: Number(el.dataset.i), form: formOperacao, depois: garantirAtivo })(el),
  novoProvento: (el) => editarTabela({ aba: 'PROVENTOS', campo: 'proventos', form: formProvento })(el),
  editarProvento: (el) => editarTabela({ aba: 'PROVENTOS', campo: 'proventos', i: Number(el.dataset.i), form: formProvento })(el),
  novoTitulo: (el) => editarTabela({ aba: 'RENDA_FIXA', campo: 'rendaFixa', form: formTitulo })(el),
  editarTitulo: (el) => editarTabela({ aba: 'RENDA_FIXA', campo: 'rendaFixa', i: Number(el.dataset.i), form: formTitulo })(el),
  novoHist: async (el) => {
    const t = el.dataset.t;
    const v = await formHist({ ticker: t, ano: new Date().getFullYear() - 1 });
    if (!v || v === 'excluir') return;
    alterar(ops.tabela('DIVIDENDOS_HIST'), (d) => { d.divHist.push({ ...v, ticker: t, ano: Number(v.ano) }); });
  },
  editarHist: async (el) => {
    const i = Number(el.dataset.i);
    const h = estado.dados.divHist[i];
    const v = await formHist(h, true);
    if (!v) return;
    if (v === 'excluir') { alterar(ops.tabela('DIVIDENDOS_HIST'), (d) => { d.divHist.splice(i, 1); }); return; }
    alterar(ops.tabela('DIVIDENDOS_HIST'), (d) => { d.divHist[i] = { ...h, ...v, ano: Number(v.ano) }; });
  }
};

function formHist(h, excluir = false) {
  return folha({
    titulo: `${h.ticker} · dividendos do ano`, excluir,
    nota: 'Some dividendos e JCP por ação com data-com no ano. Meses de pagamento: números separados por vírgula (ex.: 3, 6, 9, 12).',
    campos: [
      { nome: 'ano', rotulo: 'Ano', tipo: 'numero', valor: h.ano, obrigatorio: true },
      { nome: 'dpa', rotulo: 'Dividendos por ação', tipo: 'moeda', valor: h.dpa ?? '' },
      { nome: 'meses', rotulo: 'Meses de pagamento', tipo: 'texto', valor: h.meses, dica: '3, 6, 9, 12' },
      { nome: 'fonte', rotulo: 'Fonte', tipo: 'texto', valor: h.fonte }
    ]
  });
}

export function depois(main) {
  main.querySelectorAll('[data-seg="abaCarteira"] button').forEach((b) => b.addEventListener('click', () => {
    aba = b.dataset.valor;
    redesenhar();
  }));
}
