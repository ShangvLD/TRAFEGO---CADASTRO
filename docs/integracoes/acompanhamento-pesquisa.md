# Módulo de acompanhamento de pesquisa (BrasilRisk)

**15/12/2026** · montagem em etapas. **Etapas 1 e 2 prontas; a 2 aguarda validação.**
Nada foi aplicado em banco e nada foi publicado. As rotas existem no código, mas a tela ainda não.

## O que o módulo faz

Acompanhar a **análise de perfil** (pesquisa) dos motoristas na BrasilRisk/BRK: se está
**válida**, **até quando vale**, **quando vai vencer**, se está **em andamento** ou se
**travou** — para o Tráfego agir antes de o motorista ficar impedido, em vez de descobrir
na hora do embarque.

> Não confundir com `src/pesquisas.js`, que trata dos *tipos* de pesquisa de um cadastro
> (completo, renovação...). O assunto deste módulo é a *resposta da BRK*.

Fonte: método `ConsultarMotorista` da BRK (manual CAP 7, pág. 30–31).

## As sete situações

Cada motorista está em **exatamente uma**, então os totais fecham. Em ordem de urgência:

| Situação | Quando | Ação |
|---|---|---|
| Pendência na BRK | código 3 (cadastro), 4 (SIPA) ou 7 (sem viagens, regra do PGR) | falar com a central de análise de perfil |
| Vencida | apto, mas a validade passou | solicitar nova pesquisa |
| Sem pesquisa válida | código 1: a BRK não tem o motorista ou venceu | solicitar a pesquisa |
| Vence em breve | apto, faltam 30 dias ou menos | antecipar a renovação |
| Pesquisa em andamento | código 2 | aguardar |
| Válida | apto, validade acima de 30 dias | nada |
| Sem consulta | nunca consultado, ou a última consulta não teve resposta conclusiva | consultar. **Não significa reprovado** |

**Códigos de `CodigoRetorno`** (manual): 1 não existe ou vencido · 2 em andamento ·
3 problema de cadastro · 4 problema SIPA · **5 apto** · 6 erro inesperado · 7 sem viagens
suficientes · 8 cadastro realizado (só do método de cadastro).

**O código 6 não é opinião sobre o motorista.** É o que a BRK devolve para "CPF inválido" e
afins. O serviço **não grava** 6 (nem falha de autenticação, nem resposta sem código):
gravar viraria "não apto" um erro nosso. O cliente de teste antigo (`API_Brk/brk-cliente.js`)
tinha essa falha; o serviço novo, não.

## As regras que protegem o acesso (o pedido: não sermos bloqueados)

1. **Cache primeiro.** A análise vale ~1 ano. A resposta fica no banco e abrir uma tela lê
   dali. O módulo nunca consulta a BRK por conta própria.
2. **Reconsulta só quando o dado pode ter mudado:**

   | Situação do cache | Reconsulta |
   |---|---|
   | válida (> 15 dias para vencer) | nunca |
   | faltam ≤ 15 dias | sim |
   | vencida | a cada 24 h, no máximo |
   | em andamento | a cada 6 h, no máximo |
   | pendência / sem pesquisa | a cada 24 h, no máximo |
   | sem consulta | sim |

3. **"Atualizar" tem cooldown de 5 min** por motorista: clicar em sequência não vira martelada.
4. **Freio de ritmo no banco.** Intervalo mínimo entre chamadas e teto por janela, contados em
   `pesquisa_brk_chamadas`. O limitador do teste (`API_Brk`) era em memória e **não valeria
   em produção**: no Vercel cada requisição pode cair numa instância diferente. Mesma razão de
   `login_tentativas`.
5. **Estourou o freio, a rede caiu ou a BRK deu erro** → mostra o que está guardado e avisa.
   Nunca insiste.
6. **Desligado por padrão.** Sem `BR_ATIVA=true` nenhuma chamada sai. Publicar o código sem
   configurar nada não fala com a BRK.
