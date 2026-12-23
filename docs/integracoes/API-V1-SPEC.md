# API /api/v1 — especificação para o Painel JOMED (Bloco A)

Data: 23/12/2026 · **Bloco A: código e documento, nada em produção.** A rota existe no código
([src/api-v1.js](../../src/api-v1.js)) mas **não vai ao ar** enquanto `API_V1_ATIVA !== 'true'`.
O Bloco B (aplicar o F-mínimo, deploy, emitir chave, hardening) espera o OK do Victor **e** do
Saulo. Base: `ETAPA2-PLANO-V1.md`. O coletor do Painel pode ser escrito contra este documento e
contra o exemplo da §8 — que é resposta concreta, não prosa.

Verificado localmente: o handler real foi rodado contra **5 linhas reais** do banco (leitura) +
linhas fictícias, 25+ asserções, **todas passando** — vínculo (incluindo `desligado`/`outro`/`null`),
CNH nas quatro faixas, paginação, auth 401/403/400, varredura anti-PII, trava de boot, CPF de dígitos
repetidos aceito, e o **portão `API_V1_ATIVA` nos três estados**. Arnês efêmero, reconstruível.

---

## 1. Autenticação

- Cabeçalho `Authorization: Bearer <chave>`. Sem ele → **401**.
- Guardamos só o **hash** da chave (`sha256` hex) em `api_cadastro.api_clientes.chave_hash`; a
  chave crua vive no cliente. A validação hasheia o que chegou e compara com o banco.
- Cada chave tem **escopos** (`["motoristas"]` ou `["*"]`). Sem escopo para a rota → **403**.
- A chave de produção é emitida no Bloco B, **fora de banda** (não por commit, não por log). Como
  emitir/revogar/trocar: rodapé de [F_06min](../../sql/propostas/F_06min_api_clientes_acessos.sql).

## 2. `GET /api/v1/motoristas`

Fonte: `public.motoristas_wr` (espelho do Datapar, robô WR diário). **Sem filtro de situação**
(decisão do Victor, 23/12): devolve todos, com `situacao` no corpo — o Painel filtra na tela.

Query string:

| Parâmetro | Padrão | Regra |
|---|---|---|
| `limit` | 100 | inteiro 1..500; acima de 500 é cortado em 500; não-inteiro → **400** |
| `cursor` | — | `wr_id` inteiro da última linha da página anterior; não-inteiro → **400** |

**Paginação = snapshot por `wr_id`.** Percorra do início seguindo `proximo_cursor` até `null`.
Como `wr_id` é estável, único e não-nulo (15.417 linhas, 0 nulos), ele é o cursor. **Tombstone por
ausência:** faça `upsert` por `wr_id` e **apague** da sua cópia o `wr_id` que não vier mais no
snapshot completo. (Não há `excluido_em` nesta rota: o espelho mantém quem saiu como `INATIVO`, não
apaga — ver §6.)

## 3. Dicionário de campos (classificação LGPD)

Legenda: **N** não-pessoal · **P** pessoal (baixa sensibilidade).

| Campo | Tipo | LGPD | Origem | Observação |
|---|---|---|---|---|
| `cpf_hash` | text\|null | N* | HMAC no Node sobre `cpf` | chave de ligação; `null` se o CPF não tem 11 dígitos. *não reverte sem o segredo |
| `wr_id` | int | N | `wr_id` | id Datapar; âncora/atributo, **não** é a chave de ligação |
| `vinculo` | enum\|null | N | derivado de `classificacao` | `frota\|agregado\|terceiro\|candidato\|desligado\|outro\|null` — ver abaixo |
| `classificacao` | text\|null | N | `classificacao` | texto cru do Datapar ("13 - MOTORISTA TERCEIRO"); fidelidade/debug |
| `situacao` | text\|null | N | `situacao` | `ATIVO\|INATIVO\|AG. LIBERAÇÃO` |
| `categoria` | text\|null | N | `categoria` | categoria da CNH (E, AE, D…) |
| `cnh_situacao` | enum | N | derivado de `vencto_cnh` | `vigente\|a_vencer_30\|vencido\|sem_data` |
| `cnh_vencimento` | date\|null | **P** | `vencto_cnh` (ISO) | data; para "vence em". Decisão do Victor: **mantida** |
| `dias_ferias` | int\|null | N | `dias_ferias` | |
| `data_ref_ferias` | date\|null | N | `data_ref_ferias` | |
| `dias_folga` | int\|null | N | `dias_folga` | |
| `data_ref_folga` | date\|null | N | `data_ref_folga` | |

