// Ferramentas do método Barsi: preço-teto, Graham, bola de neve, carteira-modelo,
// calendário, radar, ranking e comparador.
import { estado, redesenhar } from '../store.js';
import { carteira, indicadoresAtivo, bolaDeNeve, sugerirAporte, proventosNormalizados, selicAtual, ipca12m } from '../invest.js';
import { dashboard } from '../calc.js';
import { fmt, html, raw, MESES, MESES_CURTOS, SETORES_BESST, COR_SETOR, parseNum, hojeISO, isoDe, soma } from '../util.js';
import { linha } from '../charts.js';
import { icone } from '../icons.js';

const FERRAMENTAS = [
  ['teto', 'Preço-teto Barsi', 'Média de dividendos ÷ DY desejado', icone.alvo, '#34c759'],
  ['modelo', 'Carteira-modelo e aporte do mês', 'Onde aportar pelos pesos-alvo dos setores', icone.balanca, '#007aff'],
  ['bola', 'Bola de neve', 'Quando a renda passiva chega ao salário', icone.bola, '#5856d6'],
  ['calendario', 'Calendário de proventos', 'Datas-com e pagamentos lançados', icone.calendario, '#ff9500'],
  ['radar', 'Radar de dividendos', 'Meses em que cada empresa costuma pagar', icone.radar, '#30b0c7'],
  ['ranking', 'Ranking BESST', 'DY médio, margem até o teto e constância', icone.lista, '#ff2d55'],
  ['comparador', 'Comparador', 'Até 5 ativos lado a lado', icone.grafico, '#af52de'],
  ['graham', 'Preço justo de Graham', 'Raiz de 22,5 × LPA × VPA', icone.moeda, '#a2845e']
];

const estadoLocal = {
  mesCal: null, ordem: 'margem', comparar: [], aporte: null,
  bola: null
};

export function render(dados, params) {
  const f = params[0];
  const tela = { teto: telaTeto, graham: telaGraham, bola: telaBola, modelo: telaModelo, calendario: telaCalendario, radar: telaRadar, ranking: telaRanking, comparador: telaComparador }[f];
  if (tela) {
    const info = FERRAMENTAS.find((x) => x[0] === f);
    return html`<header class="cabecalho"><div>
      <a href="#/ferramentas" class="link">${raw(icone.voltar.replace('<svg', '<svg style="width:18px;height:18px;vertical-align:-3px"'))} Ferramentas</a>
      <h1>${info[1]}</h1><div class="sub">${info[2]}</div></div></header>${tela(dados)}`;
  }
  const selic = selicAtual(dados), ipca = ipca12m(dados);
  const c = carteira(dados);
  return html`
  <header class="cabecalho"><div><h1>Ferramentas</h1><div class="sub">Método Barsi (AGF) com os setores BESST</div></div></header>
  <section class="grade g3">
    <div class="cartao kpi"><span class="r">DY da carteira</span><span class="v">${fmt.pct(c.renda.dyCarteira)}</span><span class="d">média histórica ÷ cotação</span></div>
    <div class="cartao kpi"><span class="r">Selic meta</span><span class="v">${selic !== null ? fmt.pct(selic, 2) : '–'}</span><span class="d">Banco Central</span></div>
    <div class="cartao kpi"><span class="r">IPCA 12 meses</span><span class="v">${ipca !== null ? fmt.pct(ipca, 2) : '–'}</span><span class="d">${ipca !== null && c.renda.dyCarteira ? (c.renda.dyCarteira > ipca ? 'Dividendos acima da inflação' : 'Dividendos abaixo da inflação') : 'Banco Central'}</span></div>
  </section>
  <div class="lista mt">${FERRAMENTAS.map(([id, t, s, ic, cor]) => html`<a class="item" href="#/ferramentas/${id}">
    <div class="icone" style="background:${cor}">${raw(ic.replace('<svg', '<svg style="width:20px;height:20px"'))}</div>
    <div class="principal"><div class="t">${t}</div><div class="s">${s}</div></div>${raw(icone.chevron)}</a>`)}</div>
  <p class="nota">As ferramentas calculam a partir dos dados que você lança e das cotações do Google Finanças. Não são recomendação de investimento.</p>`;
}

