# Portal de Cadastro — Auditoria e diagnóstico único (Etapa 1)

Data: **21/12/2026** · Worktree: `feature/cadastro-fechamento` (a partir de `origin/main` `373c6bf`) · **Somente leitura.**

**Como foi feito.** Consultas `SELECT`/catálogo ao vivo nos dois projetos Supabase (Cadastro `ctlymegxsnwsqpabkhwd`; espelho TORRE_OPERACIONAL `vmrceadjukleoovrxuso`, só leitura), listagem do bucket `cadastros`, advisors de segurança e leitura de trechos do código. **Não** subi o servidor, **não** abri `DATABASE_URL` de produção pela aplicação, **não** chamei Datapar, Rodopar, BRK, OpenTech nem gerenciadora, **não** chamei a API com chave anon, **não** gravei nada. Nenhum CPF, nome ou anexo foi impresso: dados pessoais foram casados em memória por padrão (dígitos/regex) devolvendo **só contagens**.

Este arquivo **não repete** o walkthrough de código de `DIAGNOSTICO.md` (18/12) nem o desenho de `integracoes/saida-de-dados.md`. Ele **confirma os números ao vivo**, mostra o **delta** desde 18/12 e fecha os 10 pontos pedidos.

---

## 0. Manchete — ler antes de tudo

**A exposição "PRIORIDADE ZERO" já está corrigida em produção.** As duas views que o briefing marcou como `SECURITY DEFINER` com grant a `anon`/`authenticated` hoje estão assim no banco de produção (catálogo `pg_class`):

| View | `security_invoker` | ACL (grants) |
|---|---|---|
| `public.vw_documentos` | **true** | só `postgres` e `service_role` |
| `public.vw_teste_pratico_respostas` | **true** | só `postgres` e `service_role` |

Não há mais grant para `anon` nem `authenticated`, e o advisor de segurança **não lista mais** `security_definer_view` nem exposição dessas views (só restou `rls_enabled_no_policy`, nível **INFO**, em 21 tabelas — esperado, porque o app conecta por `pg` direto como `postgres`/`service_role`, não pela API PostgREST). Isso bate com o commit `7921a38` ("db: fecha as views do schema public a cada boot — security_invoker + revoke"), que **já subiu para produção** (está em `main`).

**Consequência:** o item P1(0) do plano deixa de ser "corrigir" e passa a ser "**verificar/validar** que a correção está no `db.js` que roda a cada boot e não regride" (o espelho DDL reaplica a cada cold start; precisa garantir que o `REVOKE`/`security_invoker` está lá e é idempotente). Confirmo isso na Etapa 3. **Nada mais a fazer em produção agora.**

---

## 1. Números do briefing (18/12) × confirmados ao vivo (21/12)

Todos confirmados por consulta. O fluxo do Forms **segue vivo**: durante esta própria sessão o total subiu de 809 → 810 e a BRK de 1.077 → 1.130.

