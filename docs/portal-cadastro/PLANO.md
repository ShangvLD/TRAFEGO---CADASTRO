# Portal de Cadastro — Plano único (Etapa 3)

Data: **21/12/2026** · Revisado em **22/12/2026** (entra o P5; P4 passa a "construído e testado") · Worktree `feature/cadastro-fechamento` (de `origin/main` limpo) · **Sem código nesta etapa.**

Base: `AUDITORIA-E-DIAGNOSTICO.md` (Etapa 1), os dois adendos da mesma rodada (`AUDITORIA-ARMAZENAMENTO-ACOMPANHAMENTO.md`, `AUDITORIA-FORMULARIO-NATIVO.md`) e as decisões da Entrevista (Etapa 2). Ordem de execução: **P1 → P2 → P3 → P5**, cada pacote terminando em "Aguardando validação" na Etapa 4. O **P4 já foi construído e testado** (ver quadro abaixo) e espera só a Etapa 5. Nada é aplicado em produção sem sua autorização **item por item**.

## Convenções deste plano

- **Propostas SQL** ficam em `sql/propostas/NNN_nome.sql`, numeradas, **com bloco de rollback no próprio arquivo** e um teste associado. Elas **não** são aplicadas por si: quando você autorizar, o conteúdo entra no espelho de `src/db.js` (bloco indicado) **ou** roda à mão no SQL Editor. **Editar `db.js` = aplicar em produção** → só com seu OK.
- **Scripts de dados** (conciliação, fecho em lote, storage) ficam em `scripts/propostas/`, sempre com modo **simulação** (mostra o que mudaria) antes do modo real.
- **Nada de dado pessoal** em log, erro, caminho ou exemplo. Exemplos só com CPF fictício válido e placas inventadas.
- O schema novo `api_cadastro` (P4) nasce **fora** do `public`, com role e grants próprios — não depende do bloco `RLS_SQL` que fecha o `public` a cada boot.
- **A base mestre é o Datapar.** O portal não cria tabela mestra de pessoa, veículo ou proprietário: lê espelho e guarda o identificador de lá.

## Estado do P4 (camada de dados para o dashboard) — fora desta fila

Construído e verificado antes desta revisão, no branch de trabalho da API: oito propostas `sql/propostas/A_01..H_08` e `docs/integracoes/ETAPA4-RESULTADO-TESTES.md` com **25 PASS / 0 FAIL** em Postgres 17 efêmero (PGlite), aplicadas 2× e com rollback testado; contrato em `docs/integracoes/api-dashboard-v1.md` e pedido em `docs/integracoes/PEDIDO-SAULO-CONSUMO-CADASTRO.md`. **Nada aplicado em produção.** A proposta A (views expostas) já não é correção pendente — as views foram fechadas em produção em 18/12 (commit `7921a38`, `security_invoker` + revoke); resta garantir que o `db.js` mantenha o fechamento a cada boot. O P4 entra direto na **Etapa 5**, por autorização sua item por item; por isso não se repete aqui como pacote a construir.

---

# P1 — Correção do que existe

**Objetivo:** fechar as incoerências confirmadas na Etapa 1 sem mudar o fluxo manual de hoje. É o único pacote que toca dados antigos.

## P1.0 — Views expostas: VERIFICAR (não corrigir)

Já corrigidas em produção (`db.js`, bloco `RLS_SQL`: fecha todas as views do `public` com `security_invoker=true` + `REVOKE` de anon/authenticated a cada boot; advisor limpo). **Ação:** teste de regressão que, em Postgres efêmero, confirma que após o boot nenhuma view do `public` tem grant para anon/authenticated e todas são `security_invoker`. Sem alteração de produção.

## P1.1 — `origem_id` e deduplicação idempotente do webhook

Decisão (f): chave determinística no servidor; `origem_id` prioritário se vier.

- **SQL `sql/propostas/001_dedup_idempotente.sql`**
  - *Forward:* `ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS chave_dedup text;` + `CREATE UNIQUE INDEX IF NOT EXISTS idx_solic_chave_dedup ON solicitacoes (chave_dedup) WHERE chave_dedup IS NOT NULL;` (o índice de `origem_id` já existe).
  - *Rollback:* `DROP INDEX IF EXISTS idx_solic_chave_dedup; ALTER TABLE solicitacoes DROP COLUMN IF EXISTS chave_dedup;`
  - *Espelho:* bloco "SOLICITAÇÕES" em `db.js`.
