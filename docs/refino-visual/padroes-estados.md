# Linguagem de estados do Portal

Um estado, um nome, uma cor, um ícone — em toda tela. Hoje o mesmo estado aparece como
badge numa tela, texto noutra e bolinha sem rótulo numa terceira; esta tabela é o acordo
que acaba com isso.

Implementada como classes reutilizáveis em `prototipo/v2/estados.css` (prefixo `est-`).
Na implementação ela entra em `public/css/base.css`, ao lado de `.badge`, e as telas
passam a chamar uma função só.

## As regras, antes da tabela

1. **Cor nunca é o único sinal.** Todo estado carrega rótulo escrito e ícone. Quem não
   distingue vermelho de verde lê a mesma informação.
2. **Um marcador colorido por linha.** A situação do cadastro é colorida; o resto da linha
   é neutro, a menos que peça ação. Linha com cinco cores não tem hierarquia nenhuma.
3. **Cor com função.** Verde = resolvido a favor. Vermelho = resolvido contra, ou impede.
   Âmbar = esperando alguém. Azul = em andamento conosco. Cinza = não se sabe ainda.
4. **"Não sei" não é "está tudo bem".** Pesquisa não realizada é cinza, nunca verde nem
   vermelho — e nunca célula vazia, que parece dado faltando.
5. Os tokens são os de `public/css/base.css`. Nenhuma cor nova foi inventada.

## Correção, 08/12/2026 — a tabela implementada é esta

Na implementação (`public/css/caixa.css` e `public/js/caixa.js`) os estados passaram a ser
os **nove do fluxo real**, lidos de `src/fluxo.js`. A tabela do protótipo, logo abaixo, foi
desenhada antes de o fluxo ser lido e descreve estados que o sistema não tem
("Aguardando documentação", "Documento vencido", "Pesquisa com restrição"). As **regras**
continuam valendo inteiras; o que mudou foi a lista.

| Estado (código) | Classe | Cor | Ícone | O que significa |
|---|---|---|---|---|
| `em_analise` | `est--livre` | cinza | `inbox` | Na fila. Ninguém assumiu — não é bom nem ruim |
| `aguardando_rdo` | `est--rdo` | âmbar | `travel_explore` | Assumido, esperando a pesquisa interna |
| `em_andamento` | `est--andamento` | azul | `headset_mic` | Alguém está conduzindo |
| `pendente_shopee` · `pendente_amazon` | `est--externo` | teal | `schedule_send` | Esperando gente de fora. Não é atraso nosso |
| `reprovado_rdo` | `est--parado` | vermelho | `block` | Morreu no RDO. Não vai às gerenciadoras |
| `aprovado` | `est--aprovado` | verde | `check_circle` | Aprovado em todos os clientes |
| `aprovado_em_parte` | `est--parcial` | roxo | `rule` | Aprovado em alguns, reprovado em outros |
| `reprovado` | `est--reprovado` | vermelho | `cancel` | Reprovado em todos |

O **rótulo e a ajuda vêm do servidor**; o módulo da tela guarda só a cor e o ícone. Assim
não nasce uma segunda tabela de nomes envelhecendo sozinha. Estado novo que a tela ainda
não conheça cai pela cor declarada em `src/fluxo.js`, em vez de sumir da linha.

Os dois vermelhos — `reprovado_rdo` e `reprovado` — param o cadastro. O que os distingue é
o ícone e o rótulo, não o tom.

---

## A tabela do protótipo (histórico)

| Estado | Cor (token) | Ícone | Rótulo | Onde aparece |
|---|---|---|---|---|
| **Aprovado** | `--success` sobre `--success-soft` | `check_circle` | Aprovado | linha da lista, janela, decisão por cliente, relatórios |
| **Aprovado em parte** | roxo `#6d28d9` sobre `#ede9fe` (`.badge.is-parcial` de hoje) | `rule` | Aprovado em parte | linha, janela, relatórios |
| **Reprovado** | `--danger` sobre `--danger-soft` | `cancel` | Reprovado | linha, janela, decisão por cliente, relatórios |
| **Em análise** | `--primary` sobre `--primary-soft` | `hourglass_empty` | Em análise | linha, janela, KPI |
| **Pendente** | `--warning` sobre `--warning-soft` | `schedule` | Pendente | linha, janela, decisão por cliente |
| **Aguardando documentação** | `--warning` sobre `--warning-soft` | `attach_file` | Aguardando documentação | linha, janela, bloco de documentos |
| **Documento vencido** | `--danger` sobre `--danger-soft` | `event_busy` | Documento vencido | bloco de documentos, pré-análise, janela |
| **Pesquisa não realizada** | `--text-secondary` sobre `--surface-muted` | `help` | Pesquisa não realizada | bloco de gerenciadoras, Controle de pesquisa |
| **Pesquisa com restrição** | `--danger` sobre `--danger-soft` | `block` | Pesquisa com restrição | bloco de gerenciadoras, janela, pré-análise |

Três estados são vermelhos — Reprovado, Documento vencido e Pesquisa com restrição —
porque os três **param o cadastro**. O que os distingue é o ícone e o rótulo, não o tom:
inventar três vermelhos diferentes só faria o vermelho perder o significado.

## Variações de tamanho, não de significado

| Classe | Uso |
|---|---|
| `est` | padrão: linha de lista, janela |
| `est est--p` | miúdo: dentro de célula apertada, chip de documento |
| `est est--forte` | realce: a situação principal no cabeçalho da janela |

## O que NÃO é estado

Para não virar sacola de tudo:

- **Cliente** (Mercado Livre, Shopee, Amazon) → `cliente-chip`, cor da marca, tabela em
  `public/js/app.js`. É identidade, não situação.
- **Gerenciadora** (Brasil Risk, OpenTech) → chip neutro com ícone de escudo. Quem tem
  estado é a *pesquisa* dela, não ela.
- **Prioridade** (Alta, Média, Normal) → `prio`, com bolinha **e** rótulo escrito.
- **Tempo de espera** → número com unidade; vermelho só quando passou do prazo, e aí
  acompanhado de "fora do prazo há…".
- **Origem** (Forms, Portal) → chip de contorno, sem cor.

## Como conferir

`prototipo/v2/estados.html` mostra os nove estados lado a lado, nos três tamanhos, e em
contexto dentro de uma linha de lista — para dar para ver se algum sumiu ou se dois ficaram
parecidos demais.
