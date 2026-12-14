/**
 * BrasilRisk — teste de integração SOAP, SOMENTE LEITURA.
 *
 *   node "API_Brk/testar.js" limite
 *   node "API_Brk/testar.js" motorista 111.111.111-11
 *   node "API_Brk/testar.js" veiculo BRA0010
 *
 * Nenhuma dependência: usa fetch nativo do Node 18+.
 * Não cadastra, não emite SM, não cancela. Só consulta.
 * Nunca imprime usuário ou senha: tudo que sai é mascarado.
 */

const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------- .env
function lerEnv() {
  const arq = path.join(__dirname, '.env');
  if (!fs.existsSync(arq)) {
    console.error('Falta o arquivo .env nesta pasta.');
    process.exit(1);
  }
  const env = {};
  for (const linha of fs.readFileSync(arq, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith("'") && v.endsWith("'")) || (v.startsWith('"') && v.endsWith('"'))) {
      v = v.slice(1, -1);            // valor entre aspas: fica literal, inclusive o #
    } else {
      v = v.split('#')[0].trim();    // fora de aspas, # começa comentário
    }
    env[m[1]] = v;
  }
  return env;
}

const env = lerEnv();
const USUARIO = env.BR_LOGIN || '';
const SENHA = env.BR_SENHA || '';
const SO_LEITURA = env.BR_SOMENTE_LEITURA !== 'false';
const TIMEOUT = Number(env.BR_TIMEOUT_MS || 20000);

if (!USUARIO || !SENHA) {
  console.error('BR_LOGIN ou BR_SENHA vazios no .env.');
  process.exit(1);
}

/** Troca segredo e CPF por ***. Usar em TUDO que for impresso. */
function mascarar(txt) {
  let s = String(txt);
  for (const seg of [SENHA, USUARIO]) {
    if (seg) s = s.split(seg).join('***');
  }
  return s
    .replace(/<(Senha|userPwd)>[^<]*<\//gi, '<$1>***</')
    .replace(/\b(\d{3})\.?\d{3}\.?(\d{3})-?(\d{2})\b/g, '***.$2.***-**');
}

/** CPF no formato que o relatório mostra: ***.456.789-** */
function cpfMascarado(cpf) {
  const d = String(cpf).replace(/\D/g, '');
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : '***';
}

/** Lê um campo simples do XML de resposta. */
const campo = (xml, nome) => {
  const m = xml.match(new RegExp(`<${nome}[^>]*>([\\s\\S]*?)</${nome}>`, 'i'));
  if (!m) return null;
  const v = m[1].trim();
  return v === '' ? null : v;
};

/** Data ISO da BrasilRisk → 08/12/2026. "Sem data" nunca vira hoje. */
function dataBr(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// A BRK recusa CPF com pontuação ("CPF inválido", código 6). Mandar só dígitos.
const soDigitos = (v) => String(v == null ? '' : v).replace(/\D/g, '');

// ---------------------------------------------------------------- SOAP
async function chamar({ url, ns, acao, corpo }) {
  const envelope =
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"' +
    ' xmlns:xsd="http://www.w3.org/2001/XMLSchema"' +
    ' xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
    '<soap:Header>' +
    `<Credenciais xmlns="${ns}">` +
    `<Usuario>${esc(USUARIO)}</Usuario><Senha>${esc(SENHA)}</Senha>` +
    '</Credenciais>' +
    '</soap:Header>' +
    `<soap:Body>${corpo}</soap:Body></soap:Envelope>`;

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        'SOAPAction': acao,
      },
      body: envelope,
      signal: ctrl.signal,
    });
    const texto = await r.text();
    return { status: r.status, ms: Date.now() - t0, texto };
  } finally {
    clearTimeout(t);
  }
}

