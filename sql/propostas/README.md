# Propostas

**Etapa 5 concluída em 23/12/2026: as DEZ propostas entraram em produção.**
Todas foram movidas para `aplicadas/` e espelhadas em `src/db.js`, menos a 012,
que é configuração (linha de tabela) e não tem espelho. Esta pasta ficou sem
proposta pendente — o `testar-propostas.js` não tem mais o que descobrir aqui.

| # | O que entrou | Conferido em produção |
|---|---|---|
| 001 | `chave_dedup` + índice único parcial | índice vazio |
| 003 | `datapar_id`, `formalizado_em`, `datapar_situacao`, `datapar_origem` | 836 solicitações, 0 sem situação |
| 004 | `origem_anexo` + `vw_documentos` recriada | view com 31 colunas, `security_invoker=true` |
| 005 | tabela `upload_pendente` | criada, vazia |
| 010 | `schema_version` nas três tabelas | `DEFAULT 1` |
| 011 | `estado` + `evento_solicitacao` append-only | gatilho e 2 índices de pé; 51 reprovadas viraram `rejeitada` |
| 012 | configuração do formulário | CNH de volta (opcional); 2 códigos duplicados do agregado desligados |
| 020 | tabela `execucao_destino` | criada, vazia |
| 021 | tabela `outbox_execucao` | criada, vazia (fila dormindo) |
| 040 | `wr_id` e `origem_valor` nas três tabelas de cadastro | 6 colunas, 3 CHECKs, 3 índices parciais |

**O espelho foi conferido contra a produção, objeto a objeto:** um banco novo
montado pelo `db.js` produz os mesmos **89 objetos** — 12 CHECKs, 65 colunas
(com tipo, nulidade e default), 11 índices e 1 gatilho —, sem uma diferença.


Arquivos numerados em `sql/propostas/` são **propostas** de mudança de banco para o
fechamento do Portal (Etapa 3/PLANO.md). **Nada aqui é aplicado por si.** Só entram
em produção com autorização explícita do Victor, item por item (Etapa 5), indo então
para o espelho em `src/db.js` (bloco indicado no cabeçalho de cada arquivo) ou rodando
à mão no SQL Editor do Supabase.

## Formato

Cada arquivo tem a parte **forward** (do topo até o marcador) e a parte **rollback**
(abaixo do marcador):

```
-- ... forward ...
-- @@ROLLBACK@@
-- ... rollback ...
```

O forward é idempotente (`IF NOT EXISTS`, `IF EXISTS`), roda 2× sem erro. O teste
`scripts/propostas/testar-propostas.js` (banco efêmero) aplica forward 2× e depois o
rollback, confirmando que o schema volta ao estado anterior.

## Índice

| # | o que faz | espelho futuro em src/db.js | pacote |
|---|---|---|---|
| 001 | `chave_dedup` + índice único em `solicitacoes` (dedup idempotente do webhook) | bloco "SOLICITAÇÕES" | P1.1 |
| 003 | `datapar_id`, `formalizado_em`, `datapar_situacao` em `solicitacoes` (formalização) | bloco "SOLICITAÇÕES" | P1.6 |
| 004 | `origem_anexo` em `documentos` (encaixe de retenção) **+ recria `vw_documentos`** | bloco "Documentos" | P1.7 |
| 005 | tabela `upload_pendente` (intenção de upload, base da conciliação) | bloco "Documentos" | P1.3 |
| 010 | `schema_version` nas três tabelas de solicitação | blocos de solicitação | P2.A |
| 011 | `solicitacoes.estado` + `evento_solicitacao` **append only (gatilho recusa UPDATE/DELETE)** | bloco novo "ESTADOS" | P2.B |
| 012 | config: reativa `cnh_numero`, desliga códigos duplicados do agregado | **sem espelho** (é dado de `cfg_*`) | P2.C |
| 020 | tabela `execucao_destino` (uma linha por destino, ID obrigatório quando cadastrado) | bloco novo "DESTINOS" | P3.C |
| 021 | tabela `outbox_execucao` (fila dormindo: idempotência, retry, dead-letter) | bloco novo "DESTINOS" | P3.E |
| 040 | `wr_id` e `origem_valor` em `condutores`, `veiculos` e `proprietarios` (de onde veio cada valor) | bloco "CADASTRO ESTRUTURADO" | P5.3 |

**002 foi CANCELADA.** A auditoria da Etapa 1 apontou 37 (hoje 55) solicitações
`pendente` com `finalizado_em` como "incoerência". A verificação em produção mostrou
que **todas são do caso `parcial`** (parte dos clientes aprovada, parte reprovada): a
coluna `status` só aceita pendente/aprovado/reprovado (CHECK), então o status geral
`parcial` é guardado como `pendente` e recalculado na leitura a partir de `decisoes`.
`finalizado_em` ali é **legítimo** (o cadastro fechou). Não há dado a corrigir; o
invariante `finalizado_em ⇔ status geral terminal` já é mantido por `salvarDecisoes`
e `registrarRdo` (`src/solicitacoes.js`). O P1.5 passou a ser só teste de regressão
desse invariante (ver `scripts/propostas/testar-webhook-dedup.js` e a nota no PLANO).


## Armadilha encontrada no teste (22/12/2026)

A view `vw_documentos` é `SELECT d.*, ...` sobre `documentos`. Acrescentar qualquer
coluna à tabela muda a ordem das colunas da view, e `CREATE OR REPLACE VIEW` recusa
isso. Como o `db.js` recria a view **a cada boot**, aplicar só o `ALTER` da proposta
004 faria o portal **parar de subir** no deploy seguinte. Por isso a 004 derruba e
recria a view com a mesma definição do `db.js`.

Vale para qualquer proposta futura que mexa em `documentos`: ou recria a view junto,
ou o boot quebra. O teste `scripts/propostas/testar-p1-comportamento.js` roda o
`ensureReady()` depois das propostas exatamente para pegar isso.

## Como testar (banco descartável, nunca produção)

```
DATABASE_URL=postgres://.../banco_descartavel node scripts/propostas/testar-propostas.js
#   aplica cada forward 2x (idempotência) e depois o rollback, conferindo que o
#   schema volta ao estado inicial. Recusa qualquer host que não seja local.
#   --so-forward deixa as propostas aplicadas, para os testes de comportamento.
```
