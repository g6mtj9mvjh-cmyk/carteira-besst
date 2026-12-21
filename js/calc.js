// Cálculos do orçamento mensal e do dashboard (as mesmas regras da planilha).
import { soma } from './util.js';

/** Valor de cada parcela cobrada no mês m (1–12), com o número da parcela. */
export function parcelasDoMes(parcelas, m) {
  const out = [];
  for (const p of parcelas) {
    if (!p.total || !p.mesInicio || m < p.mesInicio) continue;
    const n = (p.parcelaNoMes || 1) + (m - p.mesInicio);
    if (n >= 1 && n <= p.total) out.push({ ...p, numero: n });
  }
  return out;
}

/** Parcelas que ainda serão cobradas depois de dezembro. */
export function parcelasAposAno(parcelas) {
  return soma(parcelas, (p) => {
    const nDez = (p.parcelaNoMes || 1) + (12 - p.mesInicio);
    return Math.max(0, p.total - nDez) * p.valor;
  });
}

export function resumoMes(dados, m) {
  const mes = dados.meses[m - 1];
  const aj = dados.ajustes;
  const receita = soma(mes.receitas, (r) => r.valor);
  const fixos = soma(mes.fixos, (f) => f.valor);
  const compras = soma(mes.cartao, (c) => c.valor);
  const parcelas = parcelasDoMes(dados.parcelas, m);
  const totalParcelas = soma(parcelas, (p) => p.valor);
  const cartao = compras + totalParcelas;
  const despesa = fixos + cartao;
  const inv = mes.invest;
  const aporte = inv.btg.aporte + inv.xp.aporte;
  const resgate = inv.btg.resgate + inv.xp.resgate;
  const investido = aporte - resgate;
  const realizado = receita > 0;
  const saldoLivre = realizado ? receita - despesa - investido : 0;
  const limite = receita * aj.limiteGastos;
  const metaInvest = receita * aj.metaInvest;

  let situacao = 'Aguardando a receita do mês';
  let tom = 'neutro';
  if (realizado) {
    if (despesa > limite) { situacao = 'Gastos acima do limite'; tom = 'ruim'; }
    else if (investido < metaInvest) { situacao = 'Investimento abaixo da meta'; tom = 'alerta'; }
    else { situacao = 'Dentro da regra'; tom = 'bom'; }
  }

  // Por categoria: fixos + parcelas + compras do cartão.
  const porCat = new Map();
  const add = (cat, v) => porCat.set(cat || '', (porCat.get(cat || '') || 0) + v);
  mes.fixos.forEach((f) => add(f.categoria, f.valor));
  parcelas.forEach((p) => add(p.categoria, p.valor));
  mes.cartao.forEach((c) => add(c.categoria, c.valor));
  const categorias = aj.categorias.map((c) => {
    const real = porCat.get(c.nome) || 0;
    return { nome: c.nome, orcamento: c.orcamento, realizado: real, ...statusOrcamento(real, c.orcamento, aj.alertaOrcamento) };
  });
  const semCategoria = Math.round((despesa - soma(categorias, (c) => c.realizado)) * 100) / 100;

  // Essencialidade do cartão (compras + parcelas).
  const ess = { Essencial: 0, 'Supérfluo': 0, Imprevisto: 0 };
  mes.cartao.forEach((c) => { if (c.essencialidade in ess) ess[c.essencialidade] += c.valor; });
  parcelas.forEach((p) => { if (p.essencialidade in ess) ess[p.essencialidade] += p.valor; });
  const semClass = Math.round((cartao - ess.Essencial - ess['Supérfluo'] - ess.Imprevisto) * 100) / 100;

  return {
    m, receita, fixos, compras, parcelas, totalParcelas, cartao, despesa,
    aporteBtg: inv.btg.aporte - inv.btg.resgate, aporteXp: inv.xp.aporte - inv.xp.resgate,
    aporte, resgate, investido, realizado, saldoLivre, limite, metaInvest, situacao, tom,
    categorias, semCategoria, essencialidade: { ...ess, 'Sem classificação': semClass },
    pctGasto: receita ? despesa / receita : 0,
    pctInvestido: receita ? investido / receita : 0
  };
}

export function statusOrcamento(real, orc, alerta) {
  if (!orc) return { uso: null, status: real ? 'Sem orçamento' : '', tom: real ? 'alerta' : 'neutro' };
  const uso = real / orc;
  if (real > orc) return { uso, status: 'Estourou', tom: 'ruim' };
  if (real >= orc * alerta) return { uso, status: 'Atenção', tom: 'alerta' };
  return { uso, status: 'OK', tom: 'bom' };
}

