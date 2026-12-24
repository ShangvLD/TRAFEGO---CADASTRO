/* ============================================================================
   Chama uma rodada da carga automática da pesquisa BrasilRisk

     node scripts/chamar-carga-pesquisa.js

   POR QUE ESTE SCRIPT EXISTE
     O agendamento não cabe no Vercel: no plano atual o cron roda no máximo
     uma vez por dia (tentado em 22/12/2026, o deploy foi recusado). Quem
     chama, então, é esta máquina — a MESMA que já roda a tarefa "TRÁFEGO —
     Espelhar canal" de 10 em 10 minutos. Nada novo para contratar, nada novo
     para manter.

     Ele não faz a carga: quem faz é o portal, em produção. Daqui sai só a
     batida na porta, com o segredo no cabeçalho. Toda a regra (a fila, o
     tamanho da leva, as travas da gerenciadora) continua onde sempre esteve,
     em src/pesquisa-brk.js.

   O SEGREDO NUNCA É IMPRESSO. Nem inteiro, nem em pedaço, nem no erro. O log
   desta rodada diz o que aconteceu, não com o que se entrou.

   O QUE ELE PRECISA (no .env desta máquina, não no do Vercel):
     CRON_SECRET        o mesmo valor que estiver no Vercel. (BR_CARGA_SEGREDO
                        também serve: é o apelido aceito pela rota.)
     PORTAL_URL         endereço do portal. Padrão: a produção.

   SAÍDA: uma linha por rodada, para caber no log sem ninguém precisar ler
   JSON. Código de saída 0 quando a rodada aconteceu, 1 quando não.

   Definição e os números: docs/portal-cadastro/CARGA-PESQUISA-BRK.md
   ========================================================================== */

'use strict';

require('dotenv').config();

const PORTAL = (process.env.PORTAL_URL || 'https://trafego-cadastro.vercel.app').replace(/\/+$/, '');
const SEGREDO = process.env.CRON_SECRET || process.env.BR_CARGA_SEGREDO || '';

/* Teto de espera. A rodada do portal para sozinha em 45 s (BR_CARGA_TEMPO_MS)
   e a função do Vercel morre em 60 s; esperar mais do que isso é esperar por
   uma resposta que não vem. */
const TIMEOUT_MS = 70000;

const agora = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

async function main() {
  if (!SEGREDO) {
    console.error(`${agora()}  nao rodou: falta CRON_SECRET no .env desta maquina.`);
    process.exit(1);
  }

  const controle = new AbortController();
  const corta = setTimeout(() => controle.abort(), TIMEOUT_MS);

  let resposta;
  try {
    resposta = await fetch(`${PORTAL}/api/carga-pesquisa`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${SEGREDO}` },
      signal: controle.signal,
    });
  } catch (e) {
    // Rede fora, portal fora, DNS: não é motivo para alarme nenhum. A próxima
    // rodada é daqui a 20 minutos e a fila continua onde estava.
    clearTimeout(corta);
    console.error(`${agora()}  sem resposta do portal (${e.name === 'AbortError' ? 'tempo esgotado' : e.message}).`);
    process.exit(1);
  }
  clearTimeout(corta);

  const corpo = await resposta.json().catch(() => null);

  if (!resposta.ok) {
    // 401 = segredo errado; 503 = a carga está desligada (falta BR_CARGA_MIN
    // ou BR_ATIVA). Os dois são configuração, não falha desta máquina.
    const motivo = (corpo && (corpo.motivo || corpo.erro)) || 'sem detalhe';
    console.error(`${agora()}  rodada recusada [${resposta.status}]: ${motivo}`);
    process.exit(1);
  }

  const c = corpo || {};
  const faixas = Object.entries(c.por_faixa || {}).map(([k, v]) => `${k}=${v}`).join(' ');
  console.log(
    `${agora()}  ok  fila=${c.fila || 0} chamadas=${c.chamadas || 0} ` +
    `gravadas=${c.gravadas || 0} cache=${c.cache || 0} falhas=${c.falhas || 0} ` +
    `${c.ms || 0}ms${faixas ? '  [' + faixas + ']' : ''}`
  );
  process.exit(0);
}

main().catch((e) => {
  console.error(`${agora()}  erro inesperado: ${e.message}`);
  process.exit(1);
});
