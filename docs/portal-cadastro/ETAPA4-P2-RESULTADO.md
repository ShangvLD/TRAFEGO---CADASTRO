# Etapa 4 — P2: modelo canônico, máquina de estados e eventos

**Data:** 22/12/2026 · **Worktree:** `TRAFEGO---CADASTRO-fechamento`, branch `feature/cadastro-fechamento`
**Status:** construído e testado em banco descartável. **Nada aplicado em produção.** Nada commitado, nada enviado.

---

## Como foi testado

Postgres efêmero em `127.0.0.1:54329`, banco `p2_comp` criado e destruído a cada rodada. O roteiro é o mesmo do P1:

1. `ensureReady()` cria o schema que o `src/db.js` cria hoje em produção;
2. todas as propostas de `sql/propostas/` são aplicadas na ordem, duas vezes cada (idempotência);
3. `ensureReady()` roda **de novo** — é o teste de que o app ainda sobe depois das propostas;
4. os testes de comportamento rodam contra esse banco.

Dados 100% fictícios (CPF de exemplo com DV válido, placas inventadas, e-mails `@exemplo.test`). O script recusa `DATABASE_URL` que não seja local.

| Bateria | Resultado |
| --- | --- |
| `scripts/propostas/testar-propostas.js` (forward 2× + rollback, 001–012) | **23 PASS / 0 FAIL** · schema volta exatamente ao estado inicial |
| `scripts/propostas/testar-p2-comportamento.js` (P2.A, P2.B, P2.C) | **44 PASS / 0 FAIL** |
| `npm run testar-validacao` (suíte existente + RENAVAM/chassi/RNTRC) | **154 PASS / 0 FAIL** (eram 139 antes do P2) |

---

## O que ficou pronto

### P2.A — Modelo canônico versionado
- **`src/canonico.js` (novo).** `VERSAO = 1`. `montar()` normaliza na entrada (nome em maiúsculas, CPF/documento/telefone só dígitos, placa pela regra que já existia em `validacao.js`, datas em ISO) e devolve a forma canônica com `condutor`, `veiculos[]` (papel cavalo/carreta), `proprietario` e `vinculo`. `validar()` devolve erro por campo usando o `src/validacao.js` — não tem regra duplicada. `deLinha()` lê o que já está gravado (texto do Forms ou JSON `dados`) para a mesma forma, **preservando o `schema_version` gravado** e devolvendo nulo quando não existe, em vez de fingir versão 1.
- **`sql/propostas/010_schema_version.sql`:** `schema_version integer NOT NULL DEFAULT 1` nas três tabelas de solicitação.
- O `proprietario` já nasce com `origem_valor` (`espelho` ou `digitado`) — é o encaixe do P5, antes de o espelho de veículos existir.

### P2.B — Estados e histórico imutável
- **`src/estados.js` (novo).** Oito estados, transições declaradas (o que não está na tabela não acontece: a tentativa volta como erro e **não grava**), `derivar()` a partir do dado que já existe (RDO, decisões, formalização no Datapar, atendimento aberto) e `sincronizar()` para pôr o estado em dia depois de cada ação.
- **Não é uma segunda verdade.** O estado é derivado dos mesmos dados de sempre; o módulo só registra a mudança. As duas exceções são `pendencia_documento` e `cancelada`, que não têm fonte no dado — existem porque uma pessoa disse. Esses dois são "grudentos": a derivação não os desfaz sozinha, só um desfecho real (rejeitada, aprovada para cadastro, formalizada) passa por cima. Há teste para as duas metades disso.
- **`sql/propostas/011_eventos.sql`:** `evento_solicitacao` append only **de verdade** — um gatilho recusa UPDATE e DELETE na tabela. Histórico que pode ser reescrito não é histórico. Índice único parcial por `chave` dá idempotência (a mesma ação não entra duas vezes).
- **Tolerante à proposta não aplicada:** sem a coluna/tabela, as funções desistem em silêncio com um aviso único no log e o portal segue exatamente como hoje. Isso é o que permite o código ir para produção antes do SQL.