- **Código** `src/solicitacoes.js` (`registrarDoForms`, `criar`): com `origem_id`, funciona como hoje; sem ele, calcula `chave_dedup = sha256(email|assunto|detalhes_normalizado|dia)` e tenta inserir — violação do índice único devolve `{duplicada:true}`. A assinatura do webhook em `server.js` não muda.
- **Pedido** `docs/integracoes/PEDIDO-POWER-AUTOMATE-ORIGEM-ID.md`: pedir ao dono do fluxo que mapeie o ID da resposta do Forms em `origem_id` (a raiz do problema). Prioridade baixa: o Forms sai de cena quando o nativo assumir.
- **Testes:** webhook com `origem_id` (duplicado barrado); sem `origem_id` (reenvio idêntico barrado pela chave; dois envios legítimos diferentes entram).

## P1.2 — `raw_amostra` e URL assinada

- **Código** `server.js` (log de erro do webhook): remover `raw_amostra`; manter só `chaves_recebidas`, `tipo_corpo`, `raw_tamanho`, `content_type` — nada do conteúdo. `src/documentos.js`: baixar a validade da URL de listagem de 1800 s para 600 s, igual à de upload.
- **Testes:** unit garantindo que o objeto logado no erro 400 não contém o corpo cru; teste de que a URL de listagem expira em 600 s.

## P1.3 — Upload atômico e conciliação de órfãos

- **Código** `src/documentos.js`/`src/storage.js`: registrar a **intenção** em `documentos` antes do PUT (linha `pendente`) e confirmar depois; o que ficar `pendente` além da janela é candidato a conciliação.
- **Script `scripts/propostas/conciliar-orfaos.js`** (simulação/real): lista objetos do bucket sem linha em `documentos` (hoje 12, todos no formato legado `CADASTROS/`) e registros sem objeto (hoje 0); no modo real **adota** (cria registro) ou **marca para descarte**, conforme regra. Nunca imprime nome nem CPF — só id, tamanho, data e pasta.
- **Testes:** falha no meio do upload deixa estado reconciliável; conciliação idempotente (2× não duplica).

## P1.4 — Fechamento de `atendimentos` (inclusive histórico)

Decisão (e): fecha na decisão/finalização; os antigos em lote.

- **Código** `src/fluxo.js`/`server.js`: ao gravar decisão (aprovado/reprovado) ou formalização, chamar `atendimentos.sair()` para os atendimentos abertos daquela solicitação. O "sair" manual continua valendo.
- **Script `scripts/propostas/fechar-atendimentos-historico.js`** (simulação/real): para os abertos cuja solicitação já foi decidida, grava `saiu_em = finalizado_em/revisado_em`; mostra antes e depois.
- **Testes:** aprovar fecha o atendimento; o lote fecha só os com decisão e deixa em paz os de solicitação ainda pendente.

## P1.5 — Coerência `status` × `finalizado_em` — **sem correção de dado**

**Correção do diagnóstico da Etapa 1 (verificado em produção em 22/12):** os "37 (hoje 55) pendentes com `finalizado_em`" **não são incoerência**. Todas são do caso **`parcial`** (parte dos clientes aprovada, parte reprovada, RDO aprovado). O CHECK de `status` só aceita pendente/aprovado/reprovado, então o status geral `parcial` é guardado como `pendente` e recalculado na leitura a partir de `decisoes`; o `finalizado_em` ali é **legítimo**. A proposta 002 foi **cancelada**.

- **Nada de SQL.** O invariante "`finalizado_em` preenchido ⇔ status geral terminal" já é mantido por `salvarDecisoes` e `registrarRdo`.
- **Teste de regressão:** cenário que decide clientes em `parcial` e confirma `status='pendente'` **com** `finalizado_em`; e que voltar a "aguardando" zera `finalizado_em`.
- A ambiguidade de `status` só desaparece com o status geral explícito da máquina de estados (P2).

## P1.6 — Estado "formalizada no Datapar" + reconciliação + fecho em lote

Decisões (d) e (i). O estado completo é P2; aqui entra só o **marcador**.

**Regra de negócio (Victor, 21/12):** nem toda solicitação vai pro Datapar. As **reprovadas não têm segmento de cadastro** — nunca formalizam. Três grupos explícitos:

| Grupo | Como é derivado | Significado |
|---|---|---|
| **No Datapar** | `datapar_situacao='no_datapar'` (por `datapar_id` ou casamento aprovado no lote) | cadastro existe no Datapar |
| **Ainda não no Datapar** | `datapar_situacao='nao_no_datapar'` | elegível, pendente de formalização |
| **Não vai pro Datapar** | `datapar_situacao='nao_aplicavel'` (status `reprovado`) | recusada, sem segmento de cadastro |

- **SQL `sql/propostas/003_formalizacao_datapar.sql`**
  - *Forward:* `ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS datapar_id text, ADD COLUMN IF NOT EXISTS formalizado_em text, ADD COLUMN IF NOT EXISTS datapar_situacao text;` com check `datapar_situacao IN ('no_datapar','nao_no_datapar','nao_aplicavel')`. Preenchimento inicial: `nao_aplicavel` para `status='reprovado'`, senão `nao_no_datapar`.
  - *Rollback:* drop das três colunas.