/* ---------------- Preço-teto ---------------- */

function linhasAtivos(dados, apenasBesst = false) {
  return dados.ativos
    .filter((a) => !apenasBesst || SETORES_BESST.includes(a.setor))
    .map((a) => ({ a, ind: indicadoresAtivo(dados, a) }));
}

function telaTeto(dados) {
  const l = linhasAtivos(dados).sort((x, y) => (y.ind.margemTeto ?? -99) - (x.ind.margemTeto ?? -99));
  const m = dados.metas;
  return html`
  <div class="cartao"><p style="margin:0">Preço-teto = média dos dividendos por ação dos últimos <b>${m.anosMedia} anos</b> ÷ DY desejado de <b>${fmt.pct(m.dyTeto, 0)}</b>.
    Abaixo do teto, o dividendo médio rende pelo menos ${fmt.pct(m.dyTeto, 0)} ao ano sobre o preço pago. Altere o DY e os anos em <a href="#/ajustes">Ajustes</a>.</p></div>
  <div class="cartao mt"><div class="tabela-rolagem"><table class="tabela">
    <thead><tr><th>Ativo</th><th class="esq">Setor</th><th>Cotação</th><th>DPA médio</th><th>DY médio</th><th>Preço-teto</th><th>Margem</th><th></th></tr></thead>
    <tbody>${l.map(({ a, ind }) => html`<tr class="clicavel" data-acao="abrirAtivo" data-t="${a.ticker}">
      <td><b>${a.ticker}</b></td><td class="esq cinza">${a.setor}</td><td>${a.cotacao ? fmt.brl(a.cotacao) : '–'}</td>
      <td>${ind.dpaMedio !== null ? fmt.brl(ind.dpaMedio) : '–'}</td><td>${fmt.pct(ind.dyMedio)}</td>
      <td><b>${ind.precoTeto ? fmt.brl(ind.precoTeto) : '–'}</b></td>
      <td class="${ind.margemTeto === null ? '' : ind.margemTeto >= 0 ? 'verde' : 'vermelho'}">${ind.margemTeto !== null ? fmt.pct(ind.margemTeto) : '–'}</td>
      <td>${ind.abaixoDoTeto === null ? raw('<span class="etiqueta">sem dados</span>') : ind.abaixoDoTeto ? raw('<span class="etiqueta verde">abaixo do teto</span>') : raw('<span class="etiqueta laranja">acima</span>')}</td></tr>`)}</tbody>
  </table></div></div>
  <p class="nota">Margem = quanto a cotação pode subir até o teto. O histórico de cada ativo fica na ficha dele (Carteira › Ativos).</p>`;
}

/* ---------------- Graham ---------------- */

function telaGraham(dados) {
  const l = linhasAtivos(dados).sort((x, y) => (y.ind.margemGraham ?? -99) - (x.ind.margemGraham ?? -99));
  return html`
  <div class="cartao"><p style="margin:0">Valor justo de Benjamin Graham = √(22,5 × LPA × VPA). Serve como segunda opinião ao preço-teto. Para bancos e seguradoras, o P/VP costuma dizer mais que Graham.</p></div>
  <div class="cartao mt"><div class="tabela-rolagem"><table class="tabela">
    <thead><tr><th>Ativo</th><th>Cotação</th><th>LPA</th><th>VPA</th><th>P/L</th><th>P/VP</th><th>Graham</th><th>Margem</th></tr></thead>
    <tbody>${l.map(({ a, ind }) => html`<tr class="clicavel" data-acao="abrirAtivo" data-t="${a.ticker}"><td><b>${a.ticker}</b></td><td>${a.cotacao ? fmt.brl(a.cotacao) : '–'}</td>
      <td>${a.lpa ? fmt.brl(a.lpa) : '–'}</td><td>${a.vpa ? fmt.brl(a.vpa) : '–'}</td><td>${ind.pl ? fmt.dec(ind.pl) : '–'}</td><td>${ind.pvp ? fmt.dec(ind.pvp) : '–'}</td>
      <td><b>${ind.graham ? fmt.brl(ind.graham) : '–'}</b></td><td class="${ind.margemGraham === null ? '' : ind.margemGraham >= 0 ? 'verde' : 'vermelho'}">${ind.margemGraham !== null ? fmt.pct(ind.margemGraham) : '–'}</td></tr>`)}</tbody>
  </table></div></div>
  <p class="nota">Preencha LPA e VPA na ficha de cada ativo (botão Editar).</p>`;
}

