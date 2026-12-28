/* ============================================================================
   Coletor recorrente da pesquisa OpenTech (SGR) — roda NA VM, a cada 30 min

     node API_Opentech/coletor-pesquisa.js

   POR QUE RODA NA VM, E NÃO NO PORTAL (ao contrário da BRK)
     A OpenTech fica atrás de um desafio intermitente do Cloudflare que só
     passa de um IP conhecido. Quem tem IP fixo é esta máquina — a mesma que
     já roda os robôs do WR e a carga da BRK. Por isso a consulta à OpenTech
     sai daqui e grava DIRETO no banco (CARGA_DATABASE_URL), sem passar pelo
     portal. A regra de ritmo (travas da gerenciadora) continua no cliente,
     em API_Opentech/opentech-cliente.js.

   O QUE ELE FAZ, EM CADA RODADA (leva pequena, para não castigar a API):
     1) Motoristas ATIVOS do WR AINDA SEM pesquisa, na ordem de vínculo
        FROTA → AGREGADO → TERCEIRO (o que o Victor pediu).
     2) Se sobrar vaga na leva: revalida os que já têm pesquisa mas estão
        VENCIDOS / vencendo em até 30 dias, começando pelos mais antigos.
     A pesquisa é do MOTORISTA (independe da placa): consulta com uma placa
     válida fixa da casa.

   SEGREDOS NUNCA SÃO IMPRESSOS. Usuário/senha ficam no API_Opentech/.env e
   a string do banco no .env da raiz (CARGA_DATABASE_URL). O log diz o que
   aconteceu, nunca com o que se entrou.

   O QUE PRECISA (no .env, já existentes nesta máquina):
     API_Opentech/.env : OT_USUARIO, OT_SENHA, OT_CDPAS, OT_CDCLI, OT_URL_1..3
     .env (raiz)       : CARGA_DATABASE_URL (ou DATABASE_URL)
   Ajustes opcionais (env ou linha de comando VAR=valor):
     OT_COLETOR_LOTE      máximo de consultas por rodada   (padrão 30)
     OT_COLETOR_PASSO_MS  intervalo entre consultas em ms  (padrão 6300 ≈ 9/min)
     OT_COLETOR_PLACA     placa válida fixa da casa         (padrão TIO4F24)
     OT_COLETOR_REVAL_DIAS janela de "vence em breve" p/ revalidar (padrão 30)

   SAÍDA: uma linha por rodada. Código 0 quando a rodada aconteceu.

   Definição: docs/portal-cadastro/CARGA-PESQUISA-BRK.md (irmão da BRK).
   ========================================================================== */

'use strict';

const path = require('path');

const RAIZ = process.cwd();
const DIR_OT = path.join(RAIZ, 'API_Opentech');
const mod = require(path.join(DIR_OT, 'opentech-cliente'));

// pg é resolvido a partir do node_modules do projeto (o script pode ser
// chamado de qualquer diretório pela tarefa agendada).
const { Pool } = require(path.join(RAIZ, 'node_modules', 'pg'));

const rootEnv = mod.lerEnv(RAIZ);
const otEnv = mod.lerEnv(DIR_OT);

const num = (v, def) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : def; };
const LOTE = num(process.env.OT_COLETOR_LOTE || otEnv.OT_COLETOR_LOTE, 30);
const PASSO_MS = num(process.env.OT_COLETOR_PASSO_MS || otEnv.OT_COLETOR_PASSO_MS, 6300);
const PLACA = (process.env.OT_COLETOR_PLACA || otEnv.OT_COLETOR_PLACA || 'TIO4F24').trim();
const REVAL_DIAS = num(process.env.OT_COLETOR_REVAL_DIAS || otEnv.OT_COLETOR_REVAL_DIAS, 30);

const connectionString = rootEnv.CARGA_DATABASE_URL || rootEnv.DATABASE_URL || process.env.DATABASE_URL;

const agora = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const aptoDe = (s) => (s && /validad|aprovad|liberad|apto/i.test(s) ? true : null);

