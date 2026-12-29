import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

/* Coletor BRK (BrasilRisk) — VEÍCULOS. Irmão de coletor-opentech-veiculos.
   Usa a operação ConsultarVeiculo (por placa), que devolve o mesmo
   RetornoConsulta da ConsultarMotorista (Status/Mensagem/CodigoRetorno/
   CodigoPesquisa/DataPesquisa/DataValidade). Fila via RPC
   brk_proxima_leva_veiculos, upsert por placa em pesquisa_brk_veiculos.

   ATENÇÃO (IP): a BRK costuma liberar por IP fixo. A carga de MOTORISTA roda na
   VM (IP liberado). Aqui o IP é do Supabase; se a BRK recusar por IP, a resposta
   não vem conclusiva e a coleta precisa migrar para a VM. Validar antes de ligar.

   Guarda: header x-coletor-token conferido contra app_config (coletor_brk_token).
   Credenciais: BR_LOGIN / BR_SENHA (Edge Secrets) — as mesmas da API BrasilRisk.
   NÃO roda sem token nem sem credenciais. pg_cron dispara (cron criado inativo). */

const NS = "http://tempuri.org/";
const URL = "https://analisedeperfil.brasilrisk.com.br/service.asmx";
const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const campo = (xml: string, n: string) => {
  const m = String(xml).match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`, "i"));
  const v = m ? m[1].trim() : "";
  return v === "" ? null : v;
};
const soData = (v: unknown) => {
  const m = String(v ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};
const normPlaca = (p: string) => String(p ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const ehSoap = (t: string) => /<(?:\w+:)?Envelope[\s>]/i.test(t || "");

// Só estes códigos a BRK DOCUMENTA como resposta sobre o veículo: viram cache.
// (1 inexistente/vencido · 2 em andamento · 3 cadastro · 4 SIPA · 5 apto · 7 sem viagens)
const CONCLUSIVOS = new Set(["1", "2", "3", "4", "5", "7"]);

function envelope(login: string, senha: string, corpo: string) {
  return `<?xml version="1.0" encoding="utf-8"?>` +
    `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">` +
    `<soap:Header><Credenciais xmlns="${NS}"><Usuario>${esc(login)}</Usuario>` +
    `<Senha>${esc(senha)}</Senha></Credenciais></soap:Header>` +
    `<soap:Body>${corpo}</soap:Body></soap:Envelope>`;
}

async function consultar(login: string, senha: string, placa: string, timeoutMs: number) {
  const corpo = `<ConsultarVeiculo xmlns="${NS}"><placa>${esc(placa)}</placa></ConsultarVeiculo>`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(URL, {
      method: "POST", signal: ctrl.signal,
      headers: { "Content-Type": "text/xml; charset=utf-8", "SOAPAction": NS + "ConsultarVeiculo" },
      body: envelope(login, senha, corpo),
    });
    return await r.text();
  } finally { clearTimeout(t); }
}

function interpretar(texto: string) {
  const falha = campo(texto, "faultstring");
  if (falha) return { conclusiva: false };
  const codigo = campo(texto, "CodigoRetorno");
  const row = {
    apto: campo(texto, "Status") === "true",
    mensagem: campo(texto, "Mensagem"),
    codigo_retorno: codigo,
    codigo_pesquisa: campo(texto, "CodigoPesquisa"),
    data_pesquisa: soData(campo(texto, "DataPesquisa")),
    data_validade: soData(campo(texto, "DataValidade")),
    conclusiva: codigo != null && CONCLUSIVOS.has(String(codigo)),
  };
  return row;
}

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

  const { data: cfg } = await supabase.from("app_config").select("valor").eq("chave", "coletor_brk_token").single();
  const esperado = cfg?.valor ?? "";
  if (!esperado || req.headers.get("x-coletor-token") !== esperado) return json({ ok: false, erro: "token" }, 401);

  const login = env("BR_LOGIN");
  const senha = env("BR_SENHA");
  if (!login || !senha) return json({ ok: false, erro: "BR_LOGIN/BR_SENHA nao configurados (Edge Secret)" }, 503);

  const passo = parseInt(env("BRK_PASSO_MS", "5000"), 10) || 5000;
  const budget = parseInt(env("BRK_BUDGET_MS", "60000"), 10) || 60000;
  const timeoutMs = parseInt(env("BRK_TIMEOUT_MS", "20000"), 10) || 20000;
  const lote = Math.max(1, Math.floor(budget / passo) + 1);
  const inicio = Date.now();

  const { data: fila, error: errFila } = await supabase.rpc("brk_proxima_leva_veiculos", { lote });
  if (errFila) return json({ ok: false, erro: "rpc: " + errFila.message }, 500);
  if (!fila || !fila.length) return json({ ok: true, fila: 0, msg: "nada a atualizar" });

  let ok = 0, sem = 0, err = 0, novos = 0, reval = 0;
  for (let i = 0; i < fila.length; i++) {
    if (Date.now() - inicio > budget) break;
    const { placa, classe, motivo } = fila[i] as { placa: string; classe: string; motivo: string };
    let resp = "";
    try { resp = await consultar(login, senha, placa, timeoutMs); } catch (_e) { resp = ""; }
    if (!ehSoap(resp)) { err++; }
    else {
      const d = interpretar(resp);
      if (!d.conclusiva) { err++; }
      else {
        const row = {
          placa: normPlaca(placa),
          classe,
          apto: d.apto,
          mensagem: d.mensagem,
          codigo_retorno: d.codigo_retorno,
          codigo_pesquisa: d.codigo_pesquisa,
          data_pesquisa: d.data_pesquisa,
          data_validade: d.data_validade,
          consultado_por: "edge-brk-veic",
          consultado_em: new Date().toISOString().slice(0, 19).replace("T", " "),
        };
        const { error: errUp } = await supabase.from("pesquisa_brk_veiculos").upsert(row, { onConflict: "placa" });
        if (errUp) err++; else { ok++; if (motivo === "novo") novos++; else reval++; }
      }
    }
    if (i < fila.length - 1 && Date.now() - inicio + passo <= budget) await sleep(passo);
  }
  return json({ ok: true, fila: fila.length, ok, sem, falhas: err, novos, revalida: reval, ms: Date.now() - inicio });
});
