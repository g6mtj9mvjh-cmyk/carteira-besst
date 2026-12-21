// Carteira BESST, proventos, ferramentas Barsi e renda fixa.
import { soma, hojeISO, dataDe, diasEntre, isoDe, SETORES, SETORES_BESST } from './util.js';

/* ---------------- Posições ---------------- */

export function posicoes(dados, ateData = null) {
  const ops = [...dados.operacoes]
    .filter((o) => !ateData || o.data <= ateData)
    .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  const pos = new Map();
  for (const o of ops) {
    const t = o.ticker;
    if (!pos.has(t)) pos.set(t, { ticker: t, quantidade: 0, custo: 0, lucroRealizado: 0 });
    const p = pos.get(t);
    if (/venda/i.test(o.tipo)) {
      const pm = p.quantidade ? p.custo / p.quantidade : 0;
      p.lucroRealizado += o.quantidade * o.preco - (o.custos || 0) - o.quantidade * pm;
      p.custo -= o.quantidade * pm;
      p.quantidade -= o.quantidade;
    } else {
      p.custo += o.quantidade * o.preco + (o.custos || 0);
      p.quantidade += o.quantidade;
    }
  }
  return pos;
}

export function quantidadeEm(dados, ticker, data) {
  return posicoes(dados, data).get(ticker)?.quantidade || 0;
}

/* ---------------- Proventos ---------------- */

export function proventosNormalizados(dados) {
  const hoje = hojeISO();
  return dados.proventos.map((p) => {
    const quantidade = p.quantidade || (p.dataCom ? quantidadeEm(dados, p.ticker, p.dataCom) : 0);
    const valor = p.valorLiquido || p.valorPorAcao * quantidade;
    const status = p.status || (p.pagamento && p.pagamento <= hoje ? 'Recebido' : 'A receber');
    return { ...p, quantidade, valor, status };
  });
}

/* ---------------- Histórico de dividendos e preço-teto ---------------- */

export function historico(dados, ticker) {
  return dados.divHist.filter((d) => d.ticker === ticker).sort((a, b) => a.ano - b.ano);
}

export function indicadoresAtivo(dados, ativo) {
  const metas = dados.metas;
  const anoAtual = new Date().getFullYear();
  const hist = historico(dados, ativo.ticker).filter((d) => d.ano < anoAtual);
  const ultimos = hist.slice(-metas.anosMedia);
  const dpaMedio = ultimos.length ? soma(ultimos, (d) => d.dpa) / ultimos.length : null;
  const cot = ativo.cotacao || null;
  const precoTeto = dpaMedio !== null ? dpaMedio / metas.dyTeto : null;
  let anosSeguidos = 0;
  for (let i = hist.length - 1; i >= 0; i--) { if (hist[i].dpa > 0) anosSeguidos++; else break; }
  const meses = new Set();
  hist.slice(-3).forEach((d) => String(d.meses || '').split(/[,;\s]+/).map(Number).filter((m) => m >= 1 && m <= 12).forEach((m) => meses.add(m)));
  const graham = ativo.lpa > 0 && ativo.vpa > 0 ? Math.sqrt(22.5 * ativo.lpa * ativo.vpa) : null;
  return {
    dpaMedio, anosNaMedia: ultimos.length, precoTeto, anosSeguidos,
    dyMedio: dpaMedio !== null && cot ? dpaMedio / cot : null,
    margemTeto: precoTeto && cot ? precoTeto / cot - 1 : null,
    abaixoDoTeto: precoTeto && cot ? cot <= precoTeto : null,
    graham, margemGraham: graham && cot ? graham / cot - 1 : null,
    pl: ativo.lpa > 0 && cot ? cot / ativo.lpa : null,
    pvp: ativo.vpa > 0 && cot ? cot / ativo.vpa : null,
    roe: ativo.lpa && ativo.vpa ? ativo.lpa / ativo.vpa : null,
    mesesPagamento: [...meses].sort((a, b) => a - b),
    ultimoAno: hist.length ? hist[hist.length - 1] : null
  };
}

/* ---------------- Carteira consolidada ---------------- */

