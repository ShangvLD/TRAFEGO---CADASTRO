# Etapa 4 — P1 (Correção do que existe): resultado

Data: **22/12/2026** · Worktree `feature/cadastro-fechamento` · **Nada tocou a produção.**

**Como foi testado.** Postgres 19 local e descartável (porta 54329, fora do projeto), banco
`p1_comp` criado e destruído a cada rodada. O schema real vem do `src/db.js` (`ensureReady`),
as propostas são aplicadas por cima, e só então os testes rodam. Dados 100% fictícios: CPF
gerado com dígitos válidos, placas inventadas, e-mails `@exemplo.test`. Não subi o servidor
contra o `DATABASE_URL` de produção, não li `.env`, não chamei Datapar, Rodopar nem
gerenciadora. Nenhum dado pessoal aparece em log, caminho ou saída de teste.

## Resultado

| Suíte | O que cobre | Resultado |
|---|---|---|
| `scripts/propostas/testar-propostas.js` | forward 2× (idempotência) + rollback das 4 propostas | **15 PASS / 0 FAIL** |
| `scripts/propostas/testar-p1-comportamento.js` | o comportamento do código mudado, P1.0 a P1.6 | **25 PASS / 0 FAIL** |
| `npm run testar-validacao` (existente) | regressão da validação compartilhada | **139 PASS / 0 FAIL** |

Além disso: depois de aplicadas as propostas, o `ensureReady()` do `db.js` roda de novo
**sem erro** — é o teste que prova que o portal ainda sobe no deploy seguinte.

## O que foi feito, item por item

| Item | Situação | Onde |
|---|---|---|
| P1.0 views expostas | **verificado** (já corrigido em produção em 18/12) | teste de regressão: nenhum grant para anon/authenticated, todas as views `security_invoker` |
| P1.1 dedup do webhook | **feito** | `chave_dedup` (proposta 001) + `src/solicitacoes.js`; `origem_id` continua tendo prioridade |
| P1.2 dado pessoal em log e URL | **feito** | `raw_amostra` saiu do log (`server.js`); URL assinada de listagem de 1800 s → 600 s |
| P1.3 upload atômico e conciliação | **feito** | `upload_pendente` (proposta 005), intenção gravada antes do PUT e apagada no registro; `conciliar-orfaos.js` ganhou modo de adoção |
| P1.4 fechamento de atendimentos | **feito** | `encerrarDaSolicitacao` nos **quatro** caminhos de desfecho (decisão por cliente, decisão direta do terceiro, decisão de módulo, RDO reprovado) + script do passivo |
| P1.5 coerência status × finalizado_em | **nada a corrigir** | confirmado que os 55 casos são `parcial` legítimo; virou teste de regressão |
| P1.6 formalizada no Datapar | **feito** | proposta 003 + `registrarFormalizacao`/`desfazerFormalizacao` + rotas + bloco na tela do cadastrador |
| P1.7 retenção de anexos | **encaixe pronto** | proposta 004 (`origem_anexo`) + `RETENCAO-ANEXOS.md`; nenhum arquivo copiado |

## Dois achados que o teste trouxe

**1. A proposta 004 derrubaria o portal no deploy seguinte.** A view `vw_documentos` é
`SELECT d.*, ...` sobre `documentos`, e o `db.js` a recria a cada boot com
`CREATE OR REPLACE VIEW`. Acrescentar a coluna `origem_anexo` muda a ordem das colunas da
view, e o PostgreSQL recusa (`cannot change name of view column "condutor_efetivo" to
"origem_anexo"`). Resultado: o `ensureReady()` falharia e o aplicativo não subiria. A
proposta agora derruba e recria a view com a mesma definição do `db.js`. **Vale para
qualquer mudança futura em `documentos`.**

**2. Solicitação nova nasceria sem grupo do Datapar.** A proposta 003 preenchia
`datapar_situacao` só nas linhas existentes; toda entrada nova do webhook ficaria nula e os
três grupos não fechariam com o total. Corrigido com `DEFAULT 'nao_no_datapar'` na coluna,
mais `ajustarSituacaoDatapar` no código: reprovar move para `nao_aplicavel`, e sair do
reprovado volta para `nao_no_datapar` — **sem nunca mexer em quem já está `no_datapar`**,
senão desfazer uma reprovação apagaria uma formalização real.

## Decisões de implementação que vale você saber

- **`upload_pendente` é tabela separada, não coluna em `documentos`.** Uma coluna
  `situacao='pendente'` obrigaria toda leitura de documento (em cinco arquivos) a filtrar a
  linha pendente, e esquecer um lugar mostraria um anexo que talvez nem exista. A tabela à
  parte é aditiva: nenhuma consulta de hoje muda.
- **A rede de segurança nunca derruba o envio.** Se a proposta 005 não estiver aplicada, a
  gravação da intenção falha em silêncio (um aviso no log, uma vez) e o upload segue normal.
  O mesmo vale para a marcação do Datapar sem a proposta 003: a rota responde explicando, em
  vez de estourar.
- **Voltar uma decisão para "pendente" não reabre o atendimento.** Quem for atender entra de
  novo, e o histórico guarda as duas passagens — que é o que a pergunta "quem mexeu neste
  cadastro" precisa.
- **Reprovada nunca formaliza**, nem pela tela nem pela rota: é regra sua, aplicada no
  servidor.

## O que NÃO foi feito

- **Nada aplicado em produção.** As propostas 001, 003, 004 e 005 continuam só como arquivo;
  os três scripts de dados (`conciliar-orfaos`, `fechar-atendimentos-historico`,
  `fechar-formalizadas-lote`) só foram rodados em **simulação**, e no banco descartável.
- **Nenhum commit, push ou PR.**
- **Caminho do Storage sem nome e CPF** (item h da Entrevista) ficou fora: mover os objetos
  existentes é operação sobre arquivo em produção, e entra na Etapa 5, junto com a
  reorganização do Storage.
- **Módulos agregado e candidato não têm formalização no Datapar**: as colunas da proposta
  003 estão em `solicitacoes`, que é a tabela do terceiro e do Forms. Quando o modelo de
  dados desses módulos for decidido (pendência herdada da Etapa 1), a marcação os alcança.
- **Captura em tema escuro** não foi feita porque o portal não tem tema escuro hoje.

## Para rodar de novo

```
# 1) Postgres descartável de pé (porta 54329)
# 2) banco do zero + schema + propostas + testes:
DATABASE_URL=postgres://.../p1_comp node scripts/propostas/testar-propostas.js --so-forward
DATABASE_URL=postgres://.../p1_comp node scripts/propostas/testar-p1-comportamento.js
```

---

**Aguardando validação.**
