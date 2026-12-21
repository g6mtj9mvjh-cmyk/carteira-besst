/**
 * Carteira BESST — API da planilha.
 *
 * Este script fica dentro da planilha (Extensões > Apps Script) e é publicado
 * como "App da Web". O app lê e grava a planilha por ele.
 *
 * Segurança: toda chamada precisa da chave guardada em
 * Propriedades do projeto > APP_KEY (criada pela função configurar()).
 */

var ABAS_MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
  'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];

// Áreas de entrada de cada aba mensal (linhas e colunas da planilha).
var MES = {
  receitas: { linha: 10, col: 2, linhas: 5, cols: 3 },    // B10:D14  tipo, data, valor
  fixos: { linha: 10, col: 7, linhas: 18, cols: 4 },      // G10:J27  item, categoria, valor, pago
  cartao: { linha: 10, col: 12, linhas: 391, cols: 5 },   // L10:P400 data, item, categoria, valor, essencialidade
  invest: { linha: 28, col: 3, linhas: 2, cols: 3 }       // C28:E29  aporte, resgate, saldo (BTG, XP)
};
var PARCELAS = { linha: 6, col: 2, linhas: 100, cols: 7 }; // B6:H105

// Abas novas da renda variável e da renda fixa. Cabeçalho na linha 1.
var TABELAS = {
  ATIVOS: ['Ticker', 'Nome', 'Setor', 'Cotação', 'Variação dia', 'Mín 52 sem', 'Máx 52 sem', 'LPA', 'VPA', 'Acompanhar', 'Notas'],
  OPERACOES: ['Data', 'Ticker', 'Tipo', 'Quantidade', 'Preço', 'Custos', 'Nota'],
  PROVENTOS: ['Ticker', 'Tipo', 'Data-com', 'Pagamento', 'Valor por ação', 'Quantidade', 'Valor líquido', 'Status'],
  DIVIDENDOS_HIST: ['Ticker', 'Ano', 'Dividendos por ação', 'Meses de pagamento', 'Fonte'],
  RENDA_FIXA: ['Título', 'Emissor', 'Tipo', 'Indexador', 'Taxa', 'Data da aplicação', 'Vencimento', 'Valor aplicado', 'Isento de IR', 'Resgatado em', 'Valor resgatado'],
  METAS: ['Chave', 'Valor', 'Descrição']
};
var COLUNAS_FORMULA = { ATIVOS: [4, 5, 6, 7] }; // colunas calculadas por GOOGLEFINANCE

var METAS_PADRAO = [
  ['salarioAlvo', 20000, 'Renda passiva mensal desejada (R$)'],
  ['dyTeto', 0.06, 'DY mínimo do preço-teto (Barsi/Bazin)'],
  ['anosMedia', 5, 'Anos de dividendos na média do preço-teto'],
  ['peso_Bancos', 0.2, 'Peso-alvo do setor'],
  ['peso_Energia', 0.2, 'Peso-alvo do setor'],
  ['peso_Saneamento', 0.2, 'Peso-alvo do setor'],
  ['peso_Seguros', 0.2, 'Peso-alvo do setor'],
  ['peso_Telecomunicações', 0.2, 'Peso-alvo do setor'],
  ['peso_Outros setores', 0, 'Peso-alvo do setor']
];

/* ------------------------------------------------------------------ */
/* Instalação                                                          */
/* ------------------------------------------------------------------ */

/** Rode uma vez pelo editor: cria as abas novas e a chave do app. */
function configurar() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(TABELAS).forEach(function (nome) { garantirAba_(ss, nome); });
  var metas = ss.getSheetByName('METAS');
  if (metas.getLastRow() < 2) {
    metas.getRange(2, 1, METAS_PADRAO.length, 3).setValues(METAS_PADRAO);
  }
  var ativos = ss.getSheetByName('ATIVOS');
  if (ativos.getLastRow() > 1) formulasAtivos_(ativos, ativos.getLastRow() - 1);
  garantirAba_(ss, '_INDICES', ['Série', 'Data', 'Valor']).hideSheet();
  // Atualiza CDI, IPCA e Selic todo dia de madrugada.
  var temAcionador = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'atualizarIndices';
  });
  if (!temAcionador) ScriptApp.newTrigger('atualizarIndices').timeBased().everyDays(1).atHour(5).create();
  var props = PropertiesService.getScriptProperties();
  var chave = props.getProperty('APP_KEY');
  if (!chave) {
    chave = Utilities.getUuid().replace(/-/g, '');
    props.setProperty('APP_KEY', chave);
  }
  atualizarIndices();
  Logger.log('Chave do app: ' + chave);
  return chave;
}

