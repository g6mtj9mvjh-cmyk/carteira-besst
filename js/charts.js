// Gráficos em SVG, leves e no estilo dos apps da Apple.
import { esc, fmt } from './util.js';

const compacto = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
  if (a >= 1e3) return (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  return Math.round(v).toLocaleString('pt-BR');
};

function escalaMax(max) {
  if (max <= 0) return 100;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  for (const k of [1, 2, 2.5, 5, 10]) if (k * p >= max) return k * p;
  return 10 * p;
}

/**
 * Barras verticais. series: [{nome, cor, valores[]}]; empilhar soma as séries.
 * opcoes.destaque: índices com opacidade total (os demais ficam mais claros).
 */
export function barras(rotulos, series, { altura = 200, empilhar = false, destaque = null, formato = fmt.brl } = {}) {
  const W = 640, H = altura, padL = 44, padB = 22, padT = 8;
  const n = rotulos.length;
  const totais = rotulos.map((_, i) => (empilhar ? series.reduce((t, s) => t + Math.max(0, s.valores[i] || 0), 0) : Math.max(...series.map((s) => s.valores[i] || 0))));
  const max = escalaMax(Math.max(...totais, 0));
  const ch = H - padB - padT;
  const slot = (W - padL) / n;
  const grupo = slot * 0.62;
  const larg = empilhar ? grupo : grupo / series.length;
  let svg = '';
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k, y = padT + ch - (v / max) * ch;
    svg += `<line x1="${padL}" x2="${W}" y1="${y}" y2="${y}" class="gl"/>`;
    svg += `<text x="${padL - 6}" y="${y + 4}" class="eixo" text-anchor="end">${compacto(v)}</text>`;
  }
  rotulos.forEach((r, i) => {
    const x0 = padL + slot * i + (slot - grupo) / 2;
    let acum = 0;
    const op = destaque && !destaque.includes(i) ? 0.35 : 1;
    series.forEach((s, j) => {
      const v = Math.max(0, s.valores[i] || 0);
      const h = (v / max) * ch;
      const x = empilhar ? x0 : x0 + j * larg;
      const y = padT + ch - h - (empilhar ? acum : 0);
      if (h > 0) svg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1, larg - (empilhar ? 0 : 2)).toFixed(1)}" height="${h.toFixed(1)}" rx="${empilhar ? 2 : 3}" fill="${s.cor}" opacity="${op}"><title>${esc(r)} · ${esc(s.nome)}: ${esc(formato(v))}</title></rect>`;
      if (empilhar) acum += h;
    });
    svg += `<text x="${(padL + slot * i + slot / 2).toFixed(1)}" y="${H - 6}" class="eixo" text-anchor="middle">${esc(r)}</text>`;
  });
  return `<figure class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img">${svg}</svg>${legenda(series)}</figure>`;
}

export function legenda(series) {
  if (series.length < 2) return '';
  return `<figcaption class="legenda">${series.map((s) => `<span><i style="background:${s.cor}"></i>${esc(s.nome)}</span>`).join('')}</figcaption>`;
}

/** Rosca com o total no centro. fatias: [{nome, valor, cor}] */
export function rosca(fatias, { centro = '', sub = '', tamanho = 180 } = {}) {
  const total = fatias.reduce((t, f) => t + Math.max(0, f.valor), 0);
  const r = 70, c = 2 * Math.PI * r;
  let off = 0;
  let arcos = `<circle r="${r}" cx="90" cy="90" fill="none" class="trilho" stroke-width="22"/>`;
  if (total > 0) {
    for (const f of fatias) {
      const v = Math.max(0, f.valor);
      if (!v) continue;
      const len = (v / total) * c;
      arcos += `<circle r="${r}" cx="90" cy="90" fill="none" stroke="${f.cor}" stroke-width="22" stroke-dasharray="${Math.max(0, len - 1.5)} ${c}" stroke-dashoffset="${-off}" transform="rotate(-90 90 90)"><title>${esc(f.nome)}: ${esc(fmt.brl(v))} (${fmt.pct(v / total)})</title></circle>`;
      off += len;
    }
  }
  return `<svg class="rosca" viewBox="0 0 180 180" width="${tamanho}" height="${tamanho}" role="img">${arcos}
    <text x="90" y="88" text-anchor="middle" class="rosca-centro">${esc(centro)}</text>
    <text x="90" y="108" text-anchor="middle" class="rosca-sub">${esc(sub)}</text></svg>`;
}

/** Anel de progresso (estilo Atividade). */
export function anel(pct, { cor = 'var(--verde)', tamanho = 120, espessura = 14, texto = '' } = {}) {
  const r = 50 - espessura / 2, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct || 0));
  return `<svg class="anel" viewBox="0 0 100 100" width="${tamanho}" height="${tamanho}">
    <circle r="${r}" cx="50" cy="50" fill="none" class="trilho" stroke-width="${espessura}"/>
    <circle r="${r}" cx="50" cy="50" fill="none" stroke="${cor}" stroke-width="${espessura}" stroke-linecap="round"
      stroke-dasharray="${(p * c).toFixed(2)} ${c}" transform="rotate(-90 50 50)"/>
    <text x="50" y="55" text-anchor="middle" class="anel-texto">${esc(texto)}</text></svg>`;
}

/** Linha simples com área. pontos: [{rotulo, valor}] ; linhas extras: [{nome, cor, valores}] */
export function linha(rotulos, series, { altura = 200, alvo = null, formato = fmt.brl } = {}) {
  const W = 640, H = altura, padL = 48, padB = 22, padT = 10;
  const todos = series.flatMap((s) => s.valores).concat(alvo ? [alvo.valor] : []);
  const max = escalaMax(Math.max(...todos, 0));
  const ch = H - padB - padT, cw = W - padL - 8;
  const x = (i) => padL + (rotulos.length === 1 ? cw / 2 : (cw * i) / (rotulos.length - 1));
  const y = (v) => padT + ch - (v / max) * ch;
  let svg = '';
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k;
    svg += `<line x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${padL - 6}" y="${y(v) + 4}" class="eixo" text-anchor="end">${compacto(v)}</text>`;
  }
  if (alvo) svg += `<line x1="${padL}" x2="${W}" y1="${y(alvo.valor)}" y2="${y(alvo.valor)}" class="linha-alvo"/><text x="${W - 4}" y="${y(alvo.valor) - 5}" class="eixo alvo" text-anchor="end">${esc(alvo.nome)}</text>`;
  series.forEach((s, j) => {
    const pts = s.valores.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    if (j === 0) svg += `<path d="M${pts[0]} L${pts.join(' L')} L${x(s.valores.length - 1)},${y(0)} L${x(0)},${y(0)} Z" fill="${s.cor}" opacity="0.12"/>`;
    svg += `<polyline points="${pts.join(' ')}" fill="none" stroke="${s.cor}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  });
  const passo = Math.ceil(rotulos.length / 10);
  rotulos.forEach((r, i) => { if (i % passo === 0 || i === rotulos.length - 1) svg += `<text x="${x(i)}" y="${H - 6}" class="eixo" text-anchor="middle">${esc(r)}</text>`; });
  return `<figure class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img">${svg}</svg>${legenda(series)}</figure>`;
}

/** Barra horizontal de progresso. */
export function barra(pct, tom = '') {
  const p = Math.max(0, Math.min(1, pct || 0));
  return `<div class="barra ${tom}"><i style="width:${(p * 100).toFixed(1)}%"></i></div>`;
}
