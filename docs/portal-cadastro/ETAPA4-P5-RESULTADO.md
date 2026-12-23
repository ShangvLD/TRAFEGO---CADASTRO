# Etapa 4 — P5 (memória de cadastro): construído e testado

Data: **22/12/2026** · Worktree `feature/cadastro-fechamento` · **Nada aplicado
em produção.**

O P5 fecha a série P1 → P2 → P3 → P5. Depende do P2 (estado e evento), do P4
(extração tolerante de `detalhes`) e dos espelhos que os robôs da VM escrevem.

---

## 1. A ideia, em uma frase

**O usuário informa a placa; o veículo vem do Datapar e o proprietário vem
junto.** Não existe busca de proprietário por nome como entrada — a lista de
proprietários é derivada do veículo, nunca digitada.

Isso resolve a lacuna que a Etapa 1 registrou como "proprietário sem fonte", e
é o que estanca as **514 grafias distintas** que o campo livre produziu em 826
respostas.

---

## 2. O que foi construído

### P5.1 — Fontes (`src/memoria/fontes.js`)

Uma camada sobre os três espelhos: `motoristas_wr` (15.379 linhas),
`veiculos_wr` (17.901) e `parceiros_wr` (o robô está sendo construído).

**Toda consulta tolera a ausência da tabela.** Nenhuma delas é criada por
`src/db.js`: podem não existir, podem sumir. A resposta é "fonte
indisponível", nunca um erro — e o formulário segue em digitação livre
marcada.

`disponibilidade()` alimenta a linha "Sugestões do Datapar: motoristas de
22/12/2026 · veículos de 22/12/2026" no alto do formulário. Dado velho avisa,
não trava.

### P5.2 — Rotas (`src/rotas-memoria.js`)

| Rota | O que faz |
|---|---|
| `GET /api/memoria/fontes` | o que cada espelho tem e de quando é |
| `POST /api/memoria/busca` | `{tipo, termo}` — motorista ou veículo |
| `POST /api/memoria/veiculo` | `{placa}` — o caminho do P5.3 |
| `POST /api/memoria/historico` | `{cpf}` ou `{placa}` — duplicidade |

Travas: mínimo de 3 caracteres, teto de 10 resultados (o teto é da **fonte**,
não da rota — senão bastaria outra porta para varrer), 60 buscas por minuto
por usuário, e **log sem o termo digitado**: tipo, quantidade e usuário, nada
mais.

**Duas decisões que divergem do plano, e por quê:**

1. **POST, não `GET ?termo=`.** O termo é muitas vezes o CPF inteiro, e CPF não
   entra em URL — URL vai para log de acesso, histórico do navegador e
   `Referer`. É a mesma decisão já tomada nas rotas da pesquisa BRK.

