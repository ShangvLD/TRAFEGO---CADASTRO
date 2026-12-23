/* ============================================================================
   Rota da carga automática da pesquisa (BrasilRisk)

     POST /api/carga-pesquisa      uma rodada da carga.
     GET  /api/carga-pesquisa      o mesmo (o agendador do Vercel usa GET).

   É a ÚNICA rota do portal que roda sem sessão de usuário: quem a chama é o
   agendador, não uma pessoa. Por isso ela não fica no roteador de
   /api/pesquisa-brk (que está atrás do exigirLogin) e tem segredo próprio.

   QUEM PODE CHAMAR
     Só quem apresentar o segredo, em `Authorization: Bearer <segredo>` ou em
     `x-carga-secret`.

     O NOME DA VARIÁVEL IMPORTA: o agendador do Vercel só manda o cabeçalho
     Authorization quando existe uma variável chamada exatamente CRON_SECRET —
     ele a envia sozinho, sem ninguém configurar cabeçalho nenhum. Por isso é
     ela que vale aqui. BR_CARGA_SEGREDO fica como apelido, para quem precisar
     disparar uma rodada à mão sem mexer no segredo do agendador.

     Sem nenhuma das duas, a rota responde 503 e não faz nada: não existe modo
     "aberto". A comparação é em tempo constante (segredoConfere), pelo mesmo
     motivo do webhook do Forms: comparar com !== vaza o segredo caractere a
     caractere.

   O QUE ELA NÃO FAZ
     Não recebe CPF, nem lista, nem parâmetro de quem chama. A fila sai da
     própria lista da tela, dentro do serviço. O corpo do pedido é ignorado.

   DESLIGADA POR PADRÃO
     Sem BR_CARGA_MIN ou sem BR_ATIVA=true, o serviço devolve o motivo e
     nenhuma chamada sai para a gerenciadora. Em produção os dois estão
     desligados hoje, de propósito: a rota existe e responde "desligada".

   Definição e os números que a sustentam:
   docs/portal-cadastro/CARGA-PESQUISA-BRK.md
   ========================================================================== */

'use strict';

const express = require('express');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Por que a rodada não aconteceu → status HTTP. */
const STATUS_POR_MOTIVO = {
  sem_cadencia: 503, // falta BR_CARGA_MIN: a carga não foi configurada
  desligada: 503,    // BR_ATIVA != true neste ambiente
};

/**
 * @param servico        o serviço de pesquisa (injetável, para prova sem banco)
 * @param env            de onde vêm CRON_SECRET / BR_CARGA_SEGREDO (padrão: process.env)
 * @param segredoConfere comparação em tempo constante (vem do server.js)
 */
function criarRotas({ servico, env = process.env, segredoConfere } = {}) {
  const sv = servico || require('./pesquisa-brk').criar();
  const confere = segredoConfere || require('./segredo').segredoConfere;
  const r = express.Router();

  const rodar = wrap(async (req, res) => {
    // CRON_SECRET primeiro: é o nome que o agendador do Vercel conhece.
    const esperado = env.CRON_SECRET || env.BR_CARGA_SEGREDO;
    res.set('Cache-Control', 'no-store');
    if (!esperado) {
      return res.status(503).json({ ok: false, motivo: 'sem_segredo',
        erro: 'Carga automática não configurada (defina CRON_SECRET).' });
    }
    const cabecalho = String(req.get('authorization') || '');
    const bearer = /^Bearer\s+(.+)$/i.exec(cabecalho);
    const dado = bearer ? bearer[1] : req.get('x-carga-secret');
    if (!confere(dado, esperado)) {
      return res.status(401).json({ ok: false, erro: 'Segredo inválido.' });
    }

    const resultado = await sv.carga();
    if (resultado.ok) return res.json(resultado);
    return res.status(STATUS_POR_MOTIVO[resultado.motivo] || 500).json(resultado);
  });

  r.get('/', rodar);
  r.post('/', rodar);
  return r;
}

module.exports = { criarRotas, STATUS_POR_MOTIVO };
