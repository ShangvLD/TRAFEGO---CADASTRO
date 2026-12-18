# Protótipo Cadastro V2: registro das versões

Cada rodada vira uma pasta nova (`v1`, `v2`, …). Nenhuma pasta anterior é apagada.

**Como abrir:** na raiz do repositório, rode `node docs/v2/prototipo/servir.js` e acesse http://localhost:5180/v3/ (as versões anteriores continuam em /v1/ e /v2/).
- O servidor é estático: lê só esta pasta, não usa o `server.js`, não lê `.env` e não conecta em banco.
- Também abre direto pelo arquivo `v3/index.html`.

---

## V3 (08/12/2026)

### O que foi pedido
1. O detalhe **não** fica ao lado da lista: abre numa **janela flutuante**.
2. Na janela: o que foi recebido, as informações, quem mandou, o pedido do condutor e **para qual gerenciadora o time precisa passar**.
3. A caixa de cada formulário montada **como se fosse o Gmail**, para ter visibilidade do que está sendo respondido e de como está chegando.
4. Seguir o padrão da página: **Forms**, com Terceiro, Agregado e Candidato separados, cada um com a sua grade e a sua janela. A Blacklist sai dali e fica em seção própria.
5. Mostrar a construção dos tipos de formulário.

### O que mudou (antes → depois)
| Onde | Antes (V2) | Depois (V3) |
|---|---|---|
| Menu | grupos "Formulários" e "Painéis de aprovação"; Análise e Blacklist juntas | grupo **Forms** (Terceiro, Agregado, Candidato e "Todos numa tela", que é a proposta D6); **Blacklist** em seção própria; "Preencher formulário" separado, para quem preenche |
| Lista de cada formulário | tabela do painel de hoje | **caixa no formato de caixa de e-mail** [7.1]: não lida em negrito e com marca azul na lateral, remetente e e-mail, assunto (motorista ou placa), prévia (tipo, placas, proprietário, documentos), selos de cliente e de GR, situação, quem assumiu e a data à direita |
| Pastas | abas por situação | **Todas, Não lidas, Ninguém assumiu, Comigo e Concluídas**, com contagem |
| Tabela de hoje | era a única forma | continua, no botão **Tabela**, com as mesmas colunas de `views/responsavel.html` |
| Detalhe | ao lado da lista quando S11 estava ligada | **sempre em janela flutuante**. A S11 ficou **descartada** e não liga nem em "Todas" (decisão D8) |
| Dentro da janela | fichas Condutor, Veículo, Proprietário e Pedido | entra **"O que foi recebido"** [7.3] (quem mandou, por onde veio, quando, o que pediu, quantos documentos, quais clientes) no lugar da ficha "Pedido", que repetia; e entra **"Gerenciadoras a passar"** [7.4], com a GR de cada cliente e a validade atual do motorista, do veículo e da carreta |
| Construção do formulário | não aparecia | bloco recolhido **"Como este formulário é montado"** [7.2]: clientes aceitos, se passa por RDO, decisão por cliente ou única, teste prático, quem pode preencher, tabela e os documentos exigidos com código, escopo, validade e obrigatoriedade |
| Contador do menu | pendentes | **não lidas**, como caixa de entrada |
| Sugestões | S1 a S41 | novas **S42** (caixa por formulário), **S43** (recebido + GRs na janela) e **S44** (construção do formulário na tela). Novas decisões **D8** e **D9** |

**Ajuste no mesmo dia:** a janela estava fina demais. Agora ela usa a largura da tela, com teto de 1180px (antes 620px), e aproveita o espaço em vez de empilhar tudo numa coluna: "O que foi recebido" e as fichas em até 4 colunas, "Gerenciadoras a passar" em 2, documentos com a lista ao lado do anexo e a decisão por cliente em 3. Abaixo de 1000px cai para 2 colunas e, no celular, para 1.

**Capturas** em `v3/capturas/`: caixa do Terceiro, janela aberta (larga), caixa do Candidato, visão Tabela, construção do formulário, pasta "Não lidas", a janela com todas as sugestões ligadas, e a janela em 1920, 900 e 375.

**Conferido em 375, 768, 1366 e 1920:** sem rolagem horizontal da página e sem erro de JavaScript.

### Suposições da V3 (a validar)
- "Lida" é por pessoa (como e-mail), e não muda nada do fluxo de aprovação.
- A caixa abre na pasta "Todas", ordenada por chegada; "Ordenar por prioridade" usa a mesma régua de urgência da Caixa de entrada.
- As seções do menu ainda vão ser separadas ("a gente vai separar essas seções no futuro"): por ora, Blacklist, Controle de pesquisa, Treinamentos e Relatórios ficam em seções próprias.

