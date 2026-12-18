# Saída de dados do Portal — desenho das tabelas

**Situação: desenho. Nada foi aplicado no banco.** Nenhuma consulta foi feita ao Supabase,
nenhuma migração foi escrita em `src/db.js`. Este arquivo existe para a decisão ser tomada
antes de os dados existirem — depois, cada mudança custa migração.

Pedido (08/12/2026): as informações pertinentes de **pesquisa, motorista e solicitação**
precisam poder ser enviadas para outras pessoas e sistemas, por webhook ou API.

---

## 1. Webhook ou API? Os dois, e eles não competem

| | Quem começa a conversa | Serve para |
|---|---|---|
| **Webhook** (nós avisamos) | o Portal | "aconteceu agora": cadastro aprovado, pesquisa vencendo, RDO reprovado |
| **API de leitura** (eles perguntam) | o outro sistema | "como está hoje": a situação de um motorista, a lista de pesquisas vencendo |

O webhook evita que o outro lado fique perguntando de minuto em minuto. A API evita que
ele dependa de ter recebido todos os avisos. Quem tem só webhook perde o que falhou; quem
tem só API consulta no vazio. **O desenho abaixo serve aos dois**, porque os dois leem a
mesma tabela de eventos.

## 2. O padrão: outbox

O envio **não** sai de dentro da transação que grava o cadastro. Grava-se o evento na
mesma transação, e um processo separado entrega. Isso é o que impede os dois erros caros:

- aprovar o cadastro e **não** avisar (porque o webhook do outro lado estava fora do ar);
- avisar e **não** ter aprovado (porque a transação deu rollback depois do envio).

```
  solicitação aprovada ──┐
                         ├── MESMA transação ──> evento_saida (pendente)
  cadastro gravado ──────┘
                                                      │
                                   processo de entrega│(cron da Vercel ou chamada pós-resposta)
                                                      ▼
                                   destino_saida ──> entrega_saida (tentativas)
```

## 3. Tabelas propostas

Três, e só três. Nomes no padrão do projeto (minúsculo, `_`), colunas `text` para datas
como o resto do schema já faz.

### 3.1 `evento_saida` — o que aconteceu

| Coluna | Tipo | Para quê |
|---|---|---|
| `id` | identity PK | — |
| `chave` | text UNIQUE | **ID estável** do evento, gerado por nós (ex.: `sol-1048-aprovada-v1`). É o que o outro lado usa para não processar duas vezes |
| `tipo` | text | `solicitacao.aprovada`, `solicitacao.reprovada`, `pesquisa.vencendo`, `pesquisa.vencida`, `motorista.atualizado`, `rdo.decidido` |
| `entidade` | text | `solicitacao` \| `condutor` \| `veiculo` \| `pesquisa` |
| `entidade_id` | text | o id dela no Portal |
| `carga` | text (JSON) | o retrato dos dados **no momento do evento** |
| `versao` | integer | versão do formato da carga, começa em 1 |
| `criado_em` | text | — |

A carga é um retrato, não um ponteiro: quem recebe em janeiro e processa em março precisa
ver o que valia em janeiro. E é o que permite reenviar sem reconstruir nada.

### 3.2 `destino_saida` — quem recebe

| Coluna | Tipo | Para quê |
|---|---|---|
| `id` | identity PK | — |
| `nome` | text | "Dashboard Jomed", "Brasil Risk", "Planilha da operação" |
| `url` | text | para onde fazer o POST |
| `segredo` | text | assina o envio (HMAC-SHA256 no cabeçalho), igual ao que `FORMS_WEBHOOK_SECRET` já faz na entrada |
| `tipos` | text (JSON) | quais tipos de evento este destino recebe — ninguém recebe tudo por padrão |
| `ativo` | smallint | desligar sem apagar |
| `criado_em` | text | — |

### 3.3 `entrega_saida` — o que foi tentado

| Coluna | Tipo | Para quê |
|---|---|---|
| `id` | identity PK | — |
| `evento_id` / `destino_id` | FK | — |
| `situacao` | text | `pendente` \| `entregue` \| `falhou` \| `desistiu` |
| `tentativas` | integer | — |
| `proxima_em` | text | espera crescente entre tentativas |
| `http_status`, `resposta` | integer / text | o que o outro lado respondeu — é isto que responde "por que não chegou?" |
| `criado_em`, `atualizado_em` | text | — |

Uma linha por **par evento × destino**: dois destinos, duas entregas, cada uma com a sua
história. Sem isso, "falhou" não diz para quem.

## 4. O que precisa ser decidido antes de aplicar

1. **Quem são os destinos reais?** Dashboard Jomed, gerenciadoras, alguém mais?
2. **Quais eventos interessam?** A lista acima é proposta, não levantamento.
3. **O que vai na carga, campo a campo** — e aqui entra a regra de dado pessoal: CPF
   completo só vai se o destino tiver razão para recebê-lo; o padrão é mascarado.
4. **Quem dispara a entrega na Vercel?** Função serverless não fica rodando: ou Vercel
   Cron, ou disparo logo depois da resposta. Decide o volume.
5. **Retenção**: evento antigo fica para sempre? Proposta: 180 dias e arquiva.

## 5. O que fazer agora (e o que não fazer)

**Agora:** nada no banco. Este desenho, revisado por você.

**Quando aprovar:** as três tabelas entram em `src/db.js` como qualquer outra —
`CREATE TABLE IF NOT EXISTS`, sem tocar em nada existente. Criar tabela vazia não muda
comportamento nenhum: o sistema continua idêntico até alguém escrever nela.

**O que já dá para fazer sem tabela nenhuma:** manter **IDs estáveis** em tudo que for
aparecer para fora. É de graça hoje e impagável depois — era o item 8 do briefing
original, e segue valendo.