| Métrica | Briefing (18/12) | **Confirmado (21/12)** | Nota |
|---|---|---|---|
| Solicitações (total) | 802 | **810** | +8; última `criado_em` = 21/12 14:12 |
| origem `forms` / `portal` | 800 / 2 | **808 / 2** | — |
| Status | 420 pend / 357 apr / 25 repr | **412 pend / 370 apr / 27 repr** | rótulos reais: `pendente`/`aprovado`/`reprovado` (masculino). Não existe `aprovada`/`reprovada` |
| `tipo_pesquisa` nulo | todas | **810/810 nulo** | confirmado |
| `origem_id` nulo | todas, inclusive forms | **810/810 nulo** | confirmado (causa no §3) |
| Distintos por (email, assunto, detalhes) | 801 p/ 802 | **808 p/ 810** | ~1–2 duplicatas por conteúdo |
| Solicitações com anexos | 793 | **800** (sharepoint) / **0** supabase | — |
| Total de anexos | 4.529 | **4.582** (ocorrências de `"url"`) | todos em `jomedlog-my.sharepoint.com` |
| Aprovadas sem anexo | 7 | **7** | confirmado |
| `documentos` | 44 (39 RDO + 5 cand.) | **42 — todas `RESULTADO_RDO`** | as 5 de candidato **sumiram**; hoje 100% RDO, origem `nativo`, provedor `supabase`, bucket `cadastros` |
| `documentos` com validade | vazia | **0/42 com validade** | confirmado |
| `documentos` com vínculo | sem vínculo | **0/42** com condutor/veículo/proprietário | confirmado |
| Objetos no bucket `cadastros` | 56 (12 órfãos) | **54 (12 órfãos; 0 registro sem objeto)** | §2 |
| Nativos quase sem uso | agreg 0, cand 1, cond 2, veíc 5, prop 2 | **agreg 0, cand 0, cond 2, veíc 5, prop 2, solicitacao_cadastro 2, testes_praticos 0** | sem `schema_version` |
| `decisoes` por cliente | SHOPEE 343 / ML 305 / AMZ 103 / JOMED 15 / BAYER 14 | **SHOPEE 356 / "mercado" 315 / AMZ 103 / JOMED 16 / BAYER 14** | 460 solicitações com `decisoes` preenchido |
| `rdo_aprovado` = 1 / = 0 | — | **486 / 39** | os 39 reprovados de RDO batem com o volume histórico de `RESULTADO_RDO` |
| Pendentes +30d / +90d | 362 / 296 | **362 / 304** | confirmado |
| `atendimentos` | 730 (713 abertas +1d) | **744 — 744 com `saiu_em` nulo** (738 abertas +1d) | **0** com `saiu_em` preenchido; 587 solicitações distintas |
| `pendente` com `finalizado_em` | 37 | **37** | incoerência confirmada |
| `aprovado`/`reprovado` sem `finalizado_em` | — | **0 / 0** | finalização só é gravada na decisão |
| Usuários | 6 admin + 4 resp | **6 admin + 9 responsavel = 15** | não existe papel "cadastrador" nem filial (check do `papel` não tem esses valores) |
| Blacklist | — | **34 ativas, 0 liberadas** | — |
| `pesquisa_brk` / `_chamadas` | ~935 / 20 | **1.130 / 537** | cresce rápido; última consulta 21/12 14:40 — **em uso ativo**. `apto` true 860 (todos com validade) / false 270 |
| `motoristas_wr` | 15.379 | **15.379** | carga única; PK = `cpf`; traz telefone/celular e advertências |

**Tabela nova não citada no briefing:** `public.motorista_contato` (0 linhas; só `id_tms, nome, telefone`; alimentada pela coleta eLog, lida pelas Sugestões). Sem CPF. Fora do escopo desta rodada, mas registrada.

---

## 2. Storage — bucket `cadastros` e os 12 órfãos

- **54 objetos**; **42** casam 1:1 com `documentos.caminho`; **12 órfãos** (objeto sem registro); **0** registros sem objeto.
- **Causa provável (confirmada por padrão de caminho):** há **duas convenções** de caminho no bucket.
  - Registrados (42): `terceiro/<faixa>/<id_NOME_CPF>/<arquivo>` — profundidade 4, pasta-raiz **minúscula** `terceiro`. É o esquema atual de `src/storage.js`, e **embute nome e CPF no caminho** (risco de dado pessoal, §10).
  - Órfãos (12): `CADASTROS/<…>/<arquivo>` — profundidade 3, pasta-raiz **MAIÚSCULA** `CADASTROS`. Convenção **antiga/abandonada**, anterior ao fluxo de registro atual; os uploads nunca foram gravados em `documentos`.
- **Os 12 órfãos** (sem nome/CPF — só metadado seguro): todos sob `CADASTROS/`, profundidade 3, datados de **26/08 a 26/09/2026**, tipos pdf (8), png (3), jpeg (1), tamanhos de ~47 KB a ~640 KB. São evidências antigas que ficaram "soltas": entram na rotina de conciliação do P1 (adotar, mover ou descartar — decisão da Etapa 2, item h).