export function carteira(dados) {
  const pos = posicoes(dados);
  const provs = proventosNormalizados(dados);
  const ativos = new Map(dados.ativos.map((a) => [a.ticker, a]));
  const linhas = [];
  for (const p of pos.values()) {
    if (p.quantidade <= 0 && !p.lucroRealizado) continue;
    const a = ativos.get(p.ticker) || { ticker: p.ticker, setor: 'Outros setores', nome: '' };
    const pm = p.quantidade ? p.custo / p.quantidade : 0;
    const cot = a.cotacao || pm;
    const valor = p.quantidade * cot;
    const recebidos = soma(provs.filter((x) => x.ticker === p.ticker && x.status === 'Recebido'), (x) => x.valor);
    const ind = indicadoresAtivo(dados, a);
    linhas.push({
      ...p, ativo: a, setor: SETORES.includes(a.setor) ? a.setor : 'Outros setores',
      precoMedio: pm, cotacao: a.cotacao || null, valor, recebidos,
      variacao: p.custo ? valor / p.custo - 1 : 0,
      resultadoComProventos: p.custo ? (valor + recebidos - p.custo) / p.custo : 0,
      rendaAnualProjetada: ind.dpaMedio !== null ? ind.dpaMedio * p.quantidade : null,
      ind
    });
  }
  const ativasLinhas = linhas.filter((l) => l.quantidade > 0);
  const total = soma(ativasLinhas, (l) => l.valor);
  const custo = soma(ativasLinhas, (l) => l.custo);
  ativasLinhas.forEach((l) => { l.peso = total ? l.valor / total : 0; });

  const setores = SETORES.map((s) => {
    const ls = ativasLinhas.filter((l) => l.setor === s);
    const valor = soma(ls, (l) => l.valor);
    const alvo = dados.metas.pesos[s] || 0;
    return { setor: s, valor, peso: total ? valor / total : 0, alvo, linhas: ls, besst: SETORES_BESST.includes(s) };
  });

  // Renda passiva
  const hoje = hojeISO();
  const umAno = isoDe(new Date(Date.now() - 365 * 86400000));
  const recebidos12m = soma(provs.filter((x) => x.status === 'Recebido' && (x.pagamento || x.dataCom) >= umAno && (x.pagamento || x.dataCom) <= hoje), (x) => x.valor);
  const projetada = soma(ativasLinhas, (l) => l.rendaAnualProjetada || 0);
  const semHistorico = ativasLinhas.filter((l) => l.rendaAnualProjetada === null).map((l) => l.ticker);
  const alvo = dados.metas.salarioAlvo;
  const rendaMensal = Math.max(projetada, recebidos12m) / 12;

  return {
    linhas: ativasLinhas.sort((a, b) => b.valor - a.valor),
    encerradas: linhas.filter((l) => l.quantidade <= 0),
    total, custo, recebidosTotal: soma(provs.filter((x) => x.status === 'Recebido'), (x) => x.valor),
    resultado: custo ? total / custo - 1 : 0,
    setores, provs,
    renda: {
      recebidos12m, projetadaAnual: projetada, mensal: rendaMensal, alvo,
      progresso: alvo ? rendaMensal / alvo : 0,
      patrimonioNecessario: alvo * 12 / dados.metas.dyTeto,
      dyCarteira: total ? projetada / total : null,
      semHistorico
    },
    aReceber: provs.filter((x) => x.status === 'A receber').sort((a, b) => ((a.pagamento || '9') < (b.pagamento || '9') ? -1 : 1))
  };
}

/** Proventos recebidos por mês nos últimos 12 meses (para o gráfico). */
export function proventosPorMes(provs, meses = 12) {
  const hoje = new Date();
  const out = [];
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    const chave = isoDe(d).slice(0, 7);
    out.push({
      chave, mes: d.getMonth(), ano: d.getFullYear(),
      valor: soma(provs.filter((p) => p.status === 'Recebido' && (p.pagamento || p.dataCom || '').startsWith(chave)), (p) => p.valor)
    });
  }
  return out;
}

/** Divide um aporte entre os setores que estão mais abaixo do peso-alvo. */
export function sugerirAporte(cart, valorAporte, dados) {
  const totalFinal = cart.total + valorAporte;
  const deficits = cart.setores.map((s) => ({ ...s, falta: Math.max(0, s.alvo * totalFinal - s.valor) }));
  const somaFalta = soma(deficits, (d) => d.falta);
  return deficits.filter((d) => d.alvo > 0).map((d) => {
    const valor = somaFalta ? valorAporte * d.falta / somaFalta : valorAporte * d.alvo;
    const candidatos = dados.ativos
      .filter((a) => a.setor === d.setor && (a.acompanhar || cart.linhas.some((l) => l.ticker === a.ticker)))
      .map((a) => ({ ativo: a, ind: indicadoresAtivo(dados, a) }))
      .sort((x, y) => (y.ind.margemTeto ?? -9) - (x.ind.margemTeto ?? -9));
    return { setor: d.setor, valor, atual: d.peso, alvo: d.alvo, candidatos };
  }).filter((s) => s.valor >= 0.5).sort((a, b) => b.valor - a.valor);
}

