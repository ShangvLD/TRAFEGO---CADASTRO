# Carga automática da pesquisa BrasilRisk — definição

**Decidido por:** Victor Diniz, 21/12/2026. **Cadência revista em 24/12/2026.**
**Por quê:** a pesquisa passa a fazer parte do acompanhamento da solicitação.
Quem envia um formulário precisa ver, logo depois, se a pesquisa daquele
motorista está válida. Hoje a carga é rodada à mão e a tela diz "próxima
atualização: sem horário definido".

---

## 1. O intervalo

**A cada 20 minutos.** Em 24/12/2026 o Victor pediu a carga ligada "a cada 20
ou 30 minutos, o que for melhor". Entre as duas, **20** — por duas razões
mensuráveis, não por preferência:

| | 20 min | 30 min |
|---|---:|---:|
| Espera máxima de quem acabou de enviar um formulário | **20 min** | 30 min |
| Consultas por dia disponíveis (8 por rodada) | **576** | 384 |
| Dias para esvaziar a fila parada de 2.627 sem resposta | **~4,6** | ~6,8 |
| Movimento diário de rotina a cobrir | 15 | 15 |

Os dois cabem com folga enorme no movimento real (15 consultas por dia contra
576). O que 20 min compra é **espera menor para quem está olhando a tela** e
uma fila represada que acaba antes. Nada no caminho fica mais apertado: ver a
seção 3.

A tela não promete relógio ("às 14:35"), e sim **"próxima em até 20 min"**: a
carga roda de 20 em 20 minutos, então 20 min é o pior caso. Prometer o minuto
exato dependeria de a fila ter trabalho e de a BrasilRisk responder. A frase
sai sozinha de `BR_CARGA_MIN` (`cadencia_min` na resposta da tela): mudar a
variável muda o texto, sem tocar em código.

## 2. O que a medição mostrou (21/12/2026, produção)

| O que | Número |
|---|---:|
| Solicitações do Forms por dia (14 dias) | **11 em média, 20 no pico** |
| Pesquisas que vencem por dia (próximos 90 dias) | **4,3** |
| Pesquisas guardadas hoje | 4.511 |
| Vencem em 30 dias / em 7 dias | 106 / 29 |
| Vencidas | 0 |
| Motoristas ativos do WR ainda sem nenhuma resposta | 2.627 |

**Trabalho de rotina: ~15 consultas por dia** (11 solicitações novas + 4,3
vencimentos). Uma rodada de 5 min dá conta de todas elas várias vezes.

## 3. O teto da gerenciadora

As travas já no código (`src/pesquisa-brk.js`):

| Trava | Valor padrão |
|---|---|
| `BR_INTERVALO_MIN_MS` | 1.500 ms entre chamadas |
| `BR_MAX_CHAMADAS` / `BR_JANELA_MS` | 20 por minuto |
| `BR_TIMEOUT_MS` | 20 s |
| `BR_COOLDOWN_FORCAR_MIN` | 5 min por motorista |

As levas manuais rodam a **1 chamada a cada 6 s** — metade do teto — e nas
4.500 consultas feitas em 18 e 21/12 não houve um único sinal de bloqueio.

O que limita a rodada não é a BrasilRisk: é **quanto tempo uma função do
Vercel pode durar**. Por isso a leva é pequena e a rodada é curta:

| Parâmetro | Valor | Por quê |
|---|---|---|
| `BR_CARGA_LOTE` | **8 chamadas** | cabe em 40 s |
| `BR_CARGA_PASSO_MS` | **5.000 ms** | 1 chamada a cada 5 s |
| `BR_CARGA_TEMPO_MS` | **45.000 ms** | trava de tempo da rodada |
| `maxDuration` (vercel.json) | **60 s** | teto da função, com folga |

**8 chamadas a cada 20 min = ~576 por dia**, contra as ~15 de movimento
diário. Sobra muito: a fila esvazia e as rodadas seguintes não chamam
ninguém.