---

## 3. Entrada do Forms — por que `origem_id` é sempre nulo

O caminho é `Power Automate → POST /api/forms/webhook` (`server.js:2394`). O handler:
1. Exige `FORMS_WEBHOOK_SECRET` e compara o header `x-webhook-secret` em **tempo constante** (`segredoConfere`) — ok.
2. Normaliza corpo (aceita JSON como objeto **ou** string), exige `solicitante_email` e `assunto`.
3. Reúne como anexos **qualquer** campo cujo nome comece com `anexo` (`/^anexo/i`).
4. Chama `solicitacoes.registrarDoForms({…, origem_id: b.origem_id})` (`server.js:2475`).

**O dedup existe e está correto** (`src/solicitacoes.js:403-410`): se `origem_id` vier, busca `buscarPorOrigemId` e, havendo, **não grava** (`duplicada=true`); há inclusive índice único parcial `idx_solic_origem_id … WHERE origem_id IS NOT NULL` (`db.js:369`). **A causa de 810/810 nulos é a ENTRADA**: o fluxo do Power Automate **não envia o campo `origem_id`** (o ID da resposta do Forms não é mapeado no corpo). O portal está pronto; a lacuna é na configuração do Power Automate. Enquanto `origem_id` for nulo, o dedup **nunca** dispara e um reenvio do mesmo fluxo entra como linha nova (as ~1–2 duplicatas por conteúdo do §1).

**Correção (P1):** (a) pedir ao dono do fluxo que inclua o ID da resposta do Forms como `origem_id`; (b) como rede de segurança no servidor, derivar uma **chave idempotente determinística** quando `origem_id` faltar (ex.: hash de email+assunto+detalhes+data), para o índice único barrar o reenvio. Decisão de forma na Etapa 2 (item f).

**Risco de dado pessoal no log (confirmado, `server.js:2444`):** no caminho de erro 400 (faltou campo obrigatório), grava-se `raw_amostra` = 400 primeiros caracteres do corpo cru no `console.warn`. O corpo cru pode conter nome/CPF/link de anexo. O comentário já explica que fica só no log (não na resposta), mas **log não é lugar de dado pessoal** — entra no P1 (§10).

---

## 4. Armazenamento de documento — atomicidade

- **Onde cada documento vive hoje:**
  - **Forms (origem `forms`):** 100% no **SharePoint** (`jomedlog-my.sharepoint.com`), referenciado só por URL dentro de `solicitacoes.anexos` (texto JSON). **Nada** desses no Supabase.
  - **Nativo (origem `nativo`):** só os **42 `RESULTADO_RDO`**, no bucket `cadastros`, registrados em `documentos`. É o único tipo que hoje passa pelo Storage.
- **Atomicidade:** o upload é direto do navegador por URL assinada (`src/storage.js`), e o registro em `documentos` é um `INSERT` **separado**, após o upload. Não há transação cobrindo "objeto no Storage + linha em `documentos`" (são sistemas diferentes — Storage e Postgres). Hoje a janela de inconsistência se materializa exatamente como os **12 órfãos** do §2 (objeto sem registro). O caminho inverso (registro sem objeto) está em **0**. **P1 precisa** de compensação/conciliação, não de transação distribuída: registrar intenção antes, confirmar depois, e varrer órfãos periodicamente.
- `docs/PEDIDO-TI-APP-REGISTRATION.md` (registro do app no Azure, Sites.Selected) resolveria **ler/gravar no SharePoint via Microsoft Graph** — necessário se a decisão (Etapa 2, item c) for **copiar** os anexos do Forms para o Supabase como evidência até a formalização. Sem ele, os anexos do Forms seguem só como link no SharePoint.

---

## 5. Acompanhamento — por que o estado fica incoerente

