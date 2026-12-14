# Sistema de design do Cadastro

Vale para **toda tela nova ou alterada**. Quem for mexer numa tela abre o guia vivo
(`docs/v2/visual-geral/prototipo/v1/#/guia`), copia a classe e não reinventa a peça.

> **Estado:** proposta da rodada de 08/12/2026, aguardando validação. A implementação só
> começa depois do "aprovado". Este documento é o contrato dela.

---

## 1. De onde vem

| Camada | Origem |
|---|---|
| Nomes, escala, raios, "sombra só no que flutua", semânticas | **Padrão Visual V2** do `painel-jomed-dashboard` (`src/estilos/tokens.css`, `src/compartilhado/ui/v2.css`) |
| Azul institucional | o do Cadastro: `#005a9e` — o `#1F5FBF` do dashboard **não entra** |
| Fonte | Inter, servida localmente, sem CDN |
| Ícones | Material Symbols (já no sistema) ou o sprite SVG do protótipo |

Regra que resolve a maioria das dúvidas: **estrutura do dashboard, cor do Cadastro.**

---

## 2. Tokens a acrescentar ao `base.css`

Tudo **aditivo**: nenhum token existente muda de valor.

```css
:root {
  /* Trilho de barra e cabeçalho de tabela */
  --track: #eef1f5;
  --head:  #f8fafc;

  /* Os SETE papéis de cor de situação */
  --t-espera:     #d08700;  /* ninguém agiu ainda */
  --t-espera2:    #9a5f06;  /* aguardando RDO */
  --t-andamento:  #005a9e;  /* alguém está conduzindo */
  --t-externo:    #6d4aaf;  /* a espera é de fora */
  --t-aprovado:   #1f8a4c;
  --t-meio-termo: #0e7490;  /* aprovado em parte */
  --t-reprovado:  #c8372d;

  /* 4ª série categórica e rampa de intensidade (mapa de calor) */
  --roxo: #6d4aaf;
  --heat-1: #eaf1fb; --heat-2: #c7dcf5; --heat-3: #8fb8ea;
  --heat-4: #5892dc; --heat-5: #2f6fd0; --heat-6: #174a96;
}
```

Mapa para o que já existe: `--primary` ↔ `--v2-primary`, `--background` ↔ `--v2-bg`,
`--surface` ↔ `--v2-surface`, `--border` ↔ `--v2-border`, `--text` ↔ `--v2-text`,
`--text-secondary` ↔ `--v2-muted`, `--success/--warning/--danger` ↔ `--v2-ok/warn/bad`.

---

## 3. Cor

1. **Cor só com função.** Sete papéis, e só sete. Nada decorativo: sem borda colorida de
   enfeite, sem um cartão de cada cor, sem degradê que não seja a marca.
2. **A mesma situação tem a mesma cor em toda parte** — barra, chip, ponto, borda.
3. **Cor nunca é o único sinal.** Toda cor vem com rótulo, ícone ou número. Um chip de
   situação sem o texto da situação é um bug.
4. **O número do KPI é da cor do texto.** Só muda de cor quando **pede ação**:
   laranja = pendência, vermelho = erro ou queda, verde = meta batida.
5. **Rampa de intensidade** (`--heat-*`) é só para intensidade. Nunca para categorias.
6. **Cliente tem cor própria**, da tabela que `public/js/app.js` já mantém. O nome do
   cliente está sempre escrito dentro do chip.

---

## 4. Tipografia

| Papel | Tamanho | Peso |
|---|---|---|
| Título de página | 1,3–1,45rem | 700 |
| Título de cartão | 1,08rem | 700 |
| Texto corrente | 1rem (base 14px) | 400 |
| Apoio, legenda, sub | 0,88rem | 400 |
| Número herói de KPI | 1,85rem | 700 |

- Base: `clamp(14px, …, 16px)`. **Nada abaixo de 12px** — hoje há texto de 10,5px em
  produção (`.acomp-sub`, `.sol-nome`).
- `font-variant-numeric: tabular-nums` em **todo** número que vive em coluna.
- Linha de texto abaixo de **80 caracteres**.
- Caixa alta só em sigla. Cabeçalho de tabela não é MAIÚSCULO com `letter-spacing`.
- Unidade sempre escrita: "1 h 20 min", nunca "80".
- `—` só quando realmente não há dado. **"Sem dado" nunca vira zero.**

---

## 5. Espaço, raio e sombra

- Escala de 4/8: `4 · 8 · 12 · 16 · 20 · 24 · 32`.
- Raios: campo 8px · cartão 12px · pílula 999px.
- **Cartão não tem sombra**: borda de 1px. Sombra só no que **flutua** — janela, gaveta,
  popover, toast.

