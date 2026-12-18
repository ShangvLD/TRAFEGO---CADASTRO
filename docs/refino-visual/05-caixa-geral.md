# Caixa de entrada geral, e o aviso de quantos entraram

**08/12/2026** · implementado no código, na branch `feature/cadastro-refino-visual`.

## O problema

Havia um painel por formulário. Quem atende os três precisava abrir três telas para
saber o que chegou — e nenhuma delas respondia **"o que entrou agora?"**, porque essa
resposta está espalhada entre elas.

## O que foi feito

### 1. A caixa de entrada geral

`/painel/geral` — uma fila só, com tudo o que chegou por todos os formulários. Primeiro
item da seção **Aprovar**, porque é por onde se começa: ver o que chegou e só então
entrar no formulário certo.

É uma **fila de triagem**: ela junta, ordena e mostra. Ela **não decide** — clicar em um
cadastro leva ao painel do módulo dele (`/painel/<slug>?abrir=<id>`), que abre o cadastro
já na tela. É lá que estão o cadastro inteiro, os anexos, o RDO e os botões de aprovar e
reprovar. Duplicar aquilo aqui seria manter duas versões da mesma decisão, e é assim que
as duas divergem.

Cada linha mostra **de qual formulário veio**, numa etiqueta ao lado do número. Sem ela,
filas diferentes viram uma pilha sem explicação. Fora isso, é a mesma caixa dos outros
painéis — mesmas pastas, mesmos indicadores, mesma ordenação, mesmo módulo
(`public/js/caixa.js`).

**Excluir não está aqui.** É ação do painel do módulo, onde o cadastro está inteiro à
vista; numa fila de triagem, o botão de apagar fica a um clique de uma leitura apressada.
Nada foi removido de lugar nenhum: os painéis continuam com tudo o que tinham.

#### Permissão: nada foi afrouxado

A tela não decide quem vê o quê. Ela pergunta pelos painéis que o servidor já liberou
(`/api/eu` → `paineis`) e chama as **mesmas rotas de lista de sempre**, cada uma com a
checagem de painel que sempre teve. Um módulo fechado responde 403 e não entra na soma —
e o cabeçalho diz "2 de 3 formulários", para ninguém ver uma fila curta e achar que o dia
está calmo.

A rota `/painel/geral` exige apenas login, porque é a soma das rotas que já se protegem.

#### A chave das linhas

Cada módulo guarda os cadastros na tabela dele, e **os ids recomeçam**: existe o #313 do
candidato e o #313 do agregado. Numa lista só, o id sozinho faria um clique abrir o
cadastro errado e uma seleção marcar dois. A caixa passou a aceitar uma chave
(`cx_chave = "<modulo>:<id>"`), usada só internamente — **o número mostrado na tela
continua sendo o id de verdade**. Quem não junta módulos não muda nada: a chave segue
sendo o id.

### 2. O aviso de quantos entraram

Um número vermelho ao lado de "Caixa de entrada geral": **quantos cadastros chegaram
desde a última vez que esta pessoa abriu a caixa geral**.

**De onde sai o número.** Não da lista: o aviso aparece em toda página logada, e buscar
três listas completas a cada tela custaria caro por um número de duas casas. Sai da rota
de "impressão digital" que cada módulo já tem (`.../versao`) — a consulta agregada que o
servidor criou justamente para o painel se atualizar sozinho sem puxar as linhas.

**É uma conta, não uma leitura:** a diferença entre o maior id de agora e o maior id da
última visita, módulo a módulo. Se o banco pular um id (uma gravação que falhou no meio),
o aviso conta um que não existe. Vale a troca — o número existe para dizer "tem coisa
nova lá", e quem clica vê a lista de verdade.

**Primeira visita não tem aviso.** Sem marca anterior, a conta seria "tudo o que já
existe", e 52 em vermelho na primeira vez não é notícia, é susto.

**A marca fica no navegador** (`localStorage`). Em outro computador a contagem recomeça —
é o preço de não gravar nada no banco, que esta rodada não mexe. Guardar "visto por
fulano" é mudança de banco, e fica para quando você decidir.

Abrir a caixa geral zera o aviso: ver a caixa é ver o que havia nela.

## Arquivos

Novos: `views/painel-geral.html`, `public/js/novos.js`.
Alterados: `public/js/caixa.js` (a chave, a etiqueta de módulo, `semOrigem` por linha),
`public/js/lateral.js` (o item e o aviso), `public/css/lateral.css`,
`public/css/caixa.css`, `server.js` (a rota `/painel/geral`),
`views/responsavel.html` e `views/modulo-painel.html` (`?abrir=<id>`).

Em `server.js` entrou **uma rota**, que só serve um arquivo. Nenhuma regra de negócio,
nenhuma API de dados, nenhuma migração, nada no banco.

## Conferido

Bancada local (arquivos reais, API fictícia) em 1600, 1366, 1000 e 375 px: sem erro de JS
e sem rolagem horizontal. O ciclo do aviso foi testado ponta a ponta — sem marca não
aparece; com marca antiga aparece com o número; depois de abrir a caixa geral, some.

## Para validar

1. **O que é "novo".** Hoje é "chegou depois da sua última visita à caixa geral". A outra
   leitura possível era "ninguém assumiu ainda" — que é um número igual para todo mundo e
   não depende do navegador, mas responde outra pergunta. Escolhi a primeira porque é o
   que você descreveu ("entrou 3 novos").
2. **A caixa geral não decide.** Clicar leva ao painel do módulo. Se você quiser decidir
   sem sair dela, é outra rodada — e significa trazer o cadastro inteiro, os anexos e o
   RDO para cá.