function garantirAba_(ss, nome, cabecalho) {
  var aba = ss.getSheetByName(nome);
  cabecalho = cabecalho || TABELAS[nome];
  if (!aba) {
    aba = ss.insertSheet(nome);
    aba.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho])
      .setFontWeight('bold').setBackground('#f2f2f7');
    aba.setFrozenRows(1);
  }
  return aba;
}

/* ------------------------------------------------------------------ */
/* Entrada HTTP                                                        */
/* ------------------------------------------------------------------ */

function doGet(e) {
  return responder_(function () {
    checarChave_(e.parameter.key);
    if (e.parameter.acao === 'ping') return { ok: true };
    return carregar_();
  });
}

function doPost(e) {
  return responder_(function () {
    var corpo = JSON.parse(e.postData.contents);
    checarChave_(corpo.key);
    var trava = LockService.getScriptLock();
    trava.waitLock(20000);
    try {
      (corpo.ops || []).forEach(aplicar_);
      SpreadsheetApp.flush();
    } finally {
      trava.releaseLock();
    }
    return corpo.recarregar ? carregar_() : { ok: true };
  });
}

function responder_(fn) {
  var saida;
  try {
    saida = fn();
  } catch (err) {
    saida = { erro: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(saida))
    .setMimeType(ContentService.MimeType.JSON);
}

function checarChave_(chave) {
  var certa = PropertiesService.getScriptProperties().getProperty('APP_KEY');
  if (!certa || chave !== certa) throw new Error('Chave inválida');
}

/* ------------------------------------------------------------------ */
/* Leitura                                                             */
/* ------------------------------------------------------------------ */

function carregar_() {
  var ss = SpreadsheetApp.getActive();
  var tz = ss.getSpreadsheetTimeZone();
  var ajustes = ss.getSheetByName('AJUSTES');
  var regras = ajustes.getRange('C5:C9').getValues();
  var cats = ajustes.getRange('B13:C25').getValues()
    .filter(function (l) { return l[0] !== '' && l[0] !== 'Total'; })
    .map(function (l) { return { nome: l[0], orcamento: num_(l[1]) }; });

  var meses = ABAS_MESES.map(function (nome) {
    var aba = ss.getSheetByName(nome);
    var r = ler_(aba, MES.receitas), f = ler_(aba, MES.fixos);
    var c = ler_(aba, MES.cartao), inv = ler_(aba, MES.invest);
    return {
      receitas: r.filter(naoVazia_).map(function (l) {
        return { tipo: l[0], data: data_(l[1], tz), valor: num_(l[2]) };
      }),
      fixos: f.filter(function (l) { return l[0] !== '' || l[2] !== ''; }).map(function (l) {
        return { item: l[0], categoria: l[1], valor: num_(l[2]), pago: l[3] === true };
      }),
      cartao: c.filter(function (l) { return l[1] !== '' || l[3] !== ''; }).map(function (l) {
        return { data: data_(l[0], tz), item: l[1], categoria: l[2], valor: num_(l[3]), essencialidade: l[4] };
      }),
      invest: {
        btg: { aporte: num_(inv[0][0]), resgate: num_(inv[0][1]), saldo: vazio_(inv[0][2]) },
        xp: { aporte: num_(inv[1][0]), resgate: num_(inv[1][1]), saldo: vazio_(inv[1][2]) }
      }
    };
  });

  var parcelas = ler_(ss.getSheetByName('PARCELAS'), PARCELAS).filter(naoVazia_).map(function (l) {
    return {
      item: l[0], categoria: l[1], valor: num_(l[2]), essencialidade: l[3],
      mesInicio: Math.max(1, ABAS_MESES.indexOf(String(l[4]).toUpperCase()) + 1),
      parcelaNoMes: num_(l[5]), total: num_(l[6])
    };
  });

  var inv = ss.getSheetByName('INVESTIMENTOS');
  var dados = {
    ano: num_(regras[0][0]),
    ajustes: {
      limiteGastos: num_(regras[1][0]), metaInvest: num_(regras[2][0]),
      alertaOrcamento: num_(regras[3][0]), reservaMeses: num_(regras[4][0]),
      categorias: cats
    },
    meses: meses,
    parcelas: parcelas,
    saldoInicial: { btg: vazio_(inv.getRange('E8').getValue()), xp: vazio_(inv.getRange('J8').getValue()) },
    atualizadoEm: new Date().toISOString()
  };

  Object.keys(TABELAS).forEach(function (nome) {
    var aba = ss.getSheetByName(nome);
    dados[nome] = aba ? lerTabela_(aba, TABELAS[nome].length, tz) : [];
  });
  dados.indices = lerIndices_(ss, tz);
  return dados;
}

function lerTabela_(aba, largura, tz) {
  var n = aba.getLastRow() - 1;
  if (n < 1) return [];
  return aba.getRange(2, 1, n, largura).getValues().filter(naoVazia_).map(function (l) {
    return l.map(function (v) { return v instanceof Date ? data_(v, tz) : v; });
  });
}

function ler_(aba, a) {
  return aba.getRange(a.linha, a.col, a.linhas, a.cols).getValues();
}

function naoVazia_(l) {
  return l.some(function (v) { return v !== '' && v !== false && v !== null; });
}
function num_(v) { return typeof v === 'number' ? v : (v === '' || v === null ? 0 : Number(v) || 0); }
function vazio_(v) { return v === '' || v === null ? null : num_(v); }
function data_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  return v === '' ? '' : String(v);
}

