# Barra lateral — o menu sai do topo

**08/12/2026** · implementado no código, na branch `feature/cadastro-refino-visual`.

## O problema

O menu era uma barra no topo. A largura do topo é fixa; a lista de módulos não é.
Com sete itens ela já ocupava a tela inteira, e cada módulo novo apertava mais.

Pior: `public/css/base.css` escondia `.main-nav` abaixo de 1024 px. Nessas telas **não
havia navegação nenhuma** — nem o menu apertado, nada. Quem abrisse o Portal num monitor
menor ou num tablet só saía da página pela URL.

## O que foi feito

Uma coluna à esquerda, fixa, que **nasce recolhida** (72 px, só ícones) e abre em 248 px.
A escolha fica salva no navegador (`localStorage`, chave `lx.modo`).

### Seções

Os itens entram em quatro seções, nesta ordem, que é a ordem do trabalho:

| Seção | O que entra | De onde vem |
|---|---|---|
| **Solicitar** | Cadastro Terceiro, Agregado, Candidato | itens com href `/cadastro/*` |
| **Acompanhar** | Minhas solicitações, Relatórios | `/minhas-solicitacoes` e `/relatorios` |
| **Aprovar** | Painel Terceiro, Agregado, Candidato | itens com href `/painel/*` |
| **Administração** | Usuários, Configurar formulário, Blacklist | o que sobrou do menu da conta |

**A seção é agrupamento visual, decidido no navegador pelo endereço do item.** O servidor
não mudou: quem diz o que cada pessoa pode ver continua sendo o `src/menu.js`, e nada é
mostrado aqui que não tenha vindo de lá. Um módulo novo entra sozinho na seção certa,
porque entra pelo endereço — `/cadastro/x` em Solicitar, `/painel/x` em Aprovar.

Seção sem nenhum item liberado não aparece — nem o título.

**Relatórios mudou de lugar:** vinha no menu da conta, agora está em Acompanhar, junto de
"Minhas solicitações". É sobre o que passou por aqui, não sobre administrar o sistema.
O texto da tela "Minhas solicitações", que mandava procurar em "no menu da sua conta",
foi corrigido junto — senão a tela ensinaria um caminho que não existe mais.

### Recolhida, aberta, gaveta

- **Recolhida** (padrão): só o ícone. O nome inteiro aparece num balão ao passar o mouse
  ou ao chegar pelo teclado — um rótulo cortado em duas letras não identifica nada.
  O título da seção vira o traço que separa.
- **Aberta**: ícone + nome + título de seção. O botão do pé alterna, e a escolha fica salva.
- **Gaveta** (até 1024 px): o cabeçalho antigo continua valendo e ganhou um botão
  **Menu**, que abre o trilho por cima da página, com véu. Era o buraco: essas telas não
  tinham navegação.

### Onde se está

O item da página aberta tem fundo mais claro **e** uma barra branca na borda. Só o fundo,
azul sobre azul, é diferença fraca demais para dizer "você está aqui" — e cor sozinha
nunca é o único sinal.

### A conta

O botão do pé abre identidade (nome, e-mail, papel) e **Sair**. Os itens de administração
não se repetem ali: estão na seção, que é onde a pessoa vai procurá-los.

O **Sair** não foi reimplementado: ele aciona o botão do cabeçalho, que continua sendo
quem fala com `/api/logout` no `app.js`. Duas versões da mesma saída é como se perde uma
delas numa mudança futura.

## Arquivos

Dois arquivos **novos**, mais a linha de `<link>` e `<script>` em cada view logada:

- `public/css/lateral.css`
- `public/js/lateral.js`

**Nada foi alterado em `base.css` nem em `app.js`.** O `lateral.js` só ouve o evento
`usuario-carregado`, que o `app.js` já disparava com a resposta inteira de `/api/eu` —
então não há uma segunda chamada à API e o menu desenhado é exatamente o que o servidor
liberou.

O cabeçalho antigo continua no HTML de todas as telas. Acima de 1024 px ele fica oculto;
abaixo, é ele que manda. Nada foi apagado.

## Conferido

Bancada local (arquivos reais, API fictícia) em 1920, 1600, 1366, 1000 e 375 px, nas telas
de painel (terceiro, agregado, candidato), formulário e "Minhas solicitações":
sem erro de JS e sem rolagem horizontal em nenhum tamanho.

## Para validar

1. **Os nomes das seções** — Solicitar / Acompanhar / Aprovar / Administração. São meus;
   se na sua cabeça o trabalho se divide de outro jeito, é um parâmetro, não uma mudança.
2. **Relatórios em Acompanhar** e não em Administração.
3. **Recolhida como padrão.** Parti de que o trabalho é a lista, não o menu — e quem
   prefere ver os nomes abre uma vez e fica salvo.