/* ---------------- Bola de neve ---------------- */

function paramsBola(dados) {
  if (!estadoLocal.bola) {
    const c = carteira(dados);
    const d = dashboard(dados);
    estadoLocal.bola = {
      inicial: Math.round(c.total), aporte: Math.round(d.investidoBtg / Math.max(d.nReal, 1)) || 1000,
      dy: dados.metas.dyTeto, valorizacao: 0, alvo: dados.metas.salarioAlvo
    };
  }
  return estadoLocal.bola;
}

function resultadoBola(p) {
  const r = bolaDeNeve({ ...p, reinvestir: true });
  const ultimo = r.anos[r.anos.length - 1];
  const tempo = r.mesAlvo ? `${Math.floor(r.mesAlvo / 12)} anos e ${r.mesAlvo % 12} meses` : 'mais de 60 anos';
  const ate = r.mesAlvo ? new Date(new Date().getFullYear(), new Date().getMonth() + r.mesAlvo, 1) : null;
  return `
    <section class="grade g3">
      <div class="cartao kpi"><span class="r">Tempo até ${fmt.brl0(p.alvo)}/mês</span><span class="v">${tempo}</span><span class="d">${ate ? 'por volta de ' + MESES[ate.getMonth()].toLowerCase() + ' de ' + ate.getFullYear() : ''}</span></div>
      <div class="cartao kpi"><span class="r">Patrimônio nessa data</span><span class="v">${fmt.brl0(ultimo?.patrimonio)}</span><span class="d">Você terá aportado ${fmt.brl0(ultimo?.investido)}</span></div>
      <div class="cartao kpi"><span class="r">Patrimônio necessário</span><span class="v">${fmt.brl0(p.alvo * 12 / (p.dy || 1))}</span><span class="d">com DY de ${fmt.pct(p.dy, 1)}</span></div>
    </section>
    <div class="cartao mt"><h3>Renda passiva mensal por ano</h3>
      ${linha(r.anos.map((a) => 'Ano ' + a.ano), [{ nome: 'Renda mensal', cor: '#34c759', valores: r.anos.map((a) => a.renda) }], { alvo: { valor: p.alvo, nome: 'Meta ' + fmt.brl0(p.alvo) } })}</div>`;
}

function telaBola(dados) {
  const p = paramsBola(dados);
  const campo = (nome, rotulo, valor, suf = '') => `<div class="campo"><label for="b-${nome}">${rotulo}</label><div class="controle">${suf === 'R$' ? '<span class="prefixo">R$</span>' : ''}<input id="b-${nome}" data-digitar="bola" data-campo="${nome}" inputmode="decimal" value="${valor}">${suf === '%' ? '<span class="sufixo">%</span>' : ''}</div></div>`;
  return html`
  <div>
    <div style="max-width:560px">
      <div class="lista" style="padding:0">
        ${raw(campo('inicial', 'Patrimônio inicial', fmt.dec(p.inicial), 'R$'))}
        ${raw(campo('aporte', 'Aporte mensal', fmt.dec(p.aporte), 'R$'))}
        ${raw(campo('dy', 'Dividend yield', (p.dy * 100).toLocaleString('pt-BR'), '%'))}
        ${raw(campo('valorizacao', 'Valorização das ações ao ano', (p.valorizacao * 100).toLocaleString('pt-BR'), '%'))}
        ${raw(campo('alvo', 'Renda mensal desejada', fmt.dec(p.alvo), 'R$'))}
      </div>
      <p class="nota">Todos os dividendos são reinvestidos, como Barsi recomenda. Valores em reais de hoje se a valorização for real (acima da inflação).</p>
    </div>
    <div id="resultado-bola" class="mt">${raw(resultadoBola(p))}</div>
  </div>`;
}

