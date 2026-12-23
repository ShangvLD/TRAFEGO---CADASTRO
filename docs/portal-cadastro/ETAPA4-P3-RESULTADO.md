# Etapa 4 — P3: preparação para o Datapar e destinos

**Data:** 22/12/2026 · **Worktree:** `TRAFEGO---CADASTRO-fechamento`, branch `feature/cadastro-fechamento`
**Status:** construído e testado em banco descartável. **Nada aplicado em produção. Nenhuma chamada de rede foi construída.** Nada commitado, nada enviado.

---

## A regra que organiza o pacote inteiro

**Nada aqui liga rede.** Não há chamada ao Datapar, à BRK, à OpenTech ou a qualquer gerenciadora — nem desligada por flag, nem "pronta para ligar depois". O que existe é o **caminho**: contrato, mapa, fila e registro. Os stubs cumprem o contrato inteiro e **recusam executar**, dizendo por quê.

Isso é decisão, não preguiça. Um stub que finge sucesso é pior que nenhum: o erro só aparece no dia da virada, com cadastro real, e ninguém sabe se o que passou passou mesmo.

O único conector real é o **manual assistido** — que é o que o Tráfego faz hoje, só que com a ficha na ordem da tela de destino, as lacunas ditas antes e rastro de quem cadastrou.

---

## Como foi testado

Postgres efêmero `127.0.0.1:54329`, banco `p3_comp` criado e destruído a cada rodada. Mesmo roteiro do P1 e do P2: schema do `db.js` → todas as propostas duas vezes → `ensureReady()` de novo → testes. Dados fictícios (CPF de exemplo com DV válido, placas inventadas, CNPJ de exemplo).

| Bateria | Resultado |
| --- | --- |
| `scripts/propostas/testar-propostas.js` (forward 2× + rollback, 001–021) | **29 PASS / 0 FAIL** · schema volta exatamente ao estado inicial |
| `scripts/propostas/testar-p3-comportamento.js` (P3.C, D, E, F) | **67 PASS / 0 FAIL**, três rodadas seguidas |
| `scripts/propostas/testar-p2-comportamento.js` (regressão) | **44 PASS / 0 FAIL** |
| `npm run testar-validacao` | **154 PASS / 0 FAIL** |

---

## O que ficou pronto

### P3.C — Execução por destino
- **`sql/propostas/020_execucoes_destino.sql`:** `execucao_destino`, uma linha por (módulo, solicitação, destino), com índice único que é a trava contra executar o mesmo destino duas vezes. O banco **recusa** `cadastrado` sem identificador — mesma regra da formalização no Datapar (P1.6), pelo mesmo motivo: sem ID não dá para conferir depois.
- **`config/destinos.json`:** quais destinos se aplicam a cada tipo e vínculo é **configuração**, não migração. O Tráfego ajusta sem deploy de regra.
- `nao_aplicavel` existe de propósito, separado de `pendente`: "não se aplica" e "ainda não foi feito" são coisas diferentes, e sem a distinção o total nunca fecha. Há teste para o total fechar.
- A regra da IT-014 está no arquivo e testada: **terceiro/autônomo nunca vai para a BRK**, e a resposta diz o motivo em vez de sumir com o destino da lista.

### P3.D — Contrato de conector
- **`src/conectores/contrato.js`:** seis verbos (`descrever`, `mapear`, `validar`, `executar`, `consultarStatus`, `reconciliar`), leitura do canônico, chave de idempotência, espera crescente e sanitização de erro. `conferirContrato()` recusa conector incompleto — é o que impede o próximo conector de nascer torto.
- **`src/conectores/manual-assistido.js`** (o único real): ficha na ordem da tela do destino, cada campo marcado como *vindo do pedido* ou *constante do sistema*, "copiar tudo", checklist, e `marcarCadastrado` que recusa sem identificador e sem autor.
- **`src/conectores/stub-datapar.js`** e **`stub-gerenciadora.js`**: mapeiam e validam, recusam executar. A gerenciadora tem **três travas** (destino não desligado + variável de ambiente + autorização nominal) porque uma só se esquece ligada.
- **`src/conectores/fake.js`**: cinco cenários — sucesso, erro recuperável, erro definitivo, lento e **duplicado**. O último é o que mais importa: sem ele, "já existe no destino" vira erro e o cadastro fica eternamente na fila quando na verdade está feito.
- **Mapas declarativos** `config/mapas/datapar.json`, `brk.json`, `opentech.json`: campo, origem no canônico, transformação por vínculo, obrigatoriedade e constante. As constantes da IT-TRF-012 (Filial 1, tipo de carga "Diversos", categoria pedágio "Comercial", gerenciadora 50653) são regra do conector, nunca pergunta ao usuário.

