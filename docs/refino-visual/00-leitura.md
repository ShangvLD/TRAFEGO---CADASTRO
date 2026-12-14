# Refino visual do Portal Tráfego Cadastro — Etapa 1 (leitura)

Rodada de 08/12/2026. **Somente leitura**: nenhuma tela, CSS ou regra do sistema foi
alterada nesta etapa. O que existe de novo são os arquivos desta pasta
(`docs/refino-visual/`) e o protótipo em `prototipo/v1/`.

---

## 1. Ambiente e segurança (regra 0.2)

| Pergunta | Resposta |
|---|---|
| Existe `.env` neste computador? | **Não.** Só `.env.example`. |
| Para qual banco o app apontaria? | Não há como dizer sem `.env` — e `.env.example` é só modelo. Nenhum segredo foi lido ou impresso. |
| O servidor foi subido? | **Não.** `src/db.js` cria e altera o schema ao iniciar; com credencial de produção isso mexeria no banco real. |
| Alguma leitura no banco? | **Nenhuma.** Nem SELECT. Tudo veio do código. |
| Dados usados no protótipo | Fictícios, marcados como exemplo, CPF mascarado. |

> Conclusão: dá para fazer todo o refino visual sem servidor e sem banco, lendo as views
> e o CSS e trabalhando em cópia estática. Se em algum momento for preciso ver a tela
> real com dado real, eu paro e peço um banco de desenvolvimento.

## 2. Git e risco de conflito

- Branch atual: **`feature/cadastro-v2`** (base `main`). Branches remotas: só `origin/main`.
- `git status`: a única coisa não versionada é `docs/v2/` (protótipo da outra frente) e,
  agora, `docs/refino-visual/`. **Nada fora de `docs/` foi tocado.**
- Nenhum commit, push, PR ou deploy foi feito.

**Frentes em andamento e arquivos em risco de conflito**

| Frente | Onde mexe | Risco |
|---|---|---|
| Cadastro V2 (protótipo em `docs/v2/prototipo`) | Só dentro de `docs/v2/` | Nenhum — não toca o sistema |
| Refino visual (esta) | Vai tocar `views/*.html`, `public/css/*.css` na Etapa 3 | **Alto se as duas virarem código ao mesmo tempo** |

Arquivos compartilhados a vigiar quando a Etapa 3 começar: `public/css/base.css`,
`public/css/paginas.css`, `public/js/app.js`, `views/responsavel.html`,
`views/modulo-painel.html`. Mudança neles será **aditiva** (classes novas com prefixo
próprio) e registrada no CHANGELOG da rodada.

**Decisão a tomar:** a branch desta frente. Sugestão: `feature/cadastro-refino-visual`
saindo de `main` (não de `feature/cadastro-v2`, para as duas não se misturarem).

## 3. Skills disponíveis neste computador

Pedidas | Está aqui? | Onde
---|---|---
`ui-ux-pro-max` | sim | plugin instalado (`ui-ux-pro-max:ui-ux-pro-max`)
`frontend-design` | sim | plugin instalado
`code-review-excellence` | sim | `.claude/skills/` deste repositório
`debugging-strategies` | sim | `.claude/skills/` deste repositório
`nodejs-backend-patterns` | sim | `.claude/skills/` deste repositório
`second-brain` | sim | plugin instalado
`relatorio` | sim | plugin instalado (`/-RELATORIO`)
**`jomed-painel-visual`** | **não está neste repositório** | existe em `C:\dev\painel-jomed-dashboard\.claude\skills\jomed-painel-visual`

O `jomed-painel-visual` e o `paleta-jomed.md` foram lidos **como referência, sem alterar
nada** no repositório do dashboard. O que vale para cá:

- cartão = borda 1 px, **sem sombra**, raio 12–14, padding 12–16;
- base 13–14 px; título de cartão 13–14 px/700; nada abaixo de 11 px;
- cabeçalho de tabela 11 px maiúsculo, peso 600, apagado;
- **cor só com função**, sempre com rótulo ou ícone junto — nunca cor sozinha;
- sem degradê, sem sombra decorativa, sem fundo pastel por cartão;
- validar em 375 / 768 / 1366 / 1920 sem rolagem horizontal.

Diferença legítima entre os dois produtos: o dashboard usa `--v2-*` e tema escuro; o
Portal usa `--primary: #005a9e` e tema claro (`public/css/base.css`). **Não vamos
importar os tokens do dashboard** — isso criaria duas identidades dentro do Portal. O
que importamos é a *disciplina* (escala, cor com função, cartão sem sombra).