/* ---------------- Carteira-modelo ---------------- */

function telaModelo(dados) {
  const c = carteira(dados);
  const d = dashboard(dados);
  if (estadoLocal.aporte === null) estadoLocal.aporte = Math.round(d.investidoBtg / Math.max(d.nReal, 1)) || 1000;
  const sug = sugerirAporte(c, estadoLocal.aporte, dados);
  return html`
  <div class="lado">
    <section>
      <h3 class="rotulo">Pesos-alvo por setor</h3>
      <div class="lista">${c.setores.map((s) => html`<div class="item">
        <div class="icone" style="background:${COR_SETOR[s.setor]}">${Math.round(s.alvo * 100)}%</div>
        <div class="principal"><div class="t">${s.setor}</div><div class="s">Hoje ${fmt.pct(s.peso, 1)} · ${fmt.brl(s.valor)}</div></div>
        <div class="valor ${s.peso < s.alvo - 0.02 ? 'laranja' : s.peso > s.alvo + 0.02 ? 'azul' : 'verde'}">${s.peso < s.alvo - 0.02 ? 'abaixo' : s.peso > s.alvo + 0.02 ? 'acima' : 'no alvo'}</div></div>`)}</div>
      <p class="nota">Altere os pesos em <a href="#/ajustes">Ajustes</a>. Marque "Acompanhar" nos ativos que podem receber aporte.</p>
    </section>
    <section>
      <h3 class="rotulo">Sugestão para o aporte do mês</h3>
      <div class="lista" style="padding:0"><div class="campo"><label for="aporte-mes">Valor do aporte</label><div class="controle"><span class="prefixo">R$</span><input id="aporte-mes" inputmode="decimal" data-mudar="aporte" value="${fmt.dec(estadoLocal.aporte)}"></div></div></div>
      ${sug.map((s) => html`<div class="cartao mt">
        <div class="titulo-linha"><h3>${s.setor}</h3><b class="num">${fmt.brl(s.valor)}</b></div>
        ${s.candidatos.length ? html`<div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Ativo</th><th>Cotação</th><th>Teto</th><th>Margem</th><th>Ações*</th></tr></thead><tbody>
          ${s.candidatos.slice(0, 4).map(({ ativo, ind }) => html`<tr><td><b>${ativo.ticker}</b></td><td>${ativo.cotacao ? fmt.brl(ativo.cotacao) : '–'}</td><td>${ind.precoTeto ? fmt.brl(ind.precoTeto) : '–'}</td>
            <td class="${ind.margemTeto === null ? '' : ind.margemTeto >= 0 ? 'verde' : 'vermelho'}">${ind.margemTeto !== null ? fmt.pct(ind.margemTeto) : '–'}</td>
            <td>${ativo.cotacao ? fmt.num(Math.floor(s.valor / ativo.cotacao)) : '–'}</td></tr>`)}</tbody></table></div>`
        : raw('<p class="cinza" style="margin:0;font-size:14px">Nenhum ativo acompanhado neste setor. Cadastre um em Carteira › Ativos.</p>')}
      </div>`)}
      <p class="nota">* Quantas ações cabem se o valor do setor for todo para aquele ativo. A ordem segue a maior margem até o preço-teto.</p>
    </section>
  </div>`;
}

