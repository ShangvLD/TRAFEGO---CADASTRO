# Um modelo de filtro só, no painel dos módulos

**14/12/2026** · implementado no código, na branch `feature/cadastro-refino-visual`.

## O problema

O painel dos módulos tinha **duas** formas de filtrar a mesma lista:

- a **barra antiga** (`busca`, `cliente`, `status`, `atendimento`, `período`), que
  recortava a lista *antes* de entregá-la à caixa;
- a **caixa** (`public/js/caixa.js`), com pastas, recortes e busca — mas com pastas,
  buscas salvas e busca **desligadas** aqui justamente para não brigar com a barra.

Duas formas de filtrar a mesma lista se contradizem: a pasta "Concluídas" e o status
"Aprovado" diziam a mesma coisa de dois jeitos, e cada módulo novo teria de manter os dois.
O painel do terceiro já usava só a caixa — as duas telas estavam divergindo de novo.

## O que foi feito

A **caixa passou a ser o único modelo de filtro** no painel dos módulos, igual ao painel
do terceiro. A barra antiga foi aposentada. Nada que ela filtrava se perdeu:

| Controle antigo | Onde está agora |
|---|---|
| Busca | a busca da caixa — que passou a procurar **mais** campos (ver abaixo) |
| Status (pendente/aprovado/reprovado) | as pastas e os recortes do topo (Concluídas, etc.) |
| Atendimento (livre / em atendimento) | as pastas "Ninguém assumiu" e "Comigo" |
| Cliente | **novo filtro da caixa** (`cfg.filtros`) |
| Período (recebido de / até) | **novo filtro da caixa** (`cfg.filtros`) |

Também saiu o botão **"Mais antigas primeiro"** do cabeçalho: era a coluna "Chegada"
crescente, que a ordenação da caixa já faz. Dois controles de ordem na mesma tela acabariam
discordando — o mesmo motivo de unificar os filtros.

## Como ficou aditivo

`caixa.js` ganhou os filtros de **cliente** e **período**, mas eles só aparecem quando a
tela declara `filtros: ['cliente','periodo']`. O painel do terceiro **não declara** —
então não mudou: nenhuma linha de filtro nova, mesmo comportamento de antes.

- O filtro de **cliente some sozinho** no módulo sem clientes (candidato): a caixa o
  esconde quando a lista não tem nenhum.
- O **período** compara a data **local** do recebimento (via `comoData` do `app.js`), não
  o texto UTC do banco — senão os cadastros do fim do dia caíam no dia seguinte.

### Um ganho de passagem: a busca ficou mais forte

A busca da caixa olhava só os campos do **topo** do registro (`s.condutor`, `s.placa_cavalo`
…), que existem no painel do terceiro. Nos módulos esses dados vivem em `dados`
(`dados.condutor_nome`, placas em `dados`), então a busca por nome de motorista **não
achava nada** ali. Agora `casa()` inclui os campos **derivados** pelos mesmos ganchos que
desenham a linha (`cfg.nomeDe`, `cfg.placasDe`, `cfg.clientesDe`, `s.assunto`) — a busca
acha o que está na tela, nos dois painéis.

## Arquivos

- `public/js/caixa.js` — filtros de cliente/período opcionais (`cfg.filtros`), e a busca
  passou a cobrir os campos derivados. **Aditivo**: sem `cfg.filtros`, nada muda.
- `public/css/caixa.css` — estilo da linha `.cx-filtros`.
- `views/modulo-painel.html` — removida a barra de filtros antiga e o botão de ordem;
  a caixa ligada no modo completo (pastas, busca, buscas salvas) com `filtros` e
  `clientesDe`.

Nenhum arquivo de `src/`, `api/` ou do banco foi tocado. Nenhuma rota, nenhuma regra,
nenhuma permissão.

## Conferido

Bancada local em DOM simulado (jsdom), com os arquivos reais e dados fictícios:

- painel dos módulos: render, linha de filtros, opções de cliente, filtro por cliente,
  por período, os dois juntos, limpar, pastas (Concluídas) e busca — todos passando;
- painel do terceiro (sem `filtros`): **sem** linha de filtros, pastas e busca intactas,
  busca por campo do topo funcionando.

Falta a conferência contra o banco de verdade, que só acontece quando o app subir.

## Para validar

1. **Status e atendimento viraram pastas/recortes**, não dropdowns. É a mesma filtragem,
   num modelo só — mas se você preferir os dropdowns de volta, é um parâmetro.
2. **Cliente e período** agora moram dentro da caixa, abaixo das pastas.
3. **O botão "Mais antigas primeiro" saiu** — a ordenação por Chegada continua na caixa.
