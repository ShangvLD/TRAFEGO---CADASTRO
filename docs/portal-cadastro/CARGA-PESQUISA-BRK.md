# Carga automática da pesquisa BrasilRisk — definição

**Decidido por:** Victor Diniz, 21/12/2026.
**Por quê:** a pesquisa passa a fazer parte do acompanhamento da solicitação.
Quem envia um formulário precisa ver, logo depois, se a pesquisa daquele
motorista está válida. Hoje a carga é rodada à mão e a tela diz "próxima
atualização: sem horário definido".

---

## 1. O intervalo

**A cada 5 minutos.** É o piso da faixa que o Victor definiu (5 a 10 min), e a
medição abaixo mostra que cabe com folga: o gargalo não é o volume, é o freio
da gerenciadora — e o volume diário é pequeno perto dele.

A tela não promete relógio ("às 14:35"), e sim **"próxima em até 5 min"**: a
carga roda de 5 em 5 minutos, então 5 min é o pior caso. Prometer o minuto
exato dependeria de a fila ter trabalho e de a BrasilRisk responder.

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

**8 chamadas a cada 5 min = ~2.300 por dia**, contra as ~15 de movimento
diário. Sobra muito: a fila esvazia e as rodadas seguintes não chamam
ninguém. Quem já tem resposta recente não gasta vaga — `consultar` devolve do
cache sem falar com a gerenciadora, e a rodada segue para o próximo.

## 4. A fila: quem é consultado primeiro

Em cada rodada, até 8 CPFs, nesta ordem:

1. **Motorista de solicitação recebida e ainda sem pesquisa.** É o que o
   usuário está acompanhando: entra em até 5 min.
2. **Pesquisa vencida, ou vencendo em 30 dias ou menos** (o grupo "Renovação"
   da tela).
3. **Em andamento na gerenciadora** — vale reperguntar (a cada 6 h, pela trava
   que já existe).
4. **Resto de quem nunca teve resposta.** A 8 por rodada, esse resto se esgota
   em pouco mais de **1 dia**; depois disso as rodadas quase sempre acham a
   fila vazia e não chamam ninguém.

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

| Peça | Estado |
|---|---|
| Serviço (`carga()` em `src/pesquisa-brk.js`) | pronto |
| Rota `/api/carga-pesquisa` | pronta, responde 503 sem segredo |
| Quem chama de 5 em 5 min | **falta decidir** — ver seção 8 |
| `CRON_SECRET` | **não definido** |
| `BR_CARGA_MIN` | **não definido** |
| `BR_ATIVA` | **não definido** (a consulta à BRK está desligada) |

Com isso, o agendador chama de 5 em 5 minutos e recebe `503 sem_segredo`.
**Nenhuma chamada sai para a gerenciadora**, e a tela continua dizendo
"próxima atualização: sem horário definido".

## 7. Quem vai chamar de 5 em 5 minutos

O agendamento **não pode ficar no Vercel com o plano atual**. Tentamos em
22/12/2026 e o deploy foi recusado: no plano Hobby o cron roda **no máximo uma
vez por dia** (o próprio erro aponta para a página de preços de cron do
Vercel). Uma vez por dia não serve para quem acompanha uma solicitação.

Três caminhos, em ordem de custo:

1. **A VM que já roda o robô do WR.** Ela já existe, já roda sozinha e já fala
   com o Supabase. Uma tarefa agendada de 5 em 5 minutos chamando a URL com o
   segredo no cabeçalho resolve, sem custo novo:
   `curl -s -H "Authorization: Bearer <CRON_SECRET>" https://<portal>/api/carga-pesquisa`
   **É a recomendação:** nada novo para contratar e nada novo para manter.
2. **Vercel Pro.** Libera cron de 5 em 5 min; é só devolver o bloco `crons` ao
   `vercel.json` (ele está guardado na seção 9).
3. **Um agendador externo** (cron-job.org e parecidos). Funciona, mas põe mais
   um serviço de fora no caminho — e ele passaria a conhecer o segredo.

## 8. O que falta para ligar

Três variáveis no Vercel, nesta ordem — e nenhuma delas é minha para pôr:

1. **`CRON_SECRET`** — um texto longo e aleatório, inventado na hora (uns 40
   caracteres). Não é senha de ninguém, não vale em outro lugar, e você não
   precisa guardar: se perder, gera outro. É só a senha desta rota. A partir
   daqui o agendador consegue entrar, e a rota responde `503 desligada`.
2. **`BR_CARGA_MIN=5`** — a cadência. A tela passa a dizer "próxima em até
   5 min". A rota ainda não chama ninguém.
3. **`BR_ATIVA=true`**, com `BR_LOGIN` e `BR_SENHA` — **é esta que liga as
   chamadas reais à BrasilRisk em produção.**

Dá para parar em qualquer degrau, e desligar é tirar a variável de volta.

## 9. O bloco de cron, para quando o plano permitir

```json
"crons": [{ "path": "/api/carga-pesquisa", "schedule": "*/5 * * * *" }]
```

Vai no `vercel.json`, ao lado de `rewrites` e `functions`. Com o plano Hobby
ele **derruba o deploy** — foi o que aconteceu em 22/12/2026.

---

Prova: `bench/carga.test.js` — 22 verificações com serviço e transporte de
mentira (sem banco, sem BRK), cobrindo os dois desligamentos, a ordem da fila,
o tamanho da leva, a rodada que continua de onde parou, a falha de rede que não
derruba a rodada, e a rota (sem segredo, segredo errado, Bearer, cabeçalho,
corpo com CPF ignorado).