E o intervalo maior **afrouxa** o que já era folgado na gerenciadora: dentro
da rodada a carga faz 1 chamada a cada 5 s (12 por minuto, contra o teto de
20 por minuto), e depois fica **20 minutos parada**. Alongar o intervalo não
permitiria levas maiores — quem limita a leva é o tempo da função do Vercel
(45 s de rodada, 60 s de teto), não a cadência. Quem já tem resposta recente não gasta vaga — `consultar` devolve do
cache sem falar com a gerenciadora, e a rodada segue para o próximo.

## 4. A fila: quem é consultado primeiro

Em cada rodada, até 8 CPFs, nesta ordem:

1. **Motorista de solicitação recebida e ainda sem pesquisa.** É o que o
   usuário está acompanhando: entra em até 20 min.
2. **Pesquisa vencida, ou vencendo em 30 dias ou menos** (o grupo "Renovação"
   da tela).
3. **Em andamento na gerenciadora** — vale reperguntar (a cada 6 h, pela trava
   que já existe).
4. **Resto de quem nunca teve resposta.** A 8 por rodada de 20 min, esse
   resto (2.627 motoristas) se esgota em cerca de **4 dias e meio**; depois
   disso as rodadas quase sempre acham a fila vazia e não chamam ninguém.

Quem já tem resposta recente **não é consultado de novo**: a trava
`precisaConsultar` continua mandando (6 h para "em andamento", 24 h para
"pendência", e nada para quem está válido e longe de vencer). O número de
chamadas por dia não cresce com o tamanho do cadastro, e sim com o movimento.

## 5. A rota

`GET` ou `POST` **`/api/carga-pesquisa`** (`src/rotas-carga-pesquisa.js`).

É a única rota do portal **sem sessão de usuário**: quem a chama é o agendador,
não uma pessoa. Em troca:

- **Segredo próprio.** A rota não tem login: sem senha, qualquer um que
  descobrisse o endereço poderia disparar rodadas de consulta à BrasilRisk. O
  segredo é a senha dela.
  **O nome da variável importa:** o agendador do Vercel só manda o cabeçalho
  `Authorization: Bearer <valor>` quando existe uma variável chamada
  exatamente **`CRON_SECRET`** — ele a envia sozinho, sem configurar cabeçalho
  nenhum. `BR_CARGA_SEGREDO` é apelido, para disparar uma rodada à mão.
  Comparação em tempo constante, a mesma do webhook do Forms (`src/segredo.js`).
  Sem nenhuma das duas ela responde **503 e não faz nada**: não existe modo
  aberto.
- **Não recebe CPF.** Nem lista, nem limite, nem parâmetro de quem chama. O
  corpo é ignorado. A fila sai da própria lista da tela, dentro do serviço.
- **Nenhuma regra de permissão mudou.** A rota é nova e não toca em nenhuma
  outra.

## 6. Como está hoje: construída e desligada

Conferido em produção em **24/12/2026**: `GET /api/carga-pesquisa`, com e sem
segredo, responde `503 {"motivo":"sem_segredo"}`.

| Peça | Estado |
|---|---|
| Serviço (`carga()` em `src/pesquisa-brk.js`) | pronto |
| Rota `/api/carga-pesquisa` | pronta, responde 503 sem segredo |
| Quem chama de 20 em 20 min | **pronto** — `scripts/carga-pesquisa.cmd` (seção 7) |
| `CRON_SECRET` | **não definido** |
| `BR_CARGA_MIN` | **não definido** |
| `BR_ATIVA` | **não definido** (a consulta à BRK está desligada) |

Com isso, quem chamar recebe `503 sem_segredo`. **Nenhuma chamada sai para a
gerenciadora**, e a tela continua dizendo "próxima atualização: sem horário
definido". As três variáveis são do Vercel e não são minhas para pôr — ver a
seção 8.

## 7. Quem chama de 20 em 20 minutos

O agendamento **não pode ficar no Vercel com o plano atual**. Tentamos em
22/12/2026 e o deploy foi recusado: no plano Hobby o cron roda **no máximo uma
vez por dia** (o próprio erro aponta para a página de preços de cron do
Vercel). Uma vez por dia não serve para quem acompanha uma solicitação. Vale
para 20 min igual valia para 5.

