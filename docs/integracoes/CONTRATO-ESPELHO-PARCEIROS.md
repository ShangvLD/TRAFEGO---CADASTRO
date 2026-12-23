# Contrato do espelho de parceiros (`parceiros_wr`)

Este documento é o combinado entre o **robô de parceiros** (que grava) e o
**Portal Tráfego Cadastro** (que lê). O robô pode mudar por dentro à vontade;
o que não pode mudar sem avisar é o que está escrito aqui.

Medições deste documento: export do painel em **2026-12-22**, cruzado com
`veiculos_wr` do mesmo dia. Nenhum dado pessoal foi impresso para produzi-las.

---

## 1. Por que esta tabela existe

O painel de veículos (`ag/108`) traz o proprietário **só pelo nome**. Não há
coluna de documento nem de código do proprietário — conferido no export
completo da grade, 34 colunas, nenhuma delas de documento.

O Datapar, porém, **exige o CNPJ do proprietário** para cadastrar o veículo.
Essa tabela é a ponte: ela traz o documento que o painel de veículos não tem.

Sem ela, o Tráfego digita o CNPJ na mão em todo cadastro de agregado ou
terceiro. Com ela, digita só quando o espelho não souber responder.

---

## 2. Fonte

| | |
|---|---|
| Sistema | Portal WR (Datapar) |
| Painel | `#/portal-wr/painel/ag/104` — "Relação de Parceiros Comerciais Jomed" |
| Caminho | botão direito na grade → Exportar → Excel Export |
| Filtro | coluna **Classificação**, texto `CARRETEIRO`, por *contém* |
| Volume esperado | ~4.300 linhas (1ª carga: **4.279**) |

### 2.1 O filtro é obrigatório, não é economia

Sem filtro, a exportação **vem cortada em 99.999 linhas** (99.999 linhas,
99.999 códigos distintos — é teto, não total). Um arquivo truncado é pior que
um arquivo pequeno: parece completo. Com o filtro, o conjunto cabe inteiro.

### 2.2 Por que `CARRETEIRO` e não `FORNECEDOR/CARRETEIRO`

O filtro é por *contém*, então `CARRETEIRO` pega as quatro classificações que
importam. Cobertura medida sobre os 12.131 veículos de terceiro/agregado
(fora os 5.805 marcados `PROPRIO`, que são frota própria e não precisam de
busca):

| Filtro | Veículos cobertos |
|---|---|
| contém `FORNECEDOR/CARRETEIRO` | 9.742 — 80,3% |
| **contém `CARRETEIRO`** | **11.931 — 98,4%** |
| contém `CARRETEIRO` ou `FORNECEDOR` | 11.952 — 98,5% |
| sem filtro | 11.989 — 98,8% |

`FORNECEDOR/CARRETEIRO` sozinho deixa de fora **2.189 veículos** —
1.964 de parceiros classificados só como `CARRETEIRO` e 206 como
`CLIENTE/CARRETEIRO`. Acrescentar `FORNECEDOR` ao filtro rende 21 veículos a
mais e traz junto 5.074 linhas irrelevantes: não compensa.

### 2.3 Travas de execução

- **Digitar o filtro a cada execução.** Não confiar no *Salvar Grid*: estado
  salvo no servidor é estado que alguém muda sem avisar, e o robô exportaria
  o conjunto errado em silêncio.
- **Falhar alto** se a grade filtrada vier com **menos de 2.000** ou **mais de
  20.000** linhas, com print em `_falhas/` e saída != 0. Isso pega tanto o
  filtro que não aplicou (volta 99.999) quanto o que aplicou errado e zerou.
- Não mexer nas colunas visíveis da grade. O corte de colunas é no `apurar`,
  não no painel — o robô não deixa marca na tela de ninguém.

---

## 3. O que se guarda, e o que não

O painel devolve 20 colunas. **O robô guarda as 20 colunas do painel** (decisão de quem o construiu, em
22/12). O portal **lê cinco**:

| Coluna do painel | Coluna da tabela | Uso no portal |
|---|---|---|
| Código | `codigo` | chave; vira `wr_id` na proveniência |
| Razão Social | `razao_social` | elo com `veiculos_wr.proprietario` |
| CNPJ | **`documento`** | o que o Datapar exige; só dígitos, NULL quando vazio |
| Classificação | `classificacao` | contexto na tela |
| Situação | `situacao` | `Ativo` / `Inativo` / `Bloqueado` |

**Atenção ao nome:** a coluna do documento chama-se **`documento`**, não
`cnpj`, e guarda **CNPJ para pessoa jurídica e CPF para o carreteiro pessoa
física** — o que o recorte por CARRETEIRO torna comum. O portal decide PF/PJ
pelo tamanho (11 ou 14 dígitos), nunca pelo nome da coluna.

As outras quinze colunas (endereço, telefone, CEP, coordenadas, grupo, seguro)
o portal **não lê**. Elas são dado pessoal de terceiro que o cadastro de
veículo não usa; se um dia saírem do robô, nada aqui quebra.

---

## 4. A tabela

Mesmas convenções de `veiculos_wr` e `motoristas_wr`: texto para quase tudo,
datas como texto `AAAA-MM-DD`, criação idempotente, gravação direta da VM.

