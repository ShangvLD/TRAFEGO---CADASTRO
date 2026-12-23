# Etapa 2 — Plano do v1 (planejamento, nada aplicado)

Data: 23/12/2026 · **Somente leitura nesta rodada. Nenhuma proposta aplicada, nenhum código
escrito, nada commitado.** Responde às decisões do Victor (chave = CPF, prioridade
`/api/v1/motoristas` sobre `motoristas_wr`, remover `nome`) e aos 6 itens do pedido de Etapa 2.
Base: `ETAPA1-DESTRAVAR-V1.md`, medição ao vivo em `ctlymegxsnwsqpabkhwd` (23/12) e a nota do robô
WR (diário, upsert por CPF, `visto_em` = último export).

Sem dado pessoal aqui: só contagens, nomes de campo e `wr_id` (id Datapar, não-pessoal).

---

## 0. Recomendação de transporte (você pediu primeiro): **`cpf_hash`, não perde nada**

Minha recomendação técnica é fechar o transporte em `cpf_hash` e **não** trafegar CPF em claro.
Motivos concretos:

- A ligação é idêntica. HMAC-SHA256(segredo, CPF 11 dígitos) é determinístico: você hasheia seus
  2.635, eu hasheio os 15.417, casam exatamente igual ao CPF cru. A exatidão que você quer vem do
  CPF como **chave lógica**; o `cpf_hash` é só a **forma no fio** — não há perda de casamento.
- Os dois casos em que um hash costuma atrapalhar já estão cobertos aqui:
  - **Depuração/conferência manual:** o `wr_id` (id Datapar, não-pessoal) já viaja como atributo e
    serve de âncora para abrir a ficha e conversar em suporte, sem precisar de CPF legível.
  - **Filtro/índice no banco:** a rota-prova pagina o conjunto inteiro (é pequeno), não filtra por
    CPF — então não há perda de índice.
- Proposta de algoritmo (a combinar fora de banda, não fixo): `HMAC-SHA256`, chave = segredo
  compartilhado no Vault/Secret dos dois lados, mensagem = CPF só-dígitos com 11 posições, saída
  hex minúsculo. Segredo **nunca** no banco, **nunca** no corpo, **nunca** em log.

**Decisão lógica (sua, fechada):** chave = CPF. **Recomendação técnica (minha):** no fio e no log
= `cpf_hash` + `wr_id`. Não vejo caso que justifique CPF em claro. Não mudo o contrato por conta
própria.

## 1. Quanto de SQL (B..F) é mesmo obrigatório para a rota-prova — **quase nada** (seu item 5)

Sua intuição estava certa: o contrato A..H foi desenhado para `condutores` (2 linhas, sem id, sem
carimbo). `motoristas_wr` é outro mundo e **dispensa a maior parte da camada SQL**. Medido hoje:

| Proposta | Para `condutores` etc. | Para a rota-prova sobre `motoristas_wr` | Veredicto |
|---|---|---|---|
| **B** public_id | necessária (não há id estável) | `wr_id` já é id **estável, único, não-nulo** (15.417 distintos, 0 nulos) | **Dispensável** — use `wr_id` |
| **C** cpf_hash (coluna) | necessária | hash é calculado **no Node** com o segredo em env, no instante da resposta; o banco não guarda hash nem segredo | **Dispensável como coluna** |
| **D** carimbos+trigger (cursor/tombstone) | necessária | `atualizado_em` é **carimbo de lote** (medido: **1 valor distinto** — o robô reescreve tudo junto), inútil como cursor incremental; `visto_em` já marca presença no último export (tombstone) | **Dispensável** — ver §2 |
| **E** view `v1_motoristas` | recomendada | opcional para a prova; vira a boa fronteira ao hardenizar (role só-leitura + view sem PII) | **Depois da prova** |
| **F** role + `api_clientes` (chave) | necessária | necessária: é onde mora o hash da chave de API e o log de acesso | **Mínima obrigatória** |