**As lacunas conhecidas viraram saída do mapa, não surpresa na hora.** RENAVAM, tara, lotação, eixos, combustível, município, registro ANTT, datas completas da CNH e os IDs de operação (ML, Shopee) aparecem na ficha como "falta — buscar em: CRLV anexado". A diferença entre **faltando** (o destino exige, trava) e **lacuna** (o destino pede, alguém busca à mão) é explícita: travar por RENAVAM impediria o cadastro que hoje é feito lendo o CRLV.

### P3.E — Fila e outbox (dormindo)
- **`sql/propostas/021_outbox_execucao.sql`:** idempotência por (solicitação, destino, versão do mapa), tentativas, `proxima_em`, trava por worker, dead-letter.
- **`src/conectores/fila.js`** (acréscimo à árvore do plano, para a proposta 021 poder ser testada de verdade): enfileirar idempotente, pegar com trava, concluir, falhar com espera crescente (1, 2, 4, 8… min, teto de 60), dead-letter e devolução de linha travada por worker que morreu.
- **A fila não tem executor padrão**, e recusa rodar sem um explícito. É o que impede ela de disparar sozinha no dia em que alguém a ligar sem querer. Nesta rodada o único executor é o Fake.
- **A outbox não guarda payload.** Guarda chave, destino e situação; o conteúdo é remontado na hora. Fila é lugar onde dado fica parado muito tempo, e dado pessoal não fica parado ali. Há teste conferindo que o erro gravado está sanitizado.

### P3.F — Extrator (encaixe)
- **`src/extrator/contrato.js`** e **`fake.js`**: **sem OCR e sem leitura de arquivo**. Campo extraído é **sugestão**, com confiança e origem, e nasce sempre `confirmado: false`. O contrato **recusa** extrator que se declare capaz de aplicar sozinho. `aplicarConfirmadas()` só deixa entrar o que a pessoa marcou — há teste para os dois lados.
- A sugestão não carrega o caminho do arquivo, que hoje ainda tem nome e CPF (P1.4).

---

## Um bug que o teste pegou

**A fila ficava de mãos vazias por diferença de relógio.** O worker comparava `proxima_em` com um horário gerado no Node; como o relógio do Node e o do Postgres não são o mesmo, uma linha recém-enfileirada ficava invisível por alguns milissegundos e a volta da fila voltava sem nada — intermitente, do tipo que em produção vira "às vezes não envia". Corrigido: o "agora" passou a ser o do banco. Três rodadas seguidas verdes depois disso.

---

## O que **não** foi feito

- **Nenhuma tela usa nada disto.** A ficha assistida, o checklist e a lista de destinos existem como dado; a tela que os mostra é trabalho de P2.C, ainda pendente.
- **Nada é chamado pelo `server.js`.** Não há rota nova. O pacote inteiro é biblioteca e configuração.
- **OpenTech desligada**, conforme sua decisão. O mapa existe só para o contrato não endurecer no formato do Datapar; nenhum código o executa, e há teste conferindo que destino desligado não monta ficha.
- **O mapa cliente/operação → gerenciadora continua não confirmado.** O que está em `config/destinos.json` vem das ITs (IT-014 Amazon, IT-015 Shopee) e **precisa de confirmação do Tráfego**. Faltam Apisul (IT-018) e Angellira (IT-019, IT-023).
- **Campos com asterisco das telas das gerenciadoras:** não entraram. Campo que não sei se existe fica **fora** do mapa, marcado `a_confirmar` — não entra como palpite.
- A regra ouvida "proprietário = 93" não foi achada no vault (o vault tem 90, IT-032) e **não** entrou no mapa.

---

## Propostas de SQL (nenhuma aplicada)

| Arquivo | O que faz | Rollback |
| --- | --- | --- |
| `020_execucoes_destino.sql` | `execucao_destino` + índice único + CHECK de identificador | drop index, drop table |
| `021_outbox_execucao.sql` | `outbox_execucao` com idempotência, retry e dead-letter | drop index, drop table |

Idempotentes, testadas duas vezes seguidas, rollback conferido contra o retrato do schema.

---

## Como repetir o teste

```sh
export DATABASE_URL="postgres://local:local@127.0.0.1:54329/p3_comp"
node scripts/propostas/testar-propostas.js          # propostas: forward 2x + rollback
node scripts/propostas/testar-p3-comportamento.js   # comportamento P3.C/D/E/F
```

---

**Aguardando validação.**
