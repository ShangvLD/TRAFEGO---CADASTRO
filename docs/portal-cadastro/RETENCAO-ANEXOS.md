# Retenção dos anexos do Forms — política (proposta)

Decisão da Entrevista (item c, 21/12): **por ora só o ponto de encaixe; não copiar
nada.** Este documento registra o estado e a política proposta, para decidir quando o
pedido ao TI (Microsoft Graph) andar.

## Estado hoje

- 100% dos anexos do Forms (4.582 arquivos de 800 solicitações) vivem no
  **SharePoint** (`jomedlog-my.sharepoint.com`), referenciados só por URL dentro de
  `solicitacoes.anexos` (texto JSON). **Nenhum** está no Supabase.
- O único tipo que passa pelo bucket `cadastros` é o `RESULTADO_RDO` (nativo, 42).

## Encaixe entregue nesta rodada (sem copiar nada)

- Proposta **004** adiciona `documentos.origem_anexo` (`sharepoint` | `supabase` |
  `migrado`), permitindo marcar onde cada anexo vive sem mover arquivo.
- Nenhuma cópia é feita: copiar do SharePoint exige **Microsoft Graph** (registro do
  app no Azure, Sites.Selected — ver `docs/PEDIDO-TI-APP-REGISTRATION.md`) **ou** um
  passo no Power Automate.

## Política proposta (a validar quando houver Graph/Power Automate)

1. **Evidência até formalizar:** o anexo é prova de entrada. Enquanto a solicitação
   não estiver `no_datapar` (formalizada), a evidência precisa existir e ser acessível.
2. **Fonte de verdade = SharePoint** enquanto a TI o mantiver. O portal guarda o link.
3. **Cópia opcional ao Supabase** só quando o Graph existir, e **só até formalizar**;
   depois, descartar a cópia (o original segue no SharePoint) ou arquivar, conforme a
   LGPD e o volume. Marcar `origem_anexo='migrado'` na cópia.
4. **Sem cópia** → manter o link e depender da retenção do SharePoint (risco: se o
   SharePoint limpar, o portal perde a evidência — registrar como risco aceito).
5. **Nada de dado pessoal** em caminho/URL/log (ver P1.2 e a reorganização de Storage
   do item h).

## Decisão pendente (fora desta rodada)

Copiar ou não ao Supabase, e por quanto tempo reter a cópia — depende do pedido ao TI.
Até lá, o portal opera com o link do SharePoint e a coluna `origem_anexo` pronta.
