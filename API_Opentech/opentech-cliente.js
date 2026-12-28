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
 *   4. HOMOLOGAÇÃO POR PADRÃO, HTTPS OBRIGATÓRIO. Produção só com OT_AMBIENTE=producao
 *      E OT_PERMITIR_PRODUCAO=true. Endereço http é recusado: a chave vai no corpo.
 *   5. REDUNDÂNCIA SÓ PARA FALHA DE REDE. São 3 endereços (3 operadoras). Se o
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
const { spawn } = require('child_process');

const NS = 'http://tempuri.org/';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// Lista fechada. Parâmetros na ordem do WSDL (o ASMX é sensível à ordem).
const OPERACOES_PERMITIDAS = {
  sgrCheckListConsulta: ['chaveacesso', 'nrplaca', 'cdcli', 'cdpas', 'cdSolicCheckList'],
  // "Executa consulta" (leitura): situação/validade da pesquisa do motorista por CPF.
  sgrConsultarMotoristaVeiculos: ['chaveacesso', 'cdpas', 'cdcliente', 'cdPaisoOrigemMot', 'cpfMot',
    'cdpaisorigemplaca1', 'nrplaca1', 'cdpaisorigemplaca2', 'nrplaca2', 'cdpaisorigemplaca3', 'nrplaca3'],
  // Autenticação, não negócio: troca usuário/senha por uma chave. Não gera AE nem altera cadastro.
  sgrLogin: ['usuario', 'senha', 'dominio'],
};
const INTEIROS = new Set(['cdcli', 'cdpas', 'cdSolicCheckList',
  'cdcliente', 'cdPaisoOrigemMot', 'cdpaisorigemplaca1', 'cdpaisorigemplaca2', 'cdpaisorigemplaca3']);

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

/** Normaliza data para aaaa-mm-dd. Aceita ISO (2027-01-23T...) e dd/mm/aaaa. Sem match, devolve cru. */
const dataIso = (v) => {
  const s = String(v == null ? '' : v);
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);       // 2027-01-23T10:23:29-03:00
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);        // 23/01/2027 10:23:29
  return br ? `${br[3]}-${br[2]}-${br[1]}` : (s || null);
};

/** Pega o 1º valor de uma tag dentro de um bloco de texto. */
const tagTexto = (bloco, n) => {
  const m = String(bloco).match(new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`, 'i'));
  return m ? (m[1].trim() || null) : null;
};

/**
 * Extrai a validade da PESQUISA do motorista de sgrConsultarMotoristaVeiculos
 * (bloco ConsultaPFResponse do ReturnDataset). Análogo ao pesquisa_brk: situação
 * + validade. NÃO lê o campo SENHA de propósito (não deve ser guardado).
 * null = sem pesquisa para o par CPF+placa.
 */
function extrairPesquisaMotorista(texto) {
  const b = String(texto).match(/<ConsultaPFResponse\b[^>]*>([\s\S]*?)<\/ConsultaPFResponse>/i);
  if (!b) return null;
  const g = (n) => tagTexto(b[1], n);
  const exp = g('DTEXPIRACAO');
  const v = String(texto).match(/<ConsultaVeiculoResponse\b[^>]*>([\s\S]*?)<\/ConsultaVeiculoResponse>/i);
  return {
    cpf: g('CPF'),
    nome: g('DSNOME'),
    situacao: g('DSSITUACAO'),
    flSituacao: g('FLSITPF'),           // flag de situação (código)
    dataPesquisa: dataIso(g('DTCONSULTA')),
    dataValidade: dataIso(exp),
    dataValidadeBruta: exp,
    qtViagens: g('QTVIAGEM'),
    qtViagensCliente: g('QTVIAGCLIENTE'),
    motivo: g('DSMOTIVO') || g('DSMOTIVOSUSP'),
    placa: v ? tagTexto(v[1], 'NRPLACA') : null,
    situacaoVeiculo: v ? tagTexto(v[1], 'FLSITVEIC') : null,
  };
}

/** Extrai a 1ª linha <CheckList> do ReturnDataset (diffgram). null = sem checklist para a placa. */
function extrairChecklist(texto) {
  const bloco = String(texto).match(/<CheckList\b[^>]*>([\s\S]*?)<\/CheckList>/i);
  if (!bloco) return null;
  const b = bloco[1];
  const g = (n) => { const m = b.match(new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`, 'i')); return m ? m[1].trim() || null : null; };
  const exp = g('DataExpiracao');
  return {
    codChecklist: g('CodChecklist'),
    nrPlaca: g('NrPlaca'),
    situacao: g('Situacao'),
    dataInclusao: dataIso(g('DataInclusao')),
    dataInicio: dataIso(g('DataInicio')),
    dataConclusao: dataIso(g('DataConclusao')),
    dataExpiracao: dataIso(exp),
    dataExpiracaoBruta: exp, // guarda o horário também, para não perder "23:59:59"
  };
}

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

