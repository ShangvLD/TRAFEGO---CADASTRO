# Protótipo do refino visual — V3

A V1 (`../v1`) é a janela de atendimento. A V2 (`../v2`) é a caixa de entrada e a
linguagem de estados. Esta rodada não refaz nada das duas: acrescenta quatro
controles à caixa da V2.

Decisão da V2 validada em 08/12/2026: **os indicadores do topo mudaram de
propósito** — saíram "Aprovadas" e "Reprovadas", entrou "Paradas". Esta rodada
leva essa decisão até o fim: se o indicador existe para apontar trabalho, ele
tem que levar até o trabalho.

---

## V3 — 08/12/2026 · Densidade, ordenação, buscas salvas e indicador que filtra

### O que mudou (V2 → V3)

| # | Antes (V2) | Depois (V3) |
|---|---|---|
| 7.1 | A ordem da lista era fixa | **Cabeçalho de coluna que ordena**: Quem, Veículo, Clientes, Pré-análise, Espera, Situação e Chegada. Clique ordena, segundo clique inverte. Seta e `aria-sort` mostram por onde está |
| 7.2 | Uma densidade só | **Confortável / Compacto**. No compacto cabem ~50 % mais linhas na mesma tela |
| 7.3 | Pasta, busca e ordem se refaziam a cada visita | **Buscas salvas**: salve o conjunto (pasta + recorte + busca + ordem) com um nome, use num clique, apague no × |
| 7.4 | O indicador do topo só contava | **O indicador filtra**: clicar em "Paradas" deixa na lista só as paradas. Clicar de novo tira o recorte |

### Por que ordenar por coluna e não só por um seletor
O seletor "Ordenar por" continua ali, e é ele que funciona no celular e para
quem usa teclado em telas estreitas. O cabeçalho é para quem está na tela larga
e quer dizer "por espera" apontando a coluna da espera. Abaixo de 1250 px o
cabeçalho some — a linha vira duas faixas e o rótulo deixaria de cair sobre a
coluna certa — e o seletor assume sozinho.

A primeira direção de cada coluna é escolhida: texto começa em A→Z, espera e
pré-análise começam pelo **mais crítico**. O desempate é sempre o mais recente
primeiro, para a ordem não dançar entre dois iguais.

### O que o compacto esconde, e por que isso não é perder informação
Saem da linha: o "de fulano · e-mail", o proprietário embaixo da placa, o
"fora do prazo / prazo tal", o "com fulano" e a sigla da gerenciadora.

Nada é descartado:
- tudo continua no **modo confortável**, que é o padrão;
- tudo continua na **janela de atendimento**, que é onde a decisão acontece;
- a linha inteira vai para o **title**, então parar o mouse em cima mostra o
  resumo sem trocar de modo.

A escolha fica gravada por usuário — neste protótipo, no `localStorage` do
navegador.

### Decisões embutidas, para você discordar se quiser
1. **O indicador do topo virou filtro.** Era um número; agora é o caminho mais
   curto para o trabalho que ele aponta. Foi o que fez a busca salva "Paradas"
   deixar de mentir: antes ela só ordenava e mostrava 15 de 15.
2. **Compacto é escolha do usuário, não da tela.** O sistema não decide por
   largura: quem gosta de ver mais linha liga e fica ligado.
3. **Três buscas já vêm prontas** (Fora do prazo e sem dono · Paradas ·
   Shopee na fila). São exemplos para o time editar ou apagar, não regra.
4. **Pasta e recorte convivem.** Pasta é "de quem é" (não lida, comigo,
   concluída); recorte é "o que impede" (sem dono, fora do prazo, parada). Os
   dois juntos respondem "o que eu pego agora".

### O que ficou para depois
- Busca salva **compartilhada com o time** (hoje cada um tem as suas).
- Colunas que o usuário escolhe mostrar ou esconder.
- Implementação: só depois do "aprovado".

### Conferido
Sem erro de JS e sem rolagem horizontal em 1920, 1600, 1366, 1150, 768 e 375 px.
Capturas em `../../capturas/v3/`.

Um defeito herdado da V2 foi corrigido aqui: o palco do protótipo empurrava a
página inteira abaixo de 1200 px (filho de grid tem largura mínima igual ao
conteúdo). Correção em `lista3.css`, só no protótipo — não existe no sistema.

### Como abrir
`listas.html` — duplo clique. O botão **Etiquetas** liga os números 7.1 a 7.4.
