# Etapa 3 — o que foi para o código

Branch `feature/cadastro-refino-visual`, criada de `feature/cadastro-v2` (que estava no
mesmo commit de `main`, `60e731c` — por isso a pergunta sobre a base perdeu o sentido).

Nada foi enviado: sem push, sem PR, sem merge, sem deploy.

## Arquivos

| Arquivo | O que é |
|---|---|
| `public/css/caixa.css` | **novo.** A caixa, a linguagem de estados e os controles. Aditivo: tudo começa com `est`, `cx-` ou `fx-`, e nenhuma classe existente é redefinida |
| `public/js/caixa.js` | **novo.** O módulo que desenha a lista. Não decide, não grava, não chama API, não conhece regra de negócio |
| `views/responsavel.html` | painel do Terceiro, ligado à caixa |
| `views/modulo-painel.html` | painel genérico dos módulos, ligado à mesma caixa |
| `docs/refino-visual/padroes-estados.md` | correção: os estados implementados são os nove do fluxo real |

Nenhum arquivo de `src/`, `api/` ou do banco foi tocado. Nenhuma rota, nenhum campo,
nenhuma migração.

## O que mudou na tela

1. **Indicadores que apontam trabalho e filtram.** Saíram Total, Aprovadas, Reprovadas e
   Parciais; entraram **Ninguém assumiu**, **Aguardando RDO**, **Fora do prazo** e
   **Concluídas**. Clicar recorta a lista; clicar de novo tira o recorte. Os números do
   período continuam em Relatórios e na pasta Concluídas.
2. **A lista em cartões**, com hierarquia: quem está sendo analisado em primeiro lugar,
   veículo em coluna própria, clientes em chips coloridos, espera com o prazo ao lado,
   situação com ícone e rótulo.
3. **Linguagem de estados** nos nove estados reais, com rótulo vindo do servidor.
4. **Pastas**: Todas, Ninguém assumiu, Comigo, Esperando cliente, Concluídas.
5. **Ordenação por coluna** — Quem, Veículo, Clientes, Espera, Situação — mais Chegada e
   Prioridade pelo seletor. O botão "Ordenar por prioridade" continua existindo e virou
   atalho para a mesma ordenação: duas ordenações independentes na mesma tela acabariam
   discordando.
6. **Densidade** confortável / compacta, lembrada por usuário.
7. **Buscas salvas**, com três exemplos para o time editar ou apagar.
8. **A tabela de hoje continua**, com as colunas de sempre, no botão Caixa / Tabela.

Nada foi removido: seleção, exportação em ZIP, atualização automática, o modal, o RDO, o
teste prático e os filtros do painel dos módulos seguem como estavam.

## O que ficou diferente entre as duas telas, e por quê

No painel dos módulos as **pastas e as buscas salvas estão desligadas**. Aquela tela já tem
barra de filtros própria (cliente, status, atendimento, período, busca) e duas formas de
filtrar a mesma lista acabam se contradizendo. Lá a barra manda, e a caixa cuida da ordem,
da densidade e do formato. Unificar os dois modelos de filtro é o próximo passo.

## O que não deu para fazer, e por quê

Três coisas do protótipo não entraram porque **o dado não existe**:

- **Não lida** — o sistema não guarda quem já abriu o quê.
- **Pré-análise** (blacklist, documentos, CPF/placa, pesquisa) — não existe como consulta
  pronta na listagem.
- **Gerenciadora ao lado do cliente** — o casamento cliente ↔ gerenciadora ainda não é
  configurável no sistema; está desenhado no protótipo `docs/v2/prototipo/v3`.

Inventar qualquer um dos três na tela seria mostrar informação que ninguém gravou.

## Como foi conferido

O app não sobe sem `DATABASE_URL`, e **não existe `.env` neste computador** — nenhuma
consulta ao banco de produção foi feita, nem poderia.

A conferência foi feita com o **HTML e o JS reais** do repositório, carregados com `fetch`
substituído por uma resposta fixa de dados fictícios (CPF não aparece; nomes marcados como
exemplo). Sem erro de JS e sem rolagem horizontal em 1920, 1600, 1366, 1150, 768 e 375 px.

Falta testar contra o banco de verdade — isso só acontece quando você subir o app.

---

## Rodada 2 — 08/12/2026: fora a tabela, a grade mais larga

### O modo Tabela saiu

O botão **Caixa / Tabela** e toda a tabela foram retirados dos dois painéis, a seu pedido.
Duas formas de desenhar a mesma lista era o que já tinha feito as duas telas divergirem
em cabeçalho e contadores, e manter a segunda viva significava manter dois desenhos da
mesma coisa.

**Nenhum dado ou ação se perdeu.** O que a tabela tinha e a caixa não tinha:

- **Botão do teste prático** (só no módulo candidato). A caixa ganhou dois ganchos novos,
  `acoesHtml(s)` e `aoAcao(btn)`, e o botão voltou para a linha — com a mesma cor e o
  mesmo tooltip de estado.
- **Coluna TIPO** (modalidade da pesquisa) e **anexos**: já estavam na linha de apoio do
  nome, dentro da caixa.
- **Selecionar todos** e a seleção por linha: a caixa já tinha os dois.

### A grade ficou mais larga

- `.page-container--larga` (`max-width: min(1760px, 94vw)`) nos dois painéis. O
  `.page-container` de 1180 px era largura de texto, não de lista de trabalho; sobrava
  tela dos dois lados e faltava no nome.
- As faixas da grade cresceram junto: nome `2fr`, clientes `1fr`, situação até 200 px.
- **Módulo sem clientes** (candidato): a coluna some (`cx--sem-cli`) e a largura dela
  volta para o nome. Mostrar uma coluna sempre vazia é cobrar largura de quem tem o que
  dizer.

### Conferido

Bancada local com os arquivos reais e API fictícia, em 1920, 1366, 768 e 375 px:
sem erro de JS e sem rolagem horizontal em nenhum dos tamanhos, nos três painéis
(terceiro, agregado, candidato).

### Fica para a próxima rodada

A **navegação lateral**. Hoje o menu é uma barra no topo: com sete itens ele já ocupa a
largura inteira, e cada módulo novo aperta mais. Uma barra lateral tem espaço para crescer
e para agrupar por seção.
