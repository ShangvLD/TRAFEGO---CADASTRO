# Cadastro — evolução visual de todas as telas · Etapa 1: leitura

Data: 08/12/2026 · Branch: `feature/cadastro-refino-visual` (base `60e731c`)
**Somente leitura.** Nenhum servidor foi subido, nenhum banco foi acessado, nenhum arquivo do sistema foi alterado nesta etapa.

> **Banco.** Não existe `.env` nesta máquina (só `.env.example`). Como `src/db.js` cria e
> altera o schema sozinho ao iniciar, subir o `server.js` sem saber para onde ele aponta
> seria mexer em produção. Tudo aqui saiu da **leitura do código**; a conferência visual é
> feita em protótipo estático com dados fictícios.

---

## A) Inventário de todas as telas

Onze páginas servidas por `server.js`, mais o login. Todas as logadas carregam a mesma
casca (`app-header` + `lateral`) e as mesmas folhas de base.

| Tela | Rota | Para que serve | CSS próprio além de `base/paginas/lateral` |
|---|---|---|---|
| Login | `/login` | Entrar | `login.css` |
| Cadastro Terceiro | `/cadastro/terceiro` | Formulário (nativo, campos configuráveis) | `cadastro.css` |
| Cadastro Agregado | `/cadastro/agregado` | Formulário do módulo | `cadastro.css` |
| Cadastro Candidato | `/cadastro/candidato` | Formulário do módulo | `cadastro.css` |
| Minhas solicitações | `/minhas-solicitacoes` | Acompanhar o que **eu** enviei | `acompanhamento.css`, `cadastro.css`, `teste-pratico.css` |
| Relatórios | `/relatorios` | Indicadores, tabela e exportação | `acompanhamento.css` |
| Caixa de entrada geral | `/painel/geral` | Fila única dos três formulários | `caixa.css`, `atendimento.css` |
| Painel Terceiro | `/painel/terceiro` | Analisar e decidir (decisão por cliente) | `caixa.css`, `atendimento.css` |
| Painel Agregado / Candidato | `/painel/<slug>` | Analisar e decidir (decisão única) | `caixa.css`, `atendimento.css`, `teste-pratico.css` |
| Usuários | `/admin/usuarios` | Criar e editar usuário | `admin.css` |
| Configurar formulário | `/admin/formulario` | Montar os campos dos formulários | `admin.css` |
| Blacklist Jomed | `/blacklist` | Proprietários bloqueados | `admin.css` |

### Problemas de aparência e de uso, por família de tela

**Formulários (cadastro, modulo-formulario)** — 901 e 489 linhas, 158 ocorrências de `campo`.
O rótulo fica sempre visível (bom). O que falta: nenhuma seção tem progresso, a validação
só acontece no envio, a mensagem de erro diz o que está errado mas não o que fazer, o
upload não tem arrastar nem pré-visualização, o botão de envio rola para fora da tela em
formulário longo, e não existe resumo de conferência antes de mandar.

**Painéis (responsavel, modulo-painel, painel-geral)** — já receberam a rodada de refino:
caixa larga (`page-container--larga`, até 1760px), pastas, densidade, busca e a janela de
atendimento. É a família em melhor estado. O que sobra: a janela de atendimento ainda
empilha tudo numa coluna em telas médias, e o filtro aparece em dois modelos diferentes
(pastas no topo e campos na barra).

**Acompanhamento (minhas-solicitacoes, relatorios)** — as duas telas a fundir. Detalhe na
seção B.

**Administração (admin-usuarios, admin-formulario, blacklist)** — `admin.css` tem 750
linhas, quase todas para estas três. Edição em modal estreito; ação perigosa (excluir
usuário, bloquear proprietário) confirmada por `confirm()` do navegador; no configurador
não há pré-visualização do formulário ao lado do editor.

**Login** — limpo. Só perde em contraste no texto de apoio.

### Defeitos de densidade e tipografia, medidos no CSS

