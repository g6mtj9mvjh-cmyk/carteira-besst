// Primeira configuração: liga o app à planilha pelo Apps Script.
import { salvarConfig, testarConexao, carregar, config } from '../store.js';
import { html } from '../util.js';
import { aviso } from '../ui.js';

export function render() {
  const cfg = config() || {};
  return html`
  <div class="boas-vindas">
    <img class="logo" src="icons/icon-192.png" alt="">
    <h1 style="font-size:34px;margin:0 0 6px">Carteira BESST</h1>
    <p class="cinza" style="margin-top:0">Finanças do mês e renda passiva pelo método Barsi, com os dados na sua planilha do Google.</p>

    <h3 class="rotulo" style="margin-left:0">Ligar à planilha (uma vez por aparelho)</h3>
    <div class="cartao">
      <ol class="passos" style="margin:0">
        <li>Na planilha, abra Extensões › Apps Script e cole o código do arquivo <code>apps-script/Code.gs</code>.</li>
        <li>Rode a função <code>configurar</code> e copie a chave que aparece no registro de execução.</li>
        <li>Clique em Implantar › Nova implantação › App da Web, executar como você, acesso "Qualquer pessoa". Copie a URL.</li>
        <li>Cole a URL e a chave abaixo.</li>
      </ol>
    </div>

    <form id="form-config" class="lista mt" style="padding:0" autocomplete="off">
      <div class="campo"><label for="cfg-url">URL do app</label><div class="controle"><input id="cfg-url" name="url" placeholder="https://script.google.com/macros/s/…/exec" value="${cfg.url || ''}"></div></div>
      <div class="campo"><label for="cfg-key">Chave</label><div class="controle"><input id="cfg-key" name="key" type="password" value="${cfg.key || ''}"></div></div>
    </form>
    <div class="linha-flex mt">
      <a href="?demo#/inicio" class="link" style="font-size:15px">Ver demonstração</a>
      <button class="botao" data-acao="conectar">Conectar</button>
    </div>
    <p class="nota" style="margin-left:0">A chave fica só neste aparelho. Sem ela, ninguém lê a planilha pelo link.</p>
  </div>`;
}

export const acoes = {
  conectar: async (el) => {
    const url = document.getElementById('cfg-url').value.trim();
    const key = document.getElementById('cfg-key').value.trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) { aviso('Cole a URL do App da Web do Apps Script', 'erro'); return; }
    el.disabled = true; el.textContent = 'Testando…';
    try {
      await testarConexao(url, key);
      salvarConfig({ url, key });
      aviso('Conectado');
      location.hash = '#/inicio';
      await carregar({ forcar: true });
    } catch (e) {
      aviso('Não conectou: ' + (e.message || e), 'erro');
    } finally {
      el.disabled = false; el.textContent = 'Conectar';
    }
  }
};
