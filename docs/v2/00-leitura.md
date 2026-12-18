# Cadastro V2 — Leitura rápida (Passo A)

Data: 08/12/2026 · Branch: `feature/cadastro-v2` (a partir de `60e731c`) · Somente leitura: nada foi executado, nenhum banco foi acessado.

## 1. Da resposta do Forms ao analista

| Etapa | Onde | O que acontece |
|---|---|---|
| Entrada | `POST /api/forms/webhook` (server.js:2327) | Cabeçalho `x-webhook-secret` comparado com `FORMS_WEBHOOK_SECRET` por sha256 + `timingSafeEqual`. Sem a variável: 503. Segredo errado: 401. |
| Gravação | `registrarDoForms` (solicitacoes.js:364) | Remove duplicada por `origem_id` e grava **só** em `solicitacoes`, com `origem='forms'` e `status='pendente'`. O texto vem em `detalhes` ("Rótulo: valor \| …"), os clientes em `assunto` ("A \| B") e os anexos em `anexos` (JSON). |
| Blacklist | server.js:2420 | Se o documento do proprietário está bloqueado, a solicitação nasce `reprovado` com `observacao` "BLOQUEADO — Blacklist Jomed". O Forms quase nunca traz o documento, então quase nunca bate. |
| Formulário nativo | cadastros.js:160 | Uma transação faz upsert em `condutores` (por CPF), `proprietarios` e `veiculos` (por placa), grava `solicitacoes` (`origem='portal'`, `prioridade`, `tipo_pesquisa`) e `solicitacao_cadastro`. |
| Módulos | modulo-servico.js:23 | O Terceiro usa `solicitacoes`. Agregado e candidato usam `solicitacoes_agregado` e `solicitacoes_candidato` (coluna `dados` em JSON). |

**Consequência:** uma solicitação do Forms não tem condutor, veículo nem documento estruturados. O CPF e a placa ficam só dentro de um texto, e a análise, a duplicidade e a validade dependem de ler esse texto.

### Etapas (src/fluxo.js)
`em_analise` (ninguém assumiu) → `aguardando_rdo` → `reprovado_rdo` (encerra) | `em_andamento` → `pendente_shopee` / `pendente_amazon` → `aprovado` | `reprovado` | `aprovado_em_parte`.

- O Terceiro tem uma decisão por cliente, gravada em `decisoes` (JSON). Agregado e candidato têm uma decisão única (`situacaoSimplesDe`).
- Para reprovar no RDO é preciso informar o motivo e anexar `RESULTADO_RDO`. Para aprovar, nada é exigido.
- Previsão: 60 min + 10 min por placa. Shopee e Amazon têm até 24 h de espera externa.
- Assumir o atendimento usa a tabela `atendimentos`, com no máximo um responsável ativo por cadastro.
- Quem decide: quem tem o painel do módulo (`exigirPainel`). Excluir é só para admin.

## 2. As telas de análise hoje

| | responsavel.html (Terceiro) | modulo-painel.html (Agregado, Candidato) |
|---|---|---|
| Colunas | seleção, Data, Solicitante (até 6 linhas empilhadas), Tipo, Assunto, Anexo, Atendimento, Status, Ações | seleção, Data, Solicitante, Clientes, Anexos, Atendimento, Status, Ações |
| Filtros | **nenhum, nem busca** | busca, cliente, status (legado), atendimento, data |
| Detalhe | modal de 620px, tudo numa coluna | modal, idem |
| Motivo de reprovação | `prompt()` nativo, "opcional" | `prompt()`, "opcional" |

**Medidas reais:**
- `.page-container` com max-width de 1180px: em 1920px sobram cerca de 740px vazios.
- Tabela com `font-size` de 0.92rem e células de `12px 16px` com `nowrap`: cerca de 1080px úteis para 9 colunas, com rolagem horizontal.
- Cabeçalho da tabela: 0.78rem, em maiúsculas.
- Textos de apoio entre 0.66 e 0.78rem (cerca de 10,5 a 12,5px).
- Botões de ação: 34×34px.

**O que atrapalha a decisão:**
1. Não há como saber o que pegar primeiro: não existe pré-análise nem tempo de espera visível.
2. O detalhe é um modal estreito com rolagem longa: RDO, decisão, dados e documentos ficam empilhados.
3. Não dá para ver o anexo ao lado dos dados.
4. A tela do Terceiro não tem busca nem filtro.
5. O menu fica no topo, e Relatórios e Blacklist ficam escondidos no menu da conta.

### Bugs encontrados na leitura (não corrigidos: produção)