---

## 6. As peças

| Classe | O que é | Regra |
|---|---|---|
| `.pcab` | cabeçalho compacto de página | substitui `.card--hero`; título + ações numa faixa fina |
| `.grade-kpis`, `.g2`, `.g3` | grades por faixa de largura | `minmax(0, 1fr)` sempre, para o cartão poder encolher |
| `.kpi` | número herói, rótulo, variação, minigráfico | **um** número principal por bloco; o (i) é obrigatório |
| `.mini` | minigráfico SVG | forma, não leitura precisa; o número exato está acima |
| `.bs` | barra segmentada de situações | soma das faixas = total; clicar filtra; Shift/Ctrl soma; legenda é a alternativa em texto |
| `.bm` | barra de tempo com meta | a meta é uma marca; passou, muda de cor **e** o rótulo diz |
| `.emp` | barras empilhadas | distribuição; mostra a cauda que a mediana esconde |
| `.lb` | lista de barras | ranking; mesmos sete papéis de cor |
| `.bi` | barra de idade de uma linha | idade contra a previsão daquele cadastro |
| `.chip--sit-*` | chip de situação | fundo claro, texto escuro, rótulo sempre escrito |
| `.sema` | semáforo de pré-análise | três sinais, sempre na mesma ordem |
| `.alerta--ok/warn/err/info` | aviso | título + o que fazer |
| `.estado--vazio/filtro/erro`, `.esqueleto` | estados | quatro distintos; três com ação |
| `.gaveta`, `.modal`, `.toast` | camadas | foco preso, Esc fecha, foco volta |
| `.grade` | tabela | cabeçalho fixo, ordenação, duas densidades, cartão no celular |
| `.form-sec`, `.form-nav`, `.form-pe`, `.arq` | formulário | seção com progresso, rótulo visível, validação ao sair do campo, barra de envio fixa |
| `.info` | o (i) do indicador | de onde vem, o que entra, o que não entra |

---

## 7. Indicadores: a regra do (i)

**Número novo sem definição escrita não entra.** Todo indicador carrega um (i) que diz:

1. de onde o número sai (quais carimbos, qual tabela);
2. o que **entra** na conta;
3. o que **fica de fora**, e por quê;
4. fuso `America/Sao_Paulo`, e se o tempo é corrido ou de expediente.

Três consequências práticas:

- **Os totais fecham.** A soma das faixas de situação é igual ao total do período. Isso é
  testável e tem teste.
- **Nada mostra "0" enquanto carrega.** Esqueleto, nunca zero falso.
- **O que não dá para medir não vira gráfico.** Exemplo: o sistema não carimba a entrada em
  "Pendente Shopee/Amazon", então **não existe** indicador de "tempo esperando cliente
  externo". A tela diz quantas estão nesse estado, e só.

---

## 8. Interação

- Clicar num gráfico **filtra**; Shift ou Ctrl **soma** (helper `selMulti` do dashboard).
- Filtros ativos aparecem como **chips removíveis**; um clique limpa tudo.
- A lista clicada **não se auto-filtra**: agrega sobre a base sem a própria dimensão.
- O que pede **ação agora** fica acima do que é estatística.

---

## 9. Acessibilidade e movimento

- Contraste AA em texto e em chip (os tons de chip são escurecidos de propósito).
- Foco visível em tudo que recebe teclado.
- Todo gráfico tem alternativa em texto: `aria-label` com as contagens, e a legenda repete
  o número.
- Alvo de toque de 44px no celular.
- Movimento só onde responde a uma ação. `prefers-reduced-motion` desliga tudo — inclusive
  o `fade-in` que hoje roda em **toda** `.page-container` sem checar nada.

---

## 10. Responsivo

Faixas medidas pela largura do **conteúdo**, não da janela (como a `PaginaV2`):

| Faixa | Largura | Grade |
|---|---|---|
| 1 | ≤ 600 | uma coluna; tabela vira cartão |
| 2 | 601–860 | uma coluna; tabela vira cartão |
| 3 | 861–1150 | KPIs em 2 |
| 4 | 1151–1400 | KPIs em 4, comparativos em 2 |
| 5 | > 1400 | tudo aberto |

**Sem rolagem horizontal da página** em 1920, 1366, 768 e 375. É critério de aceite, não
meta.

---

## 11. O que NÃO portar do dashboard

- `CartaoFit` e a regra de tela cheia sem rolagem: é modo TV, e o Cadastro não tem TV.
- O azul `#1F5FBF`.
- Modo escuro: o protótipo tem os tokens prontos, mas ligar é decisão à parte.
