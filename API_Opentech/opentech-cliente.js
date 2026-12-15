/**
 * Cliente OpenTech SGR — camada reutilizável, SOMENTE CONSULTA, com travas.
 *
 * REGRAS DE OURO (mesmo pedido da BRK: não usufruir demais e sermos bloqueados)
 *
 *   1. SÓ LEITURA POR LISTA FECHADA. Só as operações em OPERACOES_PERMITIDAS
 *      podem sair. Qualquer outra (Gerar AE, cancelar, inserir...) é recusada
 *      aqui, antes de existir rede. Liberar uma operação nova é editar a lista,
 *      com revisão — nunca um parâmetro.
 *   2. LIMITE DE RITMO. Intervalo mínimo entre chamadas e teto por janela.
 *      Estourou → devolve a última resposta guardada (se houver) e avisa.
 *   3. MEMÓRIA CURTA. A mesma placa consultada de novo dentro de TTL devolve a
 *      resposta guardada. Checklist muda, então o TTL é curto (padrão 10 min).
 *   4. REDUNDÂNCIA SÓ PARA FALHA DE REDE. São 3 endereços (3 operadoras). Se o
 *      1º não responde, tenta o 2º, depois o 3º. Resposta da OpenTech, mesmo de
 *      erro, NÃO troca de endereço: seria repetir a mesma chamada à toa.
 *
 * Autenticação: a chave vai no CORPO de cada chamada (chaveacesso), não em header.
 * Por isso a chave é tirada de QUALQUER texto devolvido para fora (mascarar).
 *
 * O transporte é injetável (opts.transporte) para testar as travas SEM rede.
 * NÃO está plugado no sistema. Vive em API_Opentech/, isolado, até ser validado.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const NS = 'http://tempuri.org/';

// Lista fechada. Parâmetros na ordem do WSDL (o ASMX é sensível à ordem).
const OPERACOES_PERMITIDAS = {
  sgrCheckListConsulta: ['chaveacesso', 'nrplaca', 'cdcli', 'cdpas', 'cdSolicCheckList'],
};
const INTEIROS = new Set(['cdcli', 'cdpas', 'cdSolicCheckList']);

function lerEnv(dir) {
  const arq = path.join(dir, '.env');
  const env = {};
  if (!fs.existsSync(arq)) return env;
  for (const linha of fs.readFileSync(arq, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith("'") && v.endsWith("'")) || (v.startsWith('"') && v.endsWith('"'))) v = v.slice(1, -1);
    else v = v.split('#')[0].trim();
    env[m[1]] = v;
  }
  return env;
}

const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const campo = (xml, nome) => {
  const m = String(xml).match(new RegExp(`<${nome}[^>]*>([\\s\\S]*?)</${nome}>`, 'i'));
  if (!m) return null;
  const v = m[1].trim();
  return v === '' ? null : v;
};
const placaLimpa = (p) => String(p == null ? '' : p).toUpperCase().replace(/[^A-Z0-9]/g, '');

function criarLimitador({ intervaloMs, maxPorJanela, janelaMs }) {
  let ultima = 0;
  let marcas = [];
  return {
    bloqueio() {
      const agora = Date.now();
      marcas = marcas.filter((t) => agora - t < janelaMs);
      if (agora - ultima < intervaloMs) return `intervalo mínimo de ${intervaloMs}ms entre chamadas não cumprido`;
      if (marcas.length >= maxPorJanela) return `teto de ${maxPorJanela} chamadas por ${Math.round(janelaMs / 1000)}s atingido`;
      return null;
    },
    registrar() { const a = Date.now(); ultima = a; marcas.push(a); },
  };
}

/** Memória em RAM, com validade. Não grava em disco: placa de consulta não precisa sobreviver. */
function criarMemoria(ttlMs) {
  const mapa = new Map();
  return {
    get(k) { const r = mapa.get(k); return r ? { valor: r.valor, fresco: Date.now() - r.t < ttlMs } : null; },
    set(k, valor) { mapa.set(k, { valor, t: Date.now() }); },
  };
}

function transporteReal() {
  return async function chamar({ url, acao, corpo, timeoutMs }) {
    const envelope =
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
      `<soap:Body>${corpo}</soap:Body></soap:Envelope>`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/xml; charset=utf-8', 'SOAPAction': NS + acao },
        body: envelope,
        signal: ctrl.signal,
      });
      return { status: r.status, texto: await r.text() };
    } finally { clearTimeout(t); }
  };
}