**Conclusão honesta:** para a rota-prova, a única camada SQL realmente obrigatória é um **F mínimo**
(`api_clientes` com `chave_hash` + `api_acessos`). B, C, D ficam de fora porque o dado já traz id
estável e o hashing/derivação acontecem no Node, sobre a conexão privilegiada que o app já usa
(`pg`, papel com BYPASSRLS — ver `DIAGNOSTICO-API-DASHBOARD.md` §2). **Trade-off:** fazer tudo no
Node sob a conexão privilegiada é o caminho mais rápido para provar; a fronteira limpa de longo
prazo (role só-leitura + view `v1_motoristas` sem PII, = E+F) deve entrar **antes de clientes
reais**, não para a prova.

## 2. Cursor e tombstone sem carimbo por linha

Como `atualizado_em` é carimbo de lote, duas opções limpas:

- **(recomendada) Snapshot por sync.** A rota devolve o conjunto inteiro (ativos ~7,1k ou todos os
  15,4k — ver §4). O consumidor faz **upsert por `wr_id` e apaga o `wr_id` ausente** = tombstone por
  ausência. 15 mil linhas é barato; simples e sem schema novo.
- **(alternativa) Delta por `row_hash`.** O robô passa a gravar um hash por linha; a API devolve só
  o que mudou. Mais eficiente, mas exige mudar o robô. Não vale para a prova — guardar para quando o
  volume justificar.
- **Tombstone real:** `visto_em` já distingue quem caiu do export (linha com `visto_em` < último
  run). Mas na prática o motorista some raramente — ele vira **INATIVO** (8.247 hoje são mantidos),
  não é apagado. Então tombstone aqui é quase inócuo; o que muda é `situacao`.

## 3. Especificação da rota-prova `/api/v1/motoristas`

Fonte: `public.motoristas_wr`. Campos de saída (lista de permissão — **nada fora disto**):

| Campo | Origem | LGPD | Observação |
|---|---|---|---|
| `cpf_hash` | HMAC no Node sobre `cpf` | N* | chave de ligação; CPF nunca sai |
| `wr_id` | `wr_id` | N | id Datapar, atributo/âncora |
| `classificacao` | `classificacao` | N | vínculo: TERCEIRO/AGREGADO/FROTA/CANDIDATO/DESLIGADO |
| `situacao` | `situacao` | N | ATIVO/INATIVO/AG. LIBERAÇÃO |
| `categoria` | `categoria` | N | categoria CNH |
| `cnh_situacao` | derivado de `vencto_cnh` | N | `vigente\|a_vencer_30\|vencido\|sem_data` |
| `cnh_vencimento` | `vencto_cnh` (ISO) | P (baixa) | data; necessária p/ "vence em". **Sua decisão manter/cortar** |
| `atualizado_em` | `importado_em`/`atualizado_em` | N | frescor p/ a tela |

**Nunca sai:** `cpf`, `nome`, `telefone`, `celular`, `observacao`, `motivo_*`, `carta_advertencia`.

`cnh_situacao` deriva limpo (medido hoje): sem_data 210, vencido 7.476, a_vencer_30 27, vigente
7.704. O volume de vencidos vem dos INATIVOS — por isso o filtro de `situacao` importa (§4).

## 4. Férias/folga e o filtro de situação (seus itens 2 e a questão pendente)

- **Férias/folga (item 2):** poucos registros (`dias_ferias` 92, `dias_folga` 143) e mudam
  sempre. Recomendo **no mesmo recurso**, como campos opcionais (`dias_ferias`, `data_ref_ferias`,
  `dias_folga`, `data_ref_folga`), não em rota separada — menos ida-e-volta e são atributos do mesmo
  motorista. Rota própria só se a janela Escala polar em cadência diferente.
- **Filtro ATIVO:** o portal do nosso lado já usa só `IN ('ATIVO','AG. LIBERAÇÃO')` (robô/Pesquisa
  GR). A API pode (a) **não filtrar** e expor `situacao`, deixando o Painel decidir — mais flexível
  para sua Home mostrar INATIVO/DESLIGADO se quiser; ou (b) filtrar a ativos e encolher para ~7,1k.
  É a **única pergunta que devolvo** (fim).