- **Marcação manual:** rota e campo na tela do cadastrador para gravar `datapar_id`/`formalizado_em` e mover para `no_datapar`. Reprovar move para `nao_aplicavel`.
- **Script `scripts/propostas/fechar-formalizadas-lote.js`** (simulação/real): casa o CPF extraído de `detalhes` (regex tolerante, nunca imprime CPF) com `motoristas_wr`; para as elegíveis que casam, marca `no_datapar` **de fato**, com marca de origem `lote-WR` para registrar que a prova é indireta. Exclui as reprovadas. A simulação mostra contagens e ids para seu aval antes de gravar.
- **Testes:** reprovada nunca vira `no_datapar`; só elegível que casa é tocada; idempotente; relatório de não aproveitáveis; os três grupos somam o total.

## P1.7 — Retenção de anexos do Forms (só o encaixe)

Decisão (c): só o ponto de encaixe.

- **SQL `sql/propostas/004_anexo_origem.sql`:** `ALTER TABLE documentos ADD COLUMN IF NOT EXISTS origem_anexo text;` (`sharepoint` | `supabase` | `migrado`). *Rollback:* drop column.
- **Doc** `docs/portal-cadastro/RETENCAO-ANEXOS.md`: política proposta, dependente do pedido ao TI (Graph). Nenhuma cópia nesta rodada.

**Árvore P1:**
```
sql/propostas/001_dedup_idempotente.sql            (+rollback)   [feito]
sql/propostas/003_formalizacao_datapar.sql         (+rollback)   [feito]
sql/propostas/004_anexo_origem.sql                 (+rollback)   [feito]
sql/propostas/005_upload_pendente.sql              (+rollback)   [feito]
scripts/propostas/testar-propostas.js              (banco efêmero)      [feito]
scripts/propostas/testar-p1-comportamento.js       (banco efêmero)      [feito]
scripts/propostas/conciliar-orfaos.js              (sim/real)
scripts/propostas/fechar-atendimentos-historico.js (sim/real)
scripts/propostas/fechar-formalizadas-lote.js      (sim/real)
docs/integracoes/PEDIDO-POWER-AUTOMATE-ORIGEM-ID.md
docs/portal-cadastro/RETENCAO-ANEXOS.md
MODIFICAR: src/solicitacoes.js (dedup) · src/atendimentos.js (fecho) · src/documentos.js (URL 600 s,
           intenção antes do PUT) · src/storage.js (caminho opaco) · src/fluxo.js · server.js (log sem corpo cru)
```
**P1 construído e testado em 22/12** — resultado em `docs/portal-cadastro/ETAPA4-P1-RESULTADO.md`: 15 PASS nas propostas, 25 PASS no comportamento, 139 PASS na validação existente, nada aplicado em produção. Dois achados do teste: a proposta 004 derrubaria o boot (view `vw_documentos`) e a 003 deixaria solicitação nova sem grupo do Datapar; ambos corrigidos.

---

# P2 — Protótipo no código real + modelo canônico e estados

**Objetivo:** trazer o protótipo aprovado (`docs/v2/visual-geral/prototipo/v1`) para o real, ligado a dado real, e implantar as arquiteturas A (canônico) e B (estados e eventos). **Sem filial** (decisão a); a solicitação nasce "enviada" (decisão b).

## P2.A — Modelo canônico versionado (arquitetura A)
- **SQL `sql/propostas/010_schema_version.sql`:** `ADD COLUMN schema_version integer DEFAULT 1` nas três tabelas de solicitação, mais a normalização documentada (CPF só dígitos, placa maiúscula sem hífen, datas ISO) aplicada **na gravação**, não no histórico. *Rollback:* drop column.
- **Código** `src/canonico.js` (novo): monta e valida o payload canônico com nomes da JOMED, usado por front e back.
- **Decisão pendente herdada da Etapa 1:** agregado e candidato continuam em JSON `dados` ou migram para tipado como o terceiro. Enquanto não houver decisão, o canônico é a camada que esconde a diferença — nenhuma tela nova lê `dados` direto.

## P2.B — Máquina de estados e eventos imutáveis (arquitetura B)
- **SQL `sql/propostas/011_eventos.sql`:** `evento_solicitacao` (id, solicitacao_id, de, para, motivo, origem {humano|sistema}, quem, em), **append only**. Transições: enviada → em análise → pendência de documento → aprovada para cadastro → em cadastro → formalizada no Datapar; rejeitada; cancelada. Sem rascunho. *Rollback:* drop table.
- **Código** `src/estados.js` (novo): a máquina; toda mudança de `status` ou decisão passa por ela e grava evento. É aqui que o aviso de CPF ou placa com solicitação aberta (P5.4) é aplicado no servidor, e é o que elimina as duas fontes de verdade de hoje (`registrarDecisao` muda `status` sem validar transição).

