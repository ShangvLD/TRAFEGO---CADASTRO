# Pedido ao fluxo do Power Automate — enviar `origem_id`

**Para:** quem mantém o fluxo "Microsoft Forms → Power Automate → Portal" (webhook de cadastro).
**Motivo:** hoje o portal recebe 0% das respostas com `origem_id`; por isso a deduplicação
na origem nunca dispara e um reenvio do fluxo entra como solicitação duplicada.

## O que muda (1 campo no corpo do POST)

O fluxo já faz `POST` para `/api/forms/webhook` com um JSON. Basta **acrescentar um campo**
`origem_id` com o **ID da resposta do Forms** (o identificador único da submissão).

```json
{
  "solicitante_email": "...",
  "assunto": "...",
  "detalhes": "...",
  "origem_id": "<ID da resposta do Forms>"
}
```

No Power Automate, o valor costuma estar disponível como *Response Id* (gatilho
"When a new response is submitted" → "Get response details"). Qualquer identificador
**estável e único por submissão** serve.

## Por que importa

- Com `origem_id`, reenviar o mesmo fluxo (retry, reprocessamento) **não duplica**: o
  portal reconhece a resposta e devolve a existente.
- Enquanto `origem_id` não vier, o portal passou a usar uma **chave de segurança**
  derivada de e-mail + assunto + detalhes + dia (proposta 001). Ela cobre o reenvio
  idêntico no mesmo dia, mas `origem_id` é mais preciso (cobre qualquer intervalo e
  variações de texto). Os dois convivem; `origem_id` tem prioridade.

## O que NÃO muda

Nada mais no fluxo. Sem `origem_id` o portal continua aceitando a resposta como hoje.
Este pedido só melhora a deduplicação.