7. **Só leitura.** Consulta. Não cadastra nem renova pesquisa.
8. **CPF** guardado só com dígitos (é a chave). Desde 18/12 a **lista** devolve o CPF inteiro,
   formatado (`cpf`), porque as telas de trabalho mostram o CPF inteiro (decisão do Victor). Ele
   continua fora de log, URL e mensagem de erro, a consulta age pelo id do condutor e a tabela de
   chamadas não guarda CPF.

## Etapa 1 — o que está pronto (aguardando validação)

| Peça | Arquivo |
|---|---|
| Migration (só entregue, **não aplicada**) | `sql/migrations/004_pesquisa_brk.sql` |
| Espelho no boot do app | `src/db.js`, bloco "PESQUISA BRK" |
| Serviço | `src/pesquisa-brk.js` |
| Índice das migrations | `sql/migrations/README.md` |

**Tabelas novas** (duas):
- `pesquisa_brk`: a última resposta real da BRK por CPF (`apto` anulável, código, protocolo,
  datas, quando e por quem). Sem chave estrangeira para `condutores`, de propósito.
- `pesquisa_brk_chamadas`: uma linha por chamada à BRK, **sem CPF**, só para o freio contar.

> O app aplica o DDL sozinho ao subir (`src/db.js`). Por isso **a tabela passa a existir no
> próximo boot de um ambiente com este código**, o que é o fluxo normal do projeto, mas é um
> fato a saber antes do deploy. Nenhuma sessão de desenvolvimento aplicou nada.

**Como foi testado** (nenhuma chamada à BRK, nenhum banco real):
- 61 verificações do serviço com repositório em memória e transporte falso: classificação das
  7 situações e das fronteiras (30/31 dias, vence hoje, fuso de São Paulo), política de
  reconsulta, cache, cooldown, freio, rede caindo, CPF mascarado, totais fechando.
- **Teste de mutação:** sabotei 6 regras (código 6 conclusivo, freio, cooldown, cache-first,
  máscara de CPF, "apto sem validade"). A bancada acusou todas.
- 13 verificações do SQL e do DDL **reais** contra um Postgres em memória (`pg-mem`): o DDL de
  `src/db.js` executa, a migration e o `db.js` têm as mesmas colunas, upsert, `RETURNING`,
  `COUNT/MAX`, `LEFT JOIN`.
- **Não verificado:** idempotência do `CREATE TABLE IF NOT EXISTS` (o `pg-mem` não suporta
  reexecutar com identity). É padrão do Postgres e todo o `db.js` depende dele.
- **Não verificado:** nenhuma chamada real ao serviço novo. A consulta real à BRK já foi
  validada antes pelo `API_Brk/testar.js`, com o mesmo envelope.

## Configuração (variáveis de ambiente, só quando for ligar)

| Variável | Padrão | O que faz |
|---|---|---|
| `BR_ATIVA` | (desligado) | `true` liga a consulta à BRK |
| `BR_LOGIN` / `BR_SENHA` | — | credencial (mesma do `API_Brk/.env`; **nunca** no Git) |
| `BR_PERFIL_URL` | produção da BRK | endpoint do serviço de perfil |
| `BR_INTERVALO_MIN_MS` | 1500 | intervalo mínimo entre chamadas |
| `BR_MAX_CHAMADAS` / `BR_JANELA_MS` | 20 / 60000 | teto por janela |
| `BR_COOLDOWN_FORCAR_MIN` | 5 | cooldown do "Atualizar" por motorista |
| `BR_MARGEM_DIAS` | 15 | reconsulta quando faltam ≤ N dias |
| `BR_REVERIFICAR_ANDAMENTO_H` / `_PENDENCIA_H` | 6 / 24 | quanto esperar para reconsultar |
| `BR_TIMEOUT_MS` | 20000 | tempo limite da chamada |

## Etapa 2 — as rotas (aguardando validação)