## P2.C — Telas (protótipo → real)
- **Acompanhamento unificado** (Minhas solicitações e Relatórios numa página; detalhe com fichas e o quadro Etapa + Gerenciadoras): reaproveita `public/v2/acompanhamento.js|css` e `janela-solicitacao.js`. Estados vazio, carregando e erro honestos — "sem dado" nunca vira zero.
- **Formulários terceiro, agregado e candidato:** visual novo sobre `views/cadastro.html` e `views/modulo-formulario.html`, montados de `cfg_campos`/`cfg_documentos`. É aqui que o P5 se pendura.
- **Painéis e janelas:** `views/responsavel.html`, `views/modulo-painel.html`, `views/pesquisa-motorista.html` — fichas espelhando o formulário.
- **Validação compartilhada:** estender `src/validacao.js` (servido em `/js/validacao.js`) com RENAVAM, chassi, ANTT/RNTRC e placa Mercosul sem troca de letras; testes em `src/testar-validacao.js`.
- **Limpezas vindas da auditoria do nativo:** reativar `cnh_numero` no terceiro (BRK e Rodopar usam o número da CNH) e remover os códigos duplicados do agregado (`CERT_` × `CURSO_` de direção segura e de acidente em rodovia), que hoje mostram dois uploads para o mesmo documento. As duas são mudança de **config** (`cfg_campos`/`cfg_documentos`) por `/admin/formulario`, não de schema.

**Árvore P2:**
```
sql/propostas/010_schema_version.sql  [feito]   schema_version nas três tabelas
sql/propostas/011_eventos.sql         [feito]   estado + evento_solicitacao (append only)
sql/propostas/012_config_formulario.sql [feito] cnh_numero de volta, duplicados fora
scripts/propostas/testar-p2-comportamento.js [feito]  44 PASS
src/canonico.js                       [feito]   modelo canônico versão 1
src/estados.js                        [feito]   máquina de estados + histórico
MODIFICAR: src/validacao.js (+testes)  [feito]  RENAVAM, chassi, RNTRC
           public/v2/janela-solicitacao.js [feito] "Caminho deste cadastro"
           views/*.html + public/v2/*.js|css  [pendente] protótipo → real
           src/solicitacoes.js (gravar pelo canônico) [pendente]
```
**P2 construído e testado em 22/12** — resultado em `docs/portal-cadastro/ETAPA4-P2-RESULTADO.md`: 23 PASS nas propostas, 44 PASS no comportamento, 154 PASS na validação, nada aplicado em produção. Dois achados do teste: cadastro sem pesquisa viraria "rejeitada" (`Number(null) === 0`) e cadastro aprovado ficava parado em "em análise"; ambos corrigidos. **Continua pendente no P2.C:** trazer o protótipo inteiro para as telas e ligar os formulários ao `canonico.js`.

---

# P3 — Preparação para o Datapar e destinos (arquiteturas C, D, E, F)

**Objetivo:** deixar caminho e contratos prontos, **sem rede**. Datapar primeiro; BRK e OpenTech/SIL depois (decisão k). Nada real, nada ligado.

## P3.C — Execução por destino
- **SQL `sql/propostas/020_execucoes_destino.sql`:** `execucao_destino` (solicitacao_id, destino, situacao {nao_aplicavel|pendente|em_andamento|cadastrado|erro|rejeitado}, id_externo, data, quem, erro_sanitizado). Quais destinos se aplicam por tipo e vínculo fica em `config/destinos.json`, declarativo. A solicitação só conclui com o Datapar `cadastrado` e as execuções obrigatórias fechadas. *Rollback:* drop table.

## P3.D — Contrato de conector
- **Código** `src/conectores/contrato.js` (`descrever` / `mapear` / `validar` / `executar` / `consultarStatus` / `reconciliar`), `src/conectores/manual-assistido.js` (o único real hoje: ficha na ordem de digitação do destino, copiar por campo e copiar tudo, checklist e marcação de "cadastrado" com id ou protocolo), `src/conectores/stub-datapar.js`, `src/conectores/stub-gerenciadora.js` (BRK e OpenTech, atrás de flag desligada) e `src/conectores/fake.js` (sucesso, erro recuperável, erro definitivo, lentidão, resposta duplicada).
- **Mapeamentos declarativos** `config/mapas/datapar.json`, `brk.json`, `opentech.json`: campo de origem, transformação, obrigatoriedade e valor padrão. Constantes de cada sistema (Filial 1, tipo de carga "Diversos") são regra do conector, não pergunta ao usuário.
- **Lacunas de campo já conhecidas**, que o mapa do Datapar vai expor como "faltando na origem": RENAVAM, tara, lotação, eixos, combustível, município, registro ANTT, datas completas da CNH e IDs de operação. Boa parte delas passa a existir com o espelho de veículos do P5.

