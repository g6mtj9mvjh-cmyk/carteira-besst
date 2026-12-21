// Estado do app, cache local e sincronização com a planilha (Apps Script).

const CHAVE_CONFIG = 'besst.config';
const CHAVE_CACHE = 'besst.cache';
const CHAVE_FILA = 'besst.fila';

const listeners = new Set();
export const estado = {
  dados: null,
  sync: 'ocioso', // ocioso | carregando | salvando | offline | erro
  erro: '',
  demo: new URLSearchParams(location.search).has('demo')
};

export function assinar(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function avisar() { listeners.forEach((fn) => fn(estado)); }
export const redesenhar = () => avisar();

export function config() {
  try { return JSON.parse(localStorage.getItem(CHAVE_CONFIG)) || null; } catch { return null; }
}
export function salvarConfig(c) {
  localStorage.setItem(CHAVE_CONFIG, JSON.stringify(c));
}
export function esquecerConfig() {
  [CHAVE_CONFIG, CHAVE_CACHE, CHAVE_FILA].forEach((k) => localStorage.removeItem(k));
}

/* ---------- Conversão entre linhas da planilha e objetos ---------- */

const n = (v) => (typeof v === 'number' ? v : v === '' || v == null ? 0 : Number(String(v).replace(',', '.')) || 0);
const nn = (v) => (v === '' || v == null ? null : n(v));
const s = (v) => (v == null ? '' : String(v).trim());
const b = (v) => v === true || v === 'TRUE' || v === 'Sim' || v === 'sim';

const TABELAS = {
  ATIVOS: {
    campo: 'ativos',
    de: (l) => ({ ticker: s(l[0]).toUpperCase(), nome: s(l[1]), setor: s(l[2]) || 'Outros setores', cotacao: nn(l[3]), variacao: nn(l[4]), min52: nn(l[5]), max52: nn(l[6]), lpa: nn(l[7]), vpa: nn(l[8]), acompanhar: b(l[9]), notas: s(l[10]) }),
    para: (a) => [a.ticker, a.nome, a.setor, a.cotacao ?? '', a.variacao ?? '', a.min52 ?? '', a.max52 ?? '', a.lpa ?? '', a.vpa ?? '', !!a.acompanhar, a.notas || '']
  },
  OPERACOES: {
    campo: 'operacoes',
    de: (l) => ({ data: s(l[0]), ticker: s(l[1]).toUpperCase(), tipo: s(l[2]) || 'Compra', quantidade: n(l[3]), preco: n(l[4]), custos: n(l[5]), nota: s(l[6]) }),
    para: (o) => [o.data, o.ticker, o.tipo, o.quantidade, o.preco, o.custos || '', o.nota || '']
  },
  PROVENTOS: {
    campo: 'proventos',
    de: (l) => ({ ticker: s(l[0]).toUpperCase(), tipo: s(l[1]) || 'Dividendo', dataCom: s(l[2]), pagamento: s(l[3]), valorPorAcao: n(l[4]), quantidade: n(l[5]), valorLiquido: n(l[6]), status: s(l[7]) }),
    para: (p) => [p.ticker, p.tipo, p.dataCom, p.pagamento, p.valorPorAcao || '', p.quantidade || '', p.valorLiquido || '', p.status || '']
  },
  DIVIDENDOS_HIST: {
    campo: 'divHist',
    de: (l) => ({ ticker: s(l[0]).toUpperCase(), ano: n(l[1]), dpa: n(l[2]), meses: s(l[3]), fonte: s(l[4]) }),
    para: (d) => [d.ticker, d.ano, d.dpa, d.meses || '', d.fonte || '']
  },
  RENDA_FIXA: {
    campo: 'rendaFixa',
    de: (l) => ({ titulo: s(l[0]), emissor: s(l[1]), tipo: s(l[2]), indexador: s(l[3]) || 'CDI', taxa: n(l[4]), dataAplicacao: s(l[5]), vencimento: s(l[6]), valor: n(l[7]), isento: b(l[8]), resgatadoEm: s(l[9]), valorResgatado: n(l[10]) }),
    para: (t) => [t.titulo, t.emissor, t.tipo, t.indexador, t.taxa, t.dataAplicacao, t.vencimento || '', t.valor, !!t.isento, t.resgatadoEm || '', t.valorResgatado || '']
  }
};

function metasDe(linhas) {
  const m = {};
  linhas.forEach((l) => { if (l[0]) m[l[0]] = l[1]; });
  const pesos = {};
  Object.keys(m).filter((k) => k.startsWith('peso_')).forEach((k) => { pesos[k.slice(5)] = n(m[k]); });
  return {
    salarioAlvo: n(m.salarioAlvo) || 20000,
    dyTeto: n(m.dyTeto) || 0.06,
    anosMedia: n(m.anosMedia) || 5,
    pesos
  };
}
function metasPara(metas) {
  const linhas = [
    ['salarioAlvo', metas.salarioAlvo, 'Renda passiva mensal desejada (R$)'],
    ['dyTeto', metas.dyTeto, 'DY mínimo do preço-teto (Barsi/Bazin)'],
    ['anosMedia', metas.anosMedia, 'Anos de dividendos na média do preço-teto']
  ];
  Object.entries(metas.pesos).forEach(([k, v]) => linhas.push(['peso_' + k, v, 'Peso-alvo do setor']));
  return linhas;
}

export function normalizar(bruto) {
  const d = {
    ano: bruto.ano || new Date().getFullYear(),
    ajustes: bruto.ajustes,
    meses: bruto.meses,
    parcelas: bruto.parcelas || [],
    saldoInicial: bruto.saldoInicial || { btg: null, xp: null },
    indices: bruto.indices || { CDI: [], IPCA: [], SELIC: [] },
    metas: metasDe(bruto.METAS || []),
    atualizadoEm: bruto.atualizadoEm
  };
  for (const [aba, t] of Object.entries(TABELAS)) d[t.campo] = (bruto[aba] || []).map(t.de).filter((x) => Object.values(x).some((v) => v !== '' && v !== 0 && v !== null && v !== false));
  return d;
}

/* ---------- Operações de gravação (coalescidas por seção) ---------- */

export const ops = {
  mes: (mes, secao) => ({ chave: `mes:${mes}:${secao}`, gerar: (d) => ({ op: 'mes', mes, secao, dados: secao === 'invest' ? d.meses[mes - 1].invest : d.meses[mes - 1][secao] }) }),
  parcelas: () => ({ chave: 'parcelas', gerar: (d) => ({ op: 'parcelas', dados: d.parcelas }) }),
  ajustes: () => ({ chave: 'ajustes', gerar: (d) => ({ op: 'ajustes', dados: d.ajustes }) }),
  saldoInicial: () => ({ chave: 'saldoInicial', gerar: (d) => ({ op: 'saldoInicial', dados: d.saldoInicial }) }),
  metas: () => ({ chave: 'METAS', gerar: (d) => ({ op: 'tabela', aba: 'METAS', dados: metasPara(d.metas) }) }),
  tabela: (aba) => ({ chave: aba, gerar: (d) => ({ op: 'tabela', aba, dados: d[TABELAS[aba].campo].map(TABELAS[aba].para) }) })
};

let fila = (() => { try { return JSON.parse(localStorage.getItem(CHAVE_FILA)) || []; } catch { return []; } })();

/** Altera os dados localmente e agenda a gravação na planilha. */
export function alterar(op, mutar) {
  mutar(estado.dados);
  guardarCache();
  const item = op.gerar(estado.dados);
  fila = fila.filter((x) => x.chave !== op.chave);
  fila.push({ chave: op.chave, op: item });
  localStorage.setItem(CHAVE_FILA, JSON.stringify(fila));
  avisar();
  enviar();
}

function guardarCache() {
  if (estado.demo) return;
  try { localStorage.setItem(CHAVE_CACHE, JSON.stringify(estado.dados)); } catch { /* sem espaço */ }
}

let enviando = null;
async function enviar() {
  if (estado.demo) { fila = []; return; }
  if (enviando || !fila.length) return enviando;
  const cfg = config();
  if (!cfg) return;
  const lote = fila.slice();
  estado.sync = 'salvando'; avisar();
  enviando = (async () => {
    try {
      const r = await fetch(cfg.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ key: cfg.key, ops: lote.map((x) => x.op) })
      });
      const j = await r.json();
      if (j.erro) throw new Error(j.erro);
      fila = fila.filter((x) => !lote.includes(x));
      localStorage.setItem(CHAVE_FILA, JSON.stringify(fila));
      estado.sync = 'ocioso'; estado.erro = '';
    } catch (e) {
      estado.sync = navigator.onLine ? 'erro' : 'offline';
      estado.erro = String(e.message || e);
    } finally {
      enviando = null;
      avisar();
    }
    if (fila.length && estado.sync === 'ocioso') enviar();
  })();
  return enviando;
}

