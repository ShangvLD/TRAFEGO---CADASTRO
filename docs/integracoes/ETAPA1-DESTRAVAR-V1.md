# Etapa 1 — Destravar o v1 (diagnóstico, somente leitura)

Data: 23/12/2026 · **Nada de código, nada aplicado.** Resposta ao pedido do Victor (lado do
Painel JOMED). Base: `api-dashboard-v1.md`, `DIAGNOSTICO-API-DASHBOARD.md` (18/12),
`ETAPA4-RESULTADO-TESTES.md`, `sql/propostas/A..H`, e **medição ao vivo** por SELECT no Supabase
do Cadastro (`ctlymegxsnwsqpabkhwd`) em 23/12/2026. Nenhum dado pessoal aparece aqui — só
contagens, nomes de campo e `wr_id` (id interno do Datapar, não-pessoal).

---

## Resumo (o que mudou desde o diagnóstico de 18/12)

1. **O furo das duas views já está fechado em produção.** Medido hoje: `vw_documentos` e
   `vw_teste_pratico_respostas` estão `security_invoker=true` e **sem nenhum grant** a
   `anon`/`authenticated`/`public`. A premissa do pedido ("furo aberto desde 17/12, nada
   aplicado") **não vale mais**. A proposta `A_01` como arquivo nunca foi aplicada, mas o
   **objetivo dela entrou** pelo fluxo do fechamento (decisão (l), commit `7921a38`). Não há
   janela aberta hoje. Isso derruba a parte mais urgente do pedido.

2. **A ligação por CPF é melhor do que o seu achado — e mora do NOSSO lado.** Você mostrou que o
   Painel tem CPF e pode calcular `cpf_hash` sozinho (correto, e tira a dependência do Rodopar).
   Só que o Supabase **do Cadastro** já carrega `motoristas_wr` (15.417 motoristas, **todos com
   CPF distinto**, com `wr_id` = o ID do Datapar). Logo o Cadastro resolve **CPF → ID Datapar por
   join local**, sem Rodopar e sem casar por nome: dos 773 históricos com CPF no texto, **687
   (89%) casam em `motoristas_wr`**. É ligação exata, não os 65% por nome.

3. **As propostas A..H (camada de API) continuam todas fora**, exceto o efeito de A. O schema
   `api_cadastro` não existe; não há `public_id`/`cpf_hash`/carimbos em `condutores`/`solicitacoes`.
   E atenção: o banco de produção **mudou** desde a auditoria de 18/12 (entraram as 10 propostas do
   fechamento, 001–040). A..H precisam ser **revalidadas contra o estado novo**, não contra o de 18/12.

4. **Uma pergunta pendente (fim do documento):** qual ID o Painel usa como chave nas janelas
   Documentos/Cursos — o **ID Datapar (`wr_id`)**, que entrego local, ou o **`id_tms` do eLog**,
   que é outro identificador e não casa 1:1 com `wr_id`.

---

## 1. Situação real das propostas A..H

Medido no catálogo hoje (SELECT):

| Proposta | Objetivo | Estado em prod (23/12) | Falta para aplicar |
|---|---|---|---|
| A_01 views | fechar as 2 views expostas | **Objetivo JÁ em prod** (via fechamento, não via o arquivo): `security_invoker=true`, zero grant anon/auth | Nada urgente. O arquivo `A_01` é redundante; manter só como espelho no `db.js` (decisão (l) "verificar que o db.js mantém") |
| B_02 public_id | id externo estável | **Não aplicado** (nenhuma coluna `public_id` no `public`) | Autorizar + rodar (idempotente) |
| C_03 cpf_hash | hash + `id_tms` | **Não aplicado** (nenhum `cpf_hash`/`id_tms` em condutores/solicitações) | idem, depois de B |
| D_04 carimbos | `sync_atualizado_em`/`excluido_em`/`versao` + trigger | **Não aplicado** | idem, depois de C |
| E_05 api_cadastro | schema + views `v1_*` | **Não aplicado** (schema `api_cadastro` ausente) | idem, depois de D |
| F_06 papel/clientes | role + `api_clientes`/`api_acessos` | **Não aplicado** | idem, depois de E |
| G_07 outbox | eventos de saída | **Não aplicado** (fechamento criou outras: `011_eventos`, `021_outbox` — rever sobreposição) | revisar duplicidade antes |
| H_08 backfill | extração de `detalhes`/`decisoes` | **Não aplicado** | idem, depois de F |

Nenhuma A..H está em `sql/propostas/aplicadas/` — essa pasta tem o **outro** fluxo (fechamento,
001–040). Os testes `ETAPA4` (25 PASS) valem como prova de que A..H **aplicam limpas em Postgres
17 efêmero**, mas foram escritos contra o schema de 18/12; com 001–040 já em prod, o teste decisivo
agora é reaplicar A..H **sobre o banco atual** antes de qualquer produção.

## 2. O que o v1 devolveria HOJE, rota a rota (sem otimismo)

Contagens ao vivo (23/12):

| Rota | Fonte "fina" (normalizada) | Fonte "cheia" (espelho Datapar) | Vale ligar agora? |
|---|---|---|---|
| motoristas | `condutores` = **2** | `motoristas_wr` = **15.417** (CPF+`wr_id`+`vencto_cnh`+categoria+status GR) | **Sim, SE a fonte for `motoristas_wr`.** Por `condutores`, não. |
| veiculos | `veiculos` = **5** | `veiculos_wr` = **17.916** | Só depois de decidir a fonte (mesma questão) |
| documentos-vencimentos | `documentos` = **44**, validade preenchida em **0** (situação = `sem_data` 100%) | — | **Não.** Rala e sem validade. Esperar backfill/captura estruturada |
| solicitacoes | **836** (status 100% preenchido: aprovado 533, pendente 252, reprovado 51) | — | **Sim.** É o dado mais sólido |
| solicitacoes/decisoes | **700** com JSON objeto (de 836) | — | **Sim** |
| blacklist | **34** (por `documento` = CPF/CNPJ; `liberado_em` distingue ativo/liberado) | — | **Sim, como indicador booleano por hash** |

Leitura honesta: o que o Painel "quer" nas janelas da Torre (identidade do motorista, vencimentos)
**não vem das tabelas normalizadas** (2 e 5 linhas). Vem, hoje, de duas frentes: (a) **`motoristas_wr`**,
que já é rico e tem inclusive `vencto_cnh`; (b) do **histórico de solicitações** (836), via backfill.
As rotas que valem ligar **primeiro** são `solicitacoes`, `decisoes` e `blacklist` — e `motoristas`
**se** a fonte for o espelho Datapar, não `condutores`.

## 3. Revisão do desenho à luz do CPF (seu item 1)

- **O `nome` pode sair da rota de motoristas.** Com `cpf_hash` + **ID Datapar (`wr_id`)** resolvendo
  localmente a 89%, e o Painel calculando `cpf_hash` do próprio lado, o `nome` só servia de muleta
  para conferência manual por homônimo. Minha recomendação é **remover** `nome` e reduzir exposição
  de dado pessoal — mas a decisão é sua (está na sua lista do item 5).
- **A chave muda de "cpf_hash sozinho" para "ID Datapar + cpf_hash".** Isso bate com a decisão (i)
  do fechamento ("ID do Datapar + `cpf_hash` como apoio"). O `wr_id` é esse ID do Datapar e já é
  resolvível aqui — então o v1 pode entregar o par `{id_datapar, cpf_hash}` pronto, sem o Painel
  precisar casar nada por nome.
- **Ressalva que vira a pergunta pendente:** `wr_id` (ID da GR Datapar) **não é** o `id_tms` do eLog
  (tabela `motorista_contato`, que aqui também existe, com `id_tms`+nome+telefone, **sem CPF**). Se
  as janelas do Painel chaveiam por `id_tms`, falta o salto `wr_id → id_tms`.

## 4. Falta de API em código

Confirmado: **zero.** `grep` por `api_cadastro` e `/api/v1` no repositório → nenhuma ocorrência. A
rota Express/Vercel ainda **não existe**.

Para subir a primeira rota (`/api/v1/motoristas` como prova) é preciso, em ordem:
1. **Camada SQL mínima** aplicada: B (public_id), C (cpf_hash+id), D (carimbos p/ cursor/tombstone),
   E (view `v1_motoristas`), F (role + `api_clientes` p/ a chave). Sem isso não há o que ler com
   contrato estável. *(Alternativa enxuta: um MVP que lê direto com checagem de chave, adiando E/F —
   mas perde cursor/tombstone; não recomendo como destino.)*
2. **Rota + middleware de chave** (comparar `Authorization: Bearer` contra `chave_hash`), paginação
   por cursor `(updated_since, public_id)`, envelope do contrato §2.
3. **Deploy Vercel.** Esforço de código é pequeno; o gargalo é a camada SQL (passo 1), que depende
   da sua autorização e da revalidação contra o banco já mexido pelo fechamento.

## 5. Tombstone (mudança de código, fora do SQL)

Exige o app marcar `excluido_em` em vez de `DELETE` físico. Sítios de DELETE físico que encontrei
(grep escopado em `src/`):
- [`src/documentos.js:403`](../../src/documentos.js#L403) — `DELETE FROM documentos WHERE id = ?`
- [`src/documentos.js:433`](../../src/documentos.js#L433) — `DELETE FROM documentos ... solicitacao_id`
- [`src/solicitacoes.js:627`](../../src/solicitacoes.js#L627) — `DELETE FROM solicitacoes WHERE id = ?`

Não achei DELETE físico de `condutores`/`veiculos`/`proprietarios` (provável substituição em bloco)
nem de `blacklist` (que já usa `liberado_em`, ou seja, **já é soft-delete** — serve de modelo). Um
levantamento completo dos sítios de exclusão é tarefa de implementação, não deste diagnóstico.

## 6. Backfill (arquivo H) — quanto dá para recuperar

Medido ao vivo sobre as 836 solicitações:
- **CPF em texto livre:** 773/836 (92%) têm CPF reconhecível por regex (11 dígitos válidos).
- **Casam no Datapar (`motoristas_wr`):** **687/773 (89%)** resolvem para um `wr_id` por CPF. Esses
  já ganham ID Datapar de graça, sem anexo.
- **Decisões por cliente (JSON):** 700/836 têm objeto JSON válido.
- **Taxa de erro esperada da extração:** ~8% das linhas **sem CPF** no texto (63/836) caem para
  leitura de anexo; o casamento por CPF exato de 11 dígitos tem falso-positivo desprezível (dígito
  verificador + unicidade). O risco real não é regex errado, é a linha **sem** CPF.

## 7. Validade de pesquisa e cursos (janelas Documentos/Cursos da Torre)

- **Validade por gerenciadora: não existe como dado.** O que há é decisão **por cliente/embarcador**
  (`decisoes`), sem validade e sem gerenciadora. Para "pesquisa vencendo/vencida" (que a decisão (g)
  do fechamento diz ser o aviso que interessa) falta **capturar validade na origem** — é mudança de
  **formulário** (o nativo gravar validade por pesquisa) ou de **integração** (a BRK devolve validade
  de motorista — ver `integracao-brasilrisk`).
- **Vencimento de CNH já tem fonte HOJE:** `motoristas_wr.vencto_cnh` cobre os 15.417. A janela
  Documentos poderia mostrar **vencimento de CNH** já, sem backfill — é o item de documento com dado
  real agora.
- **Cursos (MOPP, direção segura): não existe fonte estruturada** (só `documentos.tipo`, 1 MOPP, 1
  cert.). Depende de **captura no formulário nativo** ou de integração que traga curso+validade. Não
  dá para ligar a janela Cursos com dado real hoje.

---

## Pergunta pendente (uma)

As janelas **Documentos** e **Cursos** do Painel chaveiam o motorista por **`id_tms` (eLog)** ou
pelo **ID Datapar (`wr_id`)**? É o que decide o desenho da chave:
- Se **ID Datapar**: o v1 já entrega `{id_datapar, cpf_hash}` resolvido local a 89%, sem Rodopar e
  sem casar por nome — melhor cenário.
- Se **`id_tms` eLog**: ainda falta o salto `wr_id → id_tms`, e aí o seu casamento por nome (65%)
  volta a ser o caminho, ou precisamos de um de-para CPF→id_tms do lado do Painel.

Nada será aplicado nem codificado antes da Etapa 2 e do seu OK.

Aguardando validação.
