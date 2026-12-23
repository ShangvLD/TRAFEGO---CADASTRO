# Etapa 4 — P2.C (fatia 1): Formulário Terceiro + canônico

**Data:** 22/12/2026 · **Worktree:** `TRAFEGO---CADASTRO-fechamento`, branch `feature/cadastro-fechamento`
**Status:** metade "+ canônico" construída e testada em banco descartável. **Nada aplicado em produção.** Nada commitado.

A fatia escolhida por Victor para abrir o P2.C foi **Formulário Terceiro + canônico**. Ela tem duas metades: ligar a **gravação** ao `canonico.js` (verificável sem navegador) e trazer o **visual** do protótipo para a tela (iterativo, validado por captura). Este documento cobre a **primeira metade**.

---

## O que ficou pronto (metade "+ canônico")

A gravação do formulário nativo do Terceiro passa por `src/cadastros.js` (`validarECriar` → `criar`), que insere a linha legada em `solicitacoes`. Agora essa linha nasce **carimbada com a versão do formulário**:

- **`src/cadastros.js`**: `criar()` grava `schema_version = canonico.VERSAO` na linha de `solicitacoes`.
  - **Tolerante à proposta 010 não aplicada.** A coluna `schema_version` só existe depois de `010_schema_version.sql`, que **não está em produção**. Enquanto não existe, o INSERT é idêntico ao de antes; quando existe, a linha é carimbada. A checagem da coluna roda uma vez e fica em cache (`solicitacoesTemSchemaVersion`).
  - **Por que o carimbo explícito importa:** sem ele, novos cadastros ficariam presos ao `DEFAULT 1` do banco, que não acompanha a subida de `canonico.VERSAO`. O número é o que permite, no futuro, saber se um campo vazio é "não preencheu" ou "não existia ainda" — e é o que `canonico.deLinha` lê de volta.

Nada mais do caminho de gravação mudou: condutor/proprietário/veículo, detalhes legados, renovação, blacklist e proveniência (P5) seguem exatamente como estavam.

---

## Como foi testado

Postgres 17 efêmero (embedded-postgres, nunca produção; recusa `DATABASE_URL` não-local). Dados 100% fictícios (CPF de exemplo com DV válido).

| Bateria | Resultado |
| --- | --- |
| `scripts/propostas/testar-p2c-canonico.js` (fatia, schema limpo) | **5 PASS / 0 FAIL** |
| `scripts/propostas/testar-p2-comportamento.js` (regressão P2.A/B/C) | **44 PASS / 0 FAIL** |
| `scripts/propostas/testar-propostas.js` (001–040, forward 2× + rollback) | **TUDO OK** (idempotente, schema volta ao inicial) |
| `node src/testar-validacao.js` (validação compartilhada) | **154 PASS / 0 FAIL** |

O teste da fatia prova as duas metades da tolerância: (1) **sem** a coluna, o cadastro grava igual ao de antes; (2) **com** a coluna (010 aplicada), a linha nasce com `schema_version = canonico.VERSAO` e `canonico.deLinha` lê o número de volta. Rodado isolado num schema limpo dá 5/5; numa suíte que já aplicou a 010 antes, o passo "sem a coluna" aparece como `SKIP` (não há como exercitá-lo num schema já migrado) — não é falha.

---

## Metade visual — feita e conferida na tela real (22/12)

Trazido o protótipo (`docs/v2/visual-geral/prototipo/v1`, `js/pg-formulario.js`) para a tela real do Terceiro (`views/cadastro.html`). O que **já existia**: seções guiadas por `cfg_campos`/`cfg_documentos`, validação no blur, máscaras, progresso/nav de seções (`public/v2/progresso-form.js`), "pele" do protótipo (`public/v2/pele.css`) e **[5.4] rodapé fixo** (já em pele.css). O que foi **acrescentado agora**:

- **[5.5] "Conferir e enviar":** o submit agora abre um modal com o resumo por seção (rótulo → valor; vazios aparecem como "— não preenchido") antes de mandar. O POST só acontece ao confirmar. Reaproveita as classes de janela do protótipo (`.modal-*`, já em pele.css). Conferido na tela real: o modal abre com CONDUTOR/CNH/PROPRIETÁRIO/VEÍCULO/RASTREAMENTO e os botões "Voltar e corrigir" / "Enviar solicitação".
- **[5.6] Confirmação rica:** número da solicitação + próximos passos (Agora: assume → Depois: RDO → Por fim: decisão por cliente, nomeando os clientes marcados), acima da área de upload. Conferido na tela real.

Conferência por captura (portal local + banco descartável, nunca produção), com o fluxo real preenchido e enviado: formulário desenhado, modal de conferência e tela de confirmação, todos batendo com o protótipo. O envio de ponta a ponta também exercitou **ao vivo** o caminho tolerante do `schema_version` (o banco local não tem a 010 aplicada, e o cadastro gravou sem erro).

**Arquivos da metade visual:** `views/cadastro.html` (modal `abrirConfirmacao`/`enviarCadastro`, `mostrarConfirmacao`, lista de passos), `public/v2/pele.css` (`.conf`, `.conf-tit`, `.modal-sub`, `.enviado-passos`), `?v` da pele subido para `20261222c`.

---

## Arquivos

| Arquivo | Mudança |
| --- | --- |
| `src/cadastros.js` | `schema_version` carimbado na gravação (tolerante à 010); cache da checagem de coluna; `__resetSchemaVersionCache` só para teste |
| `scripts/propostas/testar-p2c-canonico.js` | **novo** — teste da fatia |

---

**Aguardando validação.**
