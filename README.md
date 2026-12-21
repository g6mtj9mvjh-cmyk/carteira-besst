# Carteira BESST

App web (PWA) de finanças pessoais e carteira de dividendos pelo método Barsi, com os setores BESST (Bancos, Energia, Saneamento, Seguros e Telecomunicações). Roda no navegador do computador e pode ser instalado no iPhone e no iPad.

Os dados ficam na planilha do Google. O app lê e grava nela por um Apps Script publicado como App da Web.

## Telas

- **Início**: o dashboard da planilha (cards, consolidado mensal, indicadores, investimentos e gasto por categoria) e a meta de renda passiva.
- **Mês**: receitas, gastos fixos (com "pago"), cartão, parcelas automáticas, aportes e saldos, regra 75/25, orçamento por categoria e essencialidade.
- **Carteira**: posições por setor, proventos, operações, renda fixa (valor líquido de resgate com CDI/IPCA do Banco Central) e cadastro de ativos.
- **Ferramentas**: preço-teto Barsi, carteira-modelo com sugestão de aporte, bola de neve, calendário de proventos, radar de dividendos, ranking BESST, comparador e Graham.
- **Ajustes**: regras do orçamento, orçamento por categoria, metas do método e pesos por setor.

## Instalação da planilha (uma vez)

1. Na planilha, abra **Extensões › Apps Script**, apague o conteúdo e cole `apps-script/Code.gs`. Salve.
2. Escolha a função `configurar` e clique em **Executar**. Autorize o acesso. Ela cria as abas que faltarem, liga as cotações do GOOGLEFINANCE, busca CDI, IPCA e Selic e agenda a atualização diária. Copie a **chave** que aparece no registro de execução.
3. Clique em **Implantar › Nova implantação**, tipo **App da Web**, executar como **você**, acesso **Qualquer pessoa**. Copie a URL que termina em `/exec`.
4. Abra o app, cole a URL e a chave e toque em **Conectar**.

Quando o `Code.gs` mudar, cole a versão nova e use **Implantar › Gerenciar implantações › Editar › Nova versão**, para manter a mesma URL.

## Abas usadas

| Aba | Uso |
| --- | --- |
| JANEIRO … DEZEMBRO, PARCELAS, INVESTIMENTOS, AJUSTES | As mesmas áreas de entrada da planilha original. As fórmulas continuam funcionando. |
| ATIVOS | Ticker, setor, cotação (GOOGLEFINANCE), LPA, VPA |
| OPERACOES | Compras e vendas |
| PROVENTOS | Dividendos e JCP, recebidos e a receber |
| DIVIDENDOS_HIST | Dividendos por ação por ano, para o preço-teto e o radar |
| RENDA_FIXA | Aplicações da XP |
| METAS | Salário-alvo, DY do preço-teto, anos da média e pesos por setor |
| _INDICES (oculta) | CDI, IPCA e Selic do Banco Central |

## Desenvolvimento

Sem build: HTML, CSS e JavaScript (módulos ES). Para ver localmente com dados de exemplo:

```
python3 -m http.server 8000
# abra http://localhost:8000/?demo
```

`dev/demo.json` tem dados fictícios.
