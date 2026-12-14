/**
 * Cliente BrasilRisk — camada reutilizável, com as travas que impedem de
 * queimar o acesso. É o coração do módulo de acompanhamento de pesquisa.
 *
 * REGRAS DE OURO (o pedido do Victor: não usufruir demais e sermos bloqueados)
 *
 *   1. CACHE PRIMEIRO. A análise de perfil vale ~1 ano. Consultada uma vez,
 *      a resposta é guardada; só reconsulta perto do vencimento ou quando
 *      alguém força. Abrir uma tela NUNCA dispara consulta nova sozinho.
 *   2. LIMITE DE RITMO. Intervalo mínimo entre chamadas e teto por janela.
 *      Estourou o teto → devolve o cache (mesmo vencido) e avisa, em vez de
 *      insistir na BRK.
 *   3. SÓ LEITURA. Este cliente só consulta. Não cadastra, não emite SM.
 *
 * O transporte SOAP é injetável (opts.transporte) para dar para testar as
 * travas SEM bater na BRK. Em produção, o transporte padrão fala com ela.
 *
 * NÃO está plugado no sistema. Vive em API_Brk/, isolado, até ser validado.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const NS_PERFIL = 'http://tempuri.org/';

// --------------------------------------------------------------------------
// .env (mesmo parser do testar.js: respeita aspas e o # dentro delas)
// --------------------------------------------------------------------------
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

const soDigitos = (v) => String(v == null ? '' : v).replace(/\D/g, '');
const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const campo = (xml, nome) => {
  const m = String(xml).match(new RegExp(`<${nome}[^>]*>([\\s\\S]*?)</${nome}>`, 'i'));
  if (!m) return null;
  const v = m[1].trim();
  return v === '' ? null : v;
};

// --------------------------------------------------------------------------
// Limitador de ritmo: intervalo mínimo + teto por janela deslizante.
// --------------------------------------------------------------------------
function criarLimitador({ intervaloMs, maxPorJanela, janelaMs }) {
  let ultima = 0;
  let marcas = []; // timestamps das chamadas recentes
  return {
    // Devolve null se pode chamar; senão, o motivo (texto) da recusa.
    bloqueio() {
      const agora = Date.now();
      marcas = marcas.filter((t) => agora - t < janelaMs);
      if (agora - ultima < intervaloMs) {
        return `intervalo mínimo de ${intervaloMs}ms entre chamadas não cumprido`;
      }
      if (marcas.length >= maxPorJanela) {
        return `teto de ${maxPorJanela} chamadas por ${Math.round(janelaMs / 1000)}s atingido`;
      }
      return null;
    },
    registrar() {
      const agora = Date.now();
      ultima = agora;
      marcas.push(agora);
    },
  };
}

// --------------------------------------------------------------------------
// Cache por CPF em arquivo. Contém dado pessoal (CPF + validade): o arquivo
// fica em API_Brk/cache/ e é ignorado pelo Git.
// --------------------------------------------------------------------------
function criarCache(arquivo) {
  let mapa = {};
  try { if (fs.existsSync(arquivo)) mapa = JSON.parse(fs.readFileSync(arquivo, 'utf8')) || {}; }
  catch (e) { mapa = {}; }
  return {
    get: (cpf) => mapa[cpf] || null,
    set: (cpf, valor) => {
      mapa[cpf] = valor;
      try {
        fs.mkdirSync(path.dirname(arquivo), { recursive: true });
        fs.writeFileSync(arquivo, JSON.stringify(mapa, null, 2));
      } catch (e) { /* sem disco: vale só nesta execução */ }
    },
    todos: () => mapa,
  };
}

// --------------------------------------------------------------------------
// Transporte SOAP real (produção). Injetável para teste.
// --------------------------------------------------------------------------
function transporteReal(env) {
  return async function chamar({ url, acao, corpo, timeoutMs }) {
    const envelope =
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
      '<soap:Header>' +
      `<Credenciais xmlns="${NS_PERFIL}">` +
      `<Usuario>${esc(env.BR_LOGIN)}</Usuario><Senha>${esc(env.BR_SENHA)}</Senha>` +
      '</Credenciais></soap:Header>' +
      `<soap:Body>${corpo}</soap:Body></soap:Envelope>`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/xml; charset=utf-8', 'SOAPAction': NS_PERFIL + acao },
        body: envelope,
        signal: ctrl.signal,
      });
      return { status: r.status, texto: await r.text() };
    } finally { clearTimeout(t); }
  };
}