/** Mostra a resposta de forma legível, sempre mascarada. */
function mostrar({ status, ms, texto }) {
  console.log(`HTTP ${status} · ${ms} ms · ${texto.length} bytes`);
  const falha = texto.match(/<faultstring>([\s\S]*?)<\/faultstring>/i);
  if (falha) {
    console.log('\nFALHA SOAP:', mascarar(falha[1].trim()));
    return;
  }
  const corpo = texto.match(/<soap:Body>([\s\S]*)<\/soap:Body>/i);
  const bruto = corpo ? corpo[1] : texto;
  console.log('\n' + mascarar(bruto).replace(/></g, '>\n<'));
}

// ---------------------------------------------------------------- testes
const NS_PERFIL = 'http://tempuri.org/';
const NS_SM = 'http://tempuri.org';

const testes = {
  // SM, homologação — não cria nada: só pergunta o limite de valor do produto.
  async limite() {
    const url = env.BR_SM_HOMOLOGACAO;
    const produto = env.BR_PRODUTO_PADRAO || '';
    console.log(`ConsultarEmpresaLimite · SM homologação · produto "${produto}"\n`);
    mostrar(await chamar({
      url, ns: NS_SM, acao: 'http://tempuri.org/ConsultarEmpresaLimite',
      corpo: `<ConsultarEmpresaLimite xmlns="${NS_SM}"><empresaLimite>` +
        `<Produto>${esc(produto)}</Produto><Valor>1000</Valor>` +
        '</empresaLimite></ConsultarEmpresaLimite>',
    }));
  },

  async motorista(cpf) {
    const url = alvoPerfil();
    cpf = cpf || env.BR_TESTE_CPF;
    console.log(`ConsultarMotoristaV5 · cpf ${cpfMascarado(cpf)}\n`);
    const r = await chamar({
      url, ns: NS_PERFIL, acao: 'http://tempuri.org/ConsultarMotoristaV5',
      corpo: `<ConsultarMotoristaV5 xmlns="${NS_PERFIL}">` +
        `<cpf>${esc(soDigitos(cpf))}</cpf>` +
        `<cnpjEmpresaFaturamento>${esc(env.BR_CNPJ_TRANSPORTADOR)}</cnpjEmpresaFaturamento>` +
        '</ConsultarMotoristaV5>',
    });
    console.log(`HTTP ${r.status} · ${r.ms} ms`);
    const falha = r.texto.match(/<faultstring>([\s\S]*?)<\/faultstring>/i);
    if (falha) return console.log('\nFALHA SOAP:', mascarar(falha[1].trim()));

    const x = r.texto;
    const validade = campo(x, 'DataValidade');
    const vence = validade && !isNaN(new Date(validade))
      ? Math.ceil((new Date(validade) - Date.now()) / 86400000)
      : null;

    console.log('');
    console.log('  Status ............. ' + (campo(x, 'Status') === 'true' ? 'true' : 'false'));
    console.log('  Mensagem ........... ' + (mascarar(campo(x, 'Mensagem') || '—')));
    console.log('  Pesquisa feita em .. ' + dataBr(campo(x, 'DataPesquisa')));
    console.log('  Válido até ......... ' + dataBr(validade) +
      (vence === null ? '' : vence < 0 ? `  (VENCIDO há ${-vence} d)` : `  (faltam ${vence} d)`));
    console.log('  Documentos pend. ... ' + (mascarar(campo(x, 'DocumentoPendentes') || '—')));
    console.log('  Pesq. complementar . ' + (mascarar(campo(x, 'PesquisaComplementar') || '—')));
    console.log('  Código retorno ..... ' + (campo(x, 'CodigoRetorno') || '—'));
    console.log('  Código pesquisa .... ' + (campo(x, 'CodigoPesquisa') || '—'));
  },

  // Método V1: só CPF no corpo, nenhum CNPJ (conforme manual CAP 7, pág. 29).
  async motoristav1(cpf) {
    const url = alvoPerfil();
    cpf = cpf || env.BR_TESTE_CPF;
    console.log(`ConsultarMotorista (V1) · cpf ${cpfMascarado(cpf)}\n`);
    const r = await chamar({
      url, ns: NS_PERFIL, acao: 'http://tempuri.org/ConsultarMotorista',
      corpo: `<ConsultarMotorista xmlns="${NS_PERFIL}">` +
        `<cpf>${esc(soDigitos(cpf))}</cpf>` +
        '</ConsultarMotorista>',
    });
    console.log(`HTTP ${r.status} · ${r.ms} ms`);
    const falha = r.texto.match(/<faultstring>([\s\S]*?)<\/faultstring>/i);
    if (falha) return console.log('\nFALHA SOAP:', mascarar(falha[1].trim()));
    const x = r.texto;
    const validade = campo(x, 'DataValidade');
    const vence = validade && !isNaN(new Date(validade))
      ? Math.ceil((new Date(validade) - Date.now()) / 86400000) : null;
    console.log('');
    console.log('  Status ............. ' + (campo(x, 'Status') === 'true' ? 'APTO (true)' : 'NÃO apto (false)'));
    console.log('  Mensagem ........... ' + (mascarar(campo(x, 'Mensagem') || '—')));
    console.log('  Pesquisa feita em .. ' + dataBr(campo(x, 'DataPesquisa')));
    console.log('  Válido até ......... ' + dataBr(validade) +
      (vence === null ? '' : vence < 0 ? `  (VENCIDO há ${-vence} d)` : `  (faltam ${vence} d)`));
    console.log('  Código pesquisa .... ' + (campo(x, 'CodigoPesquisa') || '—'));
    console.log('  Código retorno ..... ' + (campo(x, 'CodigoRetorno') || '—'));
  },

  async veiculo(placa) {
    const url = alvoPerfil();
    placa = placa || env.BR_TESTE_PLACA;
    console.log(`ConsultarVeiculoV5 · placa ${placa}\n`);
    mostrar(await chamar({
      url, ns: NS_PERFIL, acao: 'http://tempuri.org/ConsultarVeiculoV5',
      corpo: `<ConsultarVeiculoV5 xmlns="${NS_PERFIL}">` +
        `<placa>${esc(placa)}</placa>` +
        `<cnpjEmpresaFaturamento>${esc(env.BR_CNPJ_TRANSPORTADOR)}</cnpjEmpresaFaturamento>` +
        '</ConsultarVeiculoV5>',
    }));
  },
};

