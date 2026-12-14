# As 20 dicas da seção 5 — adotar, adaptar ou descartar

Avaliação uma a uma, com motivo. No fim, as que eu achei lendo o código (D21 a D28).

Legenda: **ADOTAR** = entra como está · **ADAPTAR** = entra com mudança, e digo qual ·
**DESCARTAR** = não entra, e digo por quê.

---

## Gerais

**1. Hierarquia: um número principal por bloco; variedade de formas.** → **ADOTAR**
É o problema central do Relatórios: 11 cartões do mesmo tamanho, mesma forma e mesmo peso
não têm hierarquia nenhuma — o olho não sabe onde começar. Quatro indicadores-chave e uma
barra de situações resolvem 12 dos 13 elementos de hoje.

**2. Encolher banners e cabeçalhos.** → **ADOTAR**
`.card--hero` está em **10 das 11 telas** e come ~120px no alto de cada uma. Vira faixa
fina de título + ações; o texto explicativo vira (i).

**3. Cor com função, a mesma cor para a mesma situação, nunca cor sozinha.** → **ADOTAR**
Parcialmente já é verdade (`badge is-*`), mas há divergência: em `relatorios.html` o
"Aprovado em parte" usa a classe `acomp-card--externo` enquanto o chip usa `is-parcial`.
A tabela de cor por situação passa a ser única, e o rótulo vai sempre junto.

**4. Números tabulares, unidades claras, "—" só quando sem dado.** → **ADOTAR**
`font-variant-numeric: tabular-nums` não está em lugar nenhum do Cadastro hoje. A unidade
já é boa (`emTexto` → "1 h 20 min"). O "—" já é respeitado (`acomp-nada`).

**5. Contexto em todo indicador: variação, meta, "dados de <data e hora>".** → **ADAPTAR**
Variação e meta: sim. **"Dados de" eu mudo para a hora do carregamento**, não do banco: o
Cadastro não tem job de agregação, a lista é lida na hora. Dizer "dados de 14:32" quando a
página abriu 14:32 é verdade; sugerir um pipeline que não existe, não.

**6. Clicar num gráfico filtra; Shift/Ctrl soma; chips removíveis.** → **ADOTAR**
É a regra do dashboard (`selMulti.js`) e vale aqui. A barra de situações clicável substitui
8 cartões **e** o seletor de status.

**7. Destacar o que pede AÇÃO acima do que é estatística.** → **ADOTAR**
Vira ordem da página: o que está esperando vem antes das médias. "Esperando assumir agora"
é um dos quatro indicadores-chave, com a mais antiga ao lado.

**8. Densidade e legibilidade; nada de rótulo minúsculo em caixa alta.** → **ADOTAR**
Há texto de **10,5px** em produção (`.acomp-sub`, `.sol-nome`) e cabeçalho de tabela em
`0.78rem` MAIÚSCULO com `letter-spacing`. Piso de 12px, e caixa alta só onde é sigla.

**9. Estados: esqueleto, vazio com ação, erro com recuperação.** → **ADOTAR**
Hoje "carregando" e "vazio" usam o **mesmo** `empty-state`, e o erro de rede imprime só
"Erro ao carregar" sem botão nenhum. Três estados distintos, com ação no vazio e no erro.

**10. Responsivo 1920→375 sem rolagem horizontal.** → **ADOTAR**
Regra de aceite, conferida a cada entrega.

**11. Acessibilidade: contraste, foco, teclado, alternativa em texto.** → **ADOTAR**
A barra de situações precisa de tabela equivalente em texto (`aria-label` com as
contagens), senão vira só pixel colorido para quem usa leitor de tela.

**12. Movimento mínimo, `prefers-reduced-motion`.** → **ADOTAR**
`base.css` tem `animation: fade-in 0.4s` em **toda** `.page-container`, sem respeitar
`prefers-reduced-motion`. Correção pequena e devida.

**13. Barra lateral com contadores, item ativo e nome do usuário no rodapé.** → **JÁ FEITO**
`lateral.js` + `novos.js` entregaram contador, item ativo e conta no rodapé na rodada
anterior. Fica como está; nada a refazer.

**14. Um único conjunto de componentes reutilizáveis.** → **ADOTAR**
É o objetivo da frente. Começa por matar a duplicação da casca (ver D21).

## Por tipo de tela

**15. Formulários: seção com progresso, validação ao sair do campo, máscara, upload com
arrastar, botão fixo, resumo e confirmação.** → **ADAPTAR**
Tudo isso entra, **menos a confirmação de CPF digitado duas vezes**: o CPF já é validado
por dígito verificador em `src/validacao.js` e conferido contra a blacklist no envio. Pedir
duas vezes dobra o trabalho sem acrescentar checagem. O resto: sim.