### O que ficou para depois
- Separar o resto das seções do menu, quando você definir o agrupamento.
- Ligar as sugestões de S12 em diante, uma a uma.
- Robôs, APIs das GRs e implementação: só depois do "aprovado".

---

## V2 (08/12/2026)

### O que foi pedido
1. **Controle de pesquisa:**
   - a validade é por gerenciadora (GR), não por cliente (Mercado Livre usa a Brasil Risk; OpenTech tem as suas);
   - três páginas: motorista, veículo e carreta;
   - três colunas: Frota, Agregado e Terceiro;
   - a renovação é feita dentro da GR, então a tela só lista as datas e aponta o que vai vencer (não abre Forms nem solicitação);
   - Frota e Agregado chegam por robô; Terceiro sai do que já está no Forms.
2. **Ligar só as sugestões S1 a S10**, para ver o efeito aos poucos. As demais entram depois.

### O que mudou (antes → depois)
| Onde | Antes (V1) | Depois (V2) |
|---|---|---|
| Pesquisa: abas | Todos, Motoristas, Veículos, Carretas | Motoristas, Veículos, Carretas |
| Pesquisa: validade | uma por item, com coluna "Cliente" | uma **por GR** (Brasil Risk, OpenTech); o cliente só define quais GRs são exigidas |
| Pesquisa: visão | só grade | **Quadro** em 3 colunas (Frota, Agregado, Terceiro), cada uma com a sua fonte (robô a ligar ou Forms) e os itens do mais urgente ao menos urgente, com um selo por GR [5.5]; **Grade** com filtro de vínculo e uma coluna por GR |
| Pesquisa: KPIs | por item, incluindo "Em renovação" | por item × GR, com a divisão por GR; sai "Em renovação"; "Sem pesquisa" conta só GR exigida pelo cliente |
| Pesquisa: ação | botão "Abrir renovação" | **removido**; aviso de que a renovação é na GR [5.3] |
| Pesquisa: aviso diário | uma lista única | uma lista **por GR** [5.4] |
| Pesquisa: novo | — | cartão "Cliente → gerenciadora" com prazo por GR [5.6]; filtro por GR |
| Origem do dado | por item | por item × GR, com a fonte da coluna; o conflito do robô (Tiago, OpenTech) continua sem sobrescrever |
| Pré-análise (sinal Pesquisa) | olhava qualquer pesquisa do item | olha só as GRs dos clientes da solicitação e diz qual ("OpenTech: vence em 5 dias", "Sem pesquisa na OpenTech") |
| Análise: botão "Abrir renovação" | aparecia com pesquisa ruim | vira "Ver validade por GR" (link para o controle) |
| Sugestões | todas ligadas | **seletor na faixa**: "S1 a S10 (base)" (padrão), "Todas", "Minha escolha" e "Escolher…". Na página de Sugestões, cada uma tem o botão ligar/desligar |
| Sugestões S28–S30 | renovação aberta pela tela | reescritas: validade por GR, robôs e Forms, apontar o que vence. Novas: **S39** (quadro em 3 colunas) e **S40** (mapa cliente → GR e prazo por GR) |
| Decisões | D1–D6 | D2 e D3 revistas com o que você confirmou; nova **D7** (renovação na GR) |

**Com uma sugestão desligada, a tela volta ao jeito de hoje** (ou a parte some, quando não existe hoje):
- **S11:** o detalhe abre numa janela de 620px.
- **S12:** os documentos viram uma lista para baixar.
- **S13 e S14:** sem comparação nem duplicidade; o sinal CPF/placa fica "Não verificado".
- **S15:** o motivo da reprovação fica opcional.
- **S16:** sem "Pedir correção".
- **S17:** sem linha do tempo.
- **S18:** sem o motivo do bloqueio.
- **S19:** sem modo escuro.
- **S20:** sem imprimir nem exportar.
- **S21:** sem atalhos de teclado.
- **S22:** sem seleção nem lote.
- **S23:** sem "Desfazer".
- **S24:** Treinamentos sai do menu.
- **S38:** Minhas solicitações fica uma lista simples.
- As etiquetas das sugestões desligadas também somem.

**Capturas** em `v2/capturas/`:
- pesquisa: quadro, grade e origem em 1920, e quadro em 375;
- análise: base e todas em 1920, base em 375;
- entrada base;
- sugestões;
- seletor "Escolher".

Antes (V1, para comparar): `v1/capturas/03-controle-pesquisa-*.png`.

**Conferido em 375, 768, 1366 e 1920:** sem rolagem horizontal da página e sem erro de JavaScript.

