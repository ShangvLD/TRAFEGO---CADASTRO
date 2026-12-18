# Protótipo do refino visual — V2

A V1 continua em `../v1` (janela de atendimento). Esta pasta é a rodada seguinte.

---

## V2 — 08/12/2026 · Caixa de entrada geral, caixas dos formulários e linguagem de estados

### O que você pediu
- **Caixa geral**: hierarquia entre nome, identificação, veículo, cliente e origem; indicadores
  de pré-análise organizados; crítico, alerta e normal diferentes entre si; espera e prioridade
  mais legíveis; assumir e pegar a próxima em destaque; menos coisa competindo na mesma linha.
- **Caixas dos três formulários**: identidade consistente, cabeçalhos e contadores padronizados,
  não lidas e pendentes destacadas, gerenciadoras organizadas, responsável e situação fáceis de
  achar, e a alternância caixa/tabela preservada.
- **Indicadores e estados** (item 4): linguagem única, documentada e implementada como classes.

### O que mudou (antes → depois)

| # | Antes | Depois |
|---|---|---|
| 5.1 | Cinco indicadores que contam linhas (Total, Pendentes, Aprovadas, Reprovadas, Parciais) | Quatro que pedem ação: **Ninguém assumiu**, **Fora do prazo**, **Paradas** (restrição ou documento vencido) e **Concluídas**. Contar o que já está resolvido não ajuda a escolher o que fazer agora |
| 5.2 | Uma lista só | **Pastas**: Todas, Não lidas, Ninguém assumiu, Comigo, Concluídas — com contador em cada |
| 5.3 | Sem busca na tela | **Buscar nesta lista**: número, motorista, placa, proprietário, e-mail |
| 5.4 | Só tabela | **Caixa / Tabela**, alternável. A tabela mantém as colunas de hoje |
| 5.5 | Exportar, Ordenar e Atualizar com o mesmo peso | **Pegar a próxima** é a ação principal; o resto fica secundário |
| — | Coluna "Solicitante" com e-mail, nome, condutor, placa e proprietário empilhados | **Quem está sendo analisado** em primeiro lugar; nº, módulo, tipo e origem na segunda linha; quem mandou na terceira, em cinza |
| — | Placas dentro do bloco de texto | **Coluna própria**, placa em destaque e proprietário embaixo |
| — | Clientes em chips (já era bom) | Chips coloridos **+ a gerenciadora de cada cliente** ao lado |
| — | Pré-análise não existia na lista | **Quatro marcadores** sempre na mesma ordem: blacklist, documentos, CPF/placa, pesquisa |
| — | Prioridade era bolinha sem rótulo | Bolinha **e** rótulo escrito (Alta, Média, Normal) |
| — | Espera não aparecia | Tempo em destaque, vermelho só quando passou do prazo, com "fora do prazo" escrito |
| — | Status em badge de três cores | **Nove estados** com ícone e rótulo (ver abaixo) |
| — | Assumir atrás de um modal | **Assumir** direto na linha, só onde faz sentido |
| 6.x | Agregado e Candidato com cabeçalho e contadores próprios, escritos noutro arquivo | As três caixas usam **a mesma** estrutura: mesmas pastas, mesma barra, mesma linha |
| — | Não lida não existia | Marca na lateral + ponto + nome em negrito |

### Linguagem de estados (item 4 do pedido)
Nove estados, com cor, ícone, rótulo e onde aparecem — tabela em
`../../padroes-estados.md`, classes em `estados.css`, conferência visual em `estados.html`.

Aprovado · Aprovado em parte · Reprovado · Em análise · Pendente · Aguardando documentação ·
Documento vencido · Pesquisa não realizada · Pesquisa com restrição.

Três são vermelhos — Reprovado, Documento vencido e Pesquisa com restrição — porque os três
param o cadastro. O que os distingue é o ícone e o rótulo: inventar três vermelhos diferentes
só faria o vermelho perder o significado.

### Decisões embutidas, para você discordar se quiser
1. **Os indicadores mudaram de propósito.** Saíram "Aprovadas" e "Reprovadas" do topo (continuam
   na pasta Concluídas e nos relatórios) para entrar "Paradas". Quem olha a caixa está decidindo
   o que fazer agora, não medindo o mês.
2. **Um marcador colorido por linha.** A situação é colorida; cliente, gerenciadora, origem e
   prioridade são neutros. Linha com cinco cores não tem hierarquia.
3. **A tabela continua existindo.** Quem prefere o formato de hoje troca num botão, e as colunas
   são as mesmas.
4. **Caixa geral e caixas por formulário são a mesma tela**, mudando só o filtro. Hoje são dois
   arquivos que divergiram; manter um só é o que impede divergirem de novo.

### O que ficou para depois
- Densidade compacta (mais linhas na tela) — proponho na V3 se você quiser.
- Filtros salvos e ordenação por coluna.
- Implementação: só depois do "aprovado".

### Como abrir
- `listas.html` — Caixa geral, Terceiro, Agregado, Candidato; Antes / Depois / Os dois; Etiquetas.
- `estados.html` — os nove estados, nos três tamanhos, e o que não é estado.