| # | Onde | Efeito |
|---|---|---|
| B1 | solicitacoes.js:487 chama `situacaoDe` sem `assumido` | Os KPIs do Terceiro mostram Pendentes = Total e Aprovadas, Reprovadas e Parciais = 0. |
| B2 | solicitacoes.js:509 (`registrarRdo`), mesma omissão | Reprovar no RDO deixa `status='pendente'` e `finalizado_em` nulo. A tela só acerta porque recalcula a situação. |
| B3 | responsavel.html:604-665 não exibe `observacao` | O motivo "BLOQUEADO — Blacklist" é invisível. O badge da lista e o do modal divergem. |
| B4 | `/api/solicitacoes/:id/decisao` (solicitacoes.js:350) | Rota de decisão sem a trava do RDO. A tela não a usa, mas ela está exposta. |
| B5 | modulo-painel.html:409 | O filtro de status usa o `status` legado e não separa "Aguardando RDO" de "Em andamento". |

Também faltam:
- Histórico de decisão: `decisoes`, `revisado_*` e `rdo_*` são sobrescritos, e "Refazer pesquisa" apaga o anterior.
- Checagem de CPF ou placa duplicada, ou de solicitação já em aberto para o mesmo motorista ou placa.
- Confirmação no "Sim" do RDO.

## 3. Menu e papéis

O servidor monta o menu (`menuPara`, `menuDaConta` em src/menu.js) a partir de `src/modulos.js` e `src/papeis.js`. O `public/js/app.js` o desenha na barra do topo.

| Papel | Formulários | Painéis | Conta |
|---|---|---|---|
| admin | todos | todos | Usuários, Configurar formulário, Relatórios, Blacklist |
| responsavel | — | todos | Relatórios, Blacklist |
| responsavel_terceiro, responsavel_agregado, responsavel_candidato | — | 1 módulo | Relatórios, Blacklist |
| terceiro, agregado, candidato, solicitante (legado) | o próprio | — | — |

Quem preenche formulário vê "Minhas solicitações". O registro já é declarativo: o menu lateral novo só muda o **desenho** e o agrupamento, e a regra continua em `menu.js`.

## 4. Dados que já existem para as páginas novas

- **Documentos**:
  - `documentos` tem `tipo`, a coluna **`validade`** (AAAA-MM-DD), `condutor_id`, `veiculo_id`, `proprietario_id` e `origem` (nativo, forms ou migrado).
  - Nenhuma tela envia `validade`, então ela fica nula. Só `condutores.cnh_validade` é preenchida.
  - `cfg_documentos` tem `tem_validade`, `obrigatorio`, `modulo`, `escopo` e `condicionado_a`.
- **Certificados**: `CERT_DIRECAO_SEGURA` (Terceiro, para Mercado Livre, Shopee e Amazon; e Agregado), `CERT_ACIDENTE_RODOVIA` (Agregado) e `MOPP` (Candidato). Já são tipos de documento com `tem_validade`.
- **Pesquisa**:
  - Modalidades `completo`, `motorista`, `veiculo`, `carreta` e `renovacao` (com alvo), gravadas em `solicitacoes.tipo_pesquisa` e `alvo_renovacao`.
  - **Não existe tabela de pesquisa nem data de validade.**
  - O resultado RDO fica em `rdo_aprovado/por/em/obs`, com o comprovante `RESULTADO_RDO`.
  - A renovação localiza o cadastro por CPF ou placa (cadastros.js:376).
- **Blacklist**: só o documento do proprietário (CPF ou CNPJ). Guarda histórico de liberação (`liberado_em/por/motivo`).

## 5. Padrão visual do dashboard → Cadastro

Fonte de leitura: `painel-jomed-dashboard/src/estilos/tokens.css`, `src/compartilhado/ui/*`, `.claude/skills/jomed-painel-visual`, `docs/padroes/gaveta-de-filtros.md`. Nada foi alterado lá.

| V2 (dashboard) | Cadastro V2 (protótipo) |
|---|---|
| `--v2-primary` #1F5FBF | **#005a9e** (azul do Cadastro, `--primary`) |
| menu lateral #1B4287, 248/72px, raio 22 | #00447a→#003257, 256/76px, raio 20 |
| ok/warn/err (barra · fundo · texto) | mesmos valores (contraste já validado), ligados a `--success/--warning/--danger` |
| fonte Inter local, base 13px | Inter local (copiada do dashboard), **base 14px** |
| cartão sem sombra, borda 1px, raio 12 | igual |
| tabela: cabeçalho fixo, sem ordenação nem densidade | igual, **mais** ordenação com `aria-sort` e densidade |
| gaveta de filtros: busca, PRINCIPAIS (datas, motorista, placa, proprietário), depois os temas | igual |
| ícones lucide | sprite SVG com os nomes do Material Symbols (sem CDN) |

## 6. Riscos e limites

- **Banco**: `src/db.js` cria e altera o schema ao iniciar. Por isso o protótipo é estático, não sobe o `server.js` e não lê `.env`.
- **README desatualizado**: cita `solicitante.html`, 2 perfis e Forms embutido, e não fala de módulos. O `docs/CLAUDE.md` está vazio.
- **CDN**: todas as views carregam Inter e Material Symbols de fonts.googleapis.com. O protótipo não depende de CDN; para a implementação, a sugestão é hospedar as fontes localmente.
- **O que o protótipo não toca**: views/, public/, src/, server.js, sql/. O protótipo fica só em `docs/v2/prototipo/`.