**A escolha (24/12/2026): a tarefa agendada do Windows, na mesma máquina que
já roda a tarefa "TRÁFEGO — Espelhar canal" de 10 em 10 minutos.** Ela já
existe, já roda sozinha, já tem o projeto e o `.env` — e o molde já está
provado há meses. Nada novo para contratar, nada novo para manter, e o
segredo não sai de casa.

As duas peças, no mesmo formato do espelho do canal:

| Arquivo | O que faz |
|---|---|
| `scripts/chamar-carga-pesquisa.js` | bate na rota com o segredo e escreve **uma linha** de resumo |
| `scripts/carga-pesquisa.cmd` | entra na pasta do projeto, chama o script, guarda em `logs/carga-pesquisa.log` |

O segredo fica no `.env` **dessa máquina** (`CRON_SECRET`, o mesmo valor do
Vercel) e **nunca é impresso** — nem inteiro, nem em pedaço, nem no erro.

Para criar a tarefa, uma vez, num **Prompt de Comando como administrador**
(trocando o caminho pelo da cópia do projeto que está naquela máquina):

```
schtasks /Create /TN "TRAFEGO - Carga pesquisa BRK" /SC MINUTE /MO 20 /F /TR "wscript.exe \"C:\dev\TRAFEGO---CADASTRO\scripts\rodar_oculto.vbs\" carga-pesquisa.cmd"
```

É o mesmo desenho da tarefa do espelho do canal, descrito em
`scripts/espelhar-canal.cmd` e em `scripts/rodar_oculto.vbs` — só muda o
`.cmd` chamado e o intervalo (20 min em vez de 10).

`rodar_oculto.vbs` é o mesmo lançador do espelho do canal: roda sem abrir a
janela preta do console na frente de quem estiver usando a máquina — seriam
3 janelas por hora.

Para conferir depois de criada: `type logs\carga-pesquisa.log` mostra uma
linha por rodada. O formato é este (exemplo, não uma rodada real — em
24/12/2026 nenhuma rodada tinha acontecido ainda):

```
2026-12-24 12:20:03  ok  fila=2627 chamadas=8 gravadas=8 cache=0 falhas=0 41002ms  [solicitacao_nova=1 sem_consulta=7]
```

Os outros dois caminhos continuam de pé, se um dia essa máquina sair do ar:

- **Vercel Pro.** Libera cron de 20 em 20 min; é só devolver o bloco `crons`
  ao `vercel.json` (guardado na seção 9).
- **Um agendador externo** (cron-job.org e parecidos). Funciona, mas põe mais
  um serviço de fora no caminho — e ele passaria a conhecer o segredo.

## 8. O que falta para ligar

Três variáveis no Vercel, nesta ordem — e nenhuma delas é minha para pôr:

1. **`CRON_SECRET`** — um texto longo e aleatório, inventado na hora (uns 40
   caracteres). Não é senha de ninguém, não vale em outro lugar, e você não
   precisa guardar: se perder, gera outro. É só a senha desta rota. A partir
   daqui o agendador consegue entrar, e a rota responde `503 desligada`.
2. **`BR_CARGA_MIN=20`** — a cadência. A tela passa a dizer "próxima em até
   20 min". A rota ainda não chama ninguém.
3. **`BR_ATIVA=true`**, com `BR_LOGIN` e `BR_SENHA` — **é esta que liga as
   chamadas reais à BrasilRisk em produção.**

Dá para parar em qualquer degrau, e desligar é tirar a variável de volta.

**O mesmo `CRON_SECRET` precisa ir também para o `.env` da máquina que
agenda** — é com ele que `scripts/carga-pesquisa.cmd` entra. Sem isso a tarefa
roda, escreve "falta CRON_SECRET" no log e não faz nada.

Ordem sugerida para ligar sem susto: as três variáveis no Vercel, depois a
tarefa agendada, depois uma rodada à mão (duplo clique em
`scripts/carga-pesquisa.cmd`) para ver a primeira linha no log.

## 9. O bloco de cron, para quando o plano permitir

```json
"crons": [{ "path": "/api/carga-pesquisa", "schedule": "*/20 * * * *" }]
```