function criar(opts = {}) {
  const dir = opts.dir || __dirname;
  const env = opts.env || lerEnv(dir);
  const chave = env.OT_CHAVE_ACESSO || '';
  const urls = [env.OT_URL_1, env.OT_URL_2, env.OT_URL_3].filter(Boolean);
  const timeoutMs = Number(env.OT_TIMEOUT_MS || 20000);

  const limitador = opts.limitador || criarLimitador({
    intervaloMs: Number(env.OT_INTERVALO_MIN_MS || 2000),
    maxPorJanela: Number(env.OT_MAX_CHAMADAS || 10),
    janelaMs: Number(env.OT_JANELA_MS || 60000),
  });
  const memoria = opts.memoria || criarMemoria(Number(opts.ttlMs || 10 * 60000));
  const transporte = opts.transporte || transporteReal();

  /** Tira a chave de qualquer texto que vá para log/tela. */
  const mascarar = (txt) => {
    let s = String(txt == null ? '' : txt);
    if (chave) s = s.split(chave).join('***');
    return s.replace(/<chaveacesso>[^<]*<\//gi, '<chaveacesso>***</');
  };

  function montarCorpo(operacao, params) {
    const ordem = OPERACOES_PERMITIDAS[operacao];
    const partes = ordem.map((nome) => {
      const v = nome === 'chaveacesso' ? chave : params[nome];
      if (v === undefined || v === null || v === '') return INTEIROS.has(nome) ? `<${nome}>0</${nome}>` : `<${nome}></${nome}>`;
      return `<${nome}>${esc(INTEIROS.has(nome) ? parseInt(v, 10) || 0 : v)}</${nome}>`;
    });
    return `<${operacao} xmlns="${NS}">${partes.join('')}</${operacao}>`;
  }

  function interpreta(texto) {
    const falha = campo(texto, 'faultstring');
    if (falha) return { falhaSoap: mascarar(falha) };
    return {
      returnId: campo(texto, 'ReturnID'),
      descricao: mascarar(campo(texto, 'ReturnDescription')),
      chaveRetorno: mascarar(campo(texto, 'ReturnKey')),
    };
  }

  /** Núcleo: trava de operação, ritmo, rede com redundância. */
  async function executar(operacao, params, memoKey) {
    if (!OPERACOES_PERMITIDAS[operacao]) {
      return { origem: 'erro', erro: `operação "${operacao}" não está na lista de consulta permitida` };
    }
    if (env.OT_SOMENTE_LEITURA === 'false') {
      return { origem: 'erro', erro: 'OT_SOMENTE_LEITURA=false: este cliente só faz consulta' };
    }
    if (!opts.transporte) {
      if (!chave) return { origem: 'erro', erro: 'OT_CHAVE_ACESSO vazio no .env' };
      if (env.OT_PERMITIR_PRODUCAO !== 'true') {
        return { origem: 'erro', erro: 'só existe produção: acrescente OT_PERMITIR_PRODUCAO=true no .env, com autorização' };
      }
    }
    if (!urls.length) return { origem: 'erro', erro: 'nenhum OT_URL_* no .env' };

    const guardado = memoria.get(memoKey);
    if (guardado && guardado.fresco) return Object.assign({ origem: 'memoria' }, guardado.valor);

    const motivo = limitador.bloqueio();
    if (motivo) {
      if (guardado) return Object.assign({ origem: 'memoria-vencida', aviso: 'ritmo: ' + motivo }, guardado.valor);
      return { origem: 'erro', erro: 'limite de ritmo atingido e sem resposta guardada: ' + motivo };
    }
    limitador.registrar();

    const corpo = montarCorpo(operacao, params);
    const falhas = [];
    for (let i = 0; i < urls.length; i++) {
      try {
        const resp = await transporte({ url: urls[i], acao: operacao, corpo, timeoutMs });
        const dados = interpreta(resp.texto);
        dados.httpStatus = resp.status;
        dados.endereco = i + 1;
        dados.consultadoEm = new Date().toISOString();
        // Só guarda resposta de verdade (sem falha SOAP e sem HTTP de erro).
        if (!dados.falhaSoap && resp.status >= 200 && resp.status < 300) memoria.set(memoKey, dados);
        return Object.assign({ origem: 'opentech' }, dados);
      } catch (e) {
        falhas.push(`endereço ${i + 1}: ${mascarar(e && e.message)}`);
      }
    }
    if (guardado) return Object.assign({ origem: 'memoria-vencida', aviso: 'rede: ' + falhas.join(' | ') }, guardado.valor);
    return { origem: 'erro', erro: 'nenhum dos endereços respondeu — ' + falhas.join(' | ') };
  }

  /** Situação de um checklist, pela placa e/ou pelo código da solicitação. */
  function consultarChecklist({ placa, cdSolicCheckList, forcar = false } = {}) {
    const p = placaLimpa(placa);
    if (!p && !cdSolicCheckList) return Promise.resolve({ origem: 'erro', erro: 'informe a placa ou o código do checklist' });
    const params = {
      nrplaca: p,
      cdcli: env.OT_CDCLI,
      cdpas: env.OT_CDPAS,
      cdSolicCheckList,
    };
    const key = `chk:${p}:${cdSolicCheckList || ''}`;
    if (forcar) return executar('sgrCheckListConsulta', params, key + ':' + Date.now());
    return executar('sgrCheckListConsulta', params, key);
  }

  return { consultarChecklist, executar, mascarar, _limitador: limitador, _memoria: memoria, _montarCorpo: montarCorpo };
}

module.exports = { criar, criarLimitador, criarMemoria, OPERACOES_PERMITIDAS, placaLimpa };