/* ---------------- Calendário ---------------- */

function telaCalendario(dados) {
  const provs = proventosNormalizados(dados);
  const hoje = new Date();
  if (!estadoLocal.mesCal) estadoLocal.mesCal = [hoje.getFullYear(), hoje.getMonth()];
  const [ano, mes] = estadoLocal.mesCal;
  const primeiro = new Date(ano, mes, 1);
  const inicio = new Date(ano, mes, 1 - primeiro.getDay());
  const eventos = new Map();
  const add = (iso, ev) => { if (!iso) return; if (!eventos.has(iso)) eventos.set(iso, []); eventos.get(iso).push(ev); };
  provs.forEach((p) => { add(p.dataCom, { t: p.ticker, tipo: 'com' }); add(p.pagamento, { t: p.ticker, tipo: 'pag', v: p.valor }); });
  const hojeIso = hojeISO();
  let dias = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(inicio); d.setDate(inicio.getDate() + i);
    const iso = isoDe(d);
    const evs = eventos.get(iso) || [];
    dias += `<div class="dia ${d.getMonth() !== mes ? 'fora' : ''} ${iso === hojeIso ? 'hoje' : ''}"><b>${d.getDate()}</b>${evs.map((e) => `<span class="ev ${e.tipo}" title="${e.tipo === 'com' ? 'Data-com' : 'Pagamento'} ${e.t}">${e.t}</span>`).join('')}</div>`;
    if (i === 34 && d.getMonth() !== mes) break;
  }
  const doMes = provs.filter((p) => (p.pagamento || '').startsWith(`${ano}-${String(mes + 1).padStart(2, '0')}`));
  return html`
  <div class="cartao">
    <div class="linha-flex" style="margin-bottom:10px">
      <button class="botao-icone" data-acao="mesCal" data-d="-1" aria-label="Mês anterior">${raw(icone.voltar)}</button>
      <h3 style="margin:0">${MESES[mes]} ${ano}</h3>
      <button class="botao-icone" data-acao="mesCal" data-d="1" aria-label="Próximo mês">${raw(icone.voltar.replace('<svg', '<svg style="transform:scaleX(-1)"'))}</button>
    </div>
    <div class="calendario">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d) => raw(`<div class="dia-semana">${d}</div>`))}${raw(dias)}</div>
    <div class="legenda"><span><i style="background:var(--laranja)"></i>Data-com</span><span><i style="background:var(--verde)"></i>Pagamento</span></div>
  </div>
  <h3 class="rotulo">Pagamentos em ${MESES[mes].toLowerCase()} · ${fmt.brl(soma(doMes, (p) => p.valor))}</h3>
  <div class="lista">${doMes.length ? doMes.map((p) => html`<div class="item"><div class="principal"><div class="t">${p.ticker} · ${p.tipo}</div><div class="s">Pagamento ${fmt.data(p.pagamento)} · data-com ${fmt.data(p.dataCom)}</div></div><div class="valor">${fmt.brl(p.valor)}</div></div>`) : raw('<div class="item vazio">Nenhum pagamento lançado neste mês</div>')}</div>
  <p class="nota">Lance os proventos anunciados em Carteira › Proventos (data-com e data de pagamento) para vê-los aqui.</p>`;
}

/* ---------------- Radar ---------------- */