## 4. Inventário das telas

### 4.1 Caixa de entrada geral — `views/responsavel.html` (1.503 linhas)
Tabela de solicitações recebidas + KPIs + filtros + modal de detalhes.
Colunas: seleção, Data, Solicitante, Tipo, Assunto (clientes), Anexo, Atendimento, Status, Ações.

Problemas observados na leitura do código e do CSS:
1. a coluna **Solicitante** acumula e-mail, nome, condutor e placa no mesmo bloco de texto;
2. **pré-análise** não existe como indicador visual: o que impede o avanço só aparece como
   texto "Falta: …" dentro do modal;
3. **tempo de espera e prioridade** não têm destaque — a prioridade é uma bolinha sem rótulo;
4. **assumir atendimento** fica atrás de um modal ("Como você deseja participar?"), não
   como ação direta na linha;
5. clientes já viram chips coloridos (bom), mas competem com badge de status, etiqueta de
   tipo e contagem de anexo na mesma linha.

### 4.2 Caixas dos formulários — `views/modulo-painel.html` (1.479 linhas)
Uma tela genérica para Agregado e Candidato, montada a partir de `src/modulos.js`.
Estrutura quase igual à do Terceiro, com KPIs e grade próprios.

Problemas: cabeçalhos, contadores e espaçamentos **não batem** com os da tela do Terceiro
(duas implementações do mesmo padrão); não há marcação de "não lida"; o responsável
aparece como texto; as gerenciadoras não aparecem.

### 4.3 Janela de atendimento — modal dentro das duas telas acima
É a parte mais importante e a mais defasada:

| Problema | Onde está no código |
|---|---|
| **Janela de 620 px** de largura máxima | `.modal` em `public/css/paginas.css:326` |
| Tudo em **uma coluna** e rolagem longa | `.modal-body` |
| Os campos do cadastro saem como **lista plana rótulo: valor**, 18 linhas seguidas, sem blocos de Condutor / Veículo / Proprietário | `detalhesCampos()` em `views/responsavel.html:341` |
| Documentos aparecem como **cartões de anexo**, sem dizer o que falta nem o que está vencido | `anexoCard()` / `documentoCard()` |
| **Ações principais só no rodapé**, depois de rolar tudo | `.modal-footer` |
| Pendência que impede o avanço é **uma linha de texto** ("Falta: …") | `detalhe-falta` |
| Gerenciadoras: **não aparecem** | — |

### 4.4 Componentes e CSS reaproveitáveis (não duplicar)

| Já existe | Onde | Usar para |
|---|---|---|
| Tokens de cor, espaço, raio, sombra | `public/css/base.css` (`:root`) | tudo |
| `.badge` + `.is-success/.is-warning/.is-danger/.is-info/.is-parcial` | `base.css:505` | estados |
| `.cliente-chip` com `--chip` e `corCliente()` | `paginas.css:518` + `public/js/app.js:257` | **cor por cliente** |
| `.modal*`, `.detalhe-*`, `.campo*`, `.anexo-card*` | `paginas.css:312-612` | janela de atendimento |
| `.rdo-*`, `.cli-decisao`, `.btn-cli` | `paginas.css:770+` | RDO e decisão por cliente |
| `Atendimento.selo()` / `.detalhe()` | `public/js/atendimento.js` | quem está atendendo |
| Menu e papéis declarativos | `src/menu.js`, `src/modulos.js`, `src/papeis.js` | não mexer |

**Cor por cliente — já está pronta e é a que vamos usar em todo lugar**
(`public/js/app.js`): Mercado Livre `#c98a00`, Shopee `#ee4d2d`, Amazon `#146eb4`,
Samsung `#034ea2`, Bayer `#1f8a4c`, L'Oréal `#111827`, Kenvue `#c026d3`, Kenvue Angel
`#db2777`. Cliente novo recebe uma cor **estável por hash** (a mesma sempre). O chip
mostra sempre o nome escrito, então a cor nunca é o único sinal.

## 5. Tabela de campos (item 3 do pedido) — o levantamento campo a campo

Origem: `src/campos.js` (especificação dos formulários), `src/cadastros.js`
(`montarDetalhesLegado`, que monta o texto exibido) e `src/db.js` (schema).

