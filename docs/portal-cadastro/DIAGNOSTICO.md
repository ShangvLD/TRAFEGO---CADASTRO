# Portal de Cadastro: diagnóstico (Etapa 1)

Data: 18/12/2026 · Branch: `feature/cadastro-refino-visual` · Somente leitura.

**Como foi feito.** Li o código, o git, os protótipos, o vault (Second Brain) e as ITs do Tráfego. Não subi o servidor, não abri conexão com o banco, não li `.env`, não chamei nenhuma gerenciadora, Datapar ou Rodopar. Onde a fonte é o vault, a data da nota está indicada; nada foi reconsultado no banco.

Legenda: **Fato** (visto no código ou documento, com o lugar) · **A confirmar** (inferência ou fonte antiga) · **Não existe** (procurado e não achado, no escopo dito).

---

## 0. Antes de tudo

| Item | Situação |
|---|---|
| Onde vive o portal | **Neste repositório** (`C:\dev\TRAFEGO---CADASTRO`). Não é o repositório do painel (`painel-jomed-dashboard`, do Saulo). O vault dizia "código-fonte não localizado": é este. |
| CLAUDE.md | Só existe `docs/CLAUDE.md`, **vazio** (0 bytes). As regras desta rodada estão no seu pedido e na minha memória, não no repositório. Sugestão: escrever as regras ali (proposta, não feito). |
| Equivalente de `supabase/propostas/` | `sql/migrations/` (001 a 004). O README diz que os arquivos são **registro**: quem aplica é `src/db.js`, que roda o DDL inteiro a cada boot. Não há ferramenta nem tabela de versão de migração. |
| Banco local | **Não existe.** Sem `DATABASE_URL`, `src/db.js:66` para o boot. Subir o servidor = mexer no banco de produção. Para testar, o caminho é Postgres local/efêmero ou fixtures (a montar na Etapa 4). |
| Branch próprio | O branch atual tem trabalho **não commitado** de outras frentes (BRK, OpenTech, protótipo). A implementação deve ir para um worktree/branch novo, a partir do ponto que você escolher. |
| Skills pedidas | Presentes: ui-ux-pro-max, frontend-design, postgresql-table-design, database-migration, nodejs-backend-patterns, code-review-excellence, debugging-strategies, second-brain, relatorio. **Ausentes: jomed-painel-visual, jomed-fluxo-prototipo, python-resilience.** O padrão visual sai então do protótipo aprovado (`docs/v2/visual-geral/prototipo/v1`), não de uma skill. |

---

## 1. Protótipo × telas reais

Protótipo mais novo: `docs/v2/visual-geral/prototipo/v1`, servido em `localhost:5181`. A janela de atendimento completa continua sendo a de `docs/v2/prototipo/v3`, como a própria v1 indica. Parte do `docs/refino-visual` já foi implementada: caixa.css, caixa.js, responsavel.html, modulo-painel.html.

| Tela do protótipo | Tela real (`views/`) | Distância |
|---|---|---|
| Guia de estilo / Antes e depois | — | Só referência. Não vira tela. |
| Cadastro Terceiro | `cadastro.html` (`/cadastro/terceiro`) | O real já é montado da configuração (`cfg_campos`/`cfg_documentos`), com tipo de pesquisa e renovação. Falta o visual novo. |
| Cadastro Agregado / Candidato | `modulo-formulario.html` | Idem: genérico, guiado por spec. |
| **Acompanhamento** (Minhas solicitações + Relatórios numa página, detalhe com fichas, **Etapa + Gerenciadoras**) | `minhas-solicitacoes.html` + `relatorios.html`, separados | **Não existe unificado.** O quadro "Gerenciadoras: Motorista \| Veículo" (feito hoje) não tem dado no banco: a decisão gravada é **por cliente** (`decisoes`), não por gerenciadora nem por item. |
| **Pesquisa motorista** (multi-gerenciadora, vínculo) | — | **Só a API da BRK** (`/api/pesquisa-brk`, não commitada). Sem view, sem item de menu. Tabela só da BRK; vínculo não existe no banco. |
| Painel Terceiro (janela com fichas por escopo e foto segurando a CNH) | `responsavel.html` | Caixa e janela parcialmente refeitas (refino-visual). Fichas espelhando o formulário: não. |
| Painel Agregado / Candidato | `modulo-painel.html` | Idem. |
| Usuários | `admin-usuarios.html` | Existe. Falta o visual. |
| — | `painel-geral.html`, `blacklist.html`, `admin-formulario.html`, `login.html` | Existem sem tela no protótipo novo (mantêm-se). |
| Ficha assistida por destino (a "cola" para digitar no Rodopar/gerenciadora) | — | **Não existe** em nenhum dos dois. É peça nova do conector "Manual assistido". |