### Depois do seu retorno na mesma rodada

**1. Os formulários voltaram ao menu, e os painéis também.**
Na V1 eu tinha juntado Terceiro, Agregado e Candidato numa tela só ("Análise") e trocado os formulários por um item genérico "Nova solicitação". Isso apagou a navegação de hoje. Corrigido:

| Onde | Antes (V1) | Depois (V2) |
|---|---|---|
| Menu | "Nova solicitação" genérica; nenhum painel por módulo | grupo **Formulários** (Cadastro Terceiro, Agregado, Candidato) e grupo **Painéis de aprovação** (Painel Terceiro, Agregado, Candidato), como `src/menu.js` monta hoje a partir de `src/modulos.js` |
| Painel de cada módulo | não existia no protótipo | **o painel de hoje**: cartão de abertura, indicadores (Total, Pendentes, Aprovadas, Reprovadas, Parciais) e a tabela com Data, Solicitante, Tipo, Assunto, Anexo, **Atendimento** (quem assumiu / ninguém assumiu), Status e Ações |
| Abrir uma solicitação | só na tela nova | **clicar na linha abre a janela flutuante**, como hoje; a mesma janela serve às duas telas |
| Quem vê o quê | regra simplificada | espelho de `src/papeis.js`: quem só aprova não preenche formulário (por isso o Responsável não vê o grupo Formulários), e cada papel vê só os painéis dos seus módulos |
| Análise (tela nova) | padrão | continua, agora marcada como **proposta (D6)**, ao lado dos painéis de hoje |

Corrigido também um defeito do próprio protótipo: a janela ficava aberta ao trocar de tela pelo menu.

**2. A validade da pesquisa vem da API de cada gerenciadora.**
Integração futura; enquanto não existir, o campo fica **em branco**, nunca calculado por prazo.

| Onde | Antes | Depois |
|---|---|---|
| Regra da validade | prazo fixo de 12 meses contado do RDO | **a data é a que a GR informar pela API**. Sem API, em branco |
| Estado sem data | "Sem pesquisa" | **"Sem dado"**, com o motivo: a API da GR ainda não está ligada |
| Cada GR | prazo em meses | interruptor **API ligada / a ligar**; quando ligar, a data entra pela mesma porta das outras origens, com histórico e sem sobrescrever às cegas |
| Sugestões | — | nova **S41** (API de validade por GR), etiqueta [5.7] |

### Suposições da V2 (a validar)
- Shopee e Amazon usam a OpenTech (só Mercado Livre → Brasil Risk foi confirmado).
- "Vence em breve" = 30 dias, com avisos em 30, 15 e 7 dias.
- Item sem data numa GR exigida aparece como "Sem dado", em cinza (não como erro).
- O painel de cada módulo foi reproduzido a partir de `views/responsavel.html` e `views/modulo-painel.html`, só com a casca nova.

### O que ficou para depois
- Ligar as demais sugestões (S11 em diante), uma a uma, na próxima rodada.
- Os robôs de Frota e Agregado: fora do escopo; o modelo já recebe "origem = robô".
- Implementação: só depois do "aprovado".

---

## V1 (08/12/2026)

### O que foi pedido
1. Prototipar antes de implementar.
2. Casca com menu lateral no lugar da navegação do topo.
3. Chegada da solicitação (caixa de entrada) com pré-análise.
4. Análise maior e mais visual (lista e detalhe, KPIs, filtros em gaveta, checklist de documentos, linha do tempo, ações de decisão).
5. Treinamentos e certificados.
6. Controle de pesquisa (validade), preparado para robôs e APIs.
7. Página de sugestões com aceitar, ajustar e descartar.
8. Etiquetas numeradas em cada elemento novo.
9. Dados 100% fictícios, sem CDN.

### O que foi entregue
- **Leitura:** `docs/v2/00-leitura.md`, com o fluxo do Forms ao analista, as telas atuais com as medidas reais do CSS, o menu e os papéis, os dados disponíveis, o mapa do Padrão Visual V2 e os riscos. Também traz 5 bugs de produção encontrados (B1 a B5), que não foram corrigidos.
- **Casca** ([1.1] a [1.4]):
  - menu lateral agrupado, recolhível e em gaveta no celular, com contadores;
  - busca global;
  - seletor de papel (admin, responsável, solicitante), que muda o menu;
  - modo escuro e atalhos de teclado.
- **Caixa de entrada** ([2.1] a [2.7]):
  - fila "pegar primeiro" com o motivo da ordem;
  - semáforo de pré-análise (Blacklist, Documentos, CPF/placa, Pesquisa);
  - tempo de espera e prazo;
  - botão "Pegar a próxima";
  - simulação da chegada de uma resposta do Forms, com aviso em vez de recarregar a lista.
