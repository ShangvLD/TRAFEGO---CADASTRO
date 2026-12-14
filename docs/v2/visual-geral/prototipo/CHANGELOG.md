# Protótipo da evolução visual — registro das versões

Cada rodada vira uma pasta nova (`v1`, `v2`, …). **Nenhuma pasta anterior é apagada.**

**Como abrir**, na raiz do repositório:

```
node docs/v2/visual-geral/prototipo/servir.js
```

e acesse **http://localhost:5181/v1/**

- O servidor é estático: lê só esta pasta, não usa o `server.js` do sistema, não lê `.env`
  e não conecta em banco nenhum.
- Também abre direto pelo arquivo `v1/index.html` (o roteador é por `#hash`, funciona em
  `file://`).
- Outra porta: `node docs/v2/visual-geral/prototipo/servir.js 5199`

---

## V1 — 08/12/2026

### O que foi pedido
1. Evolução visual de **todas** as telas, usando o `painel-jomed-dashboard` como farol.
2. **Minhas solicitações + Relatórios numa página só.**
3. Melhorar os cards e **diminuir a quantidade** (hoje são 11 iguais).
4. Fazer coisas além de card — **barras para medir tempo**, construção diferenciada.
5. Dicas de melhoria visual para o Cadastro inteiro.

### O que esta versão entrega

| Tela | Etiquetas | O que é |
|---|---|---|
| **Guia de estilo vivo** | [2.1]–[2.14] | cada peça do sistema de design, em cada estado |
| **Antes e depois** | — | a tela de hoje reproduzida com os mesmos dados fictícios, ao lado da proposta |
| **Acompanhamento** | [4.1]–[4.7] | a página única: a entrega principal |
| **Cadastro Terceiro** | [5.1]–[5.6] | amostra em um formulário |
| **Painel Terceiro** | [6.1]–[6.3] | amostra em um painel de análise |
| **Usuários** | [7.1] | amostra em uma tabela de administração |

### A página única, de cima para baixo

| # | Bloco | Substitui |
|---|---|---|
| [4.1] | cabeçalho compacto: período, Exportar, Atualizar, Filtros em gaveta, chips do que está ligado | o banner azul de ~120px e os 10 campos de filtro sempre abertos |
| [4.2] | 4 indicadores-chave, com variação contra o período anterior e minigráfico | 3 dos 11 cartões |
| [4.3] | **uma** barra de situações, proporcional e clicável (Shift/Ctrl soma) | **8** dos 11 cartões, e o seletor de status |
| [4.4] | tempo por etapa, com a meta da previsão interna marcada, e a distribuição | os 2 cartões de tempo |
| [4.5] | mais antigas paradas, com barra de idade contra o prazo | não existia |
| [4.6] | comparativos por cliente, responsável e formulário | não existia |
| [4.7] | a tabela, com cabeçalho fixo, ordenação, densidade e paginação | a tabela "Dados" |

**Escopo Minhas/Todas:** o seletor só aparece para quem já tem as duas coisas hoje
(preenche formulário **e** acompanha painel) — na prática, o admin. Os demais veem o único
escopo que o servidor já lhes dá. **Nenhuma regra de permissão foi alterada.**

### Os dados
100% fictícios, num arquivo só (`v1/js/dados.js`), sorteados com **semente fixa** — a mesma
lista em todo carregamento, para a captura e a conferência baterem sempre. CPF **sempre
mascarado**; nomes e empresas marcados "(exemplo)".

Casos de borda cobertos de propósito:

| Caso | Onde ver |
|---|---|
| período sem nenhuma solicitação | atalho **Hoje** |
| uma solicitação só | Filtros → Candidato + Reprovado |
| tempo estourado | a lista "Mais antigas paradas" |
| pendente externo | faixa roxa da barra de situações |
| aprovado em parte | faixa azul-petróleo |
| sem dado (nunca zero) | KPI "Tempo até a decisão" num período sem concluídas |

### Suposições desta versão (a validar)

| # | Suposição |
|---|---|
| A1 | O nome da página única é **Acompanhamento**. |
| A2 | Metas das etapas: 30 min para assumir, 30 min para o RDO, 30 min para as gerenciadoras. A base de 60 min do `src/fluxo.js` é RDO + gerenciadoras; a de "assumir" é proposta minha. |
| A3 | "Tempo até a decisão" usa **mediana**, não média: um cadastro parado três dias não deve mover o número do dia a dia. A média continua na planilha. |
| A4 | Variação compara com o período **imediatamente anterior, de mesmo tamanho**. |
| A5 | Shopee e Amazon viram uma faixa só na barra; separadas, são duas fatias pequenas demais. O detalhe fica ao passar o mouse. |
| A6 | A exportação continua levando mais colunas do que a tela — agora com os tempos **por etapa**, em minutos. |

### O que NÃO foi inventado
- **Tempo esperando cliente externo.** O sistema não carimba quando o cadastro entrou em
  "Pendente Shopee/Amazon". A tela mostra *quantas* estão nesse estado e há quanto tempo
  estão **abertas** — e diz isso no (i).
- **Tempo até assumir, depois que o responsável sai.** Hoje `assumido_em` vem do
  atendimento **ativo**. O (i) da barra explica a limitação; o conserto é backend, na onda 2.
- **Retrabalho e reabertura.** `decisoes`, `revisado_*` e `rdo_*` são sobrescritos.

### Conferido
1920, 1366, 768 e 375 px: **sem rolagem horizontal da página** e **sem erro de JavaScript**
em nenhuma das seis telas. Foco visível, `prefers-reduced-motion` respeitado, alvo de toque
de 44px no celular, alternativa em texto nos gráficos.

**Capturas** em `v1/capturas/` (13 arquivos, de 375 a 1920 px).

### O que ficou para depois
- Implementação: só depois do seu "aprovado".
- As telas de Configurar formulário, Blacklist e login: ganham a casca e os componentes na
  onda 5; não foram prototipadas nesta rodada.
- A janela de atendimento completa (checklist de documentos com o anexo ao lado,
  comparação formulário × documento): já desenhada na frente anterior,
  `docs/v2/prototipo/v3`. Não foi refeita aqui.

### Reaproveitado, não reescrito
`css/tokens.css`, `css/app.css`, `js/icones.js` e as fontes vêm de
`docs/v2/prototipo/v3` — o Padrão V2 do dashboard já traduzido para CSS puro na frente
anterior. O que esta versão acrescenta é `css/sistema.css` (as peças que desenham dado) e
`js/pecas.js`.