/** Escolhe o endpoint de perfil conforme BR_AMBIENTE, com trava em produção. */
function alvoPerfil() {
  const amb = (env.BR_AMBIENTE || 'homologacao').toLowerCase();
  if (amb === 'producao') {
    if (env.BR_PERMITIR_PRODUCAO !== 'true') {
      console.error(
        'BR_AMBIENTE=producao sem BR_PERMITIR_PRODUCAO=true.\n' +
        'Produção só com autorização explícita: acrescente a linha no .env.'
      );
      process.exit(1);
    }
    console.log('ATENÇÃO: chamando PRODUÇÃO.\n');
    return env.BR_PERFIL_PRODUCAO;
  }
  return amb === 'testes' ? env.BR_PERFIL_TESTES : env.BR_PERFIL_HOMOLOGACAO;
}

// ---------------------------------------------------------------- main
const [qual, ...resto] = process.argv.slice(2);
if (!SO_LEITURA) {
  console.error('BR_SOMENTE_LEITURA está false. Este script só faz consulta — ajuste o .env.');
  process.exit(1);
}
if (!qual || !testes[qual]) {
  console.log('Use: node "API_Brk/testar.js" <limite|motorista|veiculo> [valor]');
  process.exit(qual ? 1 : 0);
}
testes[qual](...resto).catch((e) => {
  console.error('ERRO:', mascarar(e && e.message ? e.message : e));
  process.exit(1);
});
