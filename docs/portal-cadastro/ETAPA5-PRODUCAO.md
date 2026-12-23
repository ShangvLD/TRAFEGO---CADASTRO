# Etapa 5 — o que entrou em produção

**23/12/2026.** Registro do que foi aplicado no banco de produção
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

Nenhuma delas muda comportamento sozinha: são coluna e tabela novas, vazias.
O único `UPDATE` de dado foi o da 003, preenchendo `datapar_situacao` —
`nao_aplicavel` para quem foi reprovado, `nao_no_datapar` para o resto.
Reprovado não vai para o Datapar, e deixá-lo como pendente seria fila que
nunca anda.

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

### Propostas pendentes

| # | O que é | Consequência de estar faltando |
|---|---|---|
| 011 | `solicitacoes.estado` + `evento_solicitacao` append-only | o histórico do P2 e as **anotações do P5** (duplicidade conferida, renovação recusada) não têm onde gravar — o código tolera e segue sem registrar |
| 020 | tabela `execucao_destino` | o P3 não tem onde guardar o resultado por destino |
| 021 | tabela `outbox_execucao` | a fila (que nasceria dormindo) não existe |
| 040 | `wr_id` e `origem_valor` nas três tabelas de cadastro | a **proveniência** não grava e a medida "proprietário vindo da fonte" aparece como *indisponível* |
| 012 | configuração do formulário | o número da CNH continua desligado no terceiro, e o agregado segue com dois campos de upload duplicados |

**Nada disso quebra o que está no ar.** Foi escrito para tolerar a ausência:
sem a coluna, a funcionalidade fica quieta em vez de estourar. Mas boa parte
do que acabou de subir está inerte até essas propostas entrarem.

A 012 é a única que o Tráfego vai ver na tela, e merece aviso ao time antes.

### Espelho do `db.js`

As cinco aplicadas foram espelhadas em `src/db.js` e movidas para
`sql/propostas/aplicadas/`, mas esse commit **não entrou no PR #13** — ele
ficou de fora do merge por questão de minutos. Enquanto não entrar na `main`,
produção está correta, mas **um banco novo nasceria diferente dela**.

### Bloco 3 — camada de API até o dashboard

`B_02` a `H_08` (no worktree `C:/dev/TRAFEGO---CADASTRO`) não foram aplicadas.
O `A_01`, que era o único ERRO do advisor, **já estava resolvido**: as duas
views expostas estão com `security_invoker = true` e sem concessão para
`anon`/`authenticated`.

O `H_08` traz backfill e, como o de-para de proprietários, continua fora:
escrever em cima de dado existente é decisão à parte, não carona de uma fase.

---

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