Aprovação: o CHANGELOG do protótipo termina em "Implementação: só depois do seu 'aprovado'". **Nenhum arquivo registra o aprovado.** As mudanças de 18/12 (Pesquisa motorista, fichas, foto, gerenciadoras) não estão commitadas nem no CHANGELOG.

---

## 2. Stack, acesso e infraestrutura

**Stack (fato).** Node ≥ 22.5 (`.nvmrc` 24) + Express 4, `express-session` com sessões no Postgres, `pg`, `bcryptjs`, `dotenv`. Front em HTML/CSS/JS puro em `views/` e `public/`. Vercel: tudo reescrito para `api/index.js` → `server.js`. Não há lint, build nem test runner. O único teste versionado é `src/testar-validacao.js`, com 55 conferências.

**Autenticação (fato).** Login próprio (e-mail + senha bcrypt) com freio de 15 min (`src/limite-login.js`). Cookie httpOnly, sameSite lax, 8 h. `exigirLogin` revalida no banco a cada 60 s se o usuário segue ativo e com o mesmo papel. Não há CSRF por token, só o sameSite.

**Perfis (fato, `src/papeis.js`).**
- `admin`: tudo.
- `responsavel`: todos os painéis.
- `responsavel_terceiro`, `responsavel_agregado`, `responsavel_candidato`: um painel.
- `terceiro`, `agregado`, `candidato`: o próprio formulário.
- `solicitante`: legado.

Não existe perfil "cadastrador" separado de "responsável", nem **filial**: nenhuma coluna de filial em usuários ou solicitações.

**Criação de usuário (fato).** Tela `/admin/usuarios` (só admin), CLI `npm run criar-usuario` e `npm run seed`. Hoje no banco: 6 admin e 4 responsável (vault, nota de 23/11/2026).

**Inconsistência: CORRIGIDA em 18/12/2026, a seu pedido.** O envio passou a usar a mesma guarda da página (`exigirFormulario('terceiro')`). E todos os papéis de responsável passaram a ter o formulário do terceiro (commit de43a6a). Como era: O módulo terceiro tem `somenteAdmin: false` (`src/modulos.js:45`): a página `/cadastro/terceiro` abre para terceiro/solicitante @jomedlog. Mas `POST /api/cadastros` exige admin (`server.js:1721-1724`), e o comentário ali diz que a página também deveria ser só admin. Resultado provável: um não-admin preenche e recebe 403 ao enviar. Não mexi (regra de permissão).

**Armazenamento (fato, `src/storage.js`).**
- Bucket Supabase privado `cadastros`; 15 MB; pdf, jpg e png.
- Upload direto do navegador por URL assinada de 600 s.
- Leitura assinada por 600 s, mas **1800 s nas listagens** (`src/documentos.js:258`).
- Há também a pasta do Teams (só local) e memória. SharePoint previsto, sem implementação (pedido ao TI em `docs/PEDIDO-TI-APP-REGISTRATION.md`).

**Como rodar local (fato).** `npm install`, `.env` com `DATABASE_URL` e `SESSION_SECRET`, `npm start` (:3000). **Hoje isso significa banco de produção.** Ver item 0.

---

## 3. Formulários, validações e anexos

### 3.1 O que o portal pergunta hoje (fato)