| Rota | O que faz |
|---|---|
| `GET /api/pesquisa-brk` | a lista e o resumo por situação. **Lê só o cache**: abrir a tela nunca chama a BRK |
| `POST /api/pesquisa-brk/:condutorId/consultar` | **uma** consulta, com todas as travas. Corpo opcional `{"forcar": true}` = "Atualizar" |

**Acesso:** a mesma regra da Blacklist e dos Relatórios: admin, ou quem acompanha algum painel.
Quem só preenche formulário (`terceiro`, `agregado`, `candidato`, `solicitante`) recebe 403 e o
serviço nem é chamado. **Nenhuma regra de permissão existente foi alterada**: a regra foi
aplicada a uma rota nova.

**Status HTTP da consulta** (quando não há nada guardado para mostrar):

| Motivo | Status |
|---|---|
| CPF do cadastro inválido | 422 |
| condutor não existe | 404 |
| `BR_ATIVA` desligada | 503 |
| freio de ritmo | 429 |
| BRK fora do ar / resposta inconclusiva | 502 |

Se **há** resultado guardado, a rota responde **200** com `origem: "cache-antigo"` e um `aviso`: a
tela mostra o que tem e explica, em vez de um erro.

**Detalhes que importam:**
- A lista traz o CPF inteiro formatado (decisão de 18/12); a consulta age pelo id do condutor, e
  o CPF não vai na URL nem nas mensagens de erro.
- `forcar` só vale com o booleano `true` literal. A string `"true"`, `1` ou um objeto **não** forçam.
- O id precisa ser só dígitos (1 a 9). Qualquer outra coisa é 400 e o serviço não é chamado.
- Toda resposta leva `Cache-Control: no-store` (a lista tem dado pessoal).
- Erro inesperado devolve 500 genérico, sem vazar a mensagem.
- Sem token CSRF, como o resto do projeto: a proteção é o cookie `sameSite: lax`, e a rota só
  aceita JSON.

**Onde está:** `src/rotas-pesquisa-brk.js` (roteador) e duas linhas aditivas no `server.js`
(`require` e `app.use('/api/pesquisa-brk', exigirLogin, ...)`, depois da Blacklist). Ficou num
roteador próprio, e não inline, para ser provado com um serviço de mentira, sem banco e sem BRK.