| Onde | Hoje | Alvo |
|---|---|---|
| `.data-table` | `0.92rem` ≈ 14,7px com célula `12px 16px` | manter |
| Cabeçalho de tabela | `0.78rem` ≈ 12,5px MAIÚSCULO com `letter-spacing` | 11–12px, sem caixa alta decorativa |
| Textos de apoio (`.acomp-sub`, `.sol-nome`) | `0.66rem` a `0.78rem` → **10,5px** | nada abaixo de 12px |
| `.page-container` padrão | `max-width: 1180px` | `--larga` (1760px) já existe; falta aplicar a Relatórios |
| `.card--hero` | banner de ~120px em 10 das 11 telas | faixa fina de título + ações |

### Mapa de componentes repetidos — a base do sistema de design

Contagem feita sobre `views/*.html`:

| Componente | Ocorrências | Onde | Situação |
|---|---|---|---|
| `app-header` + `user-menu` | 10 telas, ~34 linhas **idênticas** cada | todas as logadas | **morto em desktop**: `lateral.css` esconde `.app-header` acima de 1025px. Hoje são ~340 linhas de HTML duplicado que só aparecem no celular. |
| `card--hero` | 10 | todas as logadas | banner grande; vira cabeçalho compacto |
| `card-header` | 15 | 9 telas | título + ações; já é um padrão de fato |
| `badge` (`is-info/success/danger/warning/parcial`) | 47 | 8 telas | é o **chip de status** do sistema; 5 tons, cor sempre com rótulo |
| `empty-state` | 14 | 5 telas | vazio e carregando usam o mesmo bloco |
| `acomp-filtro` | 33 | 3 telas | linha de filtros; candidata a gaveta |
| `modal-overlay` + `modal` | 7 | 5 telas | detalhe e edição |
| `anexo-card` | 39 | 3 telas | cartão de documento |
| `data-table` + `table-wrap` | 4 | 4 telas | tabela com rolagem |
| `detalhe-linha` / `detalhe-rot` / `detalhe-val` | 5 | 4 telas | par rótulo/valor |
| `acomp-card` | 6 | Relatórios | o cartão de KPI — existe em **uma** tela só |

**Conclusão do mapa:** já existe um sistema de design de fato, espalhado em seis folhas de
estilo e repetido no HTML. O que falta é nomeá-lo, documentá-lo e tirar a duplicação —
começando pela casca, que é a maior.

---

## B) As duas telas a fundir

### Rotas e dados

| | Minhas solicitações | Relatórios |
|---|---|---|
| Página | `server.js:439` | `server.js:446` — redireciona quem não tem painel |
| API | `GET /api/minhas-solicitacoes` (`server.js:1747`) | `GET /api/relatorios` (`server.js:520`) |
| Escopo no servidor | `formulariosDoPapel(papel)` → `dados.listarPorEmail(u.email)` | `paineisDoPapel(papel)` → `dados.listar()` (**tudo**) |
| Sem permissão | lista vazia | `403` |
| RDO | apagado para quem não acompanha painel (`semRdo`) | idem |

### A regra de visibilidade que o servidor aplica hoje — **descrita, não alterada**

De `src/papeis.js`:

| Papel | `formularios` | `paineis` | Vê "Minhas" | Vê "Relatórios" |
|---|---|---|---|---|
| `admin` | todos | todos | sim | sim |
| `responsavel` | **nenhum** | todos | sim, **e vem vazia** | sim |
| `responsavel_<slug>` | nenhum | 1 módulo | vazia | sim, só daquele módulo |
| `terceiro` / `agregado` / `candidato` | 1 módulo | nenhum | sim | **403** |
| `solicitante` (legado) | terceiro | nenhum | sim | **403** |

**Isto resolve a fusão sem tocar em permissão.** As duas telas são, na prática, disjuntas
por papel: quem preenche só tem "Minhas"; quem aprova só tem "Relatórios" (a "Minhas" dele
é sempre vazia, porque o papel não preenche formulário nenhum). Só o `admin` tem as duas.

