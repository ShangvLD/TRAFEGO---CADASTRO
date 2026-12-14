# Módulo de acompanhamento de pesquisa (BrasilRisk) — preparação

**14/12/2026** · preparação. **Nada está plugado no sistema.** O cliente vive em
`API_Brk/`, isolado, até ser validado e só então portado para `src/`.

## O que o módulo faz

Acompanhar a **análise de perfil** (pesquisa) dos motoristas na BrasilRisk/BRK: se está
**válida**, até **quando vale**, e quando vai **vencer** — para o Tráfego agir antes de o
motorista ficar impedido, em vez de descobrir na hora do embarque.

Fonte: o método `ConsultarMotorista` da BRK, que devolve `Status`, `DataPesquisa`,
`DataValidade` e `CodigoRetorno` (5 = apto). Ver [[integracao-brasilrisk]] e
`API_Brk/LEIA-ME.md`.

## A regra que protege o acesso (o pedido: não sermos bloqueados)

A análise de perfil **vale cerca de um ano**. Então consultar a BRK a cada vez que alguém
abre uma tela seria desperdício e risco de bloqueio. O desenho inverte isso:

1. **Cache primeiro.** Consultou uma vez, guarda. Reabrir a tela lê do cache, não da BRK.
2. **Reconsulta só perto do vencimento** (padrão: faltando ≤ 15 dias) ou quando alguém
   clica em "Atualizar". Nunca sozinho a cada abertura.
3. **Limite de ritmo**: intervalo mínimo entre chamadas e teto por janela. Estourou →
   devolve o cache (mesmo vencido) e avisa, em vez de insistir na BRK.
4. **Só leitura**: o cliente consulta; não cadastra nem emite SM.

Isso já está implementado e **testado sem bater na BRK** em `API_Brk/brk-cliente.js`
(transporte injetável; as travas foram exercitadas com transporte falso).

## Parâmetros (no `.env`, com padrões seguros)

| Chave | Padrão | O que faz |
|---|---|---|
| `BR_INTERVALO_MIN_MS` | 1500 | intervalo mínimo entre chamadas |
| `BR_MAX_CHAMADAS` | 20 | teto de chamadas por janela |
| `BR_JANELA_MS` | 60000 | tamanho da janela do teto |

A margem de revalidação (15 dias) é parâmetro do cliente (`margemRevalidacaoMs`).

## O que ainda falta decidir (precisa de você)

1. **Onde guardar o resultado.** Hoje o cache do teste é um arquivo em `API_Brk/cache/`
   (ignorado pelo Git, porque tem CPF). No sistema de verdade, isso é uma **tabela** —
   e tabela é mudança de banco, que por regra eu só **entrego** (arquivo numerado em
   `sql/migrations` + espelho em `src/db.js`), nunca aplico. Precisa do seu ok para
   desenhar a tabela (CPF, validade, última consulta, código).
2. **Quem dispara a consulta.** Três opções, da mais econômica à mais cara em chamadas:
   - **sob demanda com cache** (recomendada): consulta ao abrir a ficha do motorista, se
     o cache estiver velho;
   - **em lote, agendada**: um job diário revalida só quem vence nos próximos X dias;
   - **no cadastro**: consulta uma vez quando o motorista entra no Portal.
3. **Onde aparece na tela.** Provável: uma coluna/selo de "Pesquisa" na caixa (válida ·
   vence em N dias · vencida) e um bloco no detalhe do cadastro. Isso encaixa no protótipo
   de Acompanhamento (`docs/v2/visual-geral`).
4. **CPF mascarado em tela**, sempre (regra do projeto). O cache guarda o CPF cheio só
   para ser a chave da consulta; a tela mostra mascarado.

## Como está testado

- `API_Brk/brk-cliente.js` — cliente com cache, limitador e transporte injetável.
- Bancada (transporte falso, **zero chamadas reais**): cache-primeiro, reconsulta perto do
  vencimento, teto de ritmo devolvendo cache-vencido, erro sem cache, CPF inválido — todas
  passando.
- A consulta real de produção já foi validada uma vez (via `testar.js`): motorista APTO,
  validade retornada. O cliente monta o mesmo envelope.

## O que NÃO foi feito (de propósito)

- Nada em `src/`, `server.js`, rota ou banco.
- Nenhuma consulta nova à BRK nesta rodada, além da que já estava validada.
- A tabela de cache em produção — depende da decisão 1.