### P2.C — Telas
- **"Caminho deste cadastro"** na janela da solicitação (`public/v2/janela-solicitacao.js` + `views/responsavel.html`): do mais novo para o mais antigo, com estado de origem → destino, quando, quem e por quê. Verificado na tela real (captura abaixo).
- **Validação compartilhada ampliada** (`src/validacao.js`, servido também em `/js/validacao.js`): RENAVAM com dígito verificador (mód. 11), chassi de 17 posições recusando I/O/Q, e RNTRC de 8 dígitos. O chassi **não** tem conferência de dígito — a regra internacional do VIN não vale para o emplacamento brasileiro, e fingir que vale reprovaria chassi bom; está escrito no código.
- **Limpezas de config em `sql/propostas/012_config_formulario.sql`:** reativa `cnh_numero` no terceiro (BRK e Rodopar pedem o número da CNH) e desliga os códigos duplicados do agregado (`CURSO_DIRECAO_SEGURA` e `CURSO_ACIDENTE_RODOVIA`, mantendo os `CERT_`), que hoje mostram dois uploads para o mesmo documento. É mudança de **configuração**, sem espelho no `db.js`.

> Captura conferida na tela real em 22/12 (portal local, banco descartável): o bloco mostra
> `Formalizada no Datapar → Aprovada para cadastro`, `Aprovada para cadastro → Formalizada no Datapar`,
> `Em análise → Aprovada para cadastro` e `Enviada → Em análise`, cada linha com data, autor e motivo.

---

## Dois bugs que o teste pegou

**1. Cadastro sem pesquisa viraria "rejeitada".** A derivação lia `Number(row.rdo_aprovado) === 0`, e `Number(null)` é zero. Como `rdo_aprovado` é nulo enquanto ninguém pesquisou — a maioria dos cadastros —, todos eles entrariam no portal como rejeitados. Corrigido com a checagem explícita de nulo, comentário no código dizendo por quê, e dois testes travando os dois lados (nulo não é reprovação; zero é).

**2. Cadastro aprovado ficava parado em "em análise".** A derivação honrava `status = 'reprovado'` mas não `status = 'aprovado'`, então a decisão do cadastro inteiro só movia o estado por um dos lados. Corrigido: os dois são desfecho.

Um ajuste de leitura veio junto: a linha do histórico dizia "pelo sistema" sempre que a transição era derivada, escondendo quem agiu. Agora mostra o autor quando o evento guardou um — a sincronização é automática, a ação que a causou teve dono, e é exatamente essa a pergunta que o histórico existe para responder.

---

## O que **não** foi feito

- **O protótipo não foi trazido inteiro para as telas.** O P2.C do plano previa reconstruir acompanhamento, formulários e painéis sobre o visual aprovado; nesta rodada entrou só o que o estado e o canônico exigiam (o bloco do ciclo de vida e a validação nova). O resto continua pendente e é trabalho de tela, não de dado.
- **Nenhuma tela ainda escreve pelo `canonico.js`.** O módulo está pronto e testado, mas os formulários continuam gravando como gravavam. Ligar os dois é o passo que vem com a reconstrução das telas.
- **A decisão herdada da Etapa 1 continua aberta:** agregado e candidato ficam em JSON `dados` ou migram para tipado como o terceiro. Enquanto não houver decisão, o canônico esconde a diferença.
- **Sem tema escuro** no portal, então não há captura em modo escuro.
- `package-lock.json` aparece modificado: é o `@libsql/client` sendo marcado como dependência de desenvolvimento, acertando o arquivo com o `package.json` que já dizia isso. Não entra dependência nova.

---

## Propostas de SQL (nenhuma aplicada)

| Arquivo | O que faz | Rollback |
| --- | --- | --- |
| `010_schema_version.sql` | `schema_version` nas três tabelas de solicitação | drop column |
| `011_eventos.sql` | `solicitacoes.estado` + `evento_solicitacao` + gatilho append only | drop trigger, table e column |
| `012_config_formulario.sql` | config: reativa `cnh_numero`, desliga dois códigos duplicados | volta a configuração anterior |

As três são idempotentes, testadas duas vezes seguidas e com rollback verificado contra o retrato do schema.

---

## Como repetir o teste

```sh
# Postgres efêmero já de pé em 127.0.0.1:54329
export DATABASE_URL="postgres://local:local@127.0.0.1:54329/p2_comp"
node scripts/propostas/testar-propostas.js          # propostas: forward 2x + rollback
node scripts/propostas/testar-p2-comportamento.js   # comportamento P2.A/B/C
npm run testar-validacao                            # validação compartilhada
```

---

**Aguardando validação.**
