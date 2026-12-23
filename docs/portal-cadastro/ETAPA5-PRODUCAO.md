# Etapa 5 — o que entrou em produção

**23/12/2026 — Etapa 5 concluída no banco: as dez propostas do fechamento
entraram.** Registro do que foi aplicado no banco de produção
(`ctlymegxsnwsqpabkhwd`), do que subiu de código, e do que ficou faltando.
Este arquivo é o diário da fase: quem vier depois precisa saber o estado real
do banco, não o estado planejado.

---

## 1. Banco — aplicado e conferido

Cinco propostas entraram, à mão, pelo SQL do Supabase, uma por vez, cada uma
conferida antes da seguinte.

| # | O que entrou | Conferência |
|---|---|---|
| 001 | `solicitacoes.chave_dedup` + índice único **parcial** | coluna existe; índice nasce vazio (nenhuma linha tem valor) |
| 003 | `datapar_id`, `formalizado_em`, `datapar_situacao`, `datapar_origem` + 2 CHECKs | **836** solicitações, **0** sem `datapar_situacao` |
| 004 | `documentos.origem_anexo` + CHECK, com `vw_documentos` derrubada e recriada | view de volta com **31 colunas**, `origem_anexo` presente, `security_invoker = true` |
| 005 | tabela `upload_pendente` + índice | criada, vazia |
| 010 | `schema_version` em `solicitacoes`, `solicitacoes_agregado` e `solicitacoes_candidato` | criada com `DEFAULT 1` |
| 011 | `solicitacoes.estado` + `evento_solicitacao` **append-only** | gatilho e os 2 índices de pé; **51** reprovadas viraram `rejeitada` |
| 012 | configuração: CNH de volta no terceiro (opcional) e 2 códigos duplicados do agregado desligados | **0** documentos gravados com os códigos `CURSO_*` — nada ficou órfão de rótulo |
| 020 | tabela `execucao_destino` + 3 CHECKs + 2 índices | criada, vazia |
| 021 | tabela `outbox_execucao` + 2 CHECKs + 2 índices | criada, vazia (a fila nasce dormindo) |
| 040 | `wr_id` e `origem_valor` em `condutores`, `veiculos` e `proprietarios` | 6 colunas, 3 CHECKs, 3 índices parciais |

Quase nenhuma muda comportamento sozinha: são coluna e tabela novas, vazias.
Houve três escritas em dado, e só três:

- **003** preencheu `datapar_situacao` — `nao_aplicavel` para quem foi reprovado,
  `nao_no_datapar` para o resto. Reprovado não vai para o Datapar, e deixá-lo
  como pendente seria fila que nunca anda.
- **011** marcou como `rejeitada` as **51** solicitações reprovadas. As outras
  785 ficaram em `enviada`, que é o default — o estado real delas é **derivado**
  na leitura por `src/estados.js`, a partir do RDO, das decisões e da
  formalização. A coluna não é uma segunda verdade.
- **012** é a única que o Tráfego vê: ligou o **número da CNH** no terceiro
  (opcional, não obrigatório — tornar obrigatório travaria quem não tem a CNH
  em mãos) e desligou `CURSO_DIRECAO_SEGURA` e `CURSO_ACIDENTE_RODOVIA` no
  agregado, que apareciam como segundo campo de upload para a mesma coisa.
  Desativados, não apagados: se algum anexo tivesse sido gravado com esses
  códigos, apagar deixaria o documento sem rótulo na tela. A conferência
  prévia mostrou **0** documentos com eles, mas a decisão continua certa.

**AVISAR O TRÁFEGO sobre a 012** — é mudança de tela para quem preenche.

### A armadilha da 004, e por que ela não nos pegou

`vw_documentos` é `SELECT d.*`. Acrescentar qualquer coluna a `documentos`
muda a lista de colunas da view, e `CREATE OR REPLACE VIEW` recusa isso. Como
o `db.js` recria essa view **a cada boot**, aplicar só o `ALTER` faria o portal
parar de subir no deploy seguinte — ou seja, a proposta derrubaria o sistema
horas depois, sem ninguém ligar uma coisa à outra.

A proposta derruba e recria a view junto, com a definição idêntica à do
`db.js`. Conferi as duas linha a linha antes de aplicar, e conferi a view
depois. No `db.js` o `ALTER` ficou deliberadamente **antes** do `CREATE VIEW`,
para um banco novo nascer na ordem certa.

---

## 2. Código — no ar

PR #13 "Fechamento do Portal P1–P5" mergeado na `main` (`d18c2bc`), deploy
automático do Vercel. Conferido contra `trafego-cadastro.vercel.app`:

| Verificação | Resultado |
|---|---|
| `/login` | 200 — **o app subiu**, e subir significa que o `ensureReady()` rodou contra a produção sem erro |
| `/api/config-formulario` e `/api/minhas-solicitacoes` | 401 — rotas montadas, sessão (que é tabela no banco) funcionando |
| `/admin/memoria` e `/api/memoria/fontes` | 302 para o login — **o P5 está no ar e protegido** |
| `/admin/inexistente` | 404 — o 302 acima é rota de verdade, não captura genérica |

O boot é o único momento de risco real do deploy, porque é quando o `db.js`
roda o schema inteiro contra a produção. Passou.

---

## 3. O que **não** entrou

As dez propostas do fechamento entraram. Sobrou o que sempre esteve fora:

### Bloco 3 — camada de API até o dashboard

`B_02` a `H_08` (no worktree `C:/dev/TRAFEGO---CADASTRO`) não foram aplicadas.
O `A_01`, que era o único ERRO do advisor, **já estava resolvido**: as duas
views expostas estão com `security_invoker = true` e sem concessão para
`anon`/`authenticated`.

### Escrita sobre dado que já existe

Continuam fora, e cada uma é decisão à parte, não carona de uma fase:

- o **backfill do `H_08`**;
- o **de-para de proprietários** (`scripts/propostas/variantes-proprietario.js`),
  que reescreveria razão social — duas grafias que normalizam igual quase
  sempre são a mesma empresa, e "quase sempre" não é critério para reescrever
  o cadastro de ninguém;
- o **fecho em lote** da formalização no Datapar e dos 744 atendimentos
  antigos, e a **mudança do caminho do Storage** com os 42 objetos existentes
  (decisões (d), (e) e (h) da Entrevista) — todas pedem simulação antes.

## 4. Como conferir o estado do banco a qualquer momento

Só leitura, devolve uma linha por objeto:

```sql
WITH col AS (SELECT table_name||'.'||column_name AS k
               FROM information_schema.columns WHERE table_schema='public'),
     tab AS (SELECT table_name AS k
               FROM information_schema.tables  WHERE table_schema='public'),
     alvo(pacote,objeto,tipo) AS (VALUES
       ('001','solicitacoes.chave_dedup','col'),
       ('003','solicitacoes.datapar_id','col'),
       ('004','documentos.origem_anexo','col'),
       ('005','upload_pendente','tab'),
       ('010','solicitacoes.schema_version','col'),
       ('011','evento_solicitacao','tab'),
       ('020','execucao_destino','tab'),
       ('021','outbox_execucao','tab'),
       ('040','condutores.origem_valor','col'))
SELECT a.pacote, a.objeto,
       CASE WHEN a.tipo='col' THEN (SELECT count(*) FROM col WHERE col.k=a.objeto)
            ELSE (SELECT count(*) FROM tab WHERE tab.k=a.objeto) END > 0 AS aplicado
  FROM alvo a ORDER BY a.pacote, a.objeto;
```

---

**Aguardando validação.**