**NUNCA sai:** `cpf`, `nome`, `telefone`, `celular`, `observacao`, `motivo_ultima_ocorrencia`,
`carta_advertencia`, `cad_nr`. A lista de permissão é `mapearMotorista` em
[src/api-v1.js](../../src/api-v1.js) — nada fora dela chega ao corpo. (Verificado por varredura
automática no arnês.)

`cnh_situacao`: `sem_data` se `vencto_cnh` nulo/inválido; `vencido` se a data < hoje;
`a_vencer_30` se faltam 0–29 dias; `vigente` se faltam ≥ 30 dias (UTC).

**`vinculo` — enum da API, diverge da tela de propósito** (`vinculoParaApi` em
[src/api-v1.js](../../src/api-v1.js)):

| Valor | Quando |
|---|---|
| `frota` · `agregado` · `terceiro` · `candidato` | regex da classificação (inclui "CAVALO MECANICO - TERCEIRO/AGREGADO") |
| `desligado` | "34 - MOTORISTA DESLIGADO" — **nunca** terceiro aqui (são 254; na grade do Painel cairiam no balde de Terceiro como se ativos — erro silencioso) |
| `outro` | classificado, mas **não** é vínculo de motorista de carga: ajudante, manobrista, PX, master drive, comercial, "não utilizar"… |
| `null` | **só** quando `classificacao` está vazia no Datapar (não classificado) |

A tela de pesquisa (`vinculoDoDatapar`) trata desligado como terceiro e junta tudo que não bate em
`null` — comportamento correto **para ela**, mantido. A API separa porque a grade do Painel filtra
por vínculo e "não classificado" ≠ "classificado como não-carga".

## 4. Envelope da resposta

```json
{
  "dados": [ /* linhas da §3 */ ],
  "proximo_cursor": 4087,          // wr_id da última linha; null quando acaba
  "gerado_em": "2026-12-23T12:00:00.000Z",
  "frescor": { "atualizado_em": "2026-12-23 11:00:57", "frescor_ok": true, "frescor_limite_horas": 48 }
}
```

**Frescor (3 campos, como o Victor pediu):** `atualizado_em` é o carimbo de lote do espelho (o robô
reescreve tudo junto); `frescor_ok` = o lote está dentro do limite; `frescor_limite_horas` = o
limite em uso (padrão **48h**, configurável por env `API_V1_FRESCOR_HORAS`, sem precisar de deploy).
A tela escreve "dado de X atrás, limite de 48h" em vez de um alerta mudo.

## 5. `cpf_hash` — algoritmo, trava e vetores de teste

**Algoritmo (inequívoco):**
```
cpf_digitos = só os dígitos do CPF              // "529.982.247-25" -> "52998224725"
se length(cpf_digitos) != 11: cpf_hash = null   // linha sem CPF não ganha chave falsa
cpf_hash = HMAC_SHA256( chave = SEGREDO, mensagem = cpf_digitos ).hex_minusculo
```
Em Node (é o código real, [src/cpf-hash.js](../../src/cpf-hash.js)):
```js
crypto.createHmac('sha256', SEGREDO).update(cpfDigitos, 'utf8').digest('hex')
```
- **Normalização do CPF (idêntica nos dois lados, obrigatória):** tirar tudo que não é dígito e
  exigir **exatamente 11 posições**. **Não** validar dígito verificador. **Não** descartar CPFs de
  dígitos repetidos (`00000000000` e afins) — eles geram hash normalmente. Qualquer filtro a mais
  (CPF inválido, repetido, lista de bloqueio) fica a cargo de cada lado **depois** do hash, nunca
  antes — senão um lado descarta uma linha que o outro mantém e a diferença some dentro da taxa de
  cobertura, sem ninguém explicar.