| Campo do formulário | Onde é gravado | Entra no texto do modal? | Aparece hoje na janela? |
|---|---|---|---|
| Condutor (nome) | `condutores.nome` | sim (`Condutor`) | **sim** |
| CPF do condutor | `condutores.cpf` | sim (`CPF`) | **sim** |
| E-mail do condutor | `condutores.email` | sim (`EMAIL`) | sim |
| Contato do condutor | `condutores.telefone` | sim (`Contato MOT`) | sim |
| CNH — número | `condutores.cnh_numero` | sim (`CNH`) | sim |
| CNH — categoria | `condutores.cnh_categoria` | sim (`Categoria CNH`) | sim |
| CNH — validade | `condutores.cnh_validade` | sim (`Validade CNH`) | sim |
| Proprietário (nome) | `proprietarios.nome` | sim (`Proprietário`) | sim |
| CPF/CNPJ do proprietário | `proprietarios.documento` | sim (`Doc Proprietário`) | sim |
| Contato do proprietário | `proprietarios.telefone` | sim (`Contato Prop`) | sim |
| PIS do proprietário | `proprietarios.pis` | sim (`PIS Proprietário`) | sim |
| **TAG de pedágio** | **`solicitacao_cadastro.tag`** | **sim (`TAG`)** | **sim — já é gravada e já é exibida** |
| Placa do cavalo | `solicitacao_cadastro.placa_cavalo` + `veiculos` | sim | sim |
| Placa da carreta | `solicitacao_cadastro.placa_carreta` + `veiculos` | sim | sim |
| Rastreador (fornecedor) | `solicitacao_cadastro.rastreador` | sim | sim |
| Rastreador ID | `solicitacao_cadastro.rastreador_id` | sim | sim |
| Grau de importância | `solicitacoes.prioridade` | sim (`Prioridade`) | sim |
| Observações | `solicitacao_cadastro.obs` | sim (`OBS`) | sim |
| Clientes / operações | `solicitacoes.assunto` | — | sim (chips) |
| Tipo de pesquisa | `solicitacoes.tipo_pesquisa` | — | na coluna Tipo |
| Perguntas novas (tela de configuração) | `cfg_campos` + texto | sim, depois das 18 | sim |

**Resposta às duas dúvidas do pedido:**

1. **TAG do veículo — já está.** É gravada em `solicitacao_cadastro.tag` e já entra no
   texto do modal. O problema não é ausência de dado: é que ela se perde no meio de 18
   linhas iguais. A proposta coloca a TAG no bloco **Veículo**, com rótulo próprio.
2. **PF/PJ — não existe como campo.** Não há coluna de tipo de pessoa; o que existe é
   `proprietarios.documento` (CPF ou CNPJ). Dá para **derivar na exibição**: 11 dígitos =
   PF, 14 = PJ — é exatamente o que `formatarDocumento()` já faz para escolher a máscara.
   A proposta mostra um selo **PF/PJ** ao lado do documento, **sem tocar em webhook,
   schema ou migração**.

**Pendências para você decidir (nenhuma muda nada agora):**

| Pendência | Situação |
|---|---|
| PF/PJ como campo gravado | Hoje é derivado do documento. Virar coluna só se você quiser filtrar/relatar por tipo de pessoa — exigiria migração. |
| Campo vazio no texto legado | Os 18 campos entram mesmo vazios e a tela oculta. Mantido como está. |
| Cadastros vindos do Forms | Só trazem o que o Forms pergunta. Se o Forms não pergunta TAG, o campo vem vazio para esses — é limitação do formulário, não da tela. |

## 6. Capturas "antes"

O servidor não foi subido (regra 0.2), então o "antes" **não é um desenho**: é a janela de
hoje remontada em HTML estático **com as folhas de estilo reais do sistema**
(`public/css/base.css` e `public/css/paginas.css`, carregadas direto do repositório) e os
mesmos trechos de markup de `views/responsavel.html`, alimentados com dados fictícios.
Classe por classe, medida por medida, é a tela de produção.

- `prototipo/v1/janela.html` → botão **Antes** (ou **Lado a lado**)
- Capturas em `capturas/`

## 7. O que vem na Etapa 2

Protótipo por tela, cada rodada em pasta nova, com CHANGELOG.

- **V1** — janela de atendimento (`prototipo/v1/janela.html`), a prioridade. **Entregue.**
- **V2** — caixa de entrada geral, caixas de Terceiro, Agregado e Candidato, e a linguagem
  de estados do item 4 (`prototipo/v2/listas.html`, `prototipo/v2/estados.html`,
  `padroes-estados.md`). **Entregue.**
- **V3** — densidade, ordenação por coluna, buscas salvas e indicador do topo que filtra
  (`prototipo/v3/listas.html`). **Entregue.**
- **V4** — o que sair da sua validação das três primeiras.