A página única pede os **mesmos dois endpoints, sem mudar nenhum**, e mostra o seletor
**Minhas / Todas** apenas quando o papel tem as duas coisas. Para todos os outros não há
seletor: a tela mostra o único escopo que o servidor já lhes dá hoje. Nenhuma linha a mais
fica visível para ninguém.

### O que cada botão faz hoje

| Botão | Onde | O que faz |
|---|---|---|
| **Exportar para Excel** | Relatórios | exporta o **filtrado**, não a base; 18 colunas (mais do que a tabela mostra); tempos em **minutos** para dar média na planilha; `window.gerarXlsx` de `public/js/xlsx.js`, sem biblioteca externa |
| **Limpar** | Relatórios | zera os 10 campos de filtro e redesenha |
| **Atualizar** | ambas | refaz o `fetch` da lista |
| **Filtros** | nenhuma das duas | não existe gaveta; são 10 campos sempre abertos em Relatórios e 8 em Minhas |
| **Ordenar por prioridade** | Minhas | alterna chegada ↔ fila por grau de importância |

Filtragem: **toda no navegador**, sobre a lista inteira (comentada no código como escolha
consciente até ~2 mil registros). A fusão mantém isso.

---

## C) Os cálculos — de onde sai cada número

Tudo nasce em `src/fluxo.js` (`temposDe`, `previsaoDe`) e é montado em
`src/solicitacoes.js:216-283` (`hidratar`).

### Carimbos que existem no banco

| Carimbo | Onde | Observação |
|---|---|---|
| `criado_em` | coluna | chegada |
| `rdo_em` | coluna | quando o RDO foi respondido |
| `revisado_em` | coluna | **sobrescrito** a cada decisão por cliente |
| `finalizado_em` | coluna | quando fechou |
| `decisoes[cliente].em` | JSON | **a data de cada decisão por cliente** (só Terceiro) |
| `atendimentos.entrou_em` / `saiu_em` | tabela | histórico completo de quem assumiu |

### Os 11 cards de hoje

Nove são `lista.filter(situação === X).length` sobre a lista já filtrada. Os dois de tempo:

**Tempo médio** = média de `tempos.totalMin` **só dos finalizados**
(`criado_em → finalizado_em`), em minutos corridos. O comentário no código explica a
escolha: incluir cadastro em curso faria a média melhorar sozinha a cada envio novo.

**Média p/ assumir** = média de `tempos.paraAssumirMin` = `criado_em → assumido_em`.

> **Por que hoje mostra "—":** `assumido_em` **não é coluna**. Sai do atendimento **ativo**
> (`src/atendimentos.js:26`, `WHERE saiu_em IS NULL`). Quando o responsável sai do cadastro,
> `assumido_em` volta a ser nulo e o cadastro para de contar na média — mesmo tendo sido
> assumido. Com poucos atendimentos abertos no momento da consulta, a média inteira vira
> `null` e a tela imprime "—".
>
> **O dado não está perdido:** o primeiro `entrou_em` com `papel='responsavel'` continua em
> `atendimentos`, e `/api/modulos/:slug/solicitacoes/:id/detalhe` já o devolve no histórico.
> Está fora da **lista**, não do banco. Expor isso é mudança de backend, fora desta rodada:
> fica registrado no (i) do indicador e na onda 2.

### Horário: corrido, não comercial

`minutosEntre()` subtrai dois carimbos. Não há calendário, feriado nem expediente no
sistema. **Todo tempo neste documento e no protótipo é corrido**, e isso é dito no (i) de
cada indicador. Fuso: `datetime('now','localtime')` do banco; a tela converte com
`window.comoData` para não jogar um cadastro das 23 h no dia seguinte.

### A meta das barras de tempo

`previsaoDe()`: **60 min de base** (RDO 30 + Opentech/BRK/Shopee 30) **+ 10 min por item
adicional** (placa, veículo, implemento). Dependência externa (Shopee sem cadastro prévio,
Amazon) é **24 h declaradas à parte** — nunca somadas ao total, para a previsão não virar
"25 horas para um trabalho de uma hora". É esta previsão que vira a **marca de meta** nas
barras.

