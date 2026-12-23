# Contrato do espelho de veículos (`veiculos_wr`)

Combinado entre o **robô de veículos** (que grava) e o **Portal Tráfego
Cadastro** (que lê). Diferente do contrato de parceiros, este documento é
*descritivo*: a tabela já existe e já está carregada. Ele registra o que o
portal passou a depender, para que uma mudança no robô não quebre a tela sem
ninguém perceber.

Conferido em **2026-12-22** contra a tabela em produção (leitura de estrutura e
contagens, autorizada; nenhuma linha de dado foi impressa).

---

## 1. O que é

Uma linha por veículo do Portal WR (Datapar), painel `ag/108`, carregada por
upsert por **placa**. **17.901 linhas** na conferência. O portal **só lê**.

A tabela não é criada por `src/db.js` — é do robô. O portal trata a ausência
dela como "fonte indisponível" e segue em digitação livre (ver
`src/memoria/fontes.js`).

---

## 2. Colunas de que o portal depende

| Coluna | Uso no portal | Preenchimento |
|---|---|---|
| `placa` | **chave**; maiúscula, sem hífen | 17.901 / 17.901 |
| `codigo_veiculo` | vira `wr_id` na proveniência (P5.3) | 17.901 |
| `proprietario` | nome do proprietário; elo com `parceiros_wr` | 17.901 |
| `tipo_veiculo` | deriva o papel cavalo/carreta | 17.901 |
| `frota` | confirma o papel quando o tipo é genérico | 17.901 |
| `marca`, `modelo`, `ano_fabricacao` | o que a tela mostra ao confirmar a placa | ~17.900 |
| `situacao` | `Ativa` / `Inativa` / `Baixada` — avisa na tela | 17.901 |
| `renavam` | lacuna do mapa Datapar que o espelho fecha | 17.853 |
| `chassi` | idem | 17.901 |
| `rntrc`, `licenca_antt` | idem | 16.114 / 15.994 |
| `cidade_registro`, `estado_registro` | emplacamento do veículo | 17.901 |
| `visto_em` | frescor ("dados do Datapar de DD/MM") | — |

Qualquer outra coluna pode mudar sem avisar o portal. **Estas não.**

### 2.1 Papel do veículo: derivado, não declarado

O espelho não diz "cavalo" nem "carreta". O portal deriva:

- **cavalo** — `tipo_veiculo`/`frota` contém `TRACIONADOR` ou `CAVALO`
- **carreta** — contém `SEMI REBOQUE`, `REBOQUE`, `CARRETA` ou `CONTAINER`
- **outro** — o resto (TRUCK, TOCO, VUC): veículo inteiro, não conjunto

Com isso a tela avisa quando a placa de um semi-reboque foi digitada no campo
do cavalo — antes de o Datapar recusar.

### 2.2 `PROPRIO` não é nome de empresa

**5.805 veículos (32%)** trazem o literal `PROPRIO` no campo proprietário: é
frota própria da Jomed. O portal reconhece esse valor e não vai procurar
parceiro nenhum. Se o robô mudar esse rótulo, o P5 passa a fazer 5.805 buscas
fracassadas e a relatar cobertura baixa sem motivo.

### 2.3 Situação: o espelho é histórico, não frota de hoje

Só **1.745** veículos estão `Ativa`; 16.077 `Inativa` e 79 `Baixada`. A tela
mostra a situação junto com o veículo — sem isso ela sugeriria com toda a
confiança um veículo baixado.

---

## 3. O que este espelho NÃO tem

**O documento do proprietário.** Conferido no export completo da grade do
painel `ag/108`: são 34 colunas e nenhuma delas é CNPJ, CPF ou código do
proprietário. É por isso que existe o espelho de parceiros
([CONTRATO-ESPELHO-PARCEIROS.md](CONTRATO-ESPELHO-PARCEIROS.md)), e é por isso
que o elo entre as duas tabelas é o **nome**, com os quatro desfechos
descritos lá.

Também não tem **tara, lotação nem número de eixos**, que o mapa do Datapar
pede. Esses saem do CRLV anexado.

`cidade_registro`/`estado_registro` são do emplacamento do veículo, **não** o
endereço do proprietário. Não servem para o campo de município do
proprietário.

---

## 4. Formato

Datas (`importado_em`, `atualizado_em`, `visto_em`) são `text` no formato
`AAAA-MM-DD`, não `timestamptz`. O portal só lê e exibe; não ordena nem filtra
por intervalo sobre essas colunas.

`renavam`, `rntrc` e `chassi` são texto de dígitos, não inteiros — `renavam`
estoura `int4`.

---

## 5. Pendência em aberto

O Excel Export do AG-Grid exporta **só as colunas visíveis**, e o painel tem
aba **Colunas** na lateral. Vale conferir se existe um "Código Proprietário"
oculto em `ag/108`. Se existir, o elo com `parceiros_wr` deixa de ser por nome
e passa a ser por chave — e os casos ambíguos e órfãos desaparecem.
