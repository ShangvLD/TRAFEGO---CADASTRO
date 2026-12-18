# Estado do refino visual — 18/12/2026

Passagem de bastão: o que foi feito, o que falta e como continuar.
Branch: `feature/cadastro-refino-visual`. **Nada commitado** — tudo em alterações
locais, à espera do OK do Victor.

---

## Regra que vale acima de tudo

O **protótipo é a fonte da verdade do desenho**: `docs/v2/visual-geral/prototipo/v1`.
Quando a tela real não bate com ele, **porte a peça do protótipo** (marcação e
regras de `css/app.css` e `css/sistema.css`, com os mesmos nomes de classe e as
mesmas medidas). **Remendar a tela antiga com CSS não funciona** — foi o erro
desta sessão e gerou ícone fora do lugar, botão cortado e coluna quebrando em
duas linhas.

Leia antes de mexer em qualquer tela: [.claude/skills/portal-visual/SKILL.md](../../.claude/skills/portal-visual/SKILL.md)
e a rota de skills em [.claude/skills/README.md](../../.claude/skills/README.md).

---

## 1. O que está PRONTO (conferido com print contra print)

### Moldura (vale em todas as telas)
- **Menu lateral** no desenho do protótipo: cartão azul arredondado, solto da
  borda, **aberto por padrão**, marca "J / Tráfego · Cadastro / Jomed", grupos
  (Solicitar · Acompanhar · Aprovar · Administração) e, no pé, nome + papel da
  pessoa e "Recolher menu". Arquivos: `public/js/lateral.js`, `public/css/lateral.css`.
  - A chave do localStorage virou `lx.modo.v2` porque a antiga já guardava
    "recolhida" para todo mundo.
- **Barra do topo** (`.lx-topo`): ☰ + nome da página + subtítulo
  (`<meta name="subtitulo">`). Acompanha troca de `document.title`.
- **Largura cheia** na página larga (Acompanhamento).

### Acompanhamento (`/acompanhamento`)
- Gráficos **ocultos por padrão** (o time usa assim), com "Mostrar gráficos".
- **CPF inteiro** na lista (`CPF 000.000.000-00 · placa`), no detalhe e na
  planilha (coluna CPF nova). Busca acha por motorista, **CPF com ou sem
  pontuação**, placa ou proprietário.
- **Janela de detalhe** com as **fichas** do protótipo: Condutor (com foto),
  Cavalo, Carreta, Proprietário; anexos dentro da ficha certa; o que não se
  encaixa vai para "Outras respostas" (nada é escondido).
- Etiquetas `[4.1]` do protótipo escondidas na tela real.

### Solicitações de cadastro (`/painel/geral`, `/painel/<módulo>`)
- **Linha da lista igual à do protótipo**: nome + `#id · solicitante`; coluna do
  meio com placa + `módulo · tipo de pesquisa · proprietário · N documento(s)`;
  chips de cliente; situação + responsável; tempo + barra; **Abrir** no fim da
  linha.
- Chip de situação sem ícone dentro, como o `chipSituacao` do protótipo.
- Onde não há dado, a parte some — nada de "—" sozinho.

### Formulários (`/cadastro`, `/cadastro/<módulo>`)
- Título da seção **preso na borda de cima** do cartão (o `legend` do protótipo),
  sem o espaço branco.
- Campos largos ocupam 2 colunas; só texto longo, clientes e anexos vão de ponta
  a ponta.
- Títulos: "Solicitação de cadastro · Terceiro" (ou Agregado / Candidato).

### Correções de bugs achadas pelo caminho
- `views/responsavel.html` usava `BADGE` sem definir: o detalhe parava com erro
  de script antes de desenhar as decisões por cliente. **Bug anterior a esta
  rodada.** Corrigido com a mesma tabela de `views/modulo-painel.html`.
- `.modal` de `public/css/paginas.css` (620 px) vazava nas janelas novas e
  encolhia a janela larga. Corrigido em `public/v2/acompanhamento.css`.
- Regra nova no fim do `caixa.css` desmontava a linha com caixa de seleção
  (`.pv-l--sel`). Corrigido com `:not(.pv-l--sel)`.