async function escolher(pool) {
  // 1) Novos sem pesquisa, na ordem de vínculo.
  const novos = await pool.query(
    `select regexp_replace(cpf,'\\D','','g') as cpf,
            case when classificacao ~* 'FROTA'    then 1
                 when classificacao ~* 'AGREGAD'  then 2
                 when classificacao ~* 'TERCEIR'  then 3
                 else 4 end as ord
       from motoristas_wr
      where upper(trim(situacao)) in ('ATIVO','AG. LIBERAÇÃO')
        and length(regexp_replace(cpf,'\\D','','g')) = 11
        and not exists (select 1 from pesquisa_opentech p
                         where p.cpf = regexp_replace(motoristas_wr.cpf,'\\D','','g'))
      order by ord, cpf
      limit $1`, [LOTE]);

  const fila = novos.rows.map((r) => ({ cpf: r.cpf, motivo: 'novo' }));
  const resto = LOTE - fila.length;
  if (resto <= 0) return fila;

  // 2) Revalidação: já tem pesquisa, mas vencida/vencendo em REVAL_DIAS, e não
  //    reconsultada nas últimas 20h. Datas em texto ISO: comparação lexicográfica.
  const corte = new Date(Date.now() + REVAL_DIAS * 86400000).toISOString().slice(0, 10);
  const vinte = new Date(Date.now() - 20 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
  const reval = await pool.query(
    `select cpf from pesquisa_opentech
      where (data_validade is null or (data_validade ~ '^\\d{4}-\\d{2}-\\d{2}' and data_validade <= $1))
        and consultado_em < $2
      order by coalesce(nullif(data_validade,''),'0000-00-00'), consultado_em
      limit $3`, [corte, vinte, resto]);
  for (const r of reval.rows) fila.push({ cpf: r.cpf, motivo: 'revalida' });
  return fila;
}

async function upsert(pool, cpf, p, returnId) {
  await pool.query(
    `insert into pesquisa_opentech
       (cpf, situacao, fl_situacao, apto, placa_consultada, situacao_veiculo, qt_viagens, qt_viagens_cliente, motivo, data_pesquisa, data_validade, return_id, consultado_por)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'coletor-opentech')
     on conflict (cpf) do update set
       situacao=excluded.situacao, fl_situacao=excluded.fl_situacao, apto=excluded.apto,
       placa_consultada=excluded.placa_consultada, situacao_veiculo=excluded.situacao_veiculo,
       qt_viagens=excluded.qt_viagens, qt_viagens_cliente=excluded.qt_viagens_cliente, motivo=excluded.motivo,
       data_pesquisa=excluded.data_pesquisa, data_validade=excluded.data_validade, return_id=excluded.return_id,
       consultado_em=to_char(now() at time zone 'UTC','YYYY-MM-DD HH24:MI:SS'), consultado_por=excluded.consultado_por`,
    [cpf, p ? p.situacao : null, p ? p.flSituacao : null, p ? aptoDe(p.situacao) : null, PLACA,
     p ? p.situacaoVeiculo : null, p ? p.qtViagens : null, p ? p.qtViagensCliente : null, p ? p.motivo : null,
     p ? p.dataPesquisa : null, p ? p.dataValidade : null, String(returnId == null ? '' : returnId)]);
}

async function main() {
  if (!connectionString) {
    console.error(`${agora()}  nao rodou: falta CARGA_DATABASE_URL no .env da raiz.`);
    process.exit(1);
  }
  const pool = new Pool({ connectionString, ssl: { rejectUnauthorized: false }, max: 2 });
  // Produção só é liberada aqui, no agendador — nunca persistida no .env.
  const env = Object.assign({}, otEnv, { OT_AMBIENTE: 'producao', OT_PERMITIR_PRODUCAO: 'true',
    OT_CF_TENTATIVAS: otEnv.OT_CF_TENTATIVAS || '20', OT_CF_ESPERA_MS: otEnv.OT_CF_ESPERA_MS || '900' });
  const ot = mod.criar({ dir: DIR_OT, env });

  const fila = await escolher(pool);
  if (!fila.length) {
    console.log(`${agora()}  ok  fila=0 (nada a atualizar)`);
    await pool.end();
    return;
  }

  const l = await ot.login();
  if (!l || !l.chaveObtida) {
    console.error(`${agora()}  login falhou`);
    await pool.end();
    process.exit(1);
  }
  await sleep(2500); // intervalo mínimo entre login e 1ª consulta

  let ok = 0, sem = 0, err = 0, novos = 0, reval = 0;
  for (let i = 0; i < fila.length; i++) {
    const { cpf, motivo } = fila[i];
    const r = await ot.executar('sgrConsultarMotoristaVeiculos', {
      cdpas: env.OT_CDPAS, cdcliente: env.OT_CDCLI, cdPaisoOrigemMot: 1, cpfMot: cpf,
      cdpaisorigemplaca1: 1, nrplaca1: PLACA, cdpaisorigemplaca2: 0, nrplaca2: '',
      cdpaisorigemplaca3: 0, nrplaca3: '',
    }, motivo + ':' + cpf + ':' + Date.now());

    if (r.origem === 'erro') {
      err++;
      if (err <= 5) console.error(`${agora()}  ${cpf.slice(0, 3)}*** ERRO ${ot.mascarar(r.erro || r.motivo || 'sem detalhe')}`);
    } else {
      const p = r.pesquisa;
      await upsert(pool, cpf, p || null, r.returnId);
      if (p) ok++; else sem++;
      if (motivo === 'novo') novos++; else reval++;
    }
    if (i < fila.length - 1) await sleep(PASSO_MS);
  }

  console.log(`${agora()}  ok  fila=${fila.length} ok=${ok} sem=${sem} falhas=${err}  [novos=${novos} revalida=${reval} lote=${LOTE}]`);
  await pool.end();
}

main().catch((e) => {
  console.error(`${agora()}  erro inesperado: ${e.message}`);
  process.exit(1);
});
