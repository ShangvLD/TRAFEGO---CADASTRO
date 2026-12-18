# Protótipo do refino visual — CHANGELOG

Cada rodada em pasta nova (`v1`, `v2`, …). A anterior nunca é apagada.

---

## V1 — 08/12/2026 · Janela de atendimento

### O que você pediu
- Elevar a qualidade visual do Portal sem mexer em regra, integração, fluxo ou banco.
- A **janela de atendimento** é o ponto mais importante: ficha de análise operacional,
  com dados do condutor, veículo e proprietário em blocos, documentos com situação,
  pendências em destaque, gerenciadoras organizadas e nenhum campo removido.
- Garantir que **TAG do veículo** e **PF/PJ** estejam disponíveis no atendimento.
- Cada cliente com uma cor única: Shopee laranja, Amazon azul, Mercado Livre amarelo.

### O que mudou (antes → depois)

| # | Antes | Depois |
|---|---|---|
| 3.1 | Título fixo "Detalhes da solicitação"; o nome do condutor ficava na 2ª linha da lista de campos | Título é **quem está sendo analisado**, com nº da solicitação, módulo, tipo, origem, prioridade e espera ao lado |
| 3.2 | Nada indicava em que ponto do processo o cadastro está | **Trilha de etapas**: Recebido → Documentos → RDO → Decisão por cliente → Concluído, com a etapa parada em vermelho |
| 3.3 | "Falta: CNH · CRLV" como uma linha de texto cinza | **Faixa de impedimento** com ícone, rótulo e a lista do que falta |
| 3.4 | Solicitante no topo, data e assunto em outro bloco | Bloco **"O que foi recebido"**: quem mandou, por onde chegou, o que pediu e para quais clientes |
| 3.5 | 18 linhas "rótulo: valor" em sequência | **Blocos** Condutor, Veículo, Proprietário, cada um com os seus campos em grade |
| 3.6 | TAG era a 12ª linha da lista | **TAG de pedágio** com rótulo próprio dentro de Veículo |
| 3.7 | Só o número do CPF/CNPJ | Documento **+ selo PF/PJ**, derivado do próprio documento (11 ou 14 dígitos) — sem mexer em schema |
| 3.8 | Cartões de anexo; o que faltava não aparecia | **Lista de documentos com situação**: Recebido, Faltando, Vencido — com ícone *e* rótulo, mais o contador "4 de 6" |
| 3.9 | Gerenciadoras não apareciam | Bloco **"Gerenciadoras a passar"**: GR, clientes que ela atende, situação da pesquisa e validade |
| 3.10 | Decisão por cliente no meio da rolagem | Mesma decisão, na coluna da direita, com o chip colorido do cliente |
| 3.11 | Sem histórico | **Histórico** do que aconteceu com o cadastro |
| 3.12 | Aprovar/Reprovar só no fim, depois de rolar | Ações **no topo e no rodapé fixo**, sempre visíveis |
| — | Janela de **620 px** | Janela de até **1180 px**, duas colunas; uma coluna abaixo de 1100 px |
| — | Clientes já tinham cor; o resto da tela não usava | A **mesma tabela de cores** (`public/js/app.js`) passa a valer na janela inteira |

### Cores de cliente (decisão desta rodada)
Já existiam em `public/js/app.js` e atendem ao pedido — **não criamos paleta nova**:
Mercado Livre `#c98a00` (amarelo/âmbar), Shopee `#ee4d2d` (laranja), Amazon `#146eb4`
(azul), Samsung `#034ea2`, Bayer `#1f8a4c`, L'Oréal `#111827`, Kenvue `#c026d3`, Kenvue
Angel `#db2777`. Cliente novo recebe cor **estável por hash**. O nome do cliente está
sempre escrito dentro do chip: a cor nunca é o único sinal.

### O que ficou para depois
- Caixa de entrada geral e caixas de Terceiro / Agregado / Candidato (rodada V2).
- Documento de padrões de estado (item 4 do pedido) — a tabela estado/cor/ícone/rótulo
  sai junto com a V2, depois de você validar os estados usados aqui.
- PF/PJ como campo gravado: pendência sua, não mexemos.
- Implementação: só depois do "aprovado".

### Como abrir
`docs/refino-visual/prototipo/v1/janela.html` no navegador. Botões **Antes**, **Depois**,
**Lado a lado** e **Etiquetas** (para esconder os números ao olhar o resultado limpo).