- **`saiu_em` nunca é gravado (744/744 nulo).** A função `atendimentos.sair()` (`src/atendimentos.js:165`) existe e está ligada **só** à rota `DELETE /api/<modulo>/atendimentos/:id` (`server.js:1286`) — uma ação **manual e explícita** ("sair do cadastro"). **Nada** chama `sair` ao aprovar, reprovar ou finalizar. Na prática ninguém clica "sair": assume, decide e segue. Resultado: todo atendimento fica **aberto para sempre**. A métrica "quem está com o cadastro agora" (`saiu_em IS NULL`) fica inflada; o protótipo de Acompanhamento já reconhece isso (`public/v2/acompanhamento.js:448`).
- **37 `pendente` com `finalizado_em`:** `finalizado_em` é escrito junto da decisão, mas o `status` pode ter voltado a `pendente` depois (decisão/RDO/revisão são **sobrescritos**, não versionados — não há máquina de estados). Daí a incoerência.
- **Não há máquina de estados nem histórico:** `decisoes`, `rdo_*` e `revisado_*` são colunas sobrescritas em `solicitacoes`. A decisão é **por cliente** (`decisoes` JSON com chaves SHOPEE/MERCADO/AMAZON/…), **não** por gerenciadora nem por item (motorista/veículo) — por isso o quadro "Gerenciadoras" do protótipo não tem dado no banco.
- **Telas × banco:** o histórico de atendimento que a tela mostra (`janela-solicitacao.js:142`) exibe `entrou_em`/`saiu_em`; como `saiu_em` é sempre nulo, toda linha aparece como "ainda dentro".

---

## 6. Envios — confirmação de que não há saída

Confirmado: **o portal só tem ENTRADA.** Não existe `evento_saida`/`destino_saida`/`entrega_saida` (desenho em `saida-de-dados.md`, não aplicado), não há outbox, não há cron (`vercel.json` sem `crons`), não há despachante. A BRK (`src/pesquisa-brk.js`) é **consulta de validade** de entrada, não envio de cadastro, e roda sob flag. `motorista_contato` e `motoristas_wr` são **cargas de leitura** (coleta/WR), não saídas. Nada do portal escreve em sistema externo hoje.

---

## 7. Protótipo × real, stack, perfis (resumo — detalhe em `DIAGNOSTICO.md` §1-2 e `ESTADO-VISUAL.md`)

Sem repetir o walkthrough de 18/12. Confirmações relevantes para o plano:
- **Stack/local:** Node+Express, sessões no Postgres, front HTML/CSS/JS em `views/`+`public/`. Sem lint/build/test runner além de `src/testar-validacao.js`. **Subir o servidor hoje = banco de produção** (sem `DATABASE_URL` o boot para em `db.js:66`). Testar exige **Postgres efêmero** (o schema sobe em PG 17 vazio) — Etapa 4.
- **Perfis (check real do `usuarios.papel`):** `admin, responsavel, responsavel_terceiro/_agregado/_candidato, terceiro, agregado, candidato, solicitante`. **Não existe "cadastrador" nem filial** — nenhuma coluna de filial em `usuarios` nem em `solicitacoes`. É pergunta da Etapa 2 (item a).
- **Gap-chave do protótipo:** Acompanhamento unificado, quadro por **destino/gerenciadora** e **ficha assistida por destino** não existem no real — são peças novas (P2/P3).

### Formulários e campos (ponto 7)
A configuração é dirigida por dados (`cfg_campos` 35, `cfg_documentos` 22, `cfg_operacoes` 9, `cfg_documento_operacao` 4), com `escopo` ∈ {solicitacao, geral, motorista, veiculo, carreta}. O que o **Datapar/Rodopar (IT-TRF-012)** exige e o que o portal já tem está mapeado em `DIAGNOSTICO.md §3.3` (não reproduzo). **Como o Datapar poderia receber dados** (API? importação em lote? digitação?) **não está documentado em lugar nenhum** — vira **pergunta para você** (Etapa 2) e premissa do conector "Manual assistido" (único real nesta rodada). A lista "a levantar com o Tráfego" de `DIAGNOSTICO.md §3.3` continua válida (campos obrigatórios por gerenciadora, mapa cliente→gerenciadora, chassi/RENAVAM/eixos, regras não achadas no vault).