/** Simulador bola de neve: em quanto tempo a renda passiva chega ao alvo. */
export function bolaDeNeve({ inicial, aporte, dy, valorizacao, alvo, reinvestir = true, maxMeses = 720 }) {
  let pat = inicial;
  let investido = inicial;
  const anos = [];
  let mesAlvo = null;
  const fatorVal = Math.pow(1 + valorizacao, 1 / 12);
  for (let m = 1; m <= maxMeses; m++) {
    pat *= fatorVal;
    const div = pat * dy / 12;
    pat += aporte + (reinvestir ? div : 0);
    investido += aporte;
    const renda = pat * dy / 12;
    if (mesAlvo === null && renda >= alvo) mesAlvo = m;
    if (m % 12 === 0) anos.push({ ano: m / 12, patrimonio: pat, investido, renda });
    if (mesAlvo !== null && m >= mesAlvo && m % 12 === 0) break;
  }
  return { mesAlvo, anos };
}

/* ---------------- Renda fixa ---------------- */

const IOF = [96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3];

export function aliquotaIR(dias) {
  if (dias <= 180) return 0.225;
  if (dias <= 360) return 0.2;
  if (dias <= 720) return 0.175;
  return 0.15;
}

function diasUteisAte(serie, de, ate) {
  // Dias úteis da série do BC no intervalo [de, ate); depois do último dado, conta dias de semana.
  const datas = serie.filter(([d]) => d >= de && d < ate);
  const ultima = serie.length ? serie[serie.length - 1][0] : de;
  let extras = 0;
  if (ate > ultima) {
    const d = dataDe(ultima > de ? ultima : de);
    if (ultima > de) d.setDate(d.getDate() + 1);
    const fim = dataDe(ate);
    while (d < fim) { const w = d.getDay(); if (w !== 0 && w !== 6) extras++; d.setDate(d.getDate() + 1); }
  }
  return { datas, extras };
}

export function rendaFixa(dados, titulo, hoje = hojeISO()) {
  const fim = titulo.resgatadoEm || hoje;
  const ini = titulo.dataAplicacao;
  if (!ini || !titulo.valor) return null;
  const cdi = dados.indices.CDI;
  let fator = 1;
  let aproximado = false;
  const idx = String(titulo.indexador || '').toLowerCase();
  const taxa = titulo.taxa > 2 ? titulo.taxa / 100 : titulo.taxa; // aceita 110 ou 1,10 / 12 ou 0,12
  if (idx.includes('cdi')) {
    const { datas, extras } = diasUteisAte(cdi, ini, fim);
    for (const [, v] of datas) fator *= 1 + (v / 100) * taxa;
    if (extras) {
      const ult = cdi.length ? cdi[cdi.length - 1][1] : 0.05;
      fator *= Math.pow(1 + (ult / 100) * taxa, extras);
      aproximado = true;
    }
  } else if (idx.includes('ipca')) {
    const ipca = dados.indices.IPCA.filter(([d]) => d.slice(0, 7) >= ini.slice(0, 7) && d.slice(0, 7) < fim.slice(0, 7));
    for (const [, v] of ipca) fator *= 1 + v / 100;
    const { datas, extras } = diasUteisAte(cdi, ini, fim);
    fator *= Math.pow(1 + taxa, (datas.length + extras) / 252);
    aproximado = true;
  } else {
    const { datas, extras } = diasUteisAte(cdi, ini, fim);
    fator = Math.pow(1 + taxa, (datas.length + extras) / 252);
    aproximado = extras > 0;
  }
  const bruto = titulo.valorResgatado && titulo.resgatadoEm ? titulo.valorResgatado : titulo.valor * fator;
  const rendimento = bruto - titulo.valor;
  const dias = diasEntre(ini, fim);
  const iof = dias < 30 && rendimento > 0 ? rendimento * (IOF[Math.max(0, dias - 1)] || 0) / 100 : 0;
  const aliq = titulo.isento ? 0 : aliquotaIR(dias);
  const ir = rendimento > 0 ? (rendimento - iof) * aliq : 0;
  const liquido = bruto - iof - ir;
  return {
    bruto, rendimento, dias, iof, aliquota: aliq, ir, liquido,
    rentLiquida: liquido / titulo.valor - 1, aproximado: aproximado || !cdi.length,
    resgatado: !!titulo.resgatadoEm
  };
}

export function selicAtual(dados) {
  const s = dados.indices.SELIC;
  return s.length ? s[s.length - 1][1] / 100 : null;
}
export function ipca12m(dados) {
  const s = dados.indices.IPCA.slice(-12);
  if (s.length < 12) return null;
  return s.reduce((f, [, v]) => f * (1 + v / 100), 1) - 1;
}