- **Chave × mensagem:** a chave do HMAC é o SEGREDO; a mensagem é o CPF. Não inverta.
- **Segredo:** vive em env `CPF_HASH_SEGREDO`, combinado fora de banda, igual nos dois lados.
  Nunca no banco, nunca no corpo, nunca em log.
- **Trava de boot (pedido do Victor):** a API **recusa subir** se `CPF_HASH_SEGREDO` estiver vazio
  **ou** igual ao segredo de teste — falha no boot com mensagem clara, sem padrão silencioso.

**Segredo de teste (publicado de propósito; só para vetores reprodutíveis, nunca produção):**
```
SEGREDO_DE_TESTE_NAO_USAR_EM_PRODUCAO
```
**Vetores (CPF FICTÍCIO → cpf_hash esperado sob o segredo de teste).** O coletor do Painel deve
reproduzir estes **antes** de ligar em produção — se não baterem, o erro está no cálculo, não na
ligação:

| CPF fictício | cpf_hash (segredo de teste) |
|---|---|
| `11111111111` | `4c5e708cd0a90a92c458efefbc8fe3789c803da27c0d396d88adcf6a89ee3006` |
| `12345678909` | `fdee89ef9e4c5bc7e037c7749bd40d6edee97f845544d7d093d8a34feebc9c6b` |
| `52998224725` | `144196d599786c590b29917487fcd3c3fa4733f62d041e95a69b6ee18e60ae3c` |
| `00000000191` | `1c5baa5dce1b75eb27a7d7f6b6d8268ee7279804f171717c23f4e3e943a0f8ec` |

**Troca do segredo de produção (fora de banda):** combinar o novo segredo nos dois lados ao mesmo
tempo. Como o `cpf_hash` é determinístico pelo segredo, **trocar o segredo invalida todos os hashes
já gravados** — ambos os lados recalculam a partir da origem (nós do `motoristas_wr`, o Painel do
`opentech_cadastros`) na primeira coleta após a troca, e a ligação volta a casar. Não há migração de
dado: é só recomputar. Evite trocar sem avisar — durante a janela em que um lado trocou e o outro
não, a interseção cai a zero.

## 6. Tabela de erros

| HTTP | `erro` | Quando | O que o consumidor faz |
|---|---|---|---|
| 200 | — | ok (inclusive `dados: []`) | processa; segue `proximo_cursor` até `null` |
| 400 | `limit_invalido`/`cursor_invalido` | query malformada | corrige o parâmetro; não repete igual |
| 401 | `sem_chave`/`chave_invalida` | falta Bearer ou chave não bate/inativa | não repete; verifica a chave fora de banda |
| 403 | `sem_escopo` | chave válida sem escopo para a rota | pede escopo; não repete igual |
| 404 | — | rota não montada (`API_V1_ATIVA` off) | é estado de Bloco B ainda desligado; aguarda |
| 500 | `erro_interno` | falha inesperada | repete no **próximo ciclo** (diário), não em loop |

Corpo de erro: `{ "erro": "<código>", "mensagem": "<texto sem dado pessoal>" }`.

**Ritmo (429):** o consumidor é um só e chama 1×/dia — **não há limitador implementado no Bloco A**.
Se um dia houver mais clientes, entra `429` com `Retry-After`; está no contrato geral
([api-dashboard-v1.md](api-dashboard-v1.md) §5), não aqui. Não prometer o que o código ainda não faz.

## 7. Limites e versão

- `limit` padrão 100, máximo 500.
- Versão no caminho (`/api/v1`). Acrescentar campo é **compatível** (o coletor deve ignorar campo
  desconhecido). Mudança incompatível → `/api/v2`, com convivência. Aviso de mudança: por este
  documento + mensagem direta ao Victor antes do deploy que muda contrato.

## 8. Exemplo de resposta (DADOS FICTÍCIOS — gerado pelo handler real)

> Os `cpf_hash` abaixo são dos **CPFs fictícios** da §5 sob o **segredo de teste**. Um exemplo com
> `cpf_hash` **real** só pode ser capturado sob o segredo de **produção** (que não se publica, senão
> o hash vira recuperável por dicionário) — isso é Bloco B. A **forma** aqui é idêntica à real.

