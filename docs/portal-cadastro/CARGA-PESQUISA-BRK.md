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

**Teto por rodada de 5 min a esse ritmo: 50 chamadas.**
Fica definido **40 por rodada**, com a margem de sempre.

## 4. A fila: quem é consultado primeiro

Em cada rodada, até 40 CPFs, nesta ordem:

1. **Motorista de solicitação recebida e ainda sem pesquisa.** É o que o
   usuário está acompanhando: entra em até 5 min.
2. **Pesquisa vencida, ou vencendo em 30 dias ou menos** (o grupo "Renovação"
   da tela).
3. **Resto da fila, do mais antigo para o mais novo** — os 2.627 sem resposta.
   A 40 por rodada, esse resto se esgota em cerca de **1 dia**; depois disso as
   rodadas quase sempre acham a fila vazia e não chamam ninguém.

Quem já tem resposta recente **não é consultado de novo**: a trava
`precisaConsultar` continua mandando (6 h para "em andamento", 24 h para
"pendência", e nada para quem está válido e longe de vencer). O número de
chamadas por dia não cresce com o tamanho do cadastro, e sim com o movimento.

## 5. O que falta para ligar

Nada disto está no ar. Em ordem:

1. **`BR_ATIVA=true`** nas variáveis do Vercel, com `BR_LOGIN` e `BR_SENHA`.
   Hoje está desligado em produção **de propósito** — nenhuma chamada sai.
2. **A rota da carga** (`/api/pesquisa-brk/carga`), com a fila da seção 4,
   protegida por segredo próprio, para ninguém de fora disparar.
3. **O agendamento** no `vercel.json`:
   `{ "crons": [{ "path": "/api/pesquisa-brk/carga", "schedule": "*/5 * * * *" }] }`
4. **`BR_CARGA_MIN=5`** nas variáveis. É o que faz a tela trocar
   "sem horário definido" por "próxima em até 5 min" — a legenda só promete a
   próxima atualização quando existe quem a faça.

O item 4 já está implementado e no ar (o servidor manda `cadencia_min` para a
tela). Os itens 1 a 3 são a próxima etapa, e dependem do seu aval: o 1 liga
chamadas reais à gerenciadora em produção.