## P3.E — Fila e outbox (dormindo) · P3.F — Extrator (encaixe)
- **SQL `sql/propostas/021_outbox_execucao.sql`:** `outbox_execucao` com idempotência por (solicitação, destino, versão do mapa), retry com backoff e limite, dead-letter e trava contra execução dupla. Worker só com o Fake nesta rodada. Feature flags por destino e tipo (desligado | assistido | automático com aprovação | automático); o padrão nasce em **assistido**. *Rollback:* drop.
- **Código** `src/extrator/contrato.js` e `src/extrator/fake.js`: campo extraído entra como **sugestão** destacada para confirmação, nunca como verdade. Sem OCR.

**Árvore P3:**
```
sql/propostas/020_execucoes_destino.sql  [feito]  execucao_destino (+rollback)
sql/propostas/021_outbox_execucao.sql    [feito]  outbox dormindo (+rollback)
src/conectores/contrato.js               [feito]  os seis verbos
src/conectores/manual-assistido.js       [feito]  o único real
src/conectores/stub-datapar.js           [feito]  recusa executar, e diz por quê
src/conectores/stub-gerenciadora.js      [feito]  três travas, BRK e OpenTech
src/conectores/fake.js                   [feito]  cinco cenários
src/conectores/fila.js                   [feito]  ACRÉSCIMO: worker, só com o Fake
src/extrator/{contrato,fake}.js          [feito]  sugestão, nunca verdade
config/destinos.json                     [feito]  OpenTech desligada
config/mapas/{datapar,brk,opentech}.json [feito]  declarativos
scripts/propostas/testar-p3-comportamento.js [feito]  67 PASS
```
**P3 construído e testado em 22/12** — resultado em `docs/portal-cadastro/ETAPA4-P3-RESULTADO.md`: 29 PASS nas propostas, 67 PASS no comportamento, 44 PASS de regressão no P2, 154 PASS na validação. **Nenhuma chamada de rede foi construída**, nenhuma rota nova, nada aplicado em produção. Um achado: a fila ficava de mãos vazias por diferença de relógio entre o Node e o Postgres; o "agora" passou a ser o do banco. **Continua pendente:** nenhuma tela usa isto (depende do P2.C), e o mapa cliente → gerenciadora precisa de confirmação do Tráfego.

---

# P5 — Memória de cadastro (sugestões, anti-duplicidade e renovação)

**Objetivo:** no formulário **nativo**, o usuário escolhe de uma lista vinda do espelho do Datapar em vez de digitar; o sistema mostra o histórico do mesmo motorista ou veículo, evita solicitação duplicada e converte o pedido em renovação. Vale só para o nativo — o Forms da Microsoft não aceita sugestão em tempo real.

## P5.0 — A decisão que organiza o pacote (Victor, 22/12/2026)

**O proprietário vem vinculado ao veículo.** Victor está montando o **robô de veículo**, nos moldes do robô de motorista que já alimenta `motoristas_wr`. Isso resolve a lacuna que a Etapa 1 registrou como "proprietário sem fonte": não haverá cadastro de proprietário separado nem lista própria. O caminho passa a ser:

> o usuário informa a **placa** → o espelho devolve o veículo → o **proprietário vem junto**, já com a grafia canônica do Datapar.

Consequências diretas:
- **Não se constrói** busca de proprietário por nome como fonte primária. A lista de proprietários é **derivada** do espelho de veículos (distinta por documento) e serve para filtro e relatório — nunca para o usuário digitar um nome novo.
- O campo livre "proprietário" do terceiro e do agregado deixa de ser entrada de texto e vira **leitura do que veio da placa**, com um caminho de exceção (P5.3).
- A bagunça medida hoje — 826 respostas preenchidas, **514 grafias distintas**, 29 que nem são nome de proprietário (telefone, CNPJ colado ao nome) e 15 grupos que são a mesma empresa escrita de várias formas — **não é corrigida por mim**. Ela para de crescer quando o nativo assumir, e o histórico vira relatório de de-para para o cadastrador revisar (P5.7).

## P5.1 — Fontes, contrato e o que falta

| Sugestão | Fonte | Estado hoje |
|---|---|---|
| Motorista | `motoristas_wr` (mesmo banco, upsert por CPF pelo robô WR) | **Existe**, 15.379 linhas; a carga precisa virar recorrente |
| Veículo | espelho do **robô de veículo** (em construção por Victor) | **Não existe ainda** — contrato entregue aqui |
| Proprietário | **derivado do veículo**, na mesma linha do espelho | nasce junto com o espelho de veículo |
| `cadastro_veiculos` (TORRE_OPERACIONAL) | leitura, 598 linhas | só frota própria; serve de conferência, não de fonte |

