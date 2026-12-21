// Formatação, datas e pequenos utilitários.

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export const SETORES = ['Bancos', 'Energia', 'Saneamento', 'Seguros', 'Telecomunicações', 'Outros setores'];
export const SETORES_BESST = SETORES.slice(0, 5);
export const COR_SETOR = {
  Bancos: '#0a84ff', Energia: '#ff9f0a', Saneamento: '#30b0c7',
  Seguros: '#5e5ce6', 'Telecomunicações': '#34c759', 'Outros setores': '#8e8e93'
};

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brl0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const n2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmt = {
  brl: (v) => (v === null || v === undefined || Number.isNaN(v) ? '–' : brl.format(v)),
  brl0: (v) => (v === null || v === undefined || Number.isNaN(v) ? '–' : brl0.format(v)),
  num: (v) => (v === null || v === undefined || Number.isNaN(v) ? '–' : n0.format(v)),
  dec: (v) => (v === null || v === undefined || Number.isNaN(v) ? '–' : n2.format(v)),
  pct: (v, casas = 1) => (v === null || v === undefined || !Number.isFinite(v) ? '–'
    : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%'),
  data: (iso) => {
    if (!iso) return '';
    const [a, m, d] = String(iso).split('-');
    return d && m ? `${d}/${m}${a ? '/' + a : ''}` : String(iso);
  },
  dataCurta: (iso) => {
    if (!iso) return '';
    const [, m, d] = String(iso).split('-');
    return d && m ? `${d}/${m}` : String(iso);
  }
};

/** Converte texto digitado em número (aceita "1.234,56" e "1234.56"). */
export function parseNum(txt) {
  if (typeof txt === 'number') return txt;
  if (txt === null || txt === undefined) return 0;
  let s = String(txt).trim().replace(/[R$\s%]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const v = Number(s);
  return Number.isFinite(v) ? v : 0;
}

export function hojeISO() {
  const d = new Date();
  return isoDe(d);
}
export function isoDe(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function dataDe(iso) {
  const [a, m, d] = String(iso).split('-').map(Number);
  return new Date(a, (m || 1) - 1, d || 1);
}
export function diasEntre(isoA, isoB) {
  return Math.round((dataDe(isoB) - dataDe(isoA)) / 86400000);
}

export function soma(lista, f = (x) => x) {
  return lista.reduce((t, x) => t + (Number(f(x)) || 0), 0);
}
export function agrupar(lista, chave) {
  const m = new Map();
  for (const x of lista) {
    const k = typeof chave === 'function' ? chave(x) : x[chave];
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Template literal que escapa valores interpolados (exceto os marcados com raw()). */
export function html(partes, ...valores) {
  let s = '';
  partes.forEach((p, i) => {
    s += p;
    if (i < valores.length) {
      const v = valores[i];
      if (v === null || v === undefined || v === false) return;
      if (Array.isArray(v)) s += v.map((x) => (x && x.__raw !== undefined ? x.__raw : esc(x))).join('');
      else s += v && v.__raw !== undefined ? v.__raw : esc(v);
    }
  });
  return { __raw: s, toString() { return s; } };
}
export const raw = (s) => ({ __raw: String(s ?? ''), toString() { return this.__raw; } });