---

## 8. Datapar como mestre — o que o espelho traz e taxa de casamento

Espelho em TORRE_OPERACIONAL (`vmrceadjukleoovrxuso`, só leitura; **projetos separados — sem join por SQL**, ligação só por HTTPS):

| Tabela (espelho) | Linhas | Frescor (`max atualizado_em`) | Conteúdo | Serve de mestre p/ |
|---|---|---|---|---|
| `public.cadastro_veiculos` | **598** (598 placas distintas) | **21/12 (hoje)** | placa, tipo, marca, modelo, proprietario, ano, **renavan, chassi, rntrc**, frota, classe, situacao | **Veículo** (RENAVAM/chassi/RNTRC) — fresco |
| `public.opentech_cadastros` | **2.636** (2.634 CPF) | **19/12** | cpf_motorista, motorista, **data_expiracao**, vinculo, unidade | **Validade de pesquisa OpenTech** (gerenciadora, não Datapar) |
| `public.motoristas` | **0** | — | cpf, nome, cliente (sem CNH) | **VAZIA** — não há espelho de motorista do Datapar utilizável hoje |

**Achado decisivo:** o espelho cobre **veículo** (fresco) mas **não** motorista — a tabela `motoristas` está vazia e seu esquema nem tem CNH. Logo, "casar solicitação × Datapar por CPF de motorista" **não tem fonte no espelho hoje**. A fonte prática de motorista com CPF que existe é a `motoristas_wr` (15.379), **dentro do próprio projeto Cadastro** (carga única WR/Datapar de 18/12).

**Taxa estimada de casamento (só contagens, CPF extraído de `detalhes` por regex, nunca impresso):**
- **750 / 810** solicitações têm um CPF recuperável em `detalhes` (**~92,6%**); 724 CPFs distintos.
- Desses distintos: **639** casam com `motoristas_wr` (**~88%**) e **618** com `pesquisa_brk`.
- Por **placa**: o casamento é limitado hoje porque as placas do Forms moram em `detalhes` (texto livre, extração ruidosa); só 2 solicitações nativas têm placa estruturada em `solicitacao_cadastro`. O espelho tem 598 placas para cruzar quando a extração existir.

**O que o fluxo precisa para registrar "formalizada no Datapar":** hoje **não existe** esse estado. Falta (i) coluna/estado `id_datapar` + estado `formalizada_no_datapar` na solicitação; (ii) uma marcação manual do cadastrador (até o conector existir); (iii) opcionalmente, reconciliação com `cadastro_veiculos` (placa) e, quando houver espelho de motorista, por CPF. Entra no P1/arquitetura B.

---

## 9. Mapa "campo × quem é o mestre" (Torre de Tráfego)

Conforme a decisão de produto, a API do Cadastro **não** entrega o que o dashboard já espelha do Datapar.

| Dado que a Torre quer | Mestre | Está onde | API do Cadastro entrega? |
|---|---|---|---|
| Veículo (placa, RENAVAM, chassi, RNTRC, tipo) | **Datapar** | espelho `cadastro_veiculos` (fresco) | **Não** — já é do Datapar |
| Motorista mestre (CPF, nome, vínculo) | **Datapar** | espelho `motoristas` (**vazio** hoje) | **Não** (quando o espelho encher) |
| CNH e validade | **Datapar** (formaliza) | **sem fonte confiável** no espelho hoje; `motoristas_wr.vencto_cnh` é apoio | Só como complemento "sem fonte oficial" |
| Validade de pesquisa por gerenciadora | **Cadastro/gerenciadora** | `pesquisa_brk` (BRK); `opentech_cadastros` (OpenTech, no espelho) | **Sim** — BRK é do Cadastro; OpenTech o dashboard já tem |
| Cursos / treinamentos / certificados | ninguém | **sem fonte** | Documentar como "ainda sem fonte" |
| Situação da solicitação (andamento) | **Cadastro** | `solicitacoes` + atendimentos | **Sim** — é o núcleo da API |
| Documentos ainda não formalizados | **Cadastro** | `documentos` + anexos do Forms | **Sim** (metadado, sem caminho/CPF) |
| Proprietário | **Datapar** | espelho | **Não** |

