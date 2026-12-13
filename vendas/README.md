# Vendas (universo.odisse.com.br/vendas/)

Funil, Contatos, Propostas, Contratos e Referências de preço. Desde 24/11/2026 as telas moram aqui, dentro do Universo
(um endereço só, login único com a senha da equipe, menu lateral da `base/v2`). O servidor (Worker `odisse-orcamentos-api`)
continua no repositório `odisse-orcamentos`, que também mantém vendas.odisse.com.br redirecionando para cá.

- `topo.js` põe a página dentro da casca do Universo e acende o item do menu.
- O cliente da API (`Universo`), as cópias locais e `escHtml`/`centavos` vêm de `/base/v1/cliente.js`, comum com o projetos.
- `auth.js` usa a senha do Universo (`universo:senha`); sem ela, leva à entrada do Universo e volta para a página.
- Antes de cada commit que mude JS/CSS: `python3 vendas/tools/versionar.py` (o workflow *Conferir páginas* cobra).
- CUB mensal: workflow *Vendas — atualizar CUB* (dias 8 e 15), grava `vendas/data/cub.json`.
- `data/*.json`: CUB e tabelas de referência que ainda não migraram para os Honorários do Universo (`data-loader.js`). `etapas.json` e `servicos-odisse.json` servem às propostas antigas (cálculo v1, trazidas do histórico do vendas): remontar o PDF delas e criar o projeto quando uma vira contrato.
- `PRICING.md`: como o preço é calculado.