- **Análise** ([3.1] a [3.17]):
  - KPIs clicáveis e abas por módulo;
  - grade larga de 14px, com cabeçalho fixo, ordenação e densidade; vira cartões no celular;
  - gaveta de filtros no padrão V2 e filtros salvos;
  - ações em lote e exportação em CSV;
  - estados carregando, vazio e erro (seletor "Estado");
  - **detalhe ao lado**: etapas, alertas, pré-análise, fichas do condutor, veículo, proprietário e pedido, checklist de documentos com o anexo ao lado e a comparação formulário x documento, RDO (com desfazer no "aprovado" e motivo mais anexo no "reprovado"), decisão por cliente com motivo obrigatório, linha do tempo, pedir correção, abrir renovação e imprimir.
- **Controle de pesquisa** ([5.1] a [5.4]):
  - KPIs de validade e abas por motorista, veículo e carreta;
  - abrir renovação pelo fluxo existente;
  - painel **Origem do dado**, com o caso de conflito de robô que não sobrescreve;
  - modelo proposto e prévia do aviso diário.
- **Treinamentos e certificados** ([4.1] a [4.4]):
  - KPIs de vencimento em 30, 15 e 7 dias;
  - visões por registro, por pessoa (matriz), por treinamento e catálogo;
  - lançamento manual com validade calculada;
  - importação de CSV com prévia linha a linha;
  - exportação.
- **Minhas solicitações** ([6.1]): a visão de quem enviou, com o que falta e a resposta a um pedido de correção.
- **Sugestões de melhoria:** 38 sugestões (S1 a S38; 15 pedidas, 23 achadas no código), cada uma com o que é, onde, ganho, esforço, risco e dependência de produção. Os votos e comentários ficam no `localStorage` e podem ser exportados em JSON. A página também lista as decisões D1 a D6.
- **Capturas** em `v1/capturas/`: 5 telas em 1920px e 5 em 375px.
- **Conferido em 375, 768, 1366 e 1920:** sem rolagem horizontal da página e sem erro de JavaScript.

### Suposições da V1 (a validar)
D1 a D6, listadas na página de Sugestões e na entrega da rodada.

### O que ficou para depois
- Implementação (só depois do "aprovado").
- Robô e API da pesquisa (fora do escopo; só o modelo foi desenhado).
- Leitura automática de documentos para a comparação formulário x documento (a fase 1 é a conferência manual).
- Telas existentes (Blacklist, Relatórios, Usuários, Configurar formulário, Nova solicitação): ficam como estão e só ganham a casca nova na fase 1.

### Ajustes de 08/12/2026 (mesma rodada V3)

- **Alinhamento da caixa de entrada.** As colunas do cartão eram elásticas, então cada
  linha media o seu próprio conteúdo e placa, semáforo, prazo e botões caíam em posições
  diferentes. Agora são larguras fixas: tudo alinhado. Entre 860 e 1200 px o cartão passa
  a duas linhas em vez de espremer seis colunas. E o rótulo de prioridade ("Alta",
  "Normal") voltou a aparecer — uma regra da V3 tinha transformado `.prio` numa bolinha de
  8 px, e o texto vazava para fora do cartão.
- **Cor por cliente** (pedido seu). Shopee laranja, Amazon azul, Mercado Livre amarelo. Não
  criamos paleta: é a tabela que o sistema já tem em `public/js/app.js` — Mercado Livre
  `#c98a00`, Shopee `#ee4d2d`, Amazon `#146eb4`, e cor estável por hash para cliente novo.
  O protótipo é que usava chip cinza. O nome do cliente continua escrito dentro do chip:
  a cor nunca é o único sinal.
- **Uma busca só.** A busca do topo saiu; fica a da própria lista. A Caixa de entrada
  ganhou a dela (não tinha), com o mesmo alcance de antes — número, motorista, placa,
  proprietário e dígitos do CPF. O atalho `/` passa a focar a busca da tela.
- **Gerenciadora certa por cliente.** Estava errado: Amazon aparecia como OpenTech. O
  casamento correto é Mercado Livre e Amazon → **Brasil Risk**; Shopee → **OpenTech**.
- **Clientes e gerenciadoras** virou tela (Administração): o casamento é configurável, não
  escrito no código. Trocar ali muda a janela de atendimento e o Controle de pesquisa.
  Na implementação, é uma aba de "Configurar formulário", onde os clientes já são
  cadastrados (`cfg_operacoes`). O protótipo também passou a limpar registro órfão: GR que
  não atende mais nenhum cliente da solicitação some, em vez de continuar aparecendo.