2. **CPF e CNPJ inteiros na resposta, não mascarados.** O plano previa
   mascarar; a regra que você fixou em 18/12 ("na página o CPF não pode estar
   mascarado, eles usam para os cadastros") vale aqui — é exatamente a tela
   onde o número é usado. O que protege contra varredura continua de pé:
   mínimo de caracteres, teto, freio por usuário e log limpo.

### P5.3 — Proprietário: o caminho normal e a exceção

Informada a placa, o espelho devolve o veículo e o proprietário. O documento
do proprietário vem de `parceiros_wr`, casado pelo **nome normalizado** — o
único elo possível, porque o painel de veículos não traz código de
proprietário.

**Quatro desfechos, e nenhum deles é "escolhe o primeiro":**

| Desfecho | O que a tela faz |
|---|---|
| **único** | preenche nome e CNPJ, somente leitura, com "Veio da placa" e um "Corrigir à mão" |
| **sem documento** | campo editável: "o Datapar tem este proprietário, mas sem CNPJ" |
| **ambíguo** (2+ CNPJ) | **não escolhe**; pede para confirmar com o Tráfego |
| **não encontrado** | editável, sinalizado para o cadastrador criar no Datapar |

Mais dois casos próprios: **frota própria** (`PROPRIO`, 32% dos veículos — o
proprietário é a Jomed) e **fonte ausente**.

Um CNPJ errado no Datapar é pior que um campo vazio: o vazio o Tráfego vê e
preenche; o errado ninguém vê. Por isso o ambíguo recusa.

Somente leitura, não desabilitado: campo desabilitado não é enviado pelo
formulário.

### P5.3 — Proveniência (`sql/propostas/040_vinculo_espelho.sql` + `src/memoria/proveniencia.js`)

`wr_id` e `origem_valor` em `condutores`, `veiculos` e `proprietarios`, com
CHECK de dois valores e DEFAULT `'digitado'` — porque tudo que já está gravado
foi digitado, e "sem dado" não vira "espelho".

A gravação fica **fora da transação do cadastro** e engole o erro de coluna
ausente (42703) com um aviso único. Se estivesse dentro, o cadastro inteiro
quebraria em produção até a proposta 040 subir. Proveniência é informação
*sobre* o cadastro, não o cadastro.

### P5.4 — Duplicidade e histórico (`src/memoria/resumo.js`)

Antes de abrir mais uma solicitação para o mesmo CPF ou placa, o servidor
procura **nos dois lugares**: o cadastro estruturado (condutor → solicitação,
placas em `solicitacao_cadastro`) e o **Forms**, que é texto livre sem coluna
de CPF. A busca no texto cobre as grafias reais (`52998224725` e
`529.982.247-25`; `CAV1A23` e `CAV-1A23`). Sem isso, o portal diria "nenhuma
solicitação anterior" para motorista que tem cinco.

**Avisa, não bloqueia.** A trava dura existe pronta (`TRAVA_DURA`), desligada,
num lugar só. Bloquear cedo demais vira motivo para voltar ao Forms.

### P5.5 — Renovação: a segunda porta

`acharParaRenovar` consultava só `condutores` e `veiculos`, que têm **2 e 5
linhas**. Era por isso que nenhuma renovação foi detectada em 828
solicitações: não por falta de renovação, mas porque a pergunta era feita à
tabela errada.

Agora, quando o cadastro local não conhece o item, pergunta ao espelho. O
retorno ganhou `origem` (`cadastro` ou `espelho`), e o resumo mostra o que o
espelho sabe. Sem solicitação anterior no portal, todo documento entra como
faltando — que é a verdade.

**A oferta na tela (23/12).** Informado o CPF, se a pesquisa anterior ainda
estiver válida e **não houver nada em andamento**, a tela oferece o caminho:
"A pesquisa deste CPF está válida até 01/06/2027. Nesse caso o pedido costuma
ser de renovação, não de cadastro novo", com dois botões — *Ir para a
renovação* e *Não é renovação*.

Três decisões dentro dessa caixa:

- **Quem decide se a pesquisa ainda vale é o servidor**, não o navegador. O
  relógio da máquina de quem preenche não governa validade de pesquisa.
- **A identificação viaja pela sessão, não pela URL.** Clicar em "Ir para a
  renovação" guarda o CPF em `sessionStorage`, navega para
  `/cadastro/terceiro?pesquisa=renovacao&alvo=motorista` e a tela de destino
  preenche o campo e apaga o rastro. CPF não entra em endereço de página.
- **Recusar é um clique; o motivo é opcional.** Exigir texto obrigatório só
  ensinaria a digitar ponto final. O fato da recusa é o que importa; a frase
  é o detalhe, e quando existe vai inteira para o histórico.

Conferido na tela: informado o CPF, clicado em "Ir para a renovação", o
formulário de renovação abriu com o CPF já preenchido e o cadastro
**encontrado pelo espelho** — exatamente o caminho que estava faltando.

### P5.6 — Privacidade

Quem analisa cadastro vê o resumo completo. Quem só preenche formulário **não
vê motivo de reprovação, não vê quem pediu** e recebe "fale com o Tráfego" no
lugar. É a mesma regra de acesso já usada na Blacklist, nos Relatórios e no
acompanhamento de pesquisa — **nenhuma permissão nova foi criada.**

### P5.7 — De-para das grafias (`scripts/propostas/variantes-proprietario.js`)

Somente leitura, gera um relatório. Agrupa as grafias já recebidas e, quando o
espelho tem a placa citada na mesma solicitação, **confirma quem é o dono** —
o de-para deixa de ser palpite e vira casamento.

Não corrige nada: duas grafias que normalizam igual quase sempre são a mesma
empresa, e "quase sempre" não é critério para reescrever cadastro de ninguém.

O relatório é redigido: CNPJ, CPF e telefone digitados dentro do campo saem
mascarados. O console só mostra contagens.

### P5.8 — Medidas (`src/memoria/medidas.js` + `/admin/memoria`)

Cinco números, numa tela nova **somente de administrador**, item "Memória de
cadastro" no menu de Administração. Nenhuma permissão foi criada: é a mesma
checagem de admin das telas de Usuários e Configurar formulário.

| Medida | O que é |
|---|---|
| Grafias por proprietário | Jeitos de escrever ÷ documentos distintos. O alvo é 1,00 |
| Proprietário vindo da fonte | % escolhido da lista em vez de digitado. Era 0 por construção |
| Duplicidades conferidas | Quantas vezes alguém viu o aviso e seguiu conferindo |
| Renovações | % das solicitações que nasceram como renovação. Era 0 em 828 |
| Renovações recusadas | A oferta apareceu e a pessoa disse que não era o caso |

Mais a tabela "de quando são os dados sugeridos", primeira coisa a olhar
quando alguém disser que o portal trouxe um nome que não confere.

**Sem dado não é zero.** Enquanto a proposta 040 não for aplicada, a medida de
origem não existe: a tela diz *"A proposta 040 ainda não foi aplicada: não há
coluna de origem para medir"*. Zero ali se leria como fracasso do projeto, e
seria mentira.

Uma decisão a registrar: o tipo da anotação é contado pelo **sufixo da chave
de idempotência** (`<módulo>:<id>:<tipo>`), e não por uma coluna própria.
Criar estrutura em produção só para facilitar uma contagem não se justifica.

### As decisões viram histórico (`src/memoria/anotacoes.js`)

Confirmar a duplicidade e recusar a renovação são **anotações** no histórico
do P2, não transições: gravam `evento_solicitacao` com **`de = para`**,
`origem = 'humano'` e chave idempotente — dois cliques não viram duas linhas.
A tela de detalhe desenha essas linhas como nota, e não como etapa: um
"Enviada → Enviada" no caminho da solicitação seria ruído.

Grava **fora da transação** do cadastro e tolera a proposta 011 ausente, pelo
mesmo motivo da proveniência: cadastro não quebra por causa de uma linha de
registro.

### A tela (`public/v2/memoria-cadastro.js` + `.css`)

Quatro coisas, nenhuma delas impedindo o envio: sugestão de motorista a partir
de 3 letras, a placa puxando o proprietário, o aviso de duplicidade com
confirmação explícita e a oferta de renovação.

Ligado em `views/cadastro.html` e `views/modulo-formulario.html`. **Sem o
arquivo, os formulários funcionam exatamente como antes** — toda chamada é "se
der certo, melhora".

---

## 3. Testes

| Bateria | Resultado |
|---|---|
| `testar-propostas.js` (001–040, forward 2× + rollback) | **32 PASS / 0 FAIL**, schema volta idêntico |
| `testar-p5-comportamento.js` | **68 PASS / 0 FAIL** (P5.A a P5.G) |
| `testar-p1-comportamento.js` (regressão) | 25 PASS / 0 FAIL |
| `testar-p2-comportamento.js` (regressão) | 44 PASS / 0 FAIL |
| `testar-p3-comportamento.js` (regressão) | 67 PASS / 0 FAIL |
| `npm run testar-validacao` | 154 PASS / 0 FAIL |

`ensureReady()` roda **depois** das propostas em todo ciclo: o app sobe sobre o
banco já migrado.

**Provado na tela real** (portal local, banco descartável, espelhos
fictícios): a linha de frescor, a lista de sugestões com CPF/vínculo/situação,
a placa preenchendo proprietário e CNPJ com a tarja "Veio da placa", e o aviso
"Já existe uma solicitação em andamento para CAV1A23 (nº 1)".

O script de de-para foi provado com cinco grafias de exemplo: agrupou quatro
num proprietário só, mascarou o CNPJ colado ao nome e confirmou o canônico
pelo espelho.

---

## 3b. Conferência contra a produção (23/12/2026, só contagens)

Autorizada por você e feita só com `count`. Duas coisas saíram daí:

**A cobertura real bateu com a estimativa.** Dos 12.116 veículos de
terceiro/agregado (fora os 5.800 `PROPRIO`): **8.578 (70,8%) resolvem com um
documento só**, 3.150 têm parceiro sem documento, 210 são órfãos e **178 são
ambíguos** — esses nove nomes é que o portal recusa resolver.

**Um bug que só a produção mostrava.** A normalização em SQL não aparava as
pontas; a em JS aparava. Um nome que começa ou termina em pontuação virava
`" ACME LTDA "` de um lado e `"ACME LTDA"` do outro, e o parceiro sumia.
**43 dos 4.279 parceiros (1%)** caíam nisso — viravam "não encontrado" em
silêncio. Corrigido com `btrim` no `SQL_NORM`, com teste.

---

## 4. O que o P5 **não** resolve

- **Proprietário pessoa física.** O cadastro de parceiros do WR não tem um
  único CPF — zero linhas com documento de 11 dígitos em 99.999. PF continua
  com documento digitado.
- **Tara, lotação e número de eixos.** Nenhum dos painéis WR fornece; saem do
  CRLV.
- **Município do proprietário.** `cidade_registro` é o emplacamento do
  veículo, não o endereço do dono.
- **O passado.** As 514 grafias viram relatório para revisão humana, não
  correção automática.
- **O documento vem de `parceiros_wr`, casado pelo nome.** O robô ficou pronto
  em 23/12 (painel `ag/104`, filtro CARRETEIRO, 4.279 parceiros). A coluna do
  documento chama-se **`documento`**, não `cnpj`, e guarda CPF para o
  carreteiro pessoa física — o código e o contrato foram alinhados a isso, com
  teste. O casamento por nome continua tendo os quatro desfechos.

---

## 5. Arquivos

**Novos**

```
sql/propostas/040_vinculo_espelho.sql              (+rollback)
src/memoria/fontes.js
src/memoria/resumo.js
src/memoria/proveniencia.js
src/memoria/anotacoes.js
src/memoria/medidas.js
src/rotas-memoria.js
public/v2/memoria-cadastro.js
public/v2/memoria-cadastro.css
public/v2/memoria-medidas.js
views/admin-memoria.html
scripts/propostas/variantes-proprietario.js
scripts/propostas/testar-p5-comportamento.js
docs/integracoes/CONTRATO-ESPELHO-VEICULOS.md
docs/integracoes/CONTRATO-ESPELHO-PARCEIROS.md
docs/portal-cadastro/ETAPA4-P5-RESULTADO.md
```

**Modificados (aditivo)**

```
server.js                    monta /api/memoria; rota /admin/memoria
src/menu.js                  item "Memória de cadastro" na Administração
src/memoria/resumo.js        a oferta de renovação, decidida no servidor
src/cadastros.js             acharParaRenovar com o espelho; proveniência e anotações
views/cadastro.html          CSS, script e cinco encaixes
views/modulo-formulario.html os mesmos encaixes
public/v2/janela-solicitacao.js  anotação desenhada como nota, não como etapa
public/v2/detalhe.css        o estilo dessa nota
```

---

**Aguardando validação.**