Vai no `vercel.json`, ao lado de `rewrites` e `functions`. Com o plano Hobby
ele **derruba o deploy** — foi o que aconteceu em 22/12/2026.

---

Prova: **`bench/carga.test.js`** (`npm run testar-carga`) — **31 verificações**
com repositório e transporte de mentira (sem banco, sem BRK, sem variável de
ambiente da máquina), cobrindo os dois desligamentos, a ordem da fila, o
tamanho da leva, a rodada que para no teto de tempo e continua de onde parou,
o cache que não gasta vaga, a falha de rede que não derruba a rodada, a
resposta inconclusiva que não vira pesquisa gravada, e a rota (sem segredo,
segredo errado, Bearer, `x-carga-secret`, corpo com CPF ignorado, `no-store`).

O arquivo era citado aqui desde 21/12/2026 mas **não existia no repositório**;
foi escrito em 24/12/2026, junto com o chamador, antes de ligar a carga.

---

## 10. A OpenTech é irmã, mas roda na VM (não no portal)

A OpenTech (SGR) tem a **mesma cadência de 30 min**, mas por um caminho
diferente da BRK. A OpenTech fica atrás de um **desafio intermitente do
Cloudflare** que só passa de um **IP conhecido**. Quem tem IP fixo é a VM — a
mesma máquina que já roda os robôs do WR e a carga da BRK. Por isso a consulta
à OpenTech **sai da VM e grava direto no banco** (`CARGA_DATABASE_URL`), **sem
passar pelo portal**. Não há rota `/api/carga-opentech`: seria inútil, porque
a chamada precisa sair do IP da VM.

As duas peças, irmãs das da BRK:

| Arquivo | O que faz |
|---|---|
| `API_Opentech/coletor-pesquisa.js` | consulta a OpenTech e faz upsert em `pesquisa_opentech`; escreve **uma linha** de resumo |
| `API_Opentech/coletor-pesquisa.cmd` | entra na raiz do projeto, chama o script, guarda em `logs/coletor-opentech.log` |

**O que cada rodada faz** (leva pequena, para não castigar a API):

1. Motoristas ATIVOS do WR **ainda sem pesquisa**, na ordem de vínculo
   **FROTA → AGREGADO → TERCEIRO**.
2. Se sobrar vaga na leva: **revalida** os que já têm pesquisa mas estão
   vencidos / vencendo em até 30 dias, dos mais antigos para os mais novos.

A pesquisa é **do motorista** (independe da placa): consulta com uma placa
válida fixa da casa. Padrões ajustáveis por variável de ambiente:
`OT_COLETOR_LOTE` (30 consultas/rodada), `OT_COLETOR_PASSO_MS` (6300 ms ≈ 9/min,
abaixo do teto de 10/min do próprio cliente), `OT_COLETOR_PLACA`,
`OT_COLETOR_REVAL_DIAS` (30).

**Segredos:** usuário/senha ficam em `API_Opentech/.env` (nunca impressos); a
string do banco em `.env` da raiz (`CARGA_DATABASE_URL`). A produção é liberada
só no agendador (`OT_PERMITIR_PRODUCAO` no processo), **nunca persistida no .env**.

**A tarefa agendada** (uma vez, num Prompt de Comando como administrador,
trocando o caminho pelo da cópia do projeto na VM):

```
schtasks /Create /TN "TRAFEGO - Coletor pesquisa OpenTech" /SC MINUTE /MO 30 /F /TR "wscript.exe \"C:\dev\TRAFEGO---CADASTRO\scripts\rodar_oculto.vbs\" ..\API_Opentech\coletor-pesquisa.cmd"
```

É o mesmo desenho das tarefas do espelho do canal e da carga da BRK — só muda
o `.cmd` chamado e o intervalo (30 min). Para conferir:
`type logs\coletor-opentech.log` mostra uma linha por rodada:

```
2026-12-28 16:18:23  ok  fila=2 ok=2 sem=0 falhas=0  [novos=2 revalida=0 lote=2]
```

A 1ª carga dos **frotas** (303) já foi feita à mão em 28/12/2026; a partir
daí a tarefa de 30 min cobre agregados, terceiros e as revalidações sozinha.