**16. Painéis: lista + detalhe, semáforo de pré-análise, ação sempre visível, barra de
espera, alternância caixa/tabela.** → **ADAPTAR**
"Alternância caixa e tabela **preservada**" conflita com o que você já decidiu: o modo
Tabela **foi removido** na rodada passada, a seu pedido, e o detalhe ficou em **janela**, e
não ao lado (decisão D8 do protótipo anterior). Mantenho as suas decisões. Entram o
semáforo de pré-análise e a barra de espera, que ainda não existem.

**17. Janela de atendimento em blocos, checklist de documentos, pendência em destaque,
linha do tempo, todos os campos incluindo TAG e PF/PJ.** → **ADOTAR**
Já é item 3 do briefing anterior e continua valendo. Nenhum campo sai.

**18. Usuários e Configurar formulário: edição em gaveta, chips, confirmação nomeada,
pré-visualização ao lado do editor.** → **ADOTAR**
A **confirmação nomeada** (digitar o nome para excluir) é a mais importante: hoje excluir
usuário é um `confirm()` do navegador, que se aceita no Enter por reflexo.

**19. Blacklist: busca rápida, motivo em chip, aviso forte quando há correspondência.** →
**ADOTAR**, sem tocar na regra. O aviso de correspondência é o ponto: um bloqueio precisa
ser impossível de não ver.

**20. Login simples, marca, erro claro.** → **ADAPTAR**
O login já está bom. Mexo só no que é mensurável: contraste do texto de apoio e foco
visível. Redesenhar a tela inteira seria gastar risco à toa na única porta do sistema.

---

## O que eu achei lendo o código

**D21. A casca está duplicada 10 vezes e morta em desktop.** → **ADOTAR**
`<header class="app-header">` com o menu da conta aparece **idêntico** em 10 views, ~34
linhas cada — e `lateral.css` o esconde acima de 1025px. São ~340 linhas de HTML que só
servem ao celular, mantidas à mão em dez arquivos. Qualquer mudança no menu da conta é dez
edições. Vira um bloco montado por `lateral.js`, como o resto da casca.

**D22. "Média p/ assumir" mostra "—" por um motivo específico.** → **ADOTAR o conserto no
indicador**
`assumido_em` sai do atendimento **ativo** (`saiu_em IS NULL`). Quem já foi atendido e
largado volta a contar como "nunca assumido". O dado existe em `atendimentos.entrou_em`;
falta expor na lista. É backend: fica registrado, com o (i) dizendo o que o número mede
hoje, e entra na onda 2 — não é mudança de regra, é o número passar a dizer a verdade.

**D23. Dois filtros para a mesma coisa, com resultados diferentes.** → **ADOTAR**
`relatorios.html` filtra por `situacaoDe(s).situacao` (as nove do fluxo).
`modulo-painel.html` filtra pelo `status` legado (três valores). A mesma solicitação é
"Aguardando RDO" numa tela e "pendente" na outra. Uma régua só.

**D24. Não existe `tabular-nums` em lugar nenhum.** → **ADOTAR**
Colunas de tempo e de contagem desalinham dígito a dígito. É uma linha de CSS.

**D25. `fade-in` em toda página, sem `prefers-reduced-motion`.** → **ADOTAR**
`base.css:113`. Entra a media query.

**D26. O cabeçalho de tabela não é fixo.** → **ADOTAR**
Com 100+ linhas, rolar perde os títulos. `position: sticky` no `th`.

**D27. A exportação leva mais colunas do que a tela mostra — e está certo.** → **ADOTAR**
18 colunas no Excel, 9 na tela, tempos em minutos para dar média na planilha. É uma boa
decisão já tomada; registro para **não** ser "simplificada" por engano na fusão.

**D28. Os três formulários têm CSS próprio quase igual.** → **ADAPTAR**
`cadastro.css` tem 589 linhas usadas por `cadastro.html` e `modulo-formulario.html`. Não
vale reescrever agora: entra na onda 3, quando os formulários forem mexidos, e não antes.

---

## Resumo

| Decisão | Quantas | Quais |
|---|---|---|
| ADOTAR | 21 | 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 14, 17, 18, 19, D21, D22, D23, D24, D25, D26, D27 |
| ADAPTAR | 5 | 5, 15, 16, 20, D28 |
| JÁ FEITO | 1 | 13 |
| DESCARTAR | 0 | — |

Nenhuma dica foi descartada inteira. As cinco adaptações são todas pelo mesmo motivo:
evitar refazer o que já foi decidido ou pedir ao usuário um trabalho que o sistema já faz.