/* ------------------------------------------------------------------ */
/* Gravação                                                            */
/* ------------------------------------------------------------------ */

function aplicar_(op) {
  var ss = SpreadsheetApp.getActive();
  switch (op.op) {
    case 'mes': return gravarMes_(ss, op);
    case 'parcelas': return gravarParcelas_(ss, op.dados);
    case 'ajustes': return gravarAjustes_(ss, op.dados);
    case 'saldoInicial':
      var inv = ss.getSheetByName('INVESTIMENTOS');
      inv.getRange('E8').setValue(op.dados.btg === null ? '' : op.dados.btg);
      inv.getRange('J8').setValue(op.dados.xp === null ? '' : op.dados.xp);
      return;
    case 'tabela': return gravarTabela_(ss, op.aba, op.dados);
    default: throw new Error('Operação desconhecida: ' + op.op);
  }
}

function gravarMes_(ss, op) {
  var aba = ss.getSheetByName(ABAS_MESES[op.mes - 1]);
  var a = MES[op.secao];
  if (!a) throw new Error('Seção desconhecida: ' + op.secao);
  var d = op.dados;
  var linhas;
  if (op.secao === 'invest') {
    linhas = [d.btg, d.xp].map(function (x) {
      return [x.aporte || '', x.resgate || '', x.saldo === null || x.saldo === undefined ? '' : x.saldo];
    });
  } else {
    if (d.length > a.linhas) throw new Error('Limite de ' + a.linhas + ' linhas em ' + op.secao);
    linhas = d.map(function (x) {
      if (op.secao === 'receitas') return [x.tipo, dataPlanilha_(x.data), x.valor];
      if (op.secao === 'fixos') return [x.item, x.categoria, x.valor, x.pago === true];
      return [dataPlanilha_(x.data), x.item, x.categoria, x.valor, x.essencialidade];
    });
    while (linhas.length < a.linhas) {
      linhas.push(op.secao === 'fixos' ? ['', '', '', false] : vazios_(a.cols));
    }
  }
  aba.getRange(a.linha, a.col, a.linhas, a.cols).setValues(linhas);
}

function gravarParcelas_(ss, d) {
  if (d.length > PARCELAS.linhas) throw new Error('Limite de 100 parcelas');
  var linhas = d.map(function (x) {
    return [x.item, x.categoria, x.valor, x.essencialidade,
      ABAS_MESES[x.mesInicio - 1].charAt(0) + ABAS_MESES[x.mesInicio - 1].slice(1).toLowerCase(),
      x.parcelaNoMes, x.total];
  });
  while (linhas.length < PARCELAS.linhas) linhas.push(vazios_(PARCELAS.cols));
  ss.getSheetByName('PARCELAS').getRange(PARCELAS.linha, PARCELAS.col, PARCELAS.linhas, PARCELAS.cols).setValues(linhas);
}

function gravarAjustes_(ss, d) {
  var aba = ss.getSheetByName('AJUSTES');
  aba.getRange('C6:C9').setValues([[d.limiteGastos], [d.metaInvest], [d.alertaOrcamento], [d.reservaMeses]]);
  // Só os valores do orçamento: os nomes das categorias alimentam fórmulas e listas.
  var nomes = aba.getRange('B13:B25').getValues();
  var porNome = {};
  d.categorias.forEach(function (c) { porNome[c.nome] = c.orcamento; });
  aba.getRange('C13:C25').setValues(nomes.map(function (l) {
    return [l[0] in porNome ? porNome[l[0]] : ''];
  }));
}

