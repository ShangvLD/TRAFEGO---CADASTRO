/**
 * OpenTech SGR — teste de integração SOAP, SOMENTE CONSULTA.
 *
 * SEM REDE (leem só o WSDL guardado em wsdl/, servem de manual):
 *   node "API_Opentech/testar.js" metodos [filtro]      lista as operações
 *   node "API_Opentech/testar.js" ajuda <metodo>        campos de entrada e saída
 *
 * COM REDE (só se o .env estiver preenchido e OT_PERMITIR_PRODUCAO=true):
 *   node "API_Opentech/testar.js" checklist <placa>
 *
 * Nenhuma dependência: usa fetch nativo do Node 18+.
 * Não gera AE, não cancela, não insere. A lista de operações liberadas vive em
 * opentech-cliente.js (OPERACOES_PERMITIDAS) e é fechada.
 * Nunca imprime a chave de acesso.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { criar, OPERACOES_PERMITIDAS } = require('./opentech-cliente');

const WSDL = path.join(__dirname, 'wsdl', 'sgropentech.wsdl.xml');

function lerWsdl() {
  if (!fs.existsSync(WSDL)) { console.error('Falta wsdl/sgropentech.wsdl.xml.'); process.exit(1); }
  return fs.readFileSync(WSDL, 'utf8');
}

const operacoes = (x) => [...new Set([...x.matchAll(/<wsdl:operation name="([^"]+)"/g)].map((m) => m[1]))].sort();

/** Campos (nome:tipo) do elemento de entrada/saída de uma operação. */
function campos(x, nomeElemento) {
  const m = x.match(new RegExp(`<s:element name="${nomeElemento}">([\\s\\S]*?)</s:element>\\s*(?=<s:element name=|<s:complexType name=|</s:schema>)`));
  if (!m) return null;
  return [...m[1].matchAll(/<s:element[^>]*?name="([^"]+)"[^>]*?type="([^"]+)"/g)].map((e) => [e[1], e[2]]);
}

const comandos = {
  metodos(filtro) {
    const x = lerWsdl();
    let ops = operacoes(x);
    const total = ops.length;
    if (filtro) ops = ops.filter((o) => o.toLowerCase().includes(String(filtro).toLowerCase()));
    ops.forEach((o) => console.log((OPERACOES_PERMITIDAS[o] ? '[liberada]  ' : '            ') + o));
    console.log(`\n${ops.length} de ${total} operações${filtro ? ` com "${filtro}"` : ''}. [liberada] = este cliente pode chamar.`);
  },

  ajuda(op) {
    if (!op) { console.error('Use: ajuda <metodo>'); process.exit(1); }
    const x = lerWsdl();
    const nome = operacoes(x).find((o) => o.toLowerCase() === String(op).toLowerCase());
    if (!nome) { console.error(`Operação "${op}" não existe no WSDL. Use "metodos ${op}" para procurar.`); process.exit(1); }
    const ent = campos(x, nome);
    const sai = campos(x, nome + 'Response');
    console.log(`${nome}   (SOAPAction http://tempuri.org/${nome})`);
    console.log(OPERACOES_PERMITIDAS[nome] ? 'Situação: LIBERADA para consulta neste cliente.\n' : 'Situação: NÃO liberada — este cliente recusa a chamada.\n');
    console.log(`Entrada (${ent ? ent.length : 0} campos):`);
    (ent || []).forEach(([n, t]) => console.log(`  ${n.padEnd(26)} ${t}`));
    console.log('\nSaída:');
    (sai || []).forEach(([n, t]) => console.log(`  ${n.padEnd(26)} ${t}`));
    console.log('\nO WSDL só traz nome e tipo. O significado de cada campo está no manual da OpenTech.');
  },

  async checklist(placa) {
    const ot = criar();
    console.log(`sgrCheckListConsulta · placa ${placa || '(vazia)'}\n`);
    const r = await ot.consultarChecklist({ placa: placa || process.env.OT_TESTE_PLACA });
    if (r.origem === 'erro') { console.log('RECUSADO/ERRO:', ot.mascarar(r.erro)); process.exitCode = 1; return; }
    console.log(`  Origem ............. ${r.origem}${r.aviso ? '  (' + ot.mascarar(r.aviso) + ')' : ''}`);
    console.log(`  Endereço usado ..... ${r.endereco || '—'}`);
    console.log(`  HTTP ............... ${r.httpStatus || '—'}`);
    if (r.falhaSoap) return console.log('  FALHA SOAP ......... ' + r.falhaSoap);
    console.log(`  ReturnID ........... ${r.returnId == null ? '—' : r.returnId}`);
    console.log(`  ReturnDescription .. ${r.descricao || '—'}`);
    console.log(`  ReturnKey .......... ${r.chaveRetorno || '—'}`);
    console.log('\n  O significado dos códigos de ReturnID está no manual; aqui só se mostra o que veio.');
  },
};

const [qual, ...resto] = process.argv.slice(2);
if (!qual || !comandos[qual]) {
  console.log('Use: node "API_Opentech/testar.js" <metodos|ajuda|checklist> [valor]');
  process.exit(qual ? 1 : 0);
}
Promise.resolve(comandos[qual](...resto)).catch((e) => {
  console.error('ERRO:', e && e.message ? e.message : e);
  process.exit(1);
});
