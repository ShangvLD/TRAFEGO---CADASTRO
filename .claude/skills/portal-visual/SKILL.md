---
name: portal-visual
description: Deixar uma tela real do Portal de Cadastro igual ao protótipo (docs/v2/visual-geral/prototipo/v1). Use ao portar ou corrigir o visual de qualquer página (Acompanhamento, formulários, Solicitações de cadastro, Usuários, Blacklist), quando o usuário disser "não tá igual ao protótipo", ou antes de entregar qualquer mudança visual.
---

# Visual do portal: protótipo → tela real

O **protótipo é a fonte da verdade do desenho**. A tela real só difere dele onde o dado real obriga (estado vazio honesto, recurso que ainda não existe). **O CPF aparece inteiro nas telas de trabalho** — o time copia para o Datapar e as gerenciadoras.

## O erro a não repetir

Remendar a tela antiga com CSS até "parecer" o protótipo **não funciona**: sobra
ícone fora do lugar, botão cortado, coluna que quebra em duas linhas. Quando a
tela não bate com o protótipo, **porte a peça do protótipo** — a marcação e as
regras de `css/app.css` e `css/sistema.css`, com os mesmos nomes de classe e as
mesmas medidas — em vez de inventar um ajuste por cima. Remendo só serve para o
que o protótipo não cobre.

Duas armadilhas que já custaram caro:

- **CSS antigo vazando.** `public/css/paginas.css` tem `.modal` (620 px) e
  `.campo` (grade com linha tracejada) feitos para a janela de detalhe antiga;
  eles atingem também as peças novas. Antes de criar regra, procure o seletor
  no CSS antigo.
- **Ordem entre regras de mesma força.** Uma regra nova no fim do arquivo vence
  a anterior com a mesma especificidade — foi assim que `.pv-l` desmontou a
  linha com caixa de seleção (`.pv-l--sel`). Use `:not()` ou escreva as duas.

## Onde fica cada coisa

| O quê | Onde |
| --- | --- |
| Protótipo (HTML/CSS/JS estático, dados fictícios) | `docs/v2/visual-geral/prototipo/v1/` — páginas em `js/pg-*.js`, estilos em `css/sistema.css` e `css/app.css` |
| Peças do protótipo já portadas, escopo `.av` | `public/v2/v2.css`, `public/v2/icones.js` (`window.ic`), `public/v2/base.js` (`CVG`, `REGRAS`, `PECAS`) |
| Páginas reescritas no desenho do protótipo | `public/v2/acompanhamento.js`, `usuarios.js`, `solicitacao.js` (+ `telas.css`, `acompanhamento.css`) |
| "Pele" sobre páginas antigas (sem mexer no HTML nem na lógica) | `body.pele-v2` + `public/v2/pele.css` |
| Barra de progresso e navegação de seções do formulário | `public/v2/progresso-form.js` |

## Regras que não mudam

1. Front em HTML + CSS + JS puro. **Nenhuma dependência nova, nada de CDN.**
2. Visual não muda regra de negócio nem permissão. Se o protótipo mostra algo que o servidor não tem, a tela real mostra estado vazio honesto ("ainda não é registrado"), **nunca número inventado**. "Sem dado" não vira zero; totais fecham.
3. CPF sempre mascarado na tela (`***.456.789-**`). Nada de dado pessoal em log, print ou URL.
4. As etiquetas entre colchetes do protótipo (`[4.1]`, `[5.1]`) servem para citar trecho na conversa. Não são parte do produto.
5. Mudança em arquivo compartilhado é **aditiva**: acrescente regra em `pele.css` com seletor `.pele-v2 …`, não reescreva `paginas.css`/`cadastro.css`.
6. Ao mudar um CSS/JS de `public/v2`, suba o `?v=` nas views que o carregam (procure o nome do arquivo em `views/*.html`).

## Como conferir (obrigatório antes de dizer "está igual")

Compare **imagem com imagem, na mesma largura de janela**. Olhar o código não basta.

1. Servidor local do portal (nunca produção) e o protótipo servido estático.
2. Tire os dois prints com `scripts/captura.js` (Edge sem janela, via CDP, só aceita `localhost`/`127.0.0.1`):

   ```bash
   # no Git Bash, desligue a conversão de caminho, senão "/cadastro" vira "C:/Program Files/Git/cadastro"
   export MSYS_NO_PATHCONV=1
   export CAPTURA_SENHA='<senha do usuário de teste local>'   # nunca grave a senha em arquivo
   node .claude/skills/portal-visual/scripts/captura.js admin.teste@jomedlog.com.br /acompanhamento "C:/caminho/real.png" 1580 900
   node .claude/skills/portal-visual/scripts/captura.js - "http://127.0.0.1:5181/v1/index.html#/acompanhamento" "C:/caminho/proto.png" 1580 900
   ```

   - Use caminho de saída absoluto em formato Windows (`C:/...`).
   - Argumentos extras: `[largura] [altura] [rolar_px]`.
   - `CLIP="x,y,largura,altura,zoom"` recorta e amplia um pedaço (detalhe de 1 px).
   - `PRE_JS` roda antes de recarregar (ex.: preferências em `localStorage`, que usam o prefixo `cvg.`). `POS_JS` roda depois de carregar (ex.: clicar num botão).
3. Abra as duas imagens e liste as diferenças: tamanho, espaçamento, ordem, cor, ícone, texto, o que está escondido ou aberto por padrão.
4. Repita no celular (390×844) e numa tela larga.

## Checklist de entrega (adaptado do ui-ux-pro-max, por prioridade)

1. **Acessibilidade:** contraste 4,5:1; foco visível; botão só com ícone tem `aria-label`; cor nunca é a única pista (chip de situação tem texto).
2. **Toque:** alvos de pelo menos 44px no celular; ação com retorno visível (carregando, toast).
3. **Layout:** sem rolagem horizontal; no celular, uma coluna; barra fixa não cobre conteúdo.
4. **Tipografia e cor:** só tokens do `v2.css`/`pele.css` (nada de hex solto); texto do corpo ≥ 12px.
5. **Dados:** gráfico com legenda e número escrito; total visível ("soma: X = total: X").
6. **Formulário:** rótulo visível (placeholder não é rótulo); erro junto do campo.

Feche a entrega no formato do projeto: o que está pronto, o que falta, uma decisão para validar (com recomendação) e "Aguardando validação".