## 5. Frescor e falha do robô (seu item 6)

- **Cadência:** robô **diário** (`agendar_wr.ps1`), roda na VM, upsert por CPF (mantém quem saiu
  da planilha). Medido: `atualizado_em` = 2026-12-23 11:00:57 (lote único); `importado_em` com 2
  valores (18/12 e 23/12).
- **Mostrar na tela:** `importado_em` (ou `max(atualizado_em)`) como "atualizado em".
- **Alarme de envelhecimento:** se `importado_em` ficar > ~2 dias atrás (tolera 1 run perdido),
  avisar "dado pode estar desatualizado". A API pode devolver `atualizado_em` e o Painel decide o
  alarme; ou a própria rota devolve um `frescor_ok` booleano.
- **Comportamento em falha:** o robô faz **upsert, não TRUNCATE** → se ele falha, o espelho fica
  com o último dado bom e `importado_em` para de avançar; o alarme pega. `visto_em` identifica quem
  caiu do export.
- **Dependência a confirmar:** horário exato do agendamento e se uma falha de run alerta alguém
  (VM/Saulo). Isso é operação, não schema.

## 6. Ordem de aplicação e o v1 mínimo

1. **Rota-prova `/api/v1/motoristas`** sobre `motoristas_wr`, chaveada por CPF (transporte
   `cpf_hash`), com snapshot+`wr_id` (§2–3). SQL: só **F-mínimo** (`api_clientes` + `api_acessos`).
2. **Hardening antes de cliente real:** view `v1_motoristas` sem PII (E) + role só-leitura; mover o
   hashing para continuar no Node (segredo em env).
3. **Depois:** `solicitacoes`, `decisoes`, `blacklist`. **Essas sim** precisam de B/C/D/E contra as
   tabelas normalizadas — é onde a camada SQL pesada se justifica. Sequenciar **após** a prova.
4. **Resolver a sobreposição G_07 × `011_eventos`/`021_outbox` antes de G** (você apontou). Ainda
   **não** fiz o diff dos três; é item desta Etapa 2, antes de qualquer outbox novo.

## 7. Como testar ponta a ponta (seus itens 3 e 4)

- **Cobertura da ligação (item 4), sem expor CPF:** teste com o **HMAC já combinado** — você
  calcula `cpf_hash` dos seus 2.635, a API devolve o conjunto de `cpf_hash`, e você conta a
  interseção. Nenhum CPF (nem hash sem segredo) cruza os bancos. É o próprio mecanismo da API
  servindo de régua. Não cruzo isso agora.
- **Varredura anti-PII automática** (como o T5 da Etapa 4): nenhuma coluna proibida na resposta.
- **Auth da chave:** 401 sem chave ou inválida, 403 sem escopo, 200 lista (inclusive vazia).
- **`cnh_situacao`** conferida contra a data em casos de fronteira (hoje, +29d, +31d, nula).
- **Snapshot completo + tombstone por ausência** em Postgres efêmero, como a Etapa 4.

## 8. O que precisa do Saulo

- **Lado do Painel (dele):** o trio espelho+coletor+chave (`coleta-cadastro` ou nova `fonte` no
  `coleta-elog`), o **segredo do `cpf_hash`** no Vault dele, e o algoritmo combinado. `id_tms` saiu
  do contrato (sua decisão) — não é pedido a ele.
- **Aplicar qualquer SQL em produção (mesmo o F-mínimo)** é decisão do dono do produto (Saulo),
  não minha nem sua isoladamente.
- O robô `motoristas_wr` é seu (VM), não do Saulo — a cadência/alarme do §5 não depende dele.

---

## Pergunta pendente (uma)

A rota-prova deve **expor todos os motoristas com o campo `situacao`** (o Painel filtra o que
quiser — recomendado, mais flexível para a Home), ou já **sair filtrada a `ATIVO`+`AG. LIBERAÇÃO`**
como o portal faz hoje (~7,1k linhas, esconde INATIVO/DESLIGADO)?

Nada será aplicado nem codificado antes do seu OK.

Aguardando validação.
