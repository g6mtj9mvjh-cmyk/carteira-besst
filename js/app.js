// Inicialização, rotas e casca do app.
import { estado, assinar, carregar, config, pendentes } from './store.js';
import { icone } from './icons.js';
import * as inicio from './views/inicio.js';
import * as mes from './views/mes.js';
import * as carteira from './views/carteira.js';
import * as ferramentas from './views/ferramentas.js';
import * as ajustes from './views/ajustes.js';
import * as configuracao from './views/config.js';

const ROTAS = { inicio, mes, carteira, ferramentas, ajustes, config: configuracao };
const NAV = [
  ['inicio', 'Início'], ['mes', 'Mês'], ['carteira', 'Carteira'], ['ferramentas', 'Ferramentas'], ['ajustes', 'Ajustes']
];

function rotaAtual() {
  const partes = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const nome = ROTAS[partes[0]] ? partes[0] : 'inicio';
  return { nome, params: partes.slice(1) };
}

function casca() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <nav class="lateral" aria-label="Seções">
      <div class="marca">Carteira BESST</div>
      ${NAV.map(([r, t]) => `<a href="#/${r}" data-rota="${r}">${icone[r]}<span>${t}</span></a>`).join('')}
      <div class="rodape"><span class="sync" id="sync-lateral"><i></i><span></span></span></div>
    </nav>
    <main id="conteudo" tabindex="-1"></main>
    <nav class="abas" aria-label="Seções">
      ${NAV.map(([r, t]) => `<a href="#/${r}" data-rota="${r}">${icone[r]}<span>${t}</span></a>`).join('')}
    </nav>`;
  const main = document.getElementById('conteudo');
  main.addEventListener('click', (e) => {
    const el = e.target.closest('[data-acao]');
    if (!el || !main.contains(el)) return;
    const { nome } = rotaAtual();
    const fn = ROTAS[nome].acoes?.[el.dataset.acao];
    if (fn) { e.preventDefault(); fn(el, e); }
  });
  main.addEventListener('change', (e) => {
    const el = e.target.closest('[data-mudar]');
    if (!el) return;
    const fn = ROTAS[rotaAtual().nome].acoes?.[el.dataset.mudar];
    if (fn) fn(el, e);
  });
  main.addEventListener('input', (e) => {
    const el = e.target.closest('[data-digitar]');
    if (!el) return;
    const fn = ROTAS[rotaAtual().nome].acoes?.[el.dataset.digitar];
    if (fn) fn(el, e);
  });
}

let ultimaRota = '';
export function desenhar() {
  const { nome, params } = rotaAtual();
  const main = document.getElementById('conteudo');
  document.body.classList.toggle('sem-abas', nome === 'config');
  document.querySelectorAll('[data-rota]').forEach((a) => a.classList.toggle('ativa', a.dataset.rota === nome));
  const semConfig = !config() && !estado.demo;
  if ((semConfig || !estado.dados) && nome !== 'config') {
    if (semConfig) { location.hash = '#/config'; return; }
    main.innerHTML = '<div class="centro cinza" style="margin-top:30vh">Carregando a planilha…</div>';
    return;
  }
  const chave = nome + '/' + params.join('/');
  const rolagem = chave === ultimaRota ? window.scrollY : 0;
  main.innerHTML = String(ROTAS[nome].render(estado.dados, params));
  ROTAS[nome].depois?.(main, estado.dados, params);
  if (chave !== ultimaRota) window.scrollTo(0, 0); else window.scrollTo(0, rolagem);
  ultimaRota = chave;
  marcarSync();
}

function marcarSync() {
  const textos = {
    ocioso: pendentes() ? `${pendentes()} alteração(ões) a enviar` : 'Sincronizado',
    carregando: 'Atualizando…', salvando: 'Salvando…', offline: 'Sem conexão: salvo no aparelho', erro: 'Erro ao sincronizar'
  };
  document.querySelectorAll('.sync').forEach((el) => {
    el.className = 'sync ' + estado.sync;
    el.title = estado.erro || '';
    el.querySelector('span').textContent = estado.demo ? 'Modo demonstração' : textos[estado.sync];
  });
}

casca();
assinar(desenhar);
window.addEventListener('hashchange', desenhar);
let ultimaCarga = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !estado.demo && Date.now() - ultimaCarga > 60000) {
    ultimaCarga = Date.now();
    carregar();
  }
});
desenhar();
carregar();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js');
}