`GET /api/v1/motoristas?limit=100`
```json
{
  "dados": [
    { "cpf_hash": "fdee89ef9e4c5bc7e037c7749bd40d6edee97f845544d7d093d8a34feebc9c6b",
      "wr_id": 4021, "vinculo": "terceiro", "classificacao": "13 - MOTORISTA TERCEIRO",
      "situacao": "ATIVO", "categoria": "E", "cnh_situacao": "vigente",
      "cnh_vencimento": "2028-05-14", "dias_ferias": null, "data_ref_ferias": null,
      "dias_folga": null, "data_ref_folga": null },
    { "cpf_hash": "144196d599786c590b29917487fcd3c3fa4733f62d041e95a69b6ee18e60ae3c",
      "wr_id": 4055, "vinculo": "frota", "classificacao": "19 - MOTORISTA FROTA",
      "situacao": "ATIVO", "categoria": "AE", "cnh_situacao": "a_vencer_30",
      "cnh_vencimento": "2027-01-08", "dias_ferias": 30, "data_ref_ferias": "2027-03-01",
      "dias_folga": 2, "data_ref_folga": "2027-01-15" },
    { "cpf_hash": "4c5e708cd0a90a92c458efefbc8fe3789c803da27c0d396d88adcf6a89ee3006",
      "wr_id": 4087, "vinculo": "desligado", "classificacao": "34 - MOTORISTA DESLIGADO",
      "situacao": "INATIVO", "categoria": null, "cnh_situacao": "sem_data",
      "cnh_vencimento": null, "dias_ferias": null, "data_ref_ferias": null,
      "dias_folga": null, "data_ref_folga": null }
  ],
  "proximo_cursor": null,
  "gerado_em": "2026-12-23T12:00:00.000Z",
  "frescor": { "atualizado_em": "2026-12-23 11:00:57", "frescor_ok": true, "frescor_limite_horas": 48 }
}
```

## 9. Variáveis de ambiente

| Var | Para quê | Bloco |
|---|---|---|
| `API_V1_ATIVA` | `'true'` monta a rota; qualquer outra coisa = desligada (404) | B liga |
| `CPF_HASH_SEGREDO` | segredo do HMAC (produção). Vazio ou = teste → **não sobe** | B define |
| `API_V1_FRESCOR_HORAS` | limite de frescor (padrão 48) | opcional |

Montagem no `server.js` (uma linha, o próprio portão; não monta nada se `API_V1_ATIVA !== 'true'`):
```js
require('./src/api-v1').montarSeAtiva(app);
```
`montarSeAtiva(app, env)` foi testado nos três estados (ausente, `'false'`, `'true'`): nos dois
primeiros devolve `false` e **não registra rota**; no terceiro monta `/api/v1` e devolve `true`.

## 10. Hardening — condição de "pronto" (Bloco B, não "depois se der")

Como a rota mora no mesmo app e herda a conexão privilegiada (BYPASSRLS), **antes de consumo real**
entram, como condição: a view `api_cadastro.v1_motoristas` **sem PII** + papel de login só-leitura
(do [F_06](../../sql/propostas/F_06_papel_api_clientes_acessos.sql) completo), e a rota passa a ler
a view por esse papel, não a tabela-base pela conexão do app. Enquanto isso não entra, a barreira de
PII é só a lista de permissão no Node — suficiente para a prova, não para cliente real.

---

## Entregáveis do Bloco A (todos aqui)

- Código: [src/api-v1.js](../../src/api-v1.js), [src/cpf-hash.js](../../src/cpf-hash.js).
- SQL F-mínimo (não aplicado): [F_06min](../../sql/propostas/F_06min_api_clientes_acessos.sql).
- Spec, vetores de teste, tabela de erros, limites, exemplo: este documento.

## O que falta para o primeiro dado na tela (Bloco B, seu OK + do Saulo)

Aplicar F-mínimo · emitir a chave do Painel (fora de banda) · ligar `API_V1_ATIVA` com
`CPF_HASH_SEGREDO` de produção · deploy · hardening (§10) como condição. Nada disto sem autorização.

Aguardando validação.