### Etapas mensuráveis com o que existe

| Etapa | De → até | Existe? |
|---|---|---|
| Esperando ser assumida | `criado_em` → 1º `entrou_em` | **sim no banco**, não na lista (ver acima) |
| Pesquisa RDO | `entrou_em` → `rdo_em` | sim |
| Gerenciadoras | `rdo_em` → `finalizado_em` | sim |
| Decisão total | `criado_em` → `finalizado_em` | sim |
| Por cliente | `rdo_em` → `decisoes[c].em` | sim, só Terceiro |

### O que **não existe** e seria preciso — não foi inventado

1. **Quando entrou em "Pendente Shopee/Amazon".** A situação é derivada do estado atual;
   não há carimbo de entrada. Logo **não dá para medir "tempo esperando cliente externo"**.
   O protótipo mostra *quantas* estão nesse estado e há quanto tempo estão **abertas**, e
   diz isso no (i). Não inventa um tempo de espera externa.
2. **Histórico de decisão.** `decisoes`, `revisado_*` e `rdo_*` são sobrescritos; "Refazer
   pesquisa" apaga o anterior. Não há como medir retrabalho.
3. **Reabertura.** Não há evento registrado.
4. **Carga por responsável ao longo do tempo.** Dá para ver a carga *agora*
   (atendimentos abertos); a série histórica depende do `saiu_em`, que existe, mas não é
   exposto em lista.
5. **Expediente.** Sem calendário, "4 h" pode ser 4 h de madrugada.

---

## D) O padrão do dashboard → CSS e JS puro

Lido em `C:\dev\painel-jomed-dashboard`, **somente leitura**:
`.claude/skills/jomed-painel-visual/{SKILL.md, paleta-jomed.md, catalogo-graficos.md}` e
`src/compartilhado/ui/v2.css`.

| Peça do dashboard (React) | Em CSS/JS puro | Como |
|---|---|---|
| `PaginaV2` + `useFaixa` | classe `.pagina` com `data-faixa` | `ResizeObserver` de 10 linhas; faixas 1≤600 · 2 601–860 · 3 861–1150 · 4 1151–1400 · 5 >1400 |
| `GradeV2` (`kpis/g2/g3/g4`) | `.grade-kpis`, `.g2`, `.g3`, `.g4` | `grid-template-columns: repeat(n, minmax(0,1fr))` — copiável quase literal |
| `KpiV2` | `.kpi` | já existe esqueleto em `acomp-card` |
| `TabelaV2` | `.data-table` + cabeçalho fixo | `position: sticky` no `th`, `tabular-nums` |
| `ListaBarrasV2`, `ColunasV2`, `BarraEmpilhadaV2` | `div` com `width: %` | sem SVG e sem biblioteca |
| `LinhaV2` (tendência) | `<svg>` com um `<polyline>` | gerado por JS, ~15 linhas |
| `RoscaV2` | `conic-gradient` ou `<circle>` com `stroke-dasharray` | sem biblioteca |
| `CabResumo` | `.pagina__cab` | faixa fina |
| `GavetaFiltros` | `<aside class="gaveta">` | já existe no protótipo anterior |
| `ChipV2`, `LinhaAlertaV2` | `.chip`, `.alerta` | já existem |
| `CartaoFit` / tela cheia | **não portar** | é regra de TV do dashboard; o Cadastro não tem modo TV |

### Mapa dos tokens `--v2-*` para o `base.css`

A regra é: **estrutura e nomes do dashboard, cor institucional do Cadastro.** O azul
`#1F5FBF` do dashboard **não entra** — a identidade do Cadastro é `#005a9e`.