- **Contrato da fonte de veículo** — `docs/integracoes/CONTRATO-ESPELHO-VEICULOS.md` (novo). O portal **só lê**; quem escreve é o robô, como já faz com `motoristas_wr`. Colunas que o portal vai consultar:

  `placa` (chave, maiúscula sem hífen) · `renavam` · `chassi` · `tipo` (cavalo/carreta/outros) · `marca_modelo` · `ano` · `eixos` · `tara` · `lotacao` · `antt_rntrc` · `municipio` · `uf` · **`proprietario_nome`** · **`proprietario_documento`** (só dígitos) · `proprietario_tipo` (PF/PJ) · `wr_id` (identificador do Datapar/WR) · `situacao` · `visto_em` (frescor).

  O mínimo para o P5 funcionar é `placa`, `proprietario_nome`, `proprietario_documento`, `wr_id` e `visto_em`. O resto melhora o mapa do Datapar no P3 e pode chegar depois.
- **Código** `src/memoria/fontes.js` (novo): uma interface e três implementações — `motoristas-wr`, `veiculos-wr` e `ausente`. A `ausente` é escolhida sozinha quando a tabela não existe ou está velha e responde "fonte indisponível" em vez de erro: o formulário segue em digitação livre marcada (P5.9).
- **Frescor sempre visível:** "dados do Datapar de DD/MM" ao lado do campo, vindo de `max(visto_em)`. Dado velho avisa, não trava.

## P5.2 — Busca (rota autenticada)

- **Rota** `GET /api/memoria/busca?tipo=motorista|veiculo&termo=…` (nova, em `src/rotas-memoria.js`): exige login e perfil; mínimo de **3 caracteres** ou documento/placa completos; no máximo **10 resultados**; limite de requisições por usuário; **nunca** devolve a lista inteira.
- **Resposta mascarada:** CPF e CNPJ parciais, sem telefone e sem endereço. O item escolhido grava o **identificador do espelho** (`wr_id`) junto com o valor canônico — é isso que mata a variante de grafia.
- Busca por documento e por nome, **sem acento e sem diferença de maiúscula** (a mesma normalização já usada na tela de Pesquisa GR).
- **Log sem o termo digitado:** só contagem, tipo e usuário.

## P5.3 — Proprietário: o caminho normal e a exceção

- **Normal:** escolhida a placa, o proprietário aparece preenchido e **somente leitura**, com o documento validado (CPF ou CNPJ) e o `wr_id` gravado junto.
- **Exceção:** se a placa não está no espelho, o usuário segue com o proprietário **digitado e marcado como "não encontrado no Datapar"**; o valor é normalizado e a solicitação sai sinalizada para o cadastrador criar o proprietário no Datapar. **Avisa, não bloqueia** — travar aqui emperraria justamente o veículo novo, que é o caso mais urgente.
- **SQL `sql/propostas/040_vinculo_espelho.sql`:** colunas de proveniência nas entidades do nativo — `proprietarios.wr_id`, `veiculos.wr_id`, `condutores.wr_id` e `origem_valor` (`espelho` | `digitado`). É o que permite medir depois quanto do cadastro entrou pela lista. *Rollback:* drop das colunas.

## P5.4 — Duplicidade e histórico

- Ao informar CPF, CNPJ ou placa (digitado ou escolhido), o servidor procura solicitações anteriores — **inclusive as do Forms**, pela extração tolerante de `detalhes` do P4 —, decisões por cliente, RDO e `pesquisa_brk`, e devolve um **resumo seguro**: existe solicitação em andamento (número, data, situação); existe pesquisa anterior (data, situação, validade quando houver).
- **Solicitação em andamento para o mesmo item: aviso forte, com link para acompanhar a existente e confirmação explícita para seguir assim mesmo.** Não bloqueia de saída — o portal ainda está sendo adotado, e um bloqueio cedo demais vira motivo para voltar ao Forms. A trava dura fica como configuração, pronta para ligar quando você quiser.
- **Rota** `GET /api/memoria/historico?cpf=|placa=` (nova), com a mesma autenticação e os mesmos limites da busca.

## P5.5 — Renovação

- Havendo pesquisa anterior, o formulário propõe trocar o tipo para **renovação**, usando o que já existe (`tipo_pesquisa='renovacao'` e `alvo_renovacao`; a renovação já pergunta só o que mudou e lista só documento faltando ou vencido). Confirmação explícita, com opção de recusar e justificativa registrada.
- **Código:** reescrever `acharParaRenovar` (`src/cadastros.js` e `src/pesquisas.js`) para consultar o **histórico de solicitações e o espelho**, em vez das tabelas locais `condutores`, `veiculos` e `proprietarios`, que têm 2, 5 e 2 linhas — a razão de nenhuma renovação ter sido registrada em 828 solicitações.