A configuração fica no banco (`cfg_campos`, `cfg_documentos`, `cfg_operacoes`), editável em `/admin/formulario`. Cada pergunta tem um **escopo** (solicitação, geral, motorista, veículo, carreta) e é recortada pelo **tipo de pesquisa** (completo, motorista, veículo, carreta, renovação).

| Formulário | Perguntas | Anexos |
|---|---|---|
| Terceiro | Condutor (nome, CPF, telefone, e-mail); CNH (número, categoria, validade); Proprietário (nome, CPF/CNPJ, telefone, PIS se pessoa física); placa do cavalo e da carreta; TAG; rastreador e ID; prioridade; observação | CNH, CRLV cavalo, comprovante, CRLV carreta, foto segurando a CNH, ANTT, certificado de direção segura (só ML/Shopee/Amazon) |
| Agregado | Condutor (4); proprietário + conta Pambank; placas; operações | CNH, CRLV cavalo, CRLV carreta (se houver placa), direção segura, curso acidente rodovia, comprovante |
| Candidato | Nome, CPF, telefone, e-mail, tipo de motorista, localidade | CNH, MOPP, comprovante, foto |

Um formulário pode ter **dois veículos** (cavalo + carreta) e **um proprietário** para ambos.

### 3.2 Validações (fato, `src/validacao.js`)

**Módulo compartilhado front/back:** o mesmo arquivo é servido ao navegador em `/js/validacao.js`.

**O que já valida:**
- CPF, CNPJ e PIS com dígito verificador;
- placa antiga e Mercosul;
- e-mail e telefone BR;
- datas, com CNH vencida recusada;
- CNH com 11 dígitos (sem dígito verificador) e categoria;
- TAG e rastreador por lista fechada;
- pelo menos uma placa e placas diferentes entre si;
- PIS proibido com CNPJ.

**Não valida:** RENAVAM, chassi, ANTT/RNTRC, tipo/classificação do veículo, "rastreador ativo", troca de letras da placa Mercosul, "proprietário = ANTT do cavalo".

### 3.3 O que os destinos exigem

**Rodopar.** Pela **IT-TRF-012** (vault; IT "vigente sem registro de aprovação"):

| Cadastro | Campos que a IT pede | O portal tem? |
|---|---|---|
| Veículo | Filial 1, Índice 1, CC 1, classificação, frota (pelo CRLV), município, tipo de carga "Diversos", tara, lotação, combustível, litros, pneus, tipo de rastreador, categoria pedágio "Comercial", rastreador ativo, registro ANTT, categoria CNH, ID do rastreador 1, **RENAVAM**, veículo próprio, proprietário (pelo vínculo ANTT), vínculo (sem CNPJ JOMED → TERCEIRO/SPOT), tipo por eixos | Placa, rastreador, ID e categoria CNH: sim. **RENAVAM, tara, lotação, eixos, combustível, município, ANTT: não** (vêm do CRLV/ANTT anexados; hoje alguém digita). Constantes (Filial 1, "Diversos", "Comercial"…) são regra do conector, não pergunta. |
| Motorista | Classificação (15 agregado, 12 candidato), CC, UN, centro de gasto (1 frota / 2 terceiro), tipo de motorista, proprietário, registrado, admissão, datas da CNH, PIS (só se proprietário), CAD nº = ID ML, observação = ID Shopee | Nome, CPF e CNH: sim. **IDs de operação (ML, Shopee) e datas completas da CNH: não.** |
| Parceiro | Situação fiscal 09, gerenciadora de risco 50653, banco 237 etc. | Constantes do conector. |
| Obrigatório | Consulta RNTRC; relatórios 1457 e 207 | Fora do portal. |

**Gerenciadoras.** As ITs descrevem o caminho, quase nunca a lista de campos:
- **IT-013**: OpenTech/SIL Clipas Net.
- **IT-014**: BRK BRSYSTEM, embarcador Amazon; validade 1 ano frota e 6 meses agregado; terceiro/autônomo nunca.
- **IT-015**: Shopee. Foto segurando a CNH obrigatória, LINE HAUL, SOC_SP_GUARULHOS, data AAAA-MM-DD, liga à pesquisa OpenTech.
- **IT-018**: Apisul, L'Oréal, frota/agregado, score 0–160.
- **IT-019**: Angellira Reckitt.
- **IT-023**: Angellira Samsung OTNET, Terminal = ID do rastreador.
- **IT-032**: candidato aprovado em todas.