/** Saldo, rendimento e rentabilidade de BTG e XP mês a mês (aba INVESTIMENTOS). */
export function evolucaoInvestimentos(dados) {
  const out = [];
  let ant = { btg: dados.saldoInicial.btg ?? 0, xp: dados.saldoInicial.xp ?? 0 };
  let ultimo = 0;
  dados.meses.forEach((mes, i) => {
    const inv = mes.invest;
    if (inv.btg.aporte || inv.btg.resgate || inv.xp.aporte || inv.xp.resgate || inv.btg.saldo !== null || inv.xp.saldo !== null) ultimo = i + 1;
  });
  dados.meses.forEach((mes, i) => {
    const linha = { m: i + 1, ativo: i + 1 <= ultimo };
    for (const k of ['btg', 'xp']) {
      const x = mes.invest[k];
      const calculado = ant[k] + x.aporte - x.resgate;
      const saldo = x.saldo !== null ? x.saldo : calculado;
      const rendimento = x.saldo !== null ? x.saldo - calculado : null;
      const base = ant[k] + x.aporte;
      linha[k] = {
        aporte: x.aporte, resgate: x.resgate, saldo, rendimento,
        rentabilidade: rendimento !== null && base ? rendimento / base : null, informado: x.saldo !== null
      };
      ant[k] = saldo;
    }
    linha.patrimonio = linha.btg.saldo + linha.xp.saldo;
    out.push(linha);
  });
  return { meses: out, ultimo };
}

export function dashboard(dados) {
  const aj = dados.ajustes;
  const meses = dados.meses.map((_, i) => resumoMes(dados, i + 1));
  const real = meses.filter((m) => m.realizado);
  const prev = meses.filter((m) => !m.realizado);
  const nReal = real.length;
  const receita = soma(real, (m) => m.receita);
  const despesa = soma(real, (m) => m.despesa);
  const investido = soma(real, (m) => m.investido);
  const inv = evolucaoInvestimentos(dados);
  const atual = inv.ultimo ? inv.meses[inv.ultimo - 1] : { btg: { saldo: dados.saldoInicial.btg ?? 0 }, xp: { saldo: dados.saldoInicial.xp ?? 0 } };
  const patrimonio = atual.btg.saldo + atual.xp.saldo;
  const despesaMedia = nReal ? despesa / nReal : 0;
  const reservaMeta = despesaMedia * aj.reservaMeses;
  const reservaAtual = atual.xp.saldo;
  const despesasReais = real.map((m) => m.despesa);
  const maior = nReal ? Math.max(...despesasReais) : 0;
  const menor = nReal ? Math.min(...despesasReais) : 0;
  const rendimento = soma(inv.meses, (l) => (l.btg.rendimento || 0) + (l.xp.rendimento || 0));

  const categorias = aj.categorias.map((c) => {
    const porMes = meses.map((m) => m.categorias.find((x) => x.nome === c.nome)?.realizado || 0);
    const totalReal = soma(real, (m) => m.categorias.find((x) => x.nome === c.nome)?.realizado || 0);
    const orcPeriodo = c.orcamento * nReal;
    return {
      nome: c.nome, orcamento: c.orcamento, porMes, totalReal, orcPeriodo, anoComPrevisao: soma(porMes),
      ...statusOrcamento(totalReal, orcPeriodo, aj.alertaOrcamento)
    };
  });

  return {
    meses, nReal, nPrev: prev.length,
    receita, despesa, investido, saldoLivre: soma(real, (m) => m.saldoLivre),
    pctGasto: receita ? despesa / receita : 0,
    taxaInvest: receita ? investido / receita : 0,
    investidoBtg: soma(real, (m) => m.aporteBtg), investidoXp: soma(real, (m) => m.aporteXp),
    patrimonio, saldoBtg: atual.btg.saldo, saldoXp: atual.xp.saldo,
    reservaMeta, reservaAtual, reservaFalta: Math.max(0, reservaMeta - reservaAtual),
    reservaPct: reservaMeta ? reservaAtual / reservaMeta : 0,
    previsto: soma(prev, (m) => m.despesa),
    receitaMedia: nReal ? receita / nReal : 0, despesaMedia,
    aporteMedio: nReal ? investido / nReal : 0,
    maiorDespesa: maior, mesMaior: nReal ? real[despesasReais.indexOf(maior)].m : null,
    menorDespesa: menor, rendimento,
    parcelasAno: soma(meses, (m) => m.totalParcelas),
    parcelasDepois: parcelasAposAno(dados.parcelas),
    mesesAcimaLimite: real.filter((m) => m.despesa > m.limite).length,
    categorias,
    tipos: {
      'Custo fixo': meses.map((m) => m.fixos),
      'Cartão: compras': meses.map((m) => m.compras),
      'Cartão: parcelas': meses.map((m) => m.totalParcelas)
    },
    investimentos: inv
  };
}