## P5.6 — Privacidade

O que o solicitante vê depende do perfil. **Nunca** expor motivo de reprovação nem blacklist a quem não analisa cadastro: para esses perfis o resumo diz apenas "fale com o Tráfego". Ninguém consegue varrer a base por tentativa — mínimo de caracteres, teto de 10 resultados, limite por usuário e auditoria de uso sem dado pessoal.

## P5.7 — Histórico existente (relatório, sem corrigir nada)

- **Script `scripts/propostas/variantes-proprietario.js`** (só leitura, só gera arquivo): agrupa por normalização as grafias das respostas já recebidas e escreve `docs/portal-cadastro/DE-PARA-PROPRIETARIOS.md` com contagens e a proposta de de-para para o cadastrador revisar. **Nenhuma correção automática de dado.** Quando o espelho de veículo existir, o de-para pode ser conferido contra ele (placa → proprietário canônico), o que transforma o palpite em casamento.

## P5.8 — Medidas de sucesso (antes e depois)

Grafias distintas por proprietário (hoje 514 para 826 respostas) · percentual de solicitações com proprietário vindo do espelho (hoje 0) · duplicidades evitadas · renovações detectadas (hoje 0 em 828) · tempo de preenchimento.

## P5.9 — Resiliência

Espelho fora do ar ou tabela ainda inexistente: o formulário funciona em **digitação livre marcada** (`origem_valor='digitado'`) e a sugestão volta sozinha quando a fonte voltar. Nenhum caminho do formulário depende de a fonte responder.

**Árvore P5:**
```
sql/propostas/040_vinculo_espelho.sql                  [feito] (+rollback)
src/memoria/fontes.js                                  [feito]
src/memoria/resumo.js                                  [feito]
src/memoria/proveniencia.js                            [feito] (não estava no plano)
src/memoria/anotacoes.js                               [feito] (não estava no plano: a decisão vira histórico)
src/memoria/medidas.js                                 [feito] P5.8
src/rotas-memoria.js                                   [feito] POST, não GET: CPF não entra em URL
public/v2/memoria-cadastro.js / .css                   [feito]
public/v2/memoria-medidas.js + views/admin-memoria.html [feito] P5.8, só admin
scripts/propostas/variantes-proprietario.js            [feito] só leitura, gera arquivo
scripts/propostas/testar-p5-comportamento.js           [feito] 68 checagens
docs/integracoes/CONTRATO-ESPELHO-VEICULOS.md          [feito] descritivo: a tabela já existe
docs/integracoes/CONTRATO-ESPELHO-PARCEIROS.md         [feito] (não estava no plano: é onde está o CNPJ)
docs/portal-cadastro/DE-PARA-PROPRIETARIOS.md          [pendente] saída do script, rodado em produção
MODIFICADO: src/cadastros.js (acharParaRenovar pelo espelho + proveniência + anotações) [feito]
            views/cadastro.html e views/modulo-formulario.html              [feito]
            public/v2/janela-solicitacao.js (anotação ≠ transição no histórico) [feito]
            src/menu.js e server.js (item e rota /admin/memoria)            [feito]
            src/pesquisas.js                                                [não precisou]
```

**Resultado do P5 (23/12/2026):** construído e testado — 68 PASS de comportamento,
32 PASS nas propostas (001–040, forward 2× + rollback), e as regressões do P1 (25),
P2 (44) e P3 (67) seguem verdes, com 154 na validação. Detalhe em
`ETAPA4-P5-RESULTADO.md`.

**O que mudou em relação ao plano, e por quê:**
- O espelho de veículo **existe** (17.901 linhas) e traz o proprietário só pelo
  NOME: o documento está no cadastro de parceiros, que virou um segundo robô e um
  segundo contrato. O casamento por nome tem quatro desfechos e o ambíguo recusa
  escolher.
- As rotas são **POST**: o termo buscado costuma ser o CPF inteiro, e CPF não entra
  em URL.
- CPF e CNPJ saem **inteiros** na resposta, não mascarados — a regra de 18/12 vale
  nesta tela, que é justamente onde o número é usado para cadastrar.
- `PROPRIO` (32% dos veículos) é frota própria, não busca fracassada.
- A proveniência grava **fora da transação** do cadastro e tolera a proposta 040
  ausente: cadastro não pode quebrar por falta de uma coluna de medição.