function gravarTabela_(ss, nome, linhas) {
  if (!TABELAS[nome]) throw new Error('Aba não permitida: ' + nome);
  var aba = garantirAba_(ss, nome);
  var largura = TABELAS[nome].length;
  var antigas = Math.max(aba.getLastRow() - 1, 0);
  if (antigas > 0) aba.getRange(2, 1, antigas, largura).clearContent();
  if (!linhas.length) return;
  var valores = linhas.map(function (l) {
    var linha = [];
    for (var i = 0; i < largura; i++) {
      var v = l[i] === undefined || l[i] === null ? '' : l[i];
      linha.push(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? dataPlanilha_(v) : v);
    }
    return linha;
  });
  aba.getRange(2, 1, valores.length, largura).setValues(valores);
  if (nome === 'ATIVOS') formulasAtivos_(aba, valores.length);
}

/** Cotação e faixa de 52 semanas pelo GOOGLEFINANCE (gratuito, com atraso). */
function formulasAtivos_(aba, n) {
  // Em planilhas com vírgula decimal (pt_BR) o separador de argumentos é ';'.
  var loc = aba.getParent().getSpreadsheetLocale() || '';
  var s = /^(en|ja|zh|ko|th|he|iw|hi)/.test(loc) ? ',' : ';';
  var f = [];
  for (var i = 0; i < n; i++) {
    var r = i + 2, t = '"BVMF:"&$A' + r;
    f.push([
      '=IFERROR(GOOGLEFINANCE(' + t + s + '"price")' + s + '"")',
      '=IFERROR(GOOGLEFINANCE(' + t + s + '"changepct")/100' + s + '"")',
      '=IFERROR(GOOGLEFINANCE(' + t + s + '"low52")' + s + '"")',
      '=IFERROR(GOOGLEFINANCE(' + t + s + '"high52")' + s + '"")'
    ]);
  }
  aba.getRange(2, 4, n, 4).setFormulas(f);
}

function dataPlanilha_(iso) {
  if (!iso) return '';
  var p = String(iso).split('-');
  if (p.length !== 3) return iso;
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}
function vazios_(n) { var l = []; for (var i = 0; i < n; i++) l.push(''); return l; }

/* ------------------------------------------------------------------ */
/* Índices do Banco Central (CDI diário, IPCA mensal, Selic meta)      */
/* ------------------------------------------------------------------ */

var SERIES = { CDI: 12, IPCA: 433, SELIC: 432 };

/** Atualiza a aba oculta _INDICES. Agende um acionador diário para esta função. */
function atualizarIndices() {
  var ss = SpreadsheetApp.getActive();
  var aba = garantirAba_(ss, '_INDICES', ['Série', 'Data', 'Valor']);
  var tz = ss.getSpreadsheetTimeZone();
  var inicio = new Date();
  inicio.setFullYear(inicio.getFullYear() - 6);
  var rf = ss.getSheetByName('RENDA_FIXA');
  if (rf && rf.getLastRow() > 1) {
    rf.getRange(2, 6, rf.getLastRow() - 1, 1).getValues().forEach(function (l) {
      if (l[0] instanceof Date && l[0] < inicio) inicio = l[0];
    });
  }
  var linhas = [];
  Object.keys(SERIES).forEach(function (nome) {
    var de = new Date(inicio);
    if (nome === 'SELIC') { de = new Date(); de.setDate(de.getDate() - 400); }
    var ate = new Date();
    // A API do BC limita séries diárias a 10 anos por consulta.
    while (de < ate) {
      var fim = new Date(de); fim.setFullYear(fim.getFullYear() + 9);
      if (fim > ate) fim = ate;
      var url = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.' + SERIES[nome] +
        '/dados?formato=json&dataInicial=' + Utilities.formatDate(de, tz, 'dd/MM/yyyy') +
        '&dataFinal=' + Utilities.formatDate(fim, tz, 'dd/MM/yyyy');
      var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (resp.getResponseCode() === 200) {
        JSON.parse(resp.getContentText()).forEach(function (p) {
          var d = p.data.split('/');
          linhas.push([nome, d[2] + '-' + d[1] + '-' + d[0], Number(p.valor)]);
        });
      }
      de = new Date(fim); de.setDate(de.getDate() + 1);
    }
  });
  if (!linhas.length) return;
  aba.getRange(2, 1, Math.max(aba.getLastRow() - 1, 1), 3).clearContent();
  aba.getRange(2, 1, linhas.length, 3).setNumberFormat('@').setValues(linhas);
}

function lerIndices_(ss, tz) {
  var aba = ss.getSheetByName('_INDICES');
  var saida = { CDI: [], IPCA: [], SELIC: [] };
  if (!aba || aba.getLastRow() < 2) return saida;
  aba.getRange(2, 1, aba.getLastRow() - 1, 3).getValues().forEach(function (l) {
    if (saida[l[0]]) saida[l[0]].push([l[1] instanceof Date ? data_(l[1], tz) : String(l[1]), Number(l[2])]);
  });
  return saida;
}
