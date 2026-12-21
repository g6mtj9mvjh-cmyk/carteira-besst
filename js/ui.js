// Componentes de interface: folhas (modais), avisos e formulários.
import { esc, parseNum, fmt } from './util.js';

/** Abre uma folha com formulário. Resolve com os valores, 'excluir' ou null. */
export function folha({ titulo, campos, excluir = false, salvar = 'Salvar', nota = '' }) {
  return new Promise((resolve) => {
    const fundo = document.createElement('div');
    fundo.className = 'folha-fundo';
    fundo.innerHTML = `
      <div class="folha" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
        <header class="folha-topo">
          <button type="button" class="link" data-acao="cancelar">Cancelar</button>
          <h2>${esc(titulo)}</h2>
          <button type="submit" form="form-folha" class="link forte">${esc(salvar)}</button>
        </header>
        <form id="form-folha" class="folha-corpo" novalidate>
          <div class="grupo">${campos.map(campoHtml).join('')}</div>
          ${nota ? `<p class="nota">${esc(nota)}</p>` : ''}
          ${excluir ? '<div class="grupo"><button type="button" class="linha-botao perigo" data-acao="excluir">Excluir</button></div>' : ''}
        </form>
      </div>`;
    document.body.appendChild(fundo);
    requestAnimationFrame(() => fundo.classList.add('aberta'));
    const form = fundo.querySelector('form');
    const primeiro = form.querySelector('input:not([type=checkbox]),select');
    if (primeiro && matchMedia('(pointer:fine)').matches) primeiro.focus();

    const fechar = (valor) => {
      fundo.classList.remove('aberta');
      setTimeout(() => fundo.remove(), 250);
      document.removeEventListener('keydown', tecla);
      resolve(valor);
    };
    const tecla = (e) => { if (e.key === 'Escape') fechar(null); };
    document.addEventListener('keydown', tecla);
    fundo.addEventListener('click', (e) => {
      if (e.target === fundo) fechar(null);
      const acao = e.target.closest('[data-acao]')?.dataset.acao;
      if (acao === 'cancelar') fechar(null);
      if (acao === 'excluir') fechar('excluir');
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const valores = {};
      for (const c of campos) {
        const el = form.querySelector(`[name="${c.nome}"]`);
        if (!el) continue;
        if (c.tipo === 'check') valores[c.nome] = el.checked;
        else if (c.tipo === 'moeda' || c.tipo === 'numero') valores[c.nome] = el.value === '' ? (c.vazio ?? 0) : parseNum(el.value);
        else if (c.tipo === 'pct') valores[c.nome] = parseNum(el.value) / 100;
        else valores[c.nome] = el.value.trim();
        if (c.obrigatorio && (valores[c.nome] === '' || valores[c.nome] === 0)) {
          el.closest('.campo').classList.add('invalido');
          el.focus();
          return;
        }
      }
      fechar(valores);
    });
  });
}

function campoHtml(c) {
  const id = 'c-' + c.nome;
  const v = c.valor ?? '';
  let controle;
  if (c.tipo === 'select') {
    controle = `<select id="${id}" name="${c.nome}">${c.opcoes.map((o) => {
      const [val, rot] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(rot)}</option>`;
    }).join('')}</select>`;
  } else if (c.tipo === 'check') {
    controle = `<label class="interruptor"><input type="checkbox" id="${id}" name="${c.nome}" ${v ? 'checked' : ''}><span></span></label>`;
  } else {
    const tipo = c.tipo === 'data' ? 'date' : 'text';
    const modo = c.tipo === 'moeda' || c.tipo === 'numero' || c.tipo === 'pct' ? 'decimal' : 'text';
    let mostra = v;
    if (c.tipo === 'moeda' && v !== '' && v !== null) mostra = fmt.dec(v);
    if (c.tipo === 'pct' && v !== '' && v !== null) mostra = (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
    if (c.tipo === 'numero' && v !== '' && v !== null) mostra = String(v).replace('.', ',');
    controle = `<input id="${id}" name="${c.nome}" type="${tipo}" inputmode="${modo}" value="${esc(mostra)}" placeholder="${esc(c.dica || '')}" autocomplete="off" ${c.lista ? `list="${id}-l"` : ''}>
      ${c.lista ? `<datalist id="${id}-l">${c.lista.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}`;
  }
  const prefixo = c.tipo === 'moeda' ? '<span class="prefixo">R$</span>' : c.tipo === 'pct' ? '<span class="sufixo">%</span>' : '';
  return `<div class="campo ${c.tipo}"><label for="${id}">${esc(c.rotulo)}</label><div class="controle">${c.tipo === 'moeda' ? prefixo : ''}${controle}${c.tipo === 'pct' ? prefixo : ''}</div></div>`;
}

let timerAviso;
export function aviso(texto, tom = '') {
  let el = document.getElementById('aviso');
  if (!el) {
    el = document.createElement('div');
    el.id = 'aviso';
    document.body.appendChild(el);
  }
  el.className = 'aviso visivel ' + tom;
  el.textContent = texto;
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => el.classList.remove('visivel'), 2600);
}

export function confirmar(texto, botao = 'Excluir') {
  return new Promise((resolve) => {
    const fundo = document.createElement('div');
    fundo.className = 'alerta-fundo';
    fundo.innerHTML = `<div class="alerta" role="alertdialog"><p>${esc(texto)}</p>
      <div class="alerta-botoes"><button data-r="0">Cancelar</button><button data-r="1" class="perigo">${esc(botao)}</button></div></div>`;
    document.body.appendChild(fundo);
    fundo.addEventListener('click', (e) => {
      const r = e.target.closest('[data-r]');
      if (!r && e.target !== fundo) return;
      fundo.remove();
      resolve(r?.dataset.r === '1');
    });
  });
}

/** Controle segmentado. */
export function segmentado(nome, opcoes, atual) {
  return `<div class="segmentado" role="tablist" data-seg="${esc(nome)}">${opcoes.map(([v, r]) =>
    `<button role="tab" data-valor="${esc(v)}" class="${String(v) === String(atual) ? 'ativo' : ''}">${esc(r)}</button>`).join('')}</div>`;
}

export function tomClasse(tom) {
  return { bom: 'verde', alerta: 'laranja', ruim: 'vermelho', neutro: 'cinza' }[tom] || 'cinza';
}