Criada pelo próprio robô (`06_parceiros_jomed/parceiro_supabase.py`), com
`codigo` como chave e upsert `ON CONFLICT (codigo)`. Quem sai do recorte
permanece no banco com o `visto_em` antigo.

As colunas que o portal usa: `codigo`, `razao_social`, `documento`,
`classificacao`, `situacao`, `visto_em`.

**Razão social não serve de chave**: 6.901 nomes se repetem no cadastro
completo.

**Pendente:** não existe coluna `razao_norm` nem índice sobre a razão social
normalizada. Hoje o portal normaliza na consulta
(`translate(upper(razao_social), ...)`), o que funciona mas **não usa índice**.
Com 4.279 linhas isso é irrelevante; se a tabela crescer muito, vale o robô
gravar `razao_norm` e um índice sobre ela.

**Chave: `codigo`.** É o identificador do próprio painel e é único (99.999
códigos em 99.999 linhas). Razão social **não** serve de chave: 6.901 nomes se
repetem no cadastro.

**Upsert por `codigo`**, `ON CONFLICT DO UPDATE`. Quem sai do export permanece
no banco com o `visto_em` antigo — some do painel não quer dizer que deixou de
existir.

**Documento vazio grava NULL, nunca string vazia nem zero.** No export
completo (antes do filtro), 24,4% das linhas não tinham documento. "Sem dado"
não pode virar dado — e um documento em branco é exatamente o desfecho
`sem_documento` do §5.2, que a tela sabe tratar.

As medições do §2.2 e do §5.2 foram feitas sobre o export **sem filtro** de
22/12. Depois da primeira carga filtrada (4.279 parceiros), vale refazê-las
sobre a tabela — é consulta de contagem, sem dado pessoal.

---

## 5. A regra de ligação com `veiculos_wr`

O elo entre as duas tabelas é **o nome**, porque é o único que existe. Isso
exige cuidado, e o cuidado está escrito aqui.

### 5.1 Normalização (`razao_norm`)

Quem normaliza é o robô, não o portal — assim os dois lados comparam
exatamente a mesma coisa, e a regra vive num lugar só:

1. maiúsculas;
2. remover acentos (NFKD, descartando os combinantes);
3. trocar tudo que não for `A-Z`, `0-9` ou espaço por espaço;
4. colapsar espaços repetidos e aparar as pontas.

O mesmo tratamento se aplica a `veiculos_wr.proprietario` na hora da consulta.

### 5.2 O que a consulta devolve

Dado o nome do proprietário de um veículo, a busca tem **quatro desfechos**, e
o portal precisa tratar os quatro:

Medido na tabela carregada em **23/12/2026** (17.916 veículos, 4.279
parceiros; só contagens). Base: os **12.116 veículos de terceiro/agregado**,
fora os 5.800 marcados `PROPRIO`.

| Desfecho | Nomes | Veículos | O que a tela faz |
|---|---:|---:|---|
| **um** documento | 2.051 | **8.578 — 70,8%** | preenche e diz de onde veio |
| nome achado, **sem** documento | 1.581 | 3.150 — 26,0% | campo editável, com o aviso |
| **dois ou mais** documentos | 9 | 178 — 1,5% | **não escolhe**, pede para digitar |
| nome não existe no cadastro | 127 | 210 — 1,7% | campo editável, com o aviso |

A cobertura real bateu com a estimativa feita sobre o export (71,1%). O filtro
por CARRETEIRO não custou praticamente nada: os órfãos subiram de 142 para 210
veículos.

A linha do meio é a regra mais importante deste documento. **Nome ambíguo não
se resolve por palpite** — nem "o primeiro", nem "o ativo", nem "o de código
menor". Um CNPJ errado no Datapar é pior que um campo vazio: o vazio o Tráfego
vê e preenche; o errado ninguém vê.

### 5.3 `PROPRIO` não é busca

5.805 veículos (32% do total) têm `PROPRIO` no campo proprietário: é frota
própria da Jomed. Esses não passam pelo espelho de parceiros — o CNPJ é o da
própria empresa, constante. Tratar `PROPRIO` como nome a procurar produz 5.805
buscas fracassadas e um alarme falso de baixa cobertura.

---

## 6. O que este espelho não resolve

- **Proprietário pessoa física.** O cadastro de parceiros não tem **nenhum**
  CPF: zero linhas com documento de 11 dígitos em 99.999. Quem for PF continua
  com o documento digitado.
- **Tara, lotação e número de eixos**, que o mapa do Datapar pede e nenhum dos
  dois painéis WR fornece. Saem do CRLV, anexado pelo motorista.
- **Município do proprietário.** `veiculos_wr.cidade_registro` é o
  emplacamento do veículo, não o endereço de quem é dono.

---

## 7. Pendência em aberto

O painel de veículos tem aba **Colunas** na lateral, e o Excel Export do
AG-Grid exporta **só as colunas visíveis**. Vale abrir essa aba em `ag/108` e
procurar um "Código Proprietário" oculto. Se existir, a ligação deixa de ser
por nome e passa a ser por chave — e os 1,6% ambíguos e 1,2% órfãos somem.
Enquanto não se confere, vale a regra do §5.