**A levantar com o Tráfego:**
1. Campos obrigatórios (com \*) da tela de cada gerenciadora: OpenTech, Opentech Azul, BRK, Apisul, Otnet/Angellira.
2. **Mapa cliente/operação → gerenciadora(s).** Hoje não está em lugar nenhum do banco. No protótipo usei um exemplo marcado "a confirmar".
3. Se a gerenciadora responde motorista e veículo separados (e carreta à parte?), e com quais estados além de aprovado/reprovado/em análise.
4. Validade da pesquisa por gerenciadora e por vínculo (só a BRK está escrita).
5. Chassi: quem usa e onde. O portal não pergunta.
6. RENAVAM, tara, lotação e eixos: ler do CRLV (extrator, sugestão) ou perguntar no formulário?
7. Regras ouvidas e **não achadas no vault**:
   - "proprietário = 93" (o vault tem 90, IT-032);
   - "com duas ANTT, usar a do cavalo";
   - classificações "Outros / apoio ADM / manobra";
   - "placa Mercosul sem troca de letras".
8. Ordem real dos passos (RDO → Rodopar → gerenciadoras?) e o que é paralelo. `src/fluxo.js:299` diz que o Rodopar "acontece em paralelo" e não entra na conta do tempo.

---

## 4. Como o Tráfego trabalha hoje

**O que se sabe (vault e código):**
- Entrada quase toda pelo **Microsoft Forms**: 552 de 554 solicitações (vault, 23/11/2026). Fluxo: Power Automate → `POST /api/forms/webhook`.
- Desde 09/09/2026 o canal "Cadastro" do Teams substituiu o grupo de WhatsApp. Em 11/09 entrou o canal "Cadastro Jomed (Matriz)".
- No portal, o responsável assume (um ativo por cadastro), faz a **RDO**, depois passa nas gerenciadoras e registra a **decisão por cliente**. A situação é derivada por funções puras (`src/fluxo.js`). Não é uma máquina de estados.
- O cadastro no Rodopar e nas gerenciadoras é **digitação manual**, fora do portal.
- Estado do banco em 23/11/2026: 371 pendentes, 253 aprovadas, 21 reprovadas. `tipo_pesquisa` está nulo nas antigas.
- Datapar teve a integração com a OpenTech parada por cerca de 3 meses (ata de 28/09/2026). Rodopar e Datapar estão tratados aqui como o mesmo sistema/fornecedor. **A confirmar.**

**Não achado no vault:** fim do Forms "até janeiro"; centralização na Matriz com separação solicitante × cadastrador; "Torre de Tráfego" (só existe a "Torre de Controle" do eLog, no painel do Saulo); qualquer API do portal para o dashboard; "CLV".

**Perguntas para você (uma por vez, na Etapa 2):** perfis (existe "cadastrador" distinto do responsável? filial?); rascunho × enviada; quais gerenciadoras entram primeiro; retenção dos dados e anexos.

---

## 5. Lacunas para a arquitetura pedida (A–H)

| Peça | Hoje |
|---|---|
| A. Payload canônico com `schema_version` | **Não existe.** Terceiro em colunas + `detalhes` texto; agregado/candidato em `dados` JSON sem versão. |
| B. Máquina de estados, eventos imutáveis, idempotência | **Não existe.** Decisões, RDO e revisão são sobrescritos. Não há chave de idempotência nos envios do portal. Só o Forms deduplica (`origem_id`). Duas solicitações para o mesmo CPF entram normalmente. |
| C. Execução por destino | **Não existe.** Decisão é por cliente. É o que o quadro "Gerenciadoras" do protótipo vai precisar. |
| D. Contrato de conector | **Não existe.** A BRK tem um cliente real (`src/pesquisa-brk.js`), mas é **consulta de validade**, não envio de cadastro. Desligado por padrão (`BR_ATIVA`). |
| E. Outbox/worker, retry, dead-letter, flags | **Não existe.** Não há cron no `vercel.json`. Há só o desenho de outbox de saída em `docs/integracoes/saida-de-dados.md`, não aplicado e não commitado. |
| F. Extrator (sugestões) | **Não existe.** |
| G. API somente leitura versionada + eventos de domínio | **Não existe.** Todas as APIs são de sessão de usuário. |
| H. RBAC por filial, trilha de CPF, storage assinado, retenção | Storage privado com URL assinada: **sim**. Filial, trilha de quem viu CPF/anexo e retenção: **não**. |