**Não deve entrar na API** (já é do Datapar/dashboard): cadastro mestre de veículo, motorista e proprietário. **Deve entrar:** andamento da solicitação, validade de pesquisa BRK, e o que o Datapar não tem (cursos/certificados quando houver fonte, documentos não formalizados). Vínculo principal = **ID do Datapar** (+ `cpf_hash` como apoio).

---

## 10. Riscos de dado pessoal, dependências e extração

**Dados pessoais (arquivo:linha):**
1. **Caminho do Storage leva nome e CPF** — `terceiro/<faixa>/<id_NOME_CPF>/…` (`src/storage.js`), aparece em URL assinada e em logs de Storage. Mudar exige **mover os 42 objetos** (decisão Etapa 2, item h).
2. **`raw_amostra` no log** — `server.js:2444`, 400 chars do corpo cru no erro 400 (pode ter CPF/nome).
3. **Sem trilha** de quem viu CPF completo ou abriu anexo.
4. **URL assinada de listagem = 1800 s** (`src/documentos.js:258`) vs 600 s no upload — encurtar.
5. `testes_praticos.candidato_cpf` existe (0 linhas hoje) e era a coluna exposta pela view — **view já fechada** (§0), mas a coluna fica como CPF salvo em claro.

**Dependências:** TI (app Azure p/ SharePoint via Graph, se copiar anexos; cofre p/ credenciais de gerenciadora — só por referência a segredo). **Saulo** (dono do `painel-jomed-dashboard`, coletores, `portal_wr`, `src/paineis/elog/**`): qualquer consumo pela API ou mudança lá vira **arquivo de pedido/diff**, não edição. **Tráfego** (lista do §7). **Datapar:** nenhuma chamada nesta rodada.

**Conflito com ramos abertos:** este worktree parte de `main` **limpo**; o trabalho não commitado (BRK, protótipo, `sql/propostas/`) segue em `feature/cadastro-refino-visual`. `main` **já contém** o fechamento das views e as tabelas `pesquisa_brk*`/`motoristas_wr` (a migration 004 e a carga WR já estão em produção).

**Extração segura de `detalhes`/`dados`:** `detalhes` (Forms) é texto semiestruturado; `dados` (agregado/candidato) seria JSON, mas essas tabelas estão **vazias**. A recuperação de CPF por regex funcionou em **~93%** das solicitações — bom indicativo de que o backfill é viável. O backfill (ponto G7 do plano) deve usar **cast tolerante** (nunca falhar o lote por uma linha ruim) e gerar relatório de não aproveitáveis. Taxa de JSON inválido não pôde ser medida porque não há JSON em `detalhes` (é texto); medir no P4 ao desenhar o parser.

---

## O que não fiz

Nenhuma alteração de código, banco ou Storage. Nenhuma migração. Nenhuma chamada externa. Nenhuma chamada à API anon. Nenhum CPF/nome/anexo impresso ou gravado.

---

## Uma decisão pendente (as demais ficam para a Entrevista, Etapa 2)

A manchete (§0) muda a ordem que o briefing fixou: o item "PRIORIDADE ZERO — corrigir as views" **já está feito em produção**. Então, antes de montar o plano:

**Confirma que eu sigo direto para a Etapa 2 (Entrevista), tratando as views como "verificar que o `db.js` mantém a correção" dentro do P1 — em vez de parar para uma proposta de correção que não é mais necessária?**

Aguardando validação.