- Colisão de `data-faixa`: a barra de situações já usava esse atributo. A faixa
  de largura da página passou a ser `data-largura` (`public/v2/faixa.js`).

### Decisões já tomadas pelo Victor
- **CPF inteiro nas telas de trabalho** (18/12): "na página o CPF não pode estar
  mascarado, eles usam para os cadastros". CPF continua fora de log, URL e
  mensagem de erro.
- **Semáforo com 2 sinais** (18/12): fica com Documentos e Prazo. O terceiro
  (blacklist por cadastro) **não entra** enquanto o servidor não informar o dado
  — sinal inventado é pior que sinal nenhum.

---

## 2. O que FALTA — por ordem do que o Victor pediu

### 2.1 Janela "Detalhes da solicitação" — FEITO em 18/12 (à espera de validação)
A janela das duas telas de Solicitações (`views/responsavel.html`, terceiro, e
`views/modulo-painel.html`, agregado e candidato) agora tem a estrutura do
protótipo (`pg-outras.js`, `janela(id)`): cabeçalho `#id · condutor` → chips
(situação, clientes, prioridade, pesquisa) e "Falta:" → quem está atendendo →
**Pré-análise automática** (2 sinais, os mesmos da lista) → **fichas**
Condutor / Cavalo / Carreta / Proprietário → **Pesquisa RDO** → **Decisão por
cliente** (cartões) → **Tempo** (barras com meta) → **Documentos** → rodapé fixo.

Peças comuns, sem cópia entre as telas:
- `public/v2/fichas.js` (`window.FichasCadastro`): campos e anexos em fichas.
  O Acompanhamento passou a usar o mesmo arquivo.
- `public/v2/janela-solicitacao.js` (`window.JanelaSolicitacao`): topo,
  atendimento, pré-análise, tempo, histórico.
- `public/v2/detalhe.css`: medidas da janela larga (saiu do acompanhamento.css).

Diferenças conscientes em relação ao protótipo: o X fica à direita do título;
"Aprovar todos" e "Reprovar todos" ficam travados até o RDO, como os botões por
cliente; a contagem de documentos da pré-análise soma os anexos do Forms.

### 2.2 "Pesquisa motorista" — FEITO em 18/12 (à espera de validação)
O "2." do Victor foi lido como a tela **Pesquisa motorista** (não os itens do
formulário: conferir antes de enviar, rascunho, anexos — esses seguem em aberto).
- Rota `/pesquisa-motorista` (admin e quem tem painel; os outros voltam para a
  página inicial), item no menu em "Acompanhar".
- `views/pesquisa-motorista.html`, `public/v2/pesquisa-motorista.js` e `.css`,
  porte do `pg-pesquisa-motorista.js` com dados reais de `/api/pesquisa-brk`.
- Só a BrasilRisk tem integração; as outras colunas mostram "—". Vínculo ainda
  não existe no banco: todos aparecem como "Sem vínculo".
- **CPF inteiro** na lista (decisão de 18/12); a consulta e as mensagens de erro
  continuam mascaradas.
- O botão Atualizar respeita `BR_ATIVA` (desligada por padrão: 503, nenhuma
  chamada sai). O limite de 5 por minuto por pessoa existe só na tela; no
  servidor o freio ainda é global.

**Chamada real a BRK, Datapar, OpenTech ou qualquer gerenciadora continua
proibida** sem autorização escrita do Victor, inclusive em teste.

### 2.3 Pendências antigas, ainda abertas
- **Vazamento do semRdo:** `/api/minhas-solicitacoes` e `/api/relatorios` mandam
  as colunas `rdo_*` cruas para a tela. Pergunta feita, sem resposta.
- **Nome repetido no menu:** "Solicitação de cadastro" (enviar) fica logo acima
  de "Solicitações de cadastro" (a lista). Recomendação: o de enviar virar
  **"Nova solicitação"**. Sem resposta.
- Guarda da rota BRK para admin + responsável; limite de 5 por minuto por
  usuário; generalizar as tabelas de pesquisa; coluna de vínculo; decisão sobre
  chassi.