function telaRadar(dados) {
  const c = carteira(dados);
  const naCarteira = new Set(c.linhas.map((l) => l.ticker));
  const ativos = dados.ativos.filter((a) => naCarteira.has(a.ticker) || a.acompanhar)
    .map((a) => ({ a, meses: indicadoresAtivo(dados, a).mesesPagamento }));
  const cobertura = Array(12).fill(0);
  ativos.filter((x) => naCarteira.has(x.a.ticker)).forEach((x) => x.meses.forEach((m) => { cobertura[m - 1]++; }));
  const vazios = cobertura.map((n, i) => (n ? null : MESES_CURTOS[i])).filter(Boolean);
  return html`
  <div class="cartao">
    <div class="radar">
      <span></span>${MESES_CURTOS.map((m) => raw(`<span class="cab">${m[0]}</span>`))}
      ${ativos.map(({ a, meses }) => raw(`<span class="tk" style="color:${COR_SETOR[a.setor] || 'inherit'}">${a.ticker}${naCarteira.has(a.ticker) ? '' : '<span class="cinza" style="font-weight:400">*</span>'}</span>` +
        MESES_CURTOS.map((_, i) => `<span class="cel ${meses.includes(i + 1) ? 'on' : ''}"></span>`).join('')))}
      <span class="tk">Carteira</span>${cobertura.map((n) => raw(`<span class="cel total">${n || ''}</span>`))}
    </div>
  </div>
  <div class="cartao mt">${vazios.length
    ? html`<p style="margin:0">Sua carteira ainda não recebe em <b>${vazios.join(', ')}</b>. Para ter renda todo mês, procure empresas BESST que pagam nesses meses.</p>`
    : raw('<p style="margin:0" class="verde">Sua carteira recebe proventos em todos os meses do ano.</p>')}</div>
  <p class="nota">Os meses vêm do histórico de dividendos (últimos 3 anos) de cada ativo. * = acompanhado, ainda fora da carteira.</p>`;
}

/* ---------------- Ranking ---------------- */

function telaRanking(dados) {
  const l = linhasAtivos(dados, true);
  const chaves = {
    margem: (x) => x.ind.margemTeto ?? -99, dy: (x) => x.ind.dyMedio ?? -99, anos: (x) => x.ind.anosSeguidos,
    pvp: (x) => -(x.ind.pvp ?? 99), pl: (x) => -(x.ind.pl ?? 99)
  };
  l.sort((a, b) => chaves[estadoLocal.ordem](b) - chaves[estadoLocal.ordem](a));
  const cab = (k, t) => `<th><button data-acao="ordem" data-k="${k}" class="${estadoLocal.ordem === k ? 'azul' : ''}" style="font-weight:600">${t}${estadoLocal.ordem === k ? ' ↓' : ''}</button></th>`;
  return html`
  <div class="cartao"><div class="tabela-rolagem"><table class="tabela">
    <thead><tr><th>#</th><th class="esq">Ativo</th>${raw(cab('dy', 'DY médio') + cab('margem', 'Margem até o teto') + cab('anos', 'Anos pagando') + cab('pl', 'P/L') + cab('pvp', 'P/VP'))}</tr></thead>
    <tbody>${l.map((x, i) => html`<tr class="clicavel" data-acao="abrirAtivo" data-t="${x.a.ticker}"><td class="cinza">${i + 1}</td>
      <td class="esq"><b>${x.a.ticker}</b> <span class="cinza" style="font-size:12px">${x.a.setor}</span></td>
      <td>${fmt.pct(x.ind.dyMedio)}</td><td class="${x.ind.margemTeto === null ? '' : x.ind.margemTeto >= 0 ? 'verde' : 'vermelho'}">${x.ind.margemTeto !== null ? fmt.pct(x.ind.margemTeto) : '–'}</td>
      <td>${x.ind.anosSeguidos || '–'}</td><td>${x.ind.pl ? fmt.dec(x.ind.pl) : '–'}</td><td>${x.ind.pvp ? fmt.dec(x.ind.pvp) : '–'}</td></tr>`)}</tbody>
  </table></div></div>
  <p class="nota">Só ativos dos setores BESST. Toque no título da coluna para ordenar.</p>`;
}

/* ---------------- Comparador ---------------- */