| `--v2-*` | Cadastro | Valor |
|---|---|---|
| `--v2-primary` | `--primary` | `#005a9e` |
| `--v2-primary-strong` | `--primary-dark` | `#00447a` |
| `--v2-primary-soft` | `--primary-soft` | `#dbeafc` |
| `--v2-bg` | `--background` | `#f1f4f8` |
| `--v2-surface` | `--surface` | `#ffffff` |
| `--v2-surface2` | `--surface-muted` | `#f7f9fb` |
| `--v2-border` | `--border` | `#e2e8f0` |
| `--v2-text` | `--text` | `#16202b` |
| `--v2-muted` | `--text-secondary` | `#51606f` |
| `--v2-ok` / `-bg` | `--success` / `-soft` | `#1f8a4c` / `#e5f5ec` |
| `--v2-warn` / `-bg` | `--warning` / `-soft` | `#b7791f` / `#fbf1dc` |
| `--v2-bad` / `--v2-err-bg` | `--danger` / `-soft` | `#d13438` / `#fdecec` |
| `--v2-track` | **falta** | criar `--track: #eef1f5` (trilho de barra) |
| `--v2-table-head` | **falta** | criar `--head: #f8fafc` |
| `--v2-roxo` | **falta** | criar, para a 4ª série categórica |
| rampa `--v2-heat-1..6` | **falta** | criar, só para intensidade |

As cinco faltas são **aditivas** ao `base.css`: nenhum token existente muda de valor.

### O que já existe neste repositório e deve ser reaproveitado

- **Barra lateral** (`public/css/lateral.css`, `public/js/lateral.js`): seções Solicitar ·
  Acompanhar · Aprovar · Administração, recolhida/expandida, gaveta no celular, item ativo,
  contador. **Não refazer** — só acrescentar.
- **Contador discreto** (`public/js/novos.js`): já é a dica 13 da seção 5, implementada.
- **Caixa** (`public/js/caixa.js`, `caixa.css`): lista, pastas, densidade, busca, seleção.
- **Protótipo anterior** (`docs/v2/prototipo/v3`): `tokens.css`, `app.css` e `icones.js`
  já são o Padrão V2 traduzido para CSS puro. O protótipo desta rodada parte deles.
- **Cor por cliente** (`public/js/app.js`, `corCliente`): tabela de marcas já existente.

---

## E) Compatibilidade da fusão

Nada quebra se a rota nova nascer **ao lado** e as duas antigas **responderem**:

| Endereço | Depois | Por quê |
|---|---|---|
| `/acompanhamento` | a página única | nome novo, a confirmar |
| `/minhas-solicitacoes` | `302` → `/acompanhamento?escopo=minhas` | links em e-mail, favoritos e o texto do próprio sistema apontam para lá |
| `/relatorios` | `302` → `/acompanhamento?escopo=todas` | idem |
| `/api/minhas-solicitacoes` | **intocada** | é a mesma API, com a mesma regra |
| `/api/relatorios` | **intocada** | idem |

Dois cuidados achados na leitura:

1. **`src/menu.js`** monta o menu a partir do papel; o item some de lá, não do HTML.
   `public/js/lateral.js` agrupa por `href`, então `/acompanhamento` cai sozinho em
   **Acompanhar** — a seção já existe.
2. **`views/minhas-solicitacoes.html:62`** tem o texto "Indicadores e exportação ficam em
   **Relatórios**, aqui ao lado em Acompanhar". Some junto com a tela.

Redirecionar em vez de apagar também dá marcha a ré: se a fusão não agradar, bastam as
duas rotas voltarem a servir os arquivos antigos, que continuam no repositório.

---

## Riscos desta frente

| # | Risco | Mitigação |
|---|---|---|
| R1 | Mexer em `base.css` quebra 11 telas de uma vez | só adição de token; nenhum valor existente muda |
| R2 | A fusão reduzir o que alguém vê | o servidor decide o escopo, como hoje; nenhuma regra de papel alterada |
| R3 | Indicador novo sem definição vira número bonito e errado | cada um tem (i) escrito; o que não dá para medir **não entra** |
| R4 | Protótipo virar expectativa de prazo | é desenho, não implementação; nada é ligado ao banco |
| R5 | Branch paralela (`feature/cadastro-v2`) divergir | esta frente continua em `feature/cadastro-refino-visual`, onde a lateral e a caixa já estão |
