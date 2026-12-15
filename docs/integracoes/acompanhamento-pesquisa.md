# Módulo de acompanhamento de pesquisa (BrasilRisk)

**15/12/2026** · montagem em etapas. **Etapa 1 pronta e aguardando validação.**
Nada foi aplicado em banco, nada foi publicado, nenhuma rota nem tela existe ainda.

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
8. **CPF** guardado só com dígitos (é a chave), mas **nunca devolvido nem logado inteiro**: a tela
   recebe `***.982.247-**` e age pelo id do condutor. A tabela de chamadas não guarda CPF.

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

## Próximas etapas (cada uma espera sua validação)

- **Etapa 2 — rotas e permissão:** `GET /api/pesquisa-brk` (lista, lê só o cache) e
  `POST /api/pesquisa-brk/:condutorId/consultar` (uma consulta, com freio). Acesso: a mesma
  regra da Blacklist e dos Relatórios (quem analisa cadastro). **Nenhuma regra de permissão
  existente é alterada.**
- **Etapa 3 — tela:** `/pesquisa-brk` no modelo da Caixa (recortes por situação, busca, selo de
  vencimento, CPF mascarado), com protótipo estático antes. Entrada no menu da conta.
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

- Nenhuma rota, tela ou item de menu. Nenhum arquivo compartilhado além de `src/db.js`
  (bloco aditivo no fim do schema) e do índice de migrations.
- Nenhuma migration aplicada. Nenhuma consulta nova à BRK.
- Nenhum commit nem push.