// --------------------------------------------------------------------------
// O cliente
// --------------------------------------------------------------------------
function criar(opts = {}) {
  const dir = opts.dir || __dirname;
  const env = opts.env || lerEnv(dir);

  const endpoint = () => {
    const amb = (env.BR_AMBIENTE || 'homologacao').toLowerCase();
    if (amb === 'producao') return env.BR_PERFIL_PRODUCAO;
    if (amb === 'testes') return env.BR_PERFIL_TESTES;
    return env.BR_PERFIL_HOMOLOGACAO;
  };

  const timeoutMs = Number(env.BR_TIMEOUT_MS || 20000);
  // Reconsulta quando faltam menos que isto para vencer (padrão: 15 dias).
  const margemRevalidacaoMs = Number(opts.margemRevalidacaoMs || 15 * 86400000);

  const limitador = opts.limitador || criarLimitador({
    intervaloMs: Number(env.BR_INTERVALO_MIN_MS || 1500),
    maxPorJanela: Number(env.BR_MAX_CHAMADAS || 20),
    janelaMs: Number(env.BR_JANELA_MS || 60000),
  });

  const cache = opts.cache || criarCache(path.join(dir, 'cache', 'motoristas.json'));
  const transporte = opts.transporte || transporteReal(env);

  function interpreta(texto) {
    const validade = campo(texto, 'DataValidade');
    return {
      status: campo(texto, 'Status') === 'true',
      mensagem: campo(texto, 'Mensagem'),
      dataPesquisa: campo(texto, 'DataPesquisa'),
      dataValidade: validade,
      codigoRetorno: campo(texto, 'CodigoRetorno'),
      codigoPesquisa: campo(texto, 'CodigoPesquisa'),
    };
  }

  const venceEm = (reg) => {
    if (!reg || !reg.dataValidade) return null;
    const d = new Date(reg.dataValidade);
    return isNaN(d) ? null : d.getTime();
  };

  /** Precisa ir à BRK? Só se não há cache, ou se está perto de vencer. */
  function precisaConsultar(reg) {
    if (!reg || !reg.status) return true;              // sem cache útil
    const venc = venceEm(reg);
    if (venc == null) return true;
    return (venc - Date.now()) <= margemRevalidacaoMs; // perto do vencimento
  }

  /**
   * Consulta a validade/status de um motorista.
   * @returns {origem:'cache'|'brk'|'cache-vencido', ...dados, erro?}
   * Nunca lança por recusa de ritmo: devolve o cache e explica.
   */
  async function consultarMotorista(cpfBruto, { forcar = false } = {}) {
    const cpf = soDigitos(cpfBruto);
    if (cpf.length !== 11) return { origem: 'erro', erro: 'CPF inválido (não tem 11 dígitos)' };

    const reg = cache.get(cpf);
    if (!forcar && !precisaConsultar(reg)) {
      return Object.assign({ origem: 'cache' }, reg);
    }

    const motivo = limitador.bloqueio();
    if (motivo) {
      // Preferimos o cache (mesmo vencido) a insistir na BRK e arriscar bloqueio.
      if (reg) return Object.assign({ origem: 'cache-vencido', aviso: 'ritmo: ' + motivo }, reg);
      return { origem: 'erro', erro: 'limite de ritmo atingido e sem cache: ' + motivo };
    }

    limitador.registrar();
    const corpo = `<ConsultarMotorista xmlns="${NS_PERFIL}"><cpf>${esc(cpf)}</cpf></ConsultarMotorista>`;
    let resp;
    try {
      resp = await transporte({ url: endpoint(), acao: 'ConsultarMotorista', corpo, timeoutMs });
    } catch (e) {
      if (reg) return Object.assign({ origem: 'cache-vencido', aviso: 'rede: ' + e.message }, reg);
      return { origem: 'erro', erro: 'falha de rede: ' + e.message };
    }

    const dados = interpreta(resp.texto);
    dados.consultadoEm = new Date().toISOString();
    // Só guarda resposta de verdade (status resolvido). "Falha de autenticação"
    // ou CPF inválido não viram cache — senão o erro se perpetuaria.
    if (dados.status || dados.codigoRetorno) cache.set(cpf, dados);
    return Object.assign({ origem: 'brk' }, dados);
  }

  return { consultarMotorista, _limitador: limitador, _cache: cache, _endpoint: endpoint };
}

module.exports = { criar, criarLimitador, criarCache, soDigitos };