---

## 6. Riscos e dependências

**Dados pessoais (achados no código, a corrigir no plano):**
1. O **caminho do anexo no storage leva nome e CPF** (`src/storage.js:125-141`, `modulo/faixa/000123_NOME_CPF/...`). Isso aparece em URL assinada e em log de storage. Mudar exige migrar os objetos existentes.
2. O webhook do Forms registra em log os **400 primeiros caracteres do corpo cru** (`server.js:2401`, `raw_amostra`) quando falta campo. Pode conter CPF e nome.
3. Não há registro de quem viu CPF completo ou abriu anexo.
4. Na listagem, a URL assinada vale 30 min.

**Banco:**
- O DDL roda a cada cold start e faz `UPDATE` em dados (`src/db.js:840-872`). Qualquer tabela nova entra pelo espelho no `db.js`, então "aplicar" = publicar. Proposta: manter a regra "arquivo numerado + espelho, aplicado só com sua autorização", e na Etapa 3 discutir separar o DDL do boot.
- **Falha em banco vazio: CORRIGIDA em 18/12/2026** (bloco movido para depois do `CREATE TABLE`; o schema inteiro sobe num Postgres 17 vazio em memória e roda duas vezes sem erro). Como era: `ALTER TABLE cfg_campos` (`db.js:457`) vem antes do `CREATE TABLE cfg_campos` (`db.js:888`). Em produção passa porque a tabela já existe. Em um banco local novo, vai quebrar. É o primeiro obstáculo do "testar com banco efêmero".

**Dependências:**
- **TI:** registro do app no Azure (Sites.Selected) para SharePoint; cofre ou variáveis para credenciais de gerenciadora (só referência ao nome do segredo, nunca valor).
- **Saulo Sacutti:** dono do painel, dos robôs e da Torre de Controle. Qualquer consumo pelo painel (API G) ou mudança em `src/paineis/elog/**` ou `portal_wr` precisa do acordo dele e vai como proposta em arquivo. O portal não depende dele para existir.
- **Tráfego:** a lista do item 3.3. Sem ela, os mapeamentos por destino ficam vazios (estado honesto), não inventados.
- **Datapar:** histórico de integração parada. Nenhuma chamada nesta rodada.
- **Divergência BRK:** o protótipo e a sua decisão dizem 5 consultas por minuto **por pessoa**. O backend aplica 20 por minuto **global**, e a guarda da rota ainda é "admin ou quem tem painel" (a decisão foi admin + responsável). Pendente desde a rodada anterior.

**Branches:**
- `feature/cadastro-v2` aponta para o **mesmo commit** de `main`: não há conflito, está vazio.
- `feature/cadastro-refino-visual` está 7 commits à frente de `main` (+50 mil linhas, quase tudo docs/protótipos; fora disso, caixa/lateral, `responsavel.html`, `modulo-painel.html`, `painel-geral.html`, BRK). Mais o não commitado listado no item 0.
- O branch de implementação deve partir daqui (para herdar o refino já feito) ou de `main` com o refino trazido junto. **Decisão sua.**
- "Torre de Tráfego": sem registro. Se for a Torre de Controle do painel, o encaixe é só a API somente leitura (G).

---

## 7. O que não fiz

Nenhum código de implementação, nenhuma migração, nenhuma consulta ao banco nesta etapa, nenhuma chamada externa. O único código alterado hoje foi o protótipo estático (quadro de gerenciadoras no detalhe do Acompanhamento), a seu pedido.