export function pendentes() { return fila.length; }

/** Carrega do cache na hora e depois busca a versão da planilha. */
export async function carregar({ forcar = false } = {}) {
  if (estado.demo) {
    const r = await fetch('dev/demo.json');
    estado.dados = normalizar(await r.json());
    estado.sync = 'ocioso';
    avisar();
    return;
  }
  if (!estado.dados && !forcar) {
    try {
      const c = JSON.parse(localStorage.getItem(CHAVE_CACHE));
      if (c) { estado.dados = c; avisar(); }
    } catch { /* cache inválido */ }
  }
  const cfg = config();
  if (!cfg) return;
  if (fila.length) await enviar();
  estado.sync = 'carregando'; avisar();
  try {
    const r = await fetch(`${cfg.url}?key=${encodeURIComponent(cfg.key)}`);
    const j = await r.json();
    if (j.erro) throw new Error(j.erro);
    estado.dados = normalizar(j);
    // Reaplica alterações locais que ainda não chegaram à planilha não é necessário:
    // a fila foi enviada antes da leitura.
    guardarCache();
    estado.sync = fila.length ? 'offline' : 'ocioso';
    estado.erro = '';
  } catch (e) {
    estado.sync = navigator.onLine ? 'erro' : 'offline';
    estado.erro = String(e.message || e);
  }
  avisar();
}

export async function testarConexao(url, key) {
  const r = await fetch(`${url}?acao=ping&key=${encodeURIComponent(key)}`);
  const j = await r.json();
  if (j.erro) throw new Error(j.erro);
  return true;
}

window.addEventListener('online', () => { enviar(); });
setInterval(() => { if (fila.length) enviar(); }, 30000);