- ETAPA 1 (`docs/portal-cadastro/DIAGNOSTICO.md`) à espera de validação; depois
  vem a entrevista da ETAPA 2.

---

## 3. Como levantar o ambiente local (nunca produção)

Três processos. **Não suba o servidor com `.env` de produção**: `src/db.js`
altera o schema sozinho ao iniciar.

```bash
# 1. Postgres descartável na porta 54329
cd <scratchpad>/localdev && node pg.mjs

# 2. Portal na porta 3010
cd <scratchpad>/localdev && PORT=3010 NODE_ENV=development \
  DATABASE_URL="postgres://local:local@127.0.0.1:54329/portal?sslmode=disable" \
  SESSION_SECRET="local-qualquer" STORAGE_PROVEDOR=memoria BR_ATIVA=false \
  node C:/dev/TRAFEGO---CADASTRO/server.js

# 3. Protótipo estático na porta 5181
python <scratchpad>/servidor_sem_cache.py \
  C:/dev/TRAFEGO---CADASTRO/docs/v2/visual-geral/prototipo 5181
```

Usuários de teste do banco LOCAL, todos `@jomedlog.com.br` (a senha fica com quem
montou o banco descartável; não versionar):
`admin.teste`, `responsavel.teste`, `resp.agregado.teste`, `terceiro.teste`,
`agregado.teste`.

**Reinicie o servidor** depois de mexer em `server.js` ou em `src/`. Mudança em
`views/` e `public/` vale na hora — mas **suba o `?v=` do arquivo nas views**,
senão o navegador serve a versão velha. Versão atual: `20261218t` / `20261218u`.

### Conferir o visual (obrigatório antes de dizer "está igual")
```bash
export MSYS_NO_PATHCONV=1              # senão "/acompanhamento" vira caminho do Windows
export CAPTURA_SENHA='<senha dos usuários de teste locais>'
node .claude/skills/portal-visual/scripts/captura.js admin.teste@jomedlog.com.br \
  /acompanhamento "C:/caminho/real.png" 1580 900
node .claude/skills/portal-visual/scripts/captura.js - \
  "http://127.0.0.1:5181/v1/index.html#/acompanhamento" "C:/caminho/proto.png" 1580 900
```
`CLIP="x,y,largura,altura,zoom"` amplia um pedaço. `POS_JS` roda JS depois de
carregar (para abrir uma janela, por exemplo) e aceita Promise.

### Testes
Ficam em `<scratchpad>/bench`: `portal-local.test.js`, `paginas-v2.test.js`,
`solicitacao.test.js`. **Rode um de cada vez** — dois ao mesmo tempo dão falha
falsa por tempo de espera. Hoje os três passam.

---

## 4. Arquivos alterados nesta rodada

| Arquivo | O que mudou |
| --- | --- |
| `public/js/lateral.js` | marca, conta no pé, padrão aberto, barra do topo |
| `public/css/lateral.css` | visual do protótipo, largura, barra do topo |
| `public/js/caixa.js` | linha da lista na estrutura do protótipo, ordem dos sinais |
| `public/css/caixa.css` | grade da linha, botão Abrir, chip sem ícone |
| `public/v2/acompanhamento.js` | CPF inteiro, busca, fichas no detalhe |
| `public/v2/acompanhamento.css` | janela larga, fichas, faixas de largura |
| `public/v2/pele.css` | título preso na borda, campos largos, pele da janela do painel |
| `public/v2/telas.css` | faixas de largura, etiquetas escondidas |
| `public/v2/faixa.js` | **novo** — mede a largura da página (`data-largura`) |
| `src/solicitacoes.js` | campo `cpf` separado na lista (já vinha dentro de `detalhes`) |
| `views/responsavel.html` | `BADGE` que faltava; versões dos arquivos |
| `views/*.html` | versões `?v=`, subtítulo, títulos das páginas |
| `.claude/skills/README.md` | **novo** — rota de qual skill usar |
| `.claude/skills/portal-visual/` | **novo** — skill do visual + script de print |