- A **renovação é oferecida na tela** quando a pesquisa anterior ainda vale e não
  há nada em andamento. A oferta leva para o formulário de renovação com o CPF já
  preenchido — pela sessão, nunca pela URL. Recusar é um clique, e o motivo é
  opcional: exigir a frase só ensinaria a digitar ponto final.
- As decisões (duplicidade conferida, renovação recusada) viram **anotação** no
  histórico do P2, com `de = para` — não são transição de estado, e a tela de
  detalhe as desenha como nota, não como etapa.
- As **medidas do P5.8** não têm coluna própria para o tipo de anotação: são
  contadas pelo sufixo da chave de idempotência. Criar estrutura em produção só
  para contar não se justifica.
- Na tela de medidas, **sem dado não é zero**: a medida que depende da proposta 040
  aparece como "ainda não dá para medir", com o motivo escrito.

**Dependências do P5:** a extração tolerante de `detalhes` (P4, pronta) · o espelho de veículo (robô do Victor, **pronto e carregado**) · o espelho de parceiros (robô do Victor, **pronto**, 4.279 linhas) · o estado e o evento do P2, para registrar a confirmação de duplicidade e a recusa de renovação — **feito**, via `src/memoria/anotacoes.js`.

---

# Plano de testes e verificação (Etapa 4, por pacote)

1. **Banco efêmero:** Postgres 17 vazio; aplica cada proposta em ordem, **2× (idempotência)**, e depois o rollback. Nunca contra produção.
2. **Automatizados, com dados fictícios:** webhook assinado como o Power Automate faz (válido, assinatura inválida, campo faltando, duplicado por `origem_id` e por `chave_dedup`, sem anexo); os três formulários com upload em adaptador falso; falha no meio do upload e conciliação de órfãos; assumir, RDO, decisão, finalização, reabertura e encerramento de atendimento; permissões por papel; validação compartilhada (válidos, inválidos e bordas: Mercosul, CPF com máscara, CNH vencida); máquina de estados, eventos e idempotência; contrato de conector contra manual, stubs e Fake; worker com retry, backoff, dead-letter e duplicidade usando o Fake.
3. **P5 em específico:** busca com fonte presente, fonte vazia e fonte ausente (os três caminhos); teto de 10 resultados e mínimo de 3 caracteres respeitados; resposta sem CPF completo, sem telefone e sem endereço; log sem o termo digitado; item escolhido grava `wr_id` e `origem_valor='espelho'`; duplicidade detectada por CPF e por placa, com resumo diferente por perfil (solicitante não vê motivo de reprovação nem blacklist); renovação proposta sobre pesquisa anterior e recusa com justificativa registrada; espelho fora do ar não quebra o envio.
4. **Ponta a ponta em localhost:** solicitante envia → cadastrador analisa → abre a ficha assistida do Datapar → marca "formalizada" com o id → conclui; pendência de documento e rejeição; a tela mostra o que o banco tem.
5. `src/testar-validacao.js` e os novos, lint e build se existirem. Capturas claro e escuro, desktop e celular, sem dado real.

---

# Riscos, dependências e ordem

- **Dependências externas** (viram pedido ou diff, não bloqueiam o portal): robô de veículo (Victor) para o P5 · TI (Graph/SharePoint e cofre de credenciais) para a retenção · Saulo (consumo da API; `painel-jomed-dashboard`, `src/paineis/elog/**` e `portal_wr` são só leitura para mim) · Power Automate (`origem_id`), de prioridade baixa porque o Forms sai de cena.
- **`db.js` roda DDL no boot:** toda proposta aplicada entra no espelho do `db.js` **só com seu OK**. Separar o DDL do boot continua como sugestão a discutir, não feita.
- **Scripts de dados** sempre em simulação antes do real, com antes e depois.
- **Ordem recomendada:** P1 (corrige o que existe e é pré-requisito da extração) → P2 (estados e telas, onde o P5 se pendura) → P3 (contratos, sem rede) → P5 (depende de o espelho de veículo ficar de pé). O P4 corre em paralelo, só na Etapa 5.

---

## Decisões travadas desta revisão

- **P1.6:** o lote marca as elegíveis que casam como formalizadas de fato (`no_datapar`), com marca de origem `lote-WR`. Reprovadas ficam `nao_aplicavel`.
- **P5.0:** proprietário **não** tem fonte própria — vem vinculado ao veículo, pelo espelho do robô de veículo. A lista de proprietários é derivada, nunca digitada.
- **P5.3:** placa fora do espelho permite proprietário digitado e marcado, com sinalização para o cadastrador.
- **P5.4:** duplicidade **avisa e pede confirmação**, não bloqueia; a trava dura fica como configuração pronta para ligar.

Plano completo com P1, P2, P3 e P5. Aguardando seu OK para iniciar a **Etapa 4 — implementar e testar, pacote por pacote (P1 primeiro)**, em localhost com banco efêmero.