function telaComparador(dados) {
  const todos = dados.ativos.map((a) => a.ticker);
  if (!estadoLocal.comparar.length) estadoLocal.comparar = carteira(dados).linhas.slice(0, 3).map((l) => l.ticker);
  const sel = estadoLocal.comparar.filter((t) => todos.includes(t));
  const cols = sel.map((t) => { const a = dados.ativos.find((x) => x.ticker === t); return { a, ind: indicadoresAtivo(dados, a) }; });
  const linhas = [
    ['Setor', (x) => x.a.setor], ['Cotação', (x) => (x.a.cotacao ? fmt.brl(x.a.cotacao) : '–')],
    ['DPA médio', (x) => (x.ind.dpaMedio !== null ? fmt.brl(x.ind.dpaMedio) : '–')], ['DY médio', (x) => fmt.pct(x.ind.dyMedio)],
    ['Preço-teto', (x) => (x.ind.precoTeto ? fmt.brl(x.ind.precoTeto) : '–')], ['Margem até o teto', (x) => fmt.pct(x.ind.margemTeto)],
    ['Graham', (x) => (x.ind.graham ? fmt.brl(x.ind.graham) : '–')], ['P/L', (x) => (x.ind.pl ? fmt.dec(x.ind.pl) : '–')],
    ['P/VP', (x) => (x.ind.pvp ? fmt.dec(x.ind.pvp) : '–')], ['ROE', (x) => fmt.pct(x.ind.roe)],
    ['Anos seguidos pagando', (x) => String(x.ind.anosSeguidos || '–')],
    ['Meses de pagamento', (x) => x.ind.mesesPagamento.map((m) => MESES_CURTOS[m - 1]).join(', ') || '–'],
    ['Mín. / máx. 52 semanas', (x) => (x.a.min52 ? `${fmt.brl(x.a.min52)} / ${fmt.brl(x.a.max52)}` : '–')]
  ];
  return html`
  <div class="cartao"><div class="linha-flex" style="justify-content:flex-start">${todos.map((t) => raw(`<button class="botao pequeno ${sel.includes(t) ? '' : 'secundario'}" data-acao="comparar" data-t="${t}">${t}</button>`))}</div>
    <p class="nota" style="margin:8px 0 0">Escolha até 5 ativos.</p></div>
  ${cols.length ? html`<div class="cartao mt"><div class="tabela-rolagem"><table class="tabela">
    <thead><tr><th></th>${cols.map((x) => html`<th style="color:${COR_SETOR[x.a.setor] || 'inherit'}">${x.a.ticker}</th>`)}</tr></thead>
    <tbody>${linhas.map(([r, f]) => html`<tr><td class="cinza">${r}</td>${cols.map((x) => html`<td>${f(x)}</td>`)}</tr>`)}</tbody></table></div></div>` : ''}`;
}

/* ---------------- Ações ---------------- */

export const acoes = {
  abrirAtivo: (el) => { location.hash = `#/carteira/ativo/${el.dataset.t}`; },
  mesCal: (el) => {
    const [a, m] = estadoLocal.mesCal;
    const d = new Date(a, m + Number(el.dataset.d), 1);
    estadoLocal.mesCal = [d.getFullYear(), d.getMonth()];
    redesenhar();
  },
  ordem: (el) => { estadoLocal.ordem = el.dataset.k; redesenhar(); },
  comparar: (el) => {
    const t = el.dataset.t;
    const l = estadoLocal.comparar;
    if (l.includes(t)) estadoLocal.comparar = l.filter((x) => x !== t);
    else if (l.length < 5) l.push(t);
    redesenhar();
  },
  aporte: (el) => { estadoLocal.aporte = parseNum(el.value); redesenhar(); },
  bola: (el) => {
    const p = estadoLocal.bola;
    const v = parseNum(el.value);
    const k = el.dataset.campo;
    p[k] = k === 'dy' || k === 'valorizacao' ? v / 100 : v;
    const alvo = document.getElementById('resultado-bola');
    if (alvo && p.dy > 0) alvo.innerHTML = resultadoBola(p);
  }
};