**Como foi testado:** 30 verificações com o roteador real numa app de teste: permissão por papel
(os 9 papéis do projeto), validação de entrada, o que a rota repassa ao serviço, status por
motivo, `no-store`, vazamento de erro. **Teste de mutação:** sabotei a guarda de permissão, o
`forcar`, o mapa de status, o `no-store` e a validação do id; as 5 foram acusadas. (A 1ª rodada
do teste de mutação rodou em branco, por dependência faltando, e eu só percebi porque "zero falhas
em tudo" não era crível. Refiz com um controle.)

**Não verificado:**
- O `exigirLogin` real: ele consulta o banco. Na bancada usei um equivalente com o mesmo contrato
  (401 sem sessão). É o mesmo middleware de todas as outras rotas.
- O `server.js` não foi iniciado (regra do projeto). A sintaxe passa (`node --check`), mas a
  montagem das rotas na app real só se prova subindo o app.
- Não há `node_modules` neste checkout; a bancada usou o Express 4 da pasta temporária.

**Limite conhecido:** o teto de chamadas é **global**. Quem apertar "Atualizar" em muitos
motoristas seguidos gasta o teto de todos por um minuto (20 chamadas): os outros veem o cache
com aviso, não erro. Protege a BRK, mas um usuário pode atrapalhar a atualização dos demais.
Um teto por usuário é possível; não fiz por ser decisão de produto.

## Próximas etapas (cada uma espera sua validação)

- **Etapa 3 — tela: FEITA em 18/12 (à espera de validação).** `/pesquisa-motorista`, porte da tela
  "Pesquisa motorista" do protótipo (`pg-pesquisa-motorista.js`), no menu principal em
  "Acompanhar". Acesso: admin e quem tem painel (mesma regra da API). A lista passou a trazer
  também `codigo_pesquisa` e `consultado_por`. Pendente: teto de 5 por minuto **por pessoa** no
  servidor (hoje só a tela conta; o freio do servidor é global).
  Em 18/12 a tela passou a se chamar **"Pesquisa GR"** (pedido do Victor): a pesquisa na
  gerenciadora de risco não é só do motorista, as placas de cavalo e carreta também entram.
  O endereço continua `/pesquisa-motorista` para não quebrar link salvo; o Excel sai como
  `pesquisa-gr_*.xlsx`.
  No mesmo dia entraram as abas **Motoristas · Cavalos · Carretas**. Cavalos e carretas vêm das
  solicitações do Forms ("PLACA CAVALO", "PLACA CARRETA", "PROPRIETÁRIO"), montados em
  `veiculosDoForms()` (src/pesquisa-brk.js) e devolvidos em `veiculos` pelo mesmo
  `GET /api/pesquisa-brk`. Por placa: o dono (proprietário da solicitação mais recente), os
  motoristas que vieram com ela e o conjunto cavalo/carreta. O card do motorista lista os cavalos e
  as carretas dele, com o dono de cada um. Não existe pesquisa de placa integrada em gerenciadora
  nenhuma: a situação do veículo fica "—" e não vira número.
  **Origem dos motoristas (18/12):** a aba Motoristas junta, por CPF, o cadastro de condutores,
  as solicitações do Forms (CPF válido) e o Datapar — a tabela `motoristas_wr`, que o robô do WR
  (`_automacao/06_robos_wr/04_cadastro_motorista`) sobe direto no Supabase. Só entram os do
  Datapar com situação **ATIVO**. Cada motorista diz de onde veio (Forms, Datapar, os dois ou só
  o cadastro) e há filtro "Origem". O vínculo vem da **classificação** do Datapar ("13 - MOTORISTA
  TERCEIRO", "15 - … AGREGADO", "19/52/73/74 - … FROTA", "12 - … CANDIDATO EM AVALIAÇÃO"); o
  campo "tipo" do WR não serve para isso (MOTORISTA / OUTROS CONDUTORES / FUNCIONÁRIO INTERNO).
  Quem não está em condutores é atualizado por `POST /api/pesquisa-brk/consultar` com o CPF no
  corpo, e só se o CPF estiver na lista. A tabela pode não existir (ambiente sem o robô): a tela
  segue com cadastro + Forms. Com ~7,5 mil motoristas, a tabela desenha 200 de cada vez.
- **Etapa 4 — avaliar o lote:** um job diário que revalida só quem vence nos próximos dias.
  Só se a consulta sob demanda não bastar. Depende de decisão sobre onde roda (Vercel Cron).

## Decisões para validar

1. **Estas duas tabelas e estes campos.** É a decisão que você segurou antes de eu desenhar.
2. **Gatilho: sob demanda com cache** (o desenho acima). Em lote fica para a Etapa 4.
3. **Quem pode ver:** mesma regra da Blacklist. Confirma, ou o Tráfego precisa de outra?
4. **De onde vem a lista:** todos os `condutores` cadastrados (hoje, os que passaram pelo
   Portal). Motorista que só existe na BRK não aparece.
5. **Janela de aviso de 30 dias** ("vence em breve") e **margem de reconsulta de 15 dias**.
   São propostas minhas, ajustáveis.

## O que NÃO foi feito (de propósito)

- (Etapas 1 e 2) Nenhuma tela nem item de menu: a tela veio na Etapa 3. Arquivos compartilhados tocados, todos de forma aditiva:
  `src/db.js` (bloco no fim do schema), o índice de migrations e `server.js` (duas linhas).
- Nenhuma migration aplicada. Nenhuma consulta nova à BRK.
- Nenhum push. A Etapa 2 ainda não foi commitada.