const envelopeDe = (corpo) =>
  '<?xml version="1.0" encoding="utf-8"?>' +
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
  `<soap:Body>${corpo}</soap:Body></soap:Envelope>`;

const ehCloudflare = (status, texto) => status === 403 && /cloudflare/i.test(texto || '');
// O serviço SEMPRE responde num envelope SOAP. Qualquer outra coisa (página de
// desafio do Cloudflare, HTML de erro) — venha com status 200, 403 ou 500 — NÃO é
// resposta do serviço e deve ser re-tentada.
const ehRespostaSoap = (texto) => /<(?:\w+:)?Envelope[\s>]/i.test(String(texto || ''));
const bloqueado = (texto) => !ehRespostaSoap(texto);

/**
 * Transporte via curl. O endereço é protegido pelo Cloudflare, que bloqueia o
 * fingerprint TLS do fetch nativo do Node (undici) mesmo com User-Agent de navegador;
 * o curl passa. O envelope (que leva senha/chave) vai por STDIN, nunca na linha de
 * comando, para não aparecer na lista de processos. --fail-with-body mantém o corpo
 * mesmo em HTTP de erro; -S sem -v não imprime a senha.
 */
function chamarCurl({ url, acao, envelope, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const args = [
      '-s', '-S', '--max-time', String(Math.ceil(timeoutMs / 1000)),
      '-X', 'POST', url,
      '-H', 'Content-Type: text/xml; charset=utf-8',
      '-H', 'SOAPAction: ' + NS + acao,
      '-H', 'User-Agent: ' + UA,
      '-w', '\n__HTTP__%{http_code}',
      '--data-binary', '@-', // corpo pelo stdin
    ];
    const p = spawn('curl', args, { windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => reject(new Error('curl indisponível: ' + e.message)));
    p.on('close', (code) => {
      if (code !== 0 && !out) return reject(new Error('curl saiu ' + code + (err ? ': ' + err.trim() : '')));
      const m = out.match(/\n__HTTP__(\d+)\s*$/);
      const status = m ? parseInt(m[1], 10) : 0;
      resolve({ status, texto: out.replace(/\n__HTTP__\d+\s*$/, '') });
    });
    p.stdin.end(envelope);
  });
}

async function umaTentativa({ url, acao, envelope, timeoutMs }) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/xml; charset=utf-8', 'SOAPAction': NS + acao, 'User-Agent': UA },
      body: envelope,
      signal: ctrl.signal,
      // A senha/chave vão no corpo: nunca seguir redirecionamento para outro endereço.
      redirect: 'error',
    });
    const texto = await r.text();
    // Não veio envelope SOAP (Cloudflare/HTML): tenta o curl, cujo fingerprint às vezes passa.
    if (bloqueado(texto)) return chamarCurl({ url, acao, envelope, timeoutMs });
    return { status: r.status, texto };
  } catch (e) {
    try { return await chamarCurl({ url, acao, envelope, timeoutMs }); }
    catch (_) { throw e; }
  } finally { clearTimeout(t); }
}

function transporteReal(cfg = {}) {
  // O Cloudflare na frente do endereço aplica desafio de bot INTERMITENTE (só ~1 em 4
  // passa). Enquanto a OpenTech não isenta o endpoint, re-tenta algumas vezes a MESMA
  // chamada de negócio (não conta no limitador: é um único pedido do usuário).
  const maxTentativas = Math.max(1, Number(cfg.cfTentativas || 4));
  const esperaMs = Number(cfg.cfEsperaMs || 800);
  return async function chamar({ url, acao, corpo, timeoutMs }) {
    const envelope = envelopeDe(corpo);
    let ultima;
    for (let i = 0; i < maxTentativas; i++) {
      ultima = await umaTentativa({ url, acao, envelope, timeoutMs });
      if (!bloqueado(ultima.texto)) return ultima; // chegou resposta SOAP de verdade
      if (i < maxTentativas - 1) await new Promise((r) => setTimeout(r, esperaMs));
    }
    return ultima; // esgotou: devolve o último bloqueio, para o chamador reportar
  };
}

function criar(opts = {}) {
  const dir = opts.dir || __dirname;
  const env = opts.env || lerEnv(dir);
  const chave = env.OT_CHAVE_ACESSO || '';
  let chaveSessao = null; // chave obtida no login: só em memória, nunca em arquivo nem na tela
  const chaveAtual = () => chave || chaveSessao || '';
  // Homologação é o padrão: só vira produção por escolha explícita no .env.
  const ambiente = String(env.OT_AMBIENTE || 'homologacao').toLowerCase() === 'producao' ? 'producao' : 'homologacao';
  const urls = (ambiente === 'producao'
    ? [env.OT_URL_1, env.OT_URL_2, env.OT_URL_3]
    : [env.OT_URL_HOMOLOGACAO]).filter(Boolean);
  const timeoutMs = Number(env.OT_TIMEOUT_MS || 20000);

  const limitador = opts.limitador || criarLimitador({
    intervaloMs: Number(env.OT_INTERVALO_MIN_MS || 2000),
    maxPorJanela: Number(env.OT_MAX_CHAMADAS || 10),
    janelaMs: Number(env.OT_JANELA_MS || 60000),
  });
  const memoria = opts.memoria || criarMemoria(Number(opts.ttlMs || 10 * 60000));
  const transporte = opts.transporte || transporteReal({
    cfTentativas: env.OT_CF_TENTATIVAS,
    cfEsperaMs: env.OT_CF_ESPERA_MS,
  });

  /** Tira chave, senha e usuário de qualquer texto que vá para log/tela. */
  const mascarar = (txt) => {
    let s = String(txt == null ? '' : txt);
    for (const seg of [env.OT_SENHA, env.OT_USUARIO, chave, chaveSessao]) {
      if (seg && String(seg).length >= 3) s = s.split(String(seg)).join('***');
    }
    return s.replace(/<(chaveacesso|senha|usuario)>[^<]*<\//gi, '<$1>***</');
  };

  function montarCorpo(operacao, params) {
    const ordem = OPERACOES_PERMITIDAS[operacao];
    const partes = ordem.map((nome) => {
      const v = nome === 'chaveacesso' ? chaveAtual() : params[nome];
      if (v === undefined || v === null || v === '') return INTEIROS.has(nome) ? `<${nome}>0</${nome}>` : `<${nome}></${nome}>`;
      return `<${nome}>${esc(INTEIROS.has(nome) ? parseInt(v, 10) || 0 : v)}</${nome}>`;
    });
    return `<${operacao} xmlns="${NS}">${partes.join('')}</${operacao}>`;
  }

  function interpreta(texto, operacao) {
    const falha = campo(texto, 'faultstring');
    if (falha) return { falhaSoap: mascarar(falha) };
    const chaveBruta = campo(texto, 'ReturnKey');
    const dados = {
      returnId: campo(texto, 'ReturnID'),
      descricao: mascarar(campo(texto, 'ReturnDescription')),
      // No login o ReturnKey é a chave nova: login() a guarda em memória e a tira daqui.
      chaveRetorno: operacao === 'sgrLogin' ? chaveBruta : mascarar(chaveBruta),
    };
    // sgrCheckListConsulta devolve o resultado num DataSet (ReturnDataset/diffgram),
    // NÃO no ReturnKey. A linha <CheckList> traz situação e validade do veículo.
    if (operacao === 'sgrCheckListConsulta') dados.checklist = extrairChecklist(texto);
    // sgrConsultarMotoristaVeiculos: a validade da PESQUISA do motorista (DTEXPIRACAO).
    if (operacao === 'sgrConsultarMotoristaVeiculos') dados.pesquisa = extrairPesquisaMotorista(texto);
    return dados;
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
      if (operacao === 'sgrLogin') {
        if (!env.OT_USUARIO || !env.OT_SENHA) return { origem: 'erro', erro: 'OT_USUARIO ou OT_SENHA vazios no .env' };
      } else if (!chaveAtual()) {
        return { origem: 'erro', erro: 'sem chave de acesso: faça o login ou preencha OT_CHAVE_ACESSO no .env' };
      }
      if (ambiente === 'producao' && env.OT_PERMITIR_PRODUCAO !== 'true') {
        return { origem: 'erro', erro: 'OT_AMBIENTE=producao exige OT_PERMITIR_PRODUCAO=true no .env, com autorização' };
      }
      // A chave (e, no login, a senha) vão no CORPO da chamada: em http ficariam em texto aberto.
      if (urls.some((u) => !/^https:\/\//i.test(u))) {
        return { origem: 'erro', erro: 'endereço sem https: recusado, a chave trafegaria em texto aberto' };
      }
    }
    if (!urls.length) return { origem: 'erro', erro: ambiente === 'producao' ? 'nenhum OT_URL_1..3 no .env' : 'OT_URL_HOMOLOGACAO vazio no .env' };

    const usaMemoria = operacao !== 'sgrLogin'; // a chave do login nunca vai para a memória de respostas
    const guardado = usaMemoria ? memoria.get(memoKey) : null;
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
        const dados = interpreta(resp.texto, operacao);
        // Depuração: resposta crua MASCARADA (sem chave/senha), só quando pedido.
        if (opts.debugRaw) dados.raw = mascarar(resp.texto);
        dados.httpStatus = resp.status;
        dados.endereco = i + 1;
        dados.ambiente = ambiente;
        dados.consultadoEm = new Date().toISOString();
        // Resposta que NÃO é um envelope SOAP (página do Cloudflare / HTML de erro), venha
        // com o status que vier. As re-tentativas do transporte já se esgotaram aqui.
        if (!ehRespostaSoap(resp.texto)) {
          const cf = /cloudflare/i.test(resp.texto);
          return { origem: 'erro', motivo: cf ? 'cloudflare' : 'http', httpStatus: resp.status, endereco: i + 1, ambiente,
            erro: cf ? `bloqueado pelo Cloudflare após as re-tentativas (página de proteção, não é resposta do serviço)`
                     : `HTTP ${resp.status}: resposta não-SOAP (bloqueio/erro do gateway, não é resposta do serviço)` };
        }
        if (!dados.falhaSoap && dados.returnId == null) {
          return { origem: 'erro', motivo: 'inesperada', httpStatus: resp.status, endereco: i + 1, ambiente,
            erro: 'resposta sem ReturnID: não é o formato sgrData documentado' };
        }
        // Só guarda resposta de verdade (sem falha SOAP e sem HTTP de erro).
        if (usaMemoria && !dados.falhaSoap && resp.status >= 200 && resp.status < 300) memoria.set(memoKey, dados);
        return Object.assign({ origem: 'opentech' }, dados);
      } catch (e) {
        falhas.push(`endereço ${i + 1}: ${mascarar(e && e.message)}`);
      }
    }
    if (guardado) return Object.assign({ origem: 'memoria-vencida', aviso: 'rede: ' + falhas.join(' | ') }, guardado.valor);
    return { origem: 'erro', erro: 'nenhum dos endereços respondeu — ' + falhas.join(' | ') };
  }

  /**
   * Troca usuário/senha por uma chave (sgrLogin). A chave fica SÓ na memória deste processo:
   * não volta no resultado, não vai para arquivo, não é impressa. Devolve se obteve e o tamanho.
   */
  async function login() {
    const r = await executar('sgrLogin', { usuario: env.OT_USUARIO, senha: env.OT_SENHA, dominio: env.OT_DOMINIO }, 'login');
    if (r.origem !== 'opentech') return r;
    const k = r.chaveRetorno;
    delete r.chaveRetorno;
    r.chaveObtida = !r.falhaSoap && !!k;
    r.chaveTamanho = k ? k.length : 0;
    if (r.chaveObtida) chaveSessao = k;
    return r;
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

  return { consultarChecklist, login, temChave: () => !!chaveAtual(), executar, mascarar, ambiente, _limitador: limitador, _memoria: memoria, _montarCorpo: montarCorpo };
}

module.exports = { criar, criarLimitador, criarMemoria, lerEnv, OPERACOES_PERMITIDAS, placaLimpa, transporteReal };
