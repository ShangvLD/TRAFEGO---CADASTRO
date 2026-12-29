/* ============================================================================
   Acompanhamento de pesquisa (BrasilRisk)

   Responde, para cada motorista: a análise de perfil na BRK está válida? até
   quando? vai vencer? está em andamento? travou? — para o Tráfego agir ANTES
   de o motorista ficar impedido, e não na hora do embarque.

   NÃO CONFUNDIR com src/pesquisas.js, que trata dos TIPOS de pesquisa de um
   cadastro (completo, renovação...). Aqui o assunto é a resposta da BRK.

   ----------------------------------------------------------------------------
   AS REGRAS QUE PROTEGEM O ACESSO (o pedido: não usufruir demais e sermos
   bloqueados pela BRK)

     1. CACHE PRIMEIRO. A análise vale cerca de um ano. A resposta fica em
        pesquisa_brk e abrir uma tela lê DAÍ. Este módulo nunca consulta a BRK
        por conta própria: só quando alguém pede (consultar) ou quando o cache
        pede revalidação (ver precisaConsultar).
     2. FREIO NO BANCO. O limite de ritmo conta chamadas em
        pesquisa_brk_chamadas, e não em memória: no Vercel cada requisição pode
        cair numa instância diferente, e contador em memória não contaria nada.
     3. SÓ LEITURA. Consulta; não cadastra nem renova pesquisa.
     4. DESLIGADO POR PADRÃO. Sem BR_ATIVA=true, nenhuma chamada sai. Subir
        este código para produção sem configurar nada não fala com a BRK.

   ----------------------------------------------------------------------------
   O QUE A BRK DEVOLVE (manual "WebService CAP 7", ConsultarMotorista, pág. 31)

     CodigoRetorno  significado                          como tratamos
     1              motorista não existe ou está vencido sem_pesquisa
     2              pesquisa em andamento                em_andamento
     3              problemas com cadastro               pendencia
     4              problemas SIPA                       pendencia
     5              apto                                 valida / vence_em_breve / vencida
     6              erro inesperado                      NÃO é resposta: não vira cache
     7              sem viagens suficientes (PGR)        pendencia
     8              cadastrado com sucesso               (só do método de cadastro)

   O código 6 é o que a BRK devolve para "CPF inválido" e similares: é erro da
   chamada, não opinião sobre o motorista. Gravá-lo como "não apto" faria um
   erro nosso virar reprovação de um motorista que ninguém avaliou.

   "SEM DADO NUNCA VIRA ZERO": motorista nunca consultado, ou cuja consulta não
   teve resposta conclusiva, é 'sem_dado' — nunca 'vencida' nem 'não apto'.

   CPF: gravado só com dígitos (chave) e NUNCA registrado em log. A LISTA da
   tela Pesquisa GR recebe também o CPF inteiro (campo `cpf`, formatado):
   decisão de 18/12/2026 — "na página o CPF não pode estar mascarado, eles usam
   para os cadastros" (o time copia para o Datapar e as gerenciadoras). A
   consulta individual e as mensagens de erro continuam só com o mascarado, e
   a tela age sempre pelo id do condutor: o CPF não vai para URL.
   ========================================================================== */

'use strict';

const { apenasDigitos, cpfValido, normalizarPlaca } = require('./validacao');

const NS = 'http://tempuri.org/';
const URL_PADRAO = 'https://analisedeperfil.brasilrisk.com.br/service.asmx';

const DIAS_AVISO = 30; // "vence em breve": faltam até 30 dias

// ---------------------------------------------------------------------------
// As situações que a tela mostra, em ordem de urgência. Cada motorista cai em
// EXATAMENTE uma — é o que faz os totais fecharem.
// ---------------------------------------------------------------------------
const SITUACOES = [
  { id: 'pendencia', rotulo: 'Pendência na BRK', tom: 'erro', ordem: 1,
    ajuda: 'A BRK apontou problema no cadastro, no SIPA ou falta de viagens. Entrar em contato com a central de análise de perfil.' },
  { id: 'vencida', rotulo: 'Vencida', tom: 'erro', ordem: 2,
    ajuda: 'A validade da análise passou. Solicitar nova pesquisa.' },
  { id: 'sem_pesquisa', rotulo: 'Sem pesquisa válida', tom: 'erro', ordem: 3,
    ajuda: 'A BRK não tem o motorista ou a análise dele venceu. Solicitar a pesquisa.' },
  { id: 'vence_em_breve', rotulo: 'Vence em breve', tom: 'atencao', ordem: 4,
    ajuda: `Faltam ${DIAS_AVISO} dias ou menos para a análise vencer.` },
  { id: 'em_andamento', rotulo: 'Pesquisa em andamento', tom: 'andamento', ordem: 5,
    ajuda: 'A central de análise de perfil está pesquisando. Aguardar o prazo.' },
  { id: 'valida', rotulo: 'Válida', tom: 'ok', ordem: 6,
    ajuda: 'Apto, com validade acima do prazo de aviso.' },
  { id: 'sem_dado', rotulo: 'Sem consulta', tom: 'neutro', ordem: 7,
    ajuda: 'Ainda não consultado na BRK, ou a última consulta não teve resposta conclusiva. Não significa reprovado.' },
];
const SITUACAO = Object.fromEntries(SITUACOES.map((s) => [s.id, s]));

// Códigos que a BRK DOCUMENTA como resposta sobre o motorista. Só estes viram cache.
const CODIGOS_CONCLUSIVOS = new Set(['1', '2', '3', '4', '5', '7']);

// ---------------------------------------------------------------------------
// Auxiliares puros (exportados para teste)
// ---------------------------------------------------------------------------

/** ***.456.789-** — o formato que a tela mostra. */
function cpfMascarado(cpf) {
  const d = apenasDigitos(cpf);
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : '***';
}

/** 000.000.000-00 — o CPF inteiro, como o time copia para as gerenciadoras. */
function cpfFormatado(cpf) {
  const d = apenasDigitos(cpf);
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : null;
}

/** Tira qualquer CPF (com ou sem pontuação) de um texto livre. */
function mascararTexto(txt) {
  return String(txt == null ? '' : txt)
    .replace(/\b(\d{3})\.?(\d{3})\.?(\d{3})-?(\d{2})\b/g, (_, a, b, c) => `***.${b}.${c}-**`);
}

/** '2027-02-17T00:00:00' → '2027-02-17'. Data ilegível vira null: "sem data" nunca vira hoje. */
function soData(valor) {
  if (valor == null) return null;
  const m = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
    ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** O dia de hoje no fuso de São Paulo, AAAA-MM-DD. É o dia que o Tráfego vive. */
function diaSP(data) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(data);
}

/** Diferença em dias inteiros entre duas datas AAAA-MM-DD (b - a). */
function diasEntre(a, b) {
  const t = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(b) - t(a)) / 86400000);
}

const fmtUtc = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
const lerUtc = (s) => new Date(String(s).replace(' ', 'T') + 'Z');

/**
 * Em qual situação o motorista está, a partir do que a BRK respondeu.
 * @param reg  linha de pesquisa_brk, ou null/undefined se nunca foi consultado
 */
function classificar(reg, agora = new Date(), diasAviso = DIAS_AVISO) {
  if (!reg) return { situacao: 'sem_dado', venceEmDias: null };

  const cod = reg.codigo_retorno == null ? null : String(reg.codigo_retorno);
  const validade = soData(reg.data_validade);
  const dias = validade ? diasEntre(diaSP(agora), validade) : null;

  if (cod === '1') return { situacao: 'sem_pesquisa', venceEmDias: null };
  if (cod === '2') return { situacao: 'em_andamento', venceEmDias: null };
  if (cod === '3' || cod === '4' || cod === '7') return { situacao: 'pendencia', venceEmDias: null };

  if (cod === '5' || reg.apto === true) {
    // Apto SEM data de validade: não dá para afirmar até quando vale. É falta de
    // dado, e não "vencida" nem "válida".
    if (dias === null) return { situacao: 'sem_dado', venceEmDias: null };
    if (dias < 0) return { situacao: 'vencida', venceEmDias: dias };
    if (dias <= diasAviso) return { situacao: 'vence_em_breve', venceEmDias: dias };
    return { situacao: 'valida', venceEmDias: dias };
  }

  // Não apto com um código que não conhecemos: pede olho humano, não é "sem dado".
  if (reg.apto === false) return { situacao: 'pendencia', venceEmDias: null };
  return { situacao: 'sem_dado', venceEmDias: null };
}

/**
 * Monta o registro público da OpenTech (tela Pesquisa GR) a partir de uma linha
 * do cache pesquisa_opentech. Reaproveita classificar() dando-lhe um codigo_retorno
 * sintetizado a partir da situação de texto, para a situação cair no mesmo balde
 * da BRK (valida / vence_em_breve / vencida / sem_pesquisa / pendencia / sem_dado).
 */
function registroOpentech(row, agora = new Date()) {
  if (!row) return null;
  const apto = row.apto === true || row.apto === 1 || row.apto === 't' || row.apto === 'true'
    ? true
    : (row.apto === false || row.apto === 0 || row.apto === 'f' || row.apto === 'false' ? false : null);
  const sit = String(row.situacao || '').trim();
  /* A OpenTech só dá validade de verdade quando o status é "Validado". Em
     "Insuficiente" (e qualquer outro que não seja validado) ela devolve a DATA
     DE HOJE como placeholder — não é "vence hoje", é falta de aprovação. Por
     isso: validado → usa a validade real; "sem pesquisa" → sem pesquisa; todo o
     resto (Insuficiente, Reprovado, Bloqueado…) → pendência, ignorando a data. */
  const semPesquisa = /sem\s*pesquisa/i.test(sit);
  const validado = apto === true || /validad|aprovad|liberad|^apto\b/i.test(sit);
  const codigo = !sit ? null : (semPesquisa ? '1' : (validado ? '5' : '3'));
  // Validade só vale quando o status é validado; nos outros, a data é placeholder.
  const validadeReal = codigo === '5' ? (row.data_validade || null) : null;
  const c = classificar({ apto, data_validade: validadeReal, codigo_retorno: codigo }, agora);
  const s = SITUACAO[c.situacao];
  return {
    situacao: c.situacao,
    situacao_rotulo: s.rotulo,
    tom: s.tom,
    vence_em_dias: c.venceEmDias,
    apto,
    situacao_servico: row.situacao || null, // o texto cru da OpenTech ("Validado", "Insuficiente", "SEM PESQUISA")
    placa_consultada: row.placa_consultada || null,
    data_pesquisa: row.data_pesquisa || null,
    data_validade: validadeReal, // null quando não é "Validado" (a data vinda seria placeholder de hoje)
    consultado_em: row.consultado_em || null,
    consultado_por: row.consultado_por || null,
  };
}

/**
 * Monta o registro público da BRK de VEÍCULO (tela Pesquisa GR) a partir de uma
 * linha do cache pesquisa_brk_veiculos. A resposta da BRK para veículo tem a
 * MESMA forma da de motorista (codigo_retorno/apto/data_validade), então
 * classificar() já serve direto — cai no mesmo balde (valida / vence_em_breve /
 * vencida / sem_pesquisa / pendencia / em_andamento / sem_dado).
 */
function registroBrkVeiculo(row, agora = new Date()) {
  if (!row) return null;
  const c = classificar(row, agora);
  const s = SITUACAO[c.situacao];
  return {
    situacao: c.situacao,
    situacao_rotulo: s.rotulo,
    tom: s.tom,
    vence_em_dias: c.venceEmDias,
    apto: row.apto == null ? null : row.apto,
    mensagem: row.mensagem || null,
    codigo_retorno: row.codigo_retorno == null ? null : row.codigo_retorno,
    codigo_pesquisa: row.codigo_pesquisa || null,
    data_pesquisa: row.data_pesquisa || null,
    data_validade: row.data_validade || null,
    consultado_em: row.consultado_em || null,
    consultado_por: row.consultado_por || null,
  };
}

/**
 * Vale ir à BRK de novo? Só quando o que temos pode ter MUDADO.
 *  - nunca consultado ........................ sim
 *  - apto, longe de vencer ................... NÃO (vale ~1 ano)
 *  - apto, faltando ≤ margem (15 d) ou vencido  sim
 *  - em andamento ............................ a cada 6 h (muda quando a central termina)
 *  - sem pesquisa / pendência ................ a cada 24 h
 */
function precisaConsultar(reg, agora = new Date(), cfg = {}) {
  const margemDias = cfg.margemDias == null ? 15 : cfg.margemDias;
  const andamentoMs = (cfg.andamentoHoras == null ? 6 : cfg.andamentoHoras) * 3600000;
  const pendenciaMs = (cfg.pendenciaHoras == null ? 24 : cfg.pendenciaHoras) * 3600000;

  if (!reg) return true;
  const { situacao, venceEmDias } = classificar(reg, agora);
  const idade = agora.getTime() - lerUtc(reg.consultado_em).getTime();

  if (situacao === 'valida') return false;
  if (situacao === 'vence_em_breve') return venceEmDias <= margemDias;
  if (situacao === 'vencida') return idade >= pendenciaMs;
  if (situacao === 'em_andamento') return idade >= andamentoMs;
  if (situacao === 'sem_pesquisa' || situacao === 'pendencia') return idade >= pendenciaMs;
  return true; // sem_dado
}

/** Lê os campos do XML de resposta. */
/* ---- Proprietário que acompanhou o motorista no Forms ----------------------
   O texto do Forms é "RÓTULO: valor | RÓTULO: valor" (o mesmo que
   camposDoDetalhe() lê em src/solicitacoes.js). Vale a solicitação MAIS NOVA
   de cada CPF que tenha proprietário preenchido: é quem acompanha hoje. */
const VAZIO_FORMS = /^(\.|-|--|n\/a|na)$/i; // o Forms aceitava essas respostas como "nada"
function camposDoForms(detalhes) {
  const mapa = {};
  for (const parte of String(detalhes || '').split('|')) {
    const i = parte.indexOf(':');
    if (i < 0) continue;
    const rot = parte.slice(0, i).trim().toUpperCase();
    if (rot) mapa[rot] = parte.slice(i + 1).trim();
  }
  return mapa;
}
const util = (v) => { const t = String(v == null ? '' : v).trim(); return t && !VAZIO_FORMS.test(t) ? t : null; };
/** { cpfSóDígitos: proprietário } a partir das respostas, já da mais nova para a mais antiga. */
function proprietariosPorCpf(respostas) {
  const mapa = {};
  for (const r of respostas || []) {
    const c = camposDoForms(r.detalhes);
    const cpf = apenasDigitos(c['CPF'] || c['CPF DO CONDUTOR'] || '');
    const prop = util(c['PROPRIETÁRIO']) || util(c['PROPRIETARIO']);
    if (cpf.length === 11 && prop && !mapa[cpf]) mapa[cpf] = prop.replace(/\s+/g, ' ');
  }
  return mapa;
}

/* ---- Motoristas que vieram no Forms (um por CPF válido) --------------------- */
/** { cpf: { nome, solicitacoes, ultima } }, respostas da mais nova para a mais antiga. */
function motoristasDoForms(respostas) {
  const mapa = {};
  for (const r of respostas || []) {
    const c = camposDoForms(r.detalhes);
    const cpf = apenasDigitos(c['CPF'] || c['CPF DO CONDUTOR'] || '');
    if (!cpfValido(cpf)) continue; // CPF digitado errado não vira motorista novo
    const nome = util(c['CONDUTOR']) || util(c['NOME DO CONDUTOR']) || util(c['NOME']);
    const m = mapa[cpf] || (mapa[cpf] = { nome: null, solicitacoes: 0, ultima: r.criado_em || null });
    m.solicitacoes += 1;
    if (!m.nome && nome) m.nome = nome.replace(/\s+/g, ' ');
  }
  return mapa;
}

/** Dono do veículo de quem é frota: a própria transportadora (21/12/2026). */
const PROPRIETARIO_FROTA = 'JOMED TRANSPORTES';

/* ---- Vínculo a partir da "Classificação" do Datapar ------------------------
   No WR o vínculo está na classificação ("13 - MOTORISTA TERCEIRO",
   "15 - MOTORISTA AGREGADO", "19 - MOTORISTA FROTA", "52 - MOTORISTA FROTA -
   INTERNA | LEVE", "12 - MOTORISTA CANDIDATO EM AVALIAÇÃO"...); o "Tipo" só diz
   MOTORISTA / OUTROS CONDUTORES / FUNCIONÁRIO INTERNO. Só reconhece o que é
   inequívoco; o resto (PX, manobrista...) fica sem vínculo e o texto original
   aparece no detalhe — ninguém some da tela.
   "34 - MOTORISTA DESLIGADO" é a exceção: conta como TERCEIRO (decisão do
   Victor, 18/12/2026) — está ATIVO no Datapar, sem vínculo de frota/agregado. */
function vinculoDoDatapar(classificacao) {
  const t = String(classificacao || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  if (/AGREGAD/.test(t)) return 'agregado';
  if (/TERCEIR/.test(t)) return 'terceiro';
  if (/FROTA/.test(t)) return 'frota';
  if (/CANDIDATO/.test(t)) return 'candidato';
  if (/DESLIG/.test(t)) return 'terceiro';
  return null;
}

/* ---- Classe do veículo (cavalo / carreta) ----------------------------------
   Regra do Tráfego (Victor, 28/12/2026): carreta = reboque/carreta/conjunto/
   container/semi; todo o resto (tracionadores, trucks, tocos, outros
   automotores) entra em CAVALO. Mesmo critério da RPC opentech_proxima_leva_veiculos. */
function classeDoVeiculo(tipo) {
  const t = String(tipo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  return /REBOQUE|CARRETA|CONJUNTO|CONTAINER|SEMI/.test(t) ? 'carreta' : 'cavalo';
}

/** Vínculo a partir do DSVINCULO que a OpenTech devolve no bloco do veículo. */
function vinculoDoOpentech(dsVinculo) {
  const t = String(dsVinculo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  if (/AGREGAD/.test(t)) return 'agregado';
  if (/TERCEIR/.test(t)) return 'terceiro';
  if (/FROTA/.test(t)) return 'frota';
  return null;
}

/* Vínculo do veículo pela coluna "Classificação" do WR, que traz "TIPO - VÍNCULO"
   (ex.: "CAVALO MECANICO - TERCEIRO", "SEMI-REBOQUE - PROPRIO", "TRUCK - FROTA").
   Próprio é Jomed (frota). Locado/interno/manobra/apoio/adm/diretoria também são
   operados pela Jomed → frota.
   COMODATO é uma classificação À PARTE (Victor, 29/12/2026): o veículo é de
   TERCEIRO (60 placas, 25 donos diferentes — TRANSTOP, FHC...), cedido em comodato
   e operado pela Jomed. Não é frota (não é da casa) nem se mistura com ela. */
function vinculoDoVeiculo(classificacao) {
  const t = String(classificacao || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  if (/AGREGAD/.test(t)) return 'agregado';
  if (/TERCEIR/.test(t)) return 'terceiro';
  if (/COMODATO/.test(t)) return 'comodato';
  if (/PROPRIO|FROTA|LOCAD|INTERNO|MANOBRA|APOIO|ADM|DIRETORIA/.test(t)) return 'frota';
  return null;
}

/* Tipo do veículo pela coluna "Frota" do WR, que traz "CÓDIGO - TIPO"
   (ex.: "1 - CAVALO MECÂNICO", "10 - CAVALO MECÂNICO TRUCADO", "6 - SEMI-REBOQUE | BAU").
   Tira só o código e devolve o texto do tipo. */
function tipoDoVeiculo(frota) {
  const s = String(frota || '').replace(/^\s*\d+\s*-\s*/, '').replace(/\s+/g, ' ').trim();
  return s || null;
}

/* Faixa de idade do veículo pelo ano de fabricação do WR. Rótulos escolhidos para
   ordenarem sozinhos em ordem alfabética (05 < 06 < 11 < 16 < Sem). */
function idadeDoVeiculo(ano) {
  const a = parseInt(String(ano == null ? '' : ano).slice(0, 4), 10);
  if (!a || a < 1950 || a > 2100) return 'Sem ano';
  const idade = new Date().getFullYear() - a;
  if (idade <= 5) return '05 anos ou menos';
  if (idade <= 10) return '06 a 10 anos';
  if (idade <= 15) return '11 a 15 anos';
  return '16 anos ou mais';
}

/* ---- Cavalos e carretas que vieram no Forms ---------------------------------
   Toda solicitação do Forms tem "PLACA CAVALO", "PLACA CARRETA" e um só
   "PROPRIETÁRIO" (o dono do conjunto naquela solicitação). Daqui sai:
     - por placa: a quem pertence (o proprietário da solicitação MAIS NOVA que
       tem proprietário), os motoristas que vieram com ela e as placas que
       formaram conjunto com ela (cavalo <-> carreta);
     - por CPF: os cavalos e as carretas do motorista, da mais nova para a mais
       antiga.
   Não há pesquisa de placa integrada em gerenciadora nenhuma: isto é cadastro,
   não situação de pesquisa. */
const PLACA_NO_TEXTO = /[A-Z]{3}[\s-]?\d[A-Z0-9]\d{2}/;
/** A primeira placa legível do texto (normalizada, sem hífen), ou null. */
function placaDoForms(v) {
  const m = String(v == null ? '' : v).toUpperCase().match(PLACA_NO_TEXTO);
  return m ? normalizarPlaca(m[0]) : null;
}
const juntar = (lista, v) => { if (v && !lista.includes(v)) lista.push(v); };
/**
 * respostas: da mais nova para a mais antiga (a ordem de respostasDoForms).
 * Devolve { veiculos: { cavalo: [...], carreta: [...] }, porCpf: { cpf: { cavalos, carretas } } }
 * com as placas ainda normalizadas (quem mostra formata).
 */
function veiculosDoForms(respostas) {
  const mapa = { cavalo: new Map(), carreta: new Map() };
  const porCpf = {};
  for (const r of respostas || []) {
    const c = camposDoForms(r.detalhes);
    const cpf = apenasDigitos(c['CPF'] || c['CPF DO CONDUTOR'] || '');
    const nome = util(c['CONDUTOR']) || util(c['NOME DO CONDUTOR']) || util(c['NOME']);
    const prop = util(c['PROPRIETÁRIO']) || util(c['PROPRIETARIO']);
    const placas = { cavalo: placaDoForms(c['PLACA CAVALO']), carreta: placaDoForms(c['PLACA CARRETA']) };
    for (const tipo of ['cavalo', 'carreta']) {
      const placa = placas[tipo];
      if (!placa) continue;
      let v = mapa[tipo].get(placa);
      if (!v) {
        v = { placa, tipo, proprietario: null, motoristas: [], pares: [], solicitacoes: 0,
          ultima_solicitacao: r.criado_em || null };
        mapa[tipo].set(placa, v);
      }
      v.solicitacoes += 1;
      if (!v.proprietario && prop) v.proprietario = prop.replace(/\s+/g, ' ');
      if (cpf.length === 11 && !v.motoristas.some((m) => m.cpf === cpf)) {
        v.motoristas.push({ cpf, nome: nome ? nome.replace(/\s+/g, ' ') : null });
      }
      juntar(v.pares, placas[tipo === 'cavalo' ? 'carreta' : 'cavalo']);
      if (cpf.length === 11) {
        const d = porCpf[cpf] || (porCpf[cpf] = { cavalos: [], carretas: [] });
        juntar(tipo === 'cavalo' ? d.cavalos : d.carretas, placa);
      }
    }
  }
  return { veiculos: { cavalo: [...mapa.cavalo.values()], carreta: [...mapa.carreta.values()] }, porCpf };
}

const campo = (xml, nome) => {
  const m = String(xml).match(new RegExp(`<${nome}[^>]*>([\\s\\S]*?)</${nome}>`, 'i'));
  if (!m) return null;
  const v = m[1].trim();
  return v === '' ? null : v;
};

/** Interpreta a resposta SOAP. 'conclusiva' = vale gravar no cache. */
function interpretar(texto) {
  const falha = campo(texto, 'faultstring');
  if (falha) return { conclusiva: false, erro: mascararTexto(falha) };

  const codigo = campo(texto, 'CodigoRetorno');
  const apto = campo(texto, 'Status') === 'true';
  const dados = {
    apto,
    mensagem: mascararTexto(campo(texto, 'Mensagem')),
    codigo_retorno: codigo,
    codigo_pesquisa: campo(texto, 'CodigoPesquisa'),
    data_pesquisa: soData(campo(texto, 'DataPesquisa')),
    data_validade: soData(campo(texto, 'DataValidade')),
  };
  // Conclusiva = a BRK falou DO MOTORISTA com um código que ela documenta. Falha
  // de autenticação, código 6 (erro) ou resposta sem código ficam de fora.
  dados.conclusiva = codigo != null && CODIGOS_CONCLUSIVOS.has(String(codigo));
  if (!dados.conclusiva) dados.erro = dados.mensagem || 'resposta sem código de retorno conhecido';
  return dados;
}

// ---------------------------------------------------------------------------
// Transporte (BRK de verdade) e repositório (banco de verdade) — ambos
// injetáveis, para testar as travas sem BRK e sem banco.
// ---------------------------------------------------------------------------
function transporteReal(env) {
  return async function chamar({ url, corpo, timeoutMs }) {
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const envelope =
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
      `<soap:Header><Credenciais xmlns="${NS}"><Usuario>${esc(env.BR_LOGIN)}</Usuario>` +
      `<Senha>${esc(env.BR_SENHA)}</Senha></Credenciais></soap:Header>` +
      `<soap:Body>${corpo}</soap:Body></soap:Envelope>`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: NS + 'ConsultarMotorista' },
        body: envelope,
        signal: ctrl.signal,
      });
      return { status: r.status, texto: await r.text() };
    } finally { clearTimeout(t); }
  };
}

function repositorioSql() {
  const db = require('./db'); // só aqui: quem injeta o próprio repositório não precisa de banco
  return {
    async obter(cpf) {
      return (await db.prepare('SELECT * FROM pesquisa_brk WHERE cpf = ?').get(cpf)) || null;
    },
    async salvar(cpf, d, por, quando) {
      await db.prepare(
        `INSERT INTO pesquisa_brk
           (cpf, apto, mensagem, codigo_retorno, codigo_pesquisa, data_pesquisa, data_validade, consultado_em, consultado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (cpf) DO UPDATE SET
           apto = excluded.apto, mensagem = excluded.mensagem,
           codigo_retorno = excluded.codigo_retorno, codigo_pesquisa = excluded.codigo_pesquisa,
           data_pesquisa = excluded.data_pesquisa, data_validade = excluded.data_validade,
           consultado_em = excluded.consultado_em, consultado_por = excluded.consultado_por`
      ).run(cpf, d.apto, d.mensagem, d.codigo_retorno, d.codigo_pesquisa, d.data_pesquisa, d.data_validade, quando, por || null);
    },
    async chamadasDesde(corte) {
      const r = await db.prepare('SELECT COUNT(*) AS n, MAX(em) AS ultima FROM pesquisa_brk_chamadas WHERE em >= ?').get(corte);
      return { n: Number(r && r.n) || 0, ultima: (r && r.ultima) || null };
    },
    async abrirChamada(em, por) {
      const r = await db.prepare('INSERT INTO pesquisa_brk_chamadas (em, por, resultado) VALUES (?, ?, ?) RETURNING id').run(em, por || null, 'enviada');
      return r && (r.lastInsertRowid || r.id);
    },
    async fecharChamada(id, resultado) {
      if (id == null) return;
      await db.prepare('UPDATE pesquisa_brk_chamadas SET resultado = ? WHERE id = ?').run(resultado, id);
    },
    async condutores() {
      return db.prepare(
        `SELECT c.id AS condutor_id, c.cpf, c.nome,
                p.apto, p.mensagem, p.codigo_retorno, p.codigo_pesquisa,
                p.data_pesquisa, p.data_validade, p.consultado_em, p.consultado_por
           FROM condutores c
           LEFT JOIN pesquisa_brk p ON p.cpf = c.cpf
          ORDER BY c.nome`
      ).all();
    },
    /** O texto do Forms de cada solicitação (terceiro, agregado, candidato),
        da mais nova para a mais antiga. Serve para achar o proprietário que
        acompanhou o motorista: não existe coluna própria para isso. */
    async respostasDoForms() {
      const tabelas = require('./modulos').MODULOS.map((m) => m.tabela);
      const sql = tabelas.map((t) => `SELECT '${t}' AS tabela, id, criado_em, detalhes FROM ${t}`).join(' UNION ALL ');
      return db.prepare(`SELECT * FROM (${sql}) AS t ORDER BY criado_em DESC, id DESC`).all();
    },
    /** Anexos ({ nome, url }) de UMA resposta do Forms. A tabela vem da lista
        fixa de módulos, nunca do pedido. */
    async anexosDoForms(tabela, id) {
      const ok = require('./modulos').MODULOS.some((m) => m.tabela === tabela);
      if (!ok) return [];
      const r = await db.prepare(`SELECT anexos FROM ${tabela} WHERE id = ?`).get(id);
      try { const a = JSON.parse((r && r.anexos) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
    },
    /** O módulo (slug) dono de uma tabela de solicitações, pela lista fixa. */
    moduloDaTabela(tabela) {
      const m = require('./modulos').MODULOS.find((x) => x.tabela === tabela);
      return m ? m.slug : null;
    },
    /** Documentos guardados NO PORTAL (formulário nativo) de uma solicitação,
        com link assinado. Sem o comprovante do RDO: é conferência interna. */
    async documentosDaSolicitacao(slug, id) {
      const documentos = require('./documentos');
      const { ehResultadoRdo } = require('./tipos-documento');
      const m = require('./modulos').MODULOS.find((x) => x.slug === slug);
      const rotulos = Object.fromEntries(((m && m.documentosIniciais) || []).map((d) => [d.codigo, d.rotulo]));
      const docs = (await documentos.listar(slug, id)).filter((d) => !ehResultadoRdo(d.tipo));
      return (await documentos.comUrls(docs)).map((d) => ({
        tipo: rotulos[d.tipo] || d.tipo, codigo: d.tipo, nome_arquivo: d.nome_arquivo, nome_original: d.nome_original,
        content_type: d.content_type, tamanho: d.tamanho, url: d.url || null, indisponivel: d.indisponivel || null,
      }));
    },
    /** Todas as respostas guardadas da BRK, para quem não está em condutores. */
    async pesquisasBrk() {
      return db.prepare('SELECT * FROM pesquisa_brk').all();
    },
    /** Respostas guardadas da OpenTech (validade da pesquisa de motorista, por CPF).
        Tabela criada pela migration 005 / coletor da VM, não pelo src/db.js — sem
        ela, lista vazia: a coluna OpenTech mostra "—" e a tela segue igual. */
    async pesquisasOpentech() {
      const t = await db.prepare(
        "SELECT 1 AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pesquisa_opentech'"
      ).get();
      if (!t) return [];
      return db.prepare('SELECT * FROM pesquisa_opentech').all();
    },
    /** Veículos que o robô do WR/Datapar sobe (tabela veiculos_wr, criada pelo
        robô). Só os ATIVOS: é a frota que roda. Sem a tabela, lista vazia e a
        aba de cavalos/carretas segue só com o que veio do Forms. */
    async veiculosDatapar() {
      const t = await db.prepare(
        "SELECT 1 AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'veiculos_wr'"
      ).get();
      if (!t) return [];
      return db.prepare(
        `SELECT placa, tipo_veiculo, marca, modelo, classificacao, proprietario, frota,
                ano_fabricacao, tipo_rastreador, situacao, visto_em
           FROM veiculos_wr
          WHERE upper(trim(situacao)) = 'ATIVA'`
      ).all();
    },
    /** Pesquisa de VEÍCULO guardada da OpenTech (validade por placa). Tabela
        criada pela coleta (Edge Function/coletor), não pelo src/db.js — sem ela,
        lista vazia: a situação do veículo mostra "sem dado" e a tela segue igual. */
    async pesquisasOpentechVeiculos() {
      const t = await db.prepare(
        "SELECT 1 AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pesquisa_opentech_veiculos'"
      ).get();
      if (!t) return [];
      return db.prepare('SELECT * FROM pesquisa_opentech_veiculos').all();
    },
    /** Pesquisa de VEÍCULO guardada da BRK (validade por placa, ConsultarVeiculo).
        Tabela criada pela coleta (Edge Function/coletor), não pelo src/db.js —
        sem ela, lista vazia: a BRK do veículo mostra "sem dado" e a tela segue. */
    async pesquisasBrkVeiculos() {
      const t = await db.prepare(
        "SELECT 1 AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pesquisa_brk_veiculos'"
      ).get();
      if (!t) return [];
      return db.prepare('SELECT * FROM pesquisa_brk_veiculos').all();
    },
    /** Motoristas que o robô do WR/Datapar sobe (tabela motoristas_wr, criada
        pelo robô, não pelo src/db.js). Sem a tabela, lista vazia: a tela segue
        com cadastro + Forms. */
    async motoristasDatapar() {
      const t = await db.prepare(
        "SELECT 1 AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'motoristas_wr'"
      ).get();
      if (!t) return [];
      return db.prepare(
        // ATIVO e "AG. LIBERAÇÃO" (decisão do Victor, 18/12/2026): os em
        // liberação aparecem normalmente, respeitando o vínculo da
        // classificação. Só os INATIVO ficam de fora.
        // uf, municipio, categoria e registrado entraram em 21/12/2026: são os
        // recortes que o Tráfego pediu na tela (de onde o motorista é, que CNH
        // tem, se está registrado). O robô já gravava; ninguém lia.
        `SELECT cpf, nome, tipo, situacao, status_gr, classificacao, centro_custo, visto_em,
                uf, municipio, categoria, registrado
           FROM motoristas_wr
          WHERE upper(trim(situacao)) IN ('ATIVO', 'AG. LIBERAÇÃO')`
      ).all();
    },
    async condutorPorId(id) {
      return (await db.prepare('SELECT id, cpf, nome FROM condutores WHERE id = ?').get(id)) || null;
    },
  };
}

// ---------------------------------------------------------------------------
// O serviço
// ---------------------------------------------------------------------------
function criar(opts = {}) {
  const env = opts.env || process.env;
  const repo = opts.repo || repositorioSql();
  const transporte = opts.transporte || transporteReal(env);
  const agora = opts.agora || (() => new Date());

  const cfg = {
    margemDias: env.BR_MARGEM_DIAS == null ? 15 : Number(env.BR_MARGEM_DIAS),
    andamentoHoras: env.BR_REVERIFICAR_ANDAMENTO_H == null ? 6 : Number(env.BR_REVERIFICAR_ANDAMENTO_H),
    pendenciaHoras: env.BR_REVERIFICAR_PENDENCIA_H == null ? 24 : Number(env.BR_REVERIFICAR_PENDENCIA_H),
  };
  const intervaloMs = Number(env.BR_INTERVALO_MIN_MS || 1500);
  const maxPorJanela = Number(env.BR_MAX_CHAMADAS || 20);
  const janelaMs = Number(env.BR_JANELA_MS || 60000);
  const timeoutMs = Number(env.BR_TIMEOUT_MS || 20000);
  // 5 min por motorista (confirmado pelo Victor em 18/12/2026).
  const cooldownForcarMin = Number(env.BR_COOLDOWN_FORCAR_MIN || 5);
  /* De quantos em quantos minutos a carga automática roda. O Victor definiu
     5 a 10 minutos em 21/12/2026, para quem acompanha uma solicitação ver a
     pesquisa virar válida logo depois de enviar o formulário.
     Fica VAZIO até a carga existir de fato: a tela só promete a próxima
     atualização quando há quem a faça. Ligar = definir BR_CARGA_MIN. */
  const cargaMin = Number(env.BR_CARGA_MIN) > 0 ? Number(env.BR_CARGA_MIN) : null;
  /* Tamanho da leva e ritmo dentro dela: 8 chamadas a 5 s = 40 s no pior
     caso, dentro do maxDuration de 60 s do vercel.json, com folga para a
     BRK demorar. A rodada repete de 5 em 5 min, então isso dá ~2.300
     consultas por dia — muito acima das ~15 de movimento diário.
     O teto de tempo é trava à parte: a rodada para nele mesmo que a fila
     tenha mais gente, e a próxima continua de onde esta parou. */
  const cargaLote = Number(env.BR_CARGA_LOTE || 8);
  const cargaPassoMs = Number(env.BR_CARGA_PASSO_MS || 5000);
  const cargaTempoMs = Number(env.BR_CARGA_TEMPO_MS || 45000);
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const cooldownForcarMs = cooldownForcarMin * 60000;

  const ativa = () => env.BR_ATIVA === 'true' && !!env.BR_LOGIN && !!env.BR_SENHA;

  /** O que a tela recebe. Nunca o CPF inteiro. */
  function publico(cpf, reg, extra = {}) {
    const c = classificar(reg, agora());
    const s = SITUACAO[c.situacao];
    return Object.assign({
      cpf_mascarado: cpfMascarado(cpf),
      situacao: c.situacao,
      situacao_rotulo: s.rotulo,
      tom: s.tom,
      vence_em_dias: c.venceEmDias,
      apto: reg ? reg.apto : null,
      mensagem: reg ? reg.mensagem : null,
      codigo_retorno: reg ? reg.codigo_retorno : null,
      data_pesquisa: reg ? reg.data_pesquisa : null,
      data_validade: reg ? reg.data_validade : null,
      codigo_pesquisa: reg ? reg.codigo_pesquisa || null : null,
      consultado_em: reg ? reg.consultado_em : null,
      consultado_por: reg ? reg.consultado_por || null : null,
    }, extra);
  }

  /** Estourou o ritmo? Devolve o motivo, ou null se pode chamar. */
  async function bloqueioDeRitmo() {
    const t = agora().getTime();
    const { n, ultima } = await repo.chamadasDesde(fmtUtc(new Date(t - janelaMs)));
    if (n >= maxPorJanela) return `teto de ${maxPorJanela} chamadas por ${Math.round(janelaMs / 1000)}s atingido`;
    if (ultima && t - lerUtc(ultima).getTime() < intervaloMs) return `intervalo mínimo de ${intervaloMs}ms entre chamadas não cumprido`;
    return null;
  }

  /**
   * Consulta (ou lê do cache) a situação de UM motorista.
   * Nunca lança por recusa de ritmo, integração desligada ou falha de rede:
   * devolve o que há no cache e explica em `aviso`.
   *
   * @returns { ok, origem: 'cache'|'brk'|'cache-antigo'|'erro', motivo?, aviso?, erro?, ...publico }
   *   motivo (quando não consultou): cpf_invalido | nao_encontrado | desligada | ritmo | rede | inconclusiva
   */
  async function consultar(cpfBruto, { forcar = false, por = null } = {}) {
    const cpf = apenasDigitos(cpfBruto);
    if (!cpfValido(cpf)) return { ok: false, origem: 'erro', motivo: 'cpf_invalido', erro: 'CPF inválido.' };

    const reg = await repo.obter(cpf);
    const t = agora();

    if (reg && !forcar && !precisaConsultar(reg, t, cfg)) {
      return publico(cpf, reg, { ok: true, origem: 'cache' });
    }
    // "Atualizar" em sequência não pode virar martelada: dentro do cooldown vale o que há.
    if (reg && forcar && t.getTime() - lerUtc(reg.consultado_em).getTime() < cooldownForcarMs) {
      return publico(cpf, reg, { ok: true, origem: 'cache', aviso: 'Consultado há menos de ' + cooldownForcarMin + ' minutos; mostrando o resultado guardado.' });
    }

    // `codigo` diz POR QUE não consultou (a rota o traduz em status HTTP).
    const recusa = (codigo, texto) => reg
      ? publico(cpf, reg, { ok: true, origem: 'cache-antigo', motivo: codigo, aviso: texto })
      : { ok: false, origem: 'erro', motivo: codigo, cpf_mascarado: cpfMascarado(cpf), situacao: 'sem_dado', situacao_rotulo: SITUACAO.sem_dado.rotulo, tom: 'neutro', erro: texto };

    if (!ativa()) return recusa('desligada', 'A consulta à BRK está desligada neste ambiente.');
    const motivo = await bloqueioDeRitmo();
    if (motivo) return recusa('ritmo', 'Limite de ritmo da BRK: ' + motivo + '.');

    const idChamada = await repo.abrirChamada(fmtUtc(t), por || 'sistema');
    let resp;
    try {
      resp = await transporte({
        url: env.BR_PERFIL_URL || URL_PADRAO,
        corpo: `<ConsultarMotorista xmlns="${NS}"><cpf>${cpf}</cpf></ConsultarMotorista>`,
        timeoutMs,
      });
    } catch (e) {
      await repo.fecharChamada(idChamada, 'falha');
      return recusa('rede', 'A BRK não respondeu (' + mascararTexto(e && e.message) + ').');
    }

    const d = interpretar(resp.texto);
    if (!d.conclusiva) {
      await repo.fecharChamada(idChamada, 'falha');
      return recusa('inconclusiva', 'A BRK não deu resposta conclusiva: ' + d.erro);
    }

    await repo.salvar(cpf, d, por || 'sistema', fmtUtc(agora()));
    await repo.fecharChamada(idChamada, 'ok');
    const novo = await repo.obter(cpf);
    return publico(cpf, novo, { ok: true, origem: 'brk' });
  }

  /* ==========================================================================
     A CARGA AUTOMÁTICA

     Roda sozinha de BR_CARGA_MIN em BR_CARGA_MIN minutos (o agendamento está
     no vercel.json) e consulta uma leva pequena, na ordem de quem mais
     precisa. Definição e os números que a sustentam:
     docs/portal-cadastro/CARGA-PESQUISA-BRK.md.

     Ela NÃO recebe CPF de ninguém: a fila sai da própria lista da tela, a
     mesma que o usuário vê. Não existe caminho para alguém pedir a consulta
     de um CPF qualquer por aqui.

     Fica desligada enquanto faltar BR_CARGA_MIN ou BR_ATIVA: devolve o
     motivo e não chama a gerenciadora. É assim que ela é entregue.
     ========================================================================== */

  /** A ordem de quem é consultado: primeiro quem o usuário está esperando. */
  const PRIORIDADE = [
    // 1. Solicitação recebida e o motorista ainda sem pesquisa nenhuma. É o
    //    caso que motivou a carga: quem enviou o formulário está olhando.
    { nome: 'solicitacao_nova', cabe: (m) => (m.origens || []).includes('forms') && m.situacao === 'sem_dado' },
    // 2. O prazo é o problema: vencida, ou vencendo (o grupo "Renovação").
    { nome: 'renovacao', cabe: (m) => m.situacao === 'vencida' || m.situacao === 'vence_em_breve' },
    // 3. A gerenciadora disse que ainda está pesquisando: vale reperguntar.
    { nome: 'em_andamento', cabe: (m) => m.situacao === 'em_andamento' },
    // 4. O resto de quem nunca teve resposta. É fila que esvazia: quem já
    //    respondeu não volta para cá.
    { nome: 'sem_consulta', cabe: (m) => m.situacao === 'sem_dado' },
  ];

  /** Os CPFs candidatos, na ordem da prioridade e sem repetir. */
  function filaDaCarga(itens) {
    const vistos = new Set();
    const fila = [];
    for (const faixa of PRIORIDADE) {
      for (const m of itens) {
        const cpf = apenasDigitos(m.cpf);
        if (!cpf || vistos.has(cpf) || !faixa.cabe(m)) continue;
        vistos.add(cpf);
        fila.push({ cpf, faixa: faixa.nome });
      }
    }
    return fila;
  }

  /**
   * Uma rodada da carga. Para quando bater o tamanho da leva, o teto de tempo
   * ou o fim da fila — o que vier primeiro.
   *
   * Quem já tem resposta recente não gasta vaga: `consultar` devolve do cache
   * sem falar com a BRK, e a rodada segue para o próximo. Só chamada que SAIU
   * conta para o limite e espera o intervalo.
   *
   * @returns { ok, motivo?, chamadas, gravadas, cache, falhas, fila, por_faixa, ms }
   */
  async function carga({ limite = cargaLote, por = 'carga-automatica' } = {}) {
    const comecou = Date.now();
    const resumo = (extra) => Object.assign(
      { chamadas: 0, gravadas: 0, cache: 0, falhas: 0, fila: 0, por_faixa: {}, ms: Date.now() - comecou }, extra);
    if (!cargaMin) return resumo({ ok: false, motivo: 'sem_cadencia', erro: 'Carga automática não configurada (falta BR_CARGA_MIN).' });
    if (!ativa()) return resumo({ ok: false, motivo: 'desligada', erro: 'A consulta à BRK está desligada neste ambiente.' });

    const { itens } = await listar();
    const fila = filaDaCarga(itens);
    const conta = { chamadas: 0, gravadas: 0, cache: 0, falhas: 0, por_faixa: {} };
    for (const alvo of fila) {
      if (conta.chamadas >= limite) break;
      if (Date.now() - comecou > cargaTempoMs) break;
      const r = await consultar(alvo.cpf, { por });
      if (r.origem === 'cache') { conta.cache += 1; continue; }   // não gastou chamada
      conta.chamadas += 1;
      conta.por_faixa[alvo.faixa] = (conta.por_faixa[alvo.faixa] || 0) + 1;
      if (r.origem === 'brk') conta.gravadas += 1; else conta.falhas += 1;
      // Ritmo: metade do teto da BRK. O sono fica DEPOIS da chamada, e só
      // quando ainda há o que fazer, para a rodada não terminar dormindo.
      if (conta.chamadas < limite && Date.now() - comecou + cargaPassoMs <= cargaTempoMs) await dormir(cargaPassoMs);
    }
    return resumo(Object.assign({ ok: true, fila: fila.length }, conta));
  }

  /** Mesma consulta, mas pelo id do condutor: a tela nunca precisa saber o CPF. */
  /** Motorista que não está em condutores (veio do Forms ou do Datapar): só
      consulta se o CPF estiver na lista da tela. Ninguém usa a rota para
      pesquisar um CPF qualquer na BRK. */
  async function consultarDaLista(cpfBruto, opcoes) {
    const cpf = apenasDigitos(cpfBruto);
    const { itens } = await listar();
    if (!itens.some((i) => apenasDigitos(i.cpf) === cpf)) {
      return { ok: false, origem: 'erro', motivo: 'nao_encontrado', erro: 'Motorista não está na lista.' };
    }
    return consultar(cpf, opcoes);
  }
  /**
   * A solicitação MAIS NOVA do Forms deste CPF, para a janela de detalhe montar
   * os cards (Condutor, Cavalo, Carreta, Proprietário, Cursos) e os documentos.
   * Só respostas e anexos que o painel já mostra; CPF fora de log e de URL.
   * @param podeModulo (slug) => true se quem pede vê o painel daquele módulo
   * @returns { ok, ficha: { detalhes, anexos, documentos, criado_em, solicitacoes } | null }
   */
  async function fichaDoForms(cpfBruto, { podeModulo } = {}) {
    const cpf = apenasDigitos(cpfBruto);
    if (!cpfValido(cpf)) return { ok: false, motivo: 'cpf_invalido', erro: 'CPF inválido.' };
    const respostas = typeof repo.respostasDoForms === 'function' ? await repo.respostasDoForms() : [];
    const doCpf = respostas.filter((r) => {
      const c = camposDoForms(r.detalhes);
      return apenasDigitos(c['CPF'] || c['CPF DO CONDUTOR'] || '') === cpf;
    });
    if (!doCpf.length) return { ok: true, ficha: null };
    const r = doCpf[0]; // já vem da mais nova para a mais antiga
    const anexos = typeof repo.anexosDoForms === 'function' ? await repo.anexosDoForms(r.tabela, r.id) : [];
    // Formulário nativo: os arquivos ficam no portal. Só vão para quem pode ver
    // o painel daquele módulo (mesma regra da janela da solicitação).
    let documentos = [];
    const slug = typeof repo.moduloDaTabela === 'function' ? repo.moduloDaTabela(r.tabela) : null;
    if (slug && typeof repo.documentosDaSolicitacao === 'function' && (!podeModulo || podeModulo(slug))) {
      documentos = await repo.documentosDaSolicitacao(slug, r.id);
    }
    return {
      ok: true,
      ficha: {
        detalhes: r.detalhes || '',
        anexos: anexos.filter((a) => a && (a.nome || a.url)).map((a) => ({ nome: a.nome || null, url: a.url || null })),
        documentos,
        criado_em: r.criado_em || null,
        solicitacoes: doCpf.length,
      },
    };
  }

  async function consultarPorCondutor(condutorId, opcoes) {
    const c = await repo.condutorPorId(condutorId);
    if (!c) return { ok: false, origem: 'erro', motivo: 'nao_encontrado', erro: 'Condutor não encontrado.' };
    return consultar(c.cpf, opcoes);
  }

  /**
   * A lista da tela: todo condutor cadastrado, com a situação que o CACHE sabe.
   * Não chama a BRK. Cada motorista está em exatamente uma situação, então
   * resumo.total = soma das situações.
   */
  async function listar() {
    const t = agora();
    const linhas = await repo.condutores();
    // Repositório injetado sem essa leitura (bancada antiga): segue sem proprietário.
    const respostas = repo.respostasDoForms ? await repo.respostasDoForms() : [];
    const donos = proprietariosPorCpf(respostas);
    const frota = veiculosDoForms(respostas);
    const donoDa = { cavalo: new Map(), carreta: new Map() };
    for (const tipo of ['cavalo', 'carreta']) frota.veiculos[tipo].forEach((v) => donoDa[tipo].set(v.placa, v.proprietario));
    const comDono = (tipo) => (placa) => ({ placa: normalizarPlaca(placa), proprietario: donoDa[tipo].get(placa) || null });
    /* QUEM ENTRA NA LISTA: a união, por CPF, de três origens.
         cadastro  condutores do portal (com a resposta da BRK no JOIN);
         forms     motoristas das solicitações do Forms (CPF válido);
         datapar   motoristas que o robô do WR/Datapar sobe (motoristas_wr).
       Cada motorista diz de onde veio (`origens`): o time acompanha a pesquisa
       de todos, inclusive dos que nunca passaram pelo Forms (frota, agregado
       antigo). O vínculo vem do "Tipo" do Datapar. */
    const doForms = motoristasDoForms(respostas);
    const datapar = repo.motoristasDatapar ? await repo.motoristasDatapar() : [];
    const porCpf = new Map();
    const entrar = (cpfBruto, dados) => {
      const cpf = apenasDigitos(cpfBruto);
      if (cpf.length !== 11) return null;
      let m = porCpf.get(cpf);
      if (!m) { m = { cpf, condutor_id: null, nome: null, reg: null, origens: [], datapar: null, forms: null }; porCpf.set(cpf, m); }
      Object.assign(m, dados);
      return m;
    };
    for (const l of linhas) {
      const m = entrar(l.cpf, { condutor_id: l.condutor_id, reg: l.consultado_em ? l : null }); // LEFT JOIN sem linha = nunca consultado
      if (m) { m.nome = l.nome; m.origens.push('cadastro'); }
    }
    for (const [cpf, f] of Object.entries(doForms)) {
      const m = entrar(cpf, { forms: { solicitacoes: f.solicitacoes, ultima: f.ultima } });
      if (!m.nome) m.nome = f.nome;
      m.origens.push('forms');
    }
    for (const d of datapar) {
      if (!cpfValido(apenasDigitos(d.cpf))) continue;
      const m = entrar(d.cpf, { datapar: { tipo: d.tipo || null, situacao: d.situacao || null, status_gr: d.status_gr || null,
        classificacao: d.classificacao || null, centro_custo: d.centro_custo || null, visto_em: d.visto_em || null,
        uf: util(d.uf) || null, municipio: util(d.municipio) || null,
        // A categoria vem do WR às vezes em minúscula ("ae"): normalizar aqui
        // evita duas opções iguais no filtro da tela.
        categoria: d.categoria ? String(d.categoria).trim().toUpperCase() : null,
        registrado: util(d.registrado) || null } });
      if (!m.nome && d.nome) m.nome = String(d.nome).replace(/\s+/g, ' ').trim();
      m.origens.push('datapar');
    }
    // Quem não está em condutores não vem com a BRK no JOIN: busca no cache.
    const semJoin = [...porCpf.values()].filter((m) => m.condutor_id == null);
    if (semJoin.length && repo.pesquisasBrk) {
      const cache = new Map((await repo.pesquisasBrk()).map((p) => [apenasDigitos(p.cpf), p]));
      semJoin.forEach((m) => { const p = cache.get(m.cpf); if (p && p.consultado_em) m.reg = p; });
    }

    // OpenTech: cache da validade da pesquisa de motorista (por CPF), espelho da BRK.
    // Segunda gerenciadora da tela Pesquisa GR. Sem a tabela/coletor, mapa vazio.
    const opentechPorCpf = new Map();
    if (repo.pesquisasOpentech) {
      for (const p of await repo.pesquisasOpentech()) {
        const cpf = apenasDigitos(p.cpf);
        if (cpf.length === 11 && p.consultado_em) opentechPorCpf.set(cpf, p);
      }
    }

    // Frota ATIVA do WR (robô de veículos) e a pesquisa de VEÍCULO da OpenTech
    // (por placa). É o que enche as abas Cavalos/Carretas: cada placa da frota
    // com a validade da pesquisa dela, espelho do que motoristas_wr faz na lista
    // de motoristas. Sem tabela, mapas vazios e a aba segue só com o Forms.
    const veicWr = repo.veiculosDatapar ? await repo.veiculosDatapar() : [];
    const veicOtPorPlaca = new Map();
    if (repo.pesquisasOpentechVeiculos) {
      for (const p of await repo.pesquisasOpentechVeiculos()) {
        const pl = normalizarPlaca(p.placa);
        if (pl && p.consultado_em) veicOtPorPlaca.set(pl, p);
      }
    }
    // BRK de VEÍCULO (ConsultarVeiculo por placa): mesmo molde da OpenTech acima.
    // Sem tabela/coleta, mapa vazio e a coluna BrasilRisk do veículo segue "—".
    const veicBrkPorPlaca = new Map();
    if (repo.pesquisasBrkVeiculos) {
      for (const p of await repo.pesquisasBrkVeiculos()) {
        const pl = normalizarPlaca(p.placa);
        if (pl && p.consultado_em) veicBrkPorPlaca.set(pl, p);
      }
    }

    /* Frescor do que está na tela. Sai do que já foi lido aqui em cima: NÃO
       custa uma consulta a mais ao banco, de propósito — a tela mostra "há
       tanto" sem ficar batendo na API. São duas datas diferentes e cada uma
       responde por si: a resposta mais nova guardada da gerenciadora e a
       última passada do robô do WR. Sem nenhuma das duas, fica null: a tela
       escreve "sem registro", nunca zero.                                  */
    const emTexto = (v) => (v instanceof Date ? v.toISOString() : (v ? String(v) : null));
    const maisNova = (a, b) => { const x = emTexto(b); return x && (!a || x > a) ? x : a; };
    let pesquisaEm = null;
    let dataparEm = null;
    for (const m of porCpf.values()) {
      if (m.reg && m.reg.consultado_em) pesquisaEm = maisNova(pesquisaEm, m.reg.consultado_em);
      if (m.datapar && m.datapar.visto_em) dataparEm = maisNova(dataparEm, m.datapar.visto_em);
    }
    /* Janelinha do botão de frescor: a ÚLTIMA atualização de cada GERENCIADORA
       (não motorista a motorista). É o máximo global de consultado_em por
       gerenciadora — sai do que já foi lido aqui, zero consulta a mais. */
    let opentechEm = null;
    for (const p of opentechPorCpf.values()) {
      if (p.consultado_em) opentechEm = maisNova(opentechEm, p.consultado_em);
    }
    // A OpenTech é uma gerenciadora só: a "última atualização" dela na janelinha
    // vale para motorista E veículo (o que tiver resposta mais nova).
    for (const p of veicOtPorPlaca.values()) {
      if (p.consultado_em) opentechEm = maisNova(opentechEm, p.consultado_em);
    }
    // A BrasilRisk é uma gerenciadora só: a "última atualização" dela vale para
    // motorista (pesquisaEm) E veículo (ConsultarVeiculo) — o que for mais novo.
    let brasilriskEm = pesquisaEm;
    for (const p of veicBrkPorPlaca.values()) {
      if (p.consultado_em) brasilriskEm = maisNova(brasilriskEm, p.consultado_em);
    }
    const atualizacao = { pesquisa: pesquisaEm, datapar: dataparEm, agora: new Date().toISOString(), cadencia_min: cargaMin,
      // Última resposta guardada por gerenciadora, por id (o front mapeia para o nome).
      ultimas: { brasilrisk: brasilriskEm, opentech: opentechEm } };

    const resumo = { total: porCpf.size };
    SITUACOES.forEach((s) => { resumo[s.id] = 0; });
    const itens = [...porCpf.values()].map((m) => {
      resumo[classificar(m.reg, t).situacao] += 1;
      const placas = frota.porCpf[m.cpf] || { cavalos: [], carretas: [] };
      // CPF inteiro só na lista da tela de trabalho (ver o cabeçalho deste arquivo).
      const vinculo = m.datapar ? vinculoDoDatapar(m.datapar.classificacao) : null;
      return Object.assign({ condutor_id: m.condutor_id, nome: m.nome, cpf: cpfFormatado(m.cpf),
        origens: [...new Set(m.origens)], // 'cadastro' | 'forms' | 'datapar'
        vinculo,
        // OpenTech: 2ª gerenciadora da tela, cache por CPF (null = sem dado, mostra "—").
        opentech: registroOpentech(opentechPorCpf.get(m.cpf), t),
        datapar: m.datapar, forms: m.forms,
        // Motorista de frota dirige veículo da casa: o proprietário é a própria
        // transportadora (decisão do Victor em 21/12/2026). Não é dado inventado,
        // é o que o vínculo diz. Se o Forms trouxe um proprietário, ele manda.
        proprietario: donos[m.cpf] || (vinculo === 'frota' ? PROPRIETARIO_FROTA : null),
        cavalos: placas.cavalos.map(comDono('cavalo')),
        carretas: placas.carretas.map(comDono('carreta')) }, publico(m.cpf, m.reg, {}));
    });

    // Cavalos e carretas: o motorista aponta para o condutor do cadastro quando
    // o CPF bate, para a tela poder abrir o motorista a partir da placa.
    // Sem nome no Forms, vale o nome da lista de motoristas.
    const condutorDoCpf = new Map([...porCpf.values()].map((m) => [m.cpf, m.condutor_id]));
    const nomeDoCpf = new Map([...porCpf.values()].map((m) => [m.cpf, m.nome]));

    /* AS ABAS CAVALOS/CARRETAS: SÓ a FROTA ATIVA do WR (o robô de veículos; a
       consulta já filtra situacao='Ativa'), cada placa com a validade da pesquisa
       de VEÍCULO da OpenTech, enriquecida pelo Forms (proprietário, motoristas que
       vieram com a placa, o conjunto). Chaveado por placa normalizada; a classe
       (cavalo/carreta) vem do tipo do WR. Placa que veio só no Forms e NÃO está na
       frota ativa não entra: a tela mostra apenas os veículos "Ativa". */
    const porPlaca = { cavalo: new Map(), carreta: new Map() };
    const achar = (pl) => porPlaca.cavalo.get(pl) || porPlaca.carreta.get(pl);
    for (const w of veicWr) {
      const pl = normalizarPlaca(w.placa);
      if (!pl || achar(pl)) continue;
      const classe = classeDoVeiculo(w.tipo_veiculo);
      porPlaca[classe].set(pl, { placa: pl, classe, wr: w, forms: null });
    }
    for (const tipo of ['cavalo', 'carreta']) {
      for (const v of frota.veiculos[tipo]) {
        const existente = achar(v.placa);
        if (existente) existente.forms = v; // só a frota ativa entra; o Forms só enriquece
      }
    }
    const veiculos = {};
    for (const classe of ['cavalo', 'carreta']) {
      veiculos[classe] = [...porPlaca[classe].values()]
        .sort((a, b) => a.placa.localeCompare(b.placa))
        .map(({ placa, wr, forms: f }) => {
          const ot = veicOtPorPlaca.get(placa) || null;
          // Vínculo: a "Classificação" do WR manda (próprio = Jomed); OpenTech é reserva.
          const vinculo = (wr ? vinculoDoVeiculo(wr.classificacao) : null)
            || (ot && vinculoDoOpentech(ot.ds_vinculo))
            || null;
          // Proprietário: a coluna "Proprietário" do WR; frota/próprio sem dono = Jomed.
          const proprietario = (wr && wr.proprietario ? String(wr.proprietario).replace(/\s+/g, ' ').trim() : null)
            || (f && f.proprietario)
            || (vinculo === 'frota' ? PROPRIETARIO_FROTA : null);
          return {
            placa: normalizarPlaca(placa), tipo: classe, vinculo, proprietario,
            // Tipo detalhado (coluna "Frota" do WR): "Cavalo mecânico", "Cavalo mecânico trucado", "Semi-reboque | Bau"...
            tipo_veiculo: wr ? tipoDoVeiculo(wr.frota) : null,
            marca: wr ? wr.marca || null : null,
            modelo: wr ? wr.modelo || null : null,
            // Campos do WR que viram filtro na tela (espelho do m.datapar do motorista):
            // classificação crua, tipo (coluna Frota), idade e tipo de rastreador.
            wr: wr ? {
              classificacao: wr.classificacao || null,
              tipo: tipoDoVeiculo(wr.frota),
              idade: idadeDoVeiculo(wr.ano_fabricacao),
              rastreador: wr.tipo_rastreador || null,
            } : null,
            // Gerenciadoras da tela, cache por placa (null = sem dado, mostra "—").
            opentech: registroOpentech(ot, t),
            brk: registroBrkVeiculo(veicBrkPorPlaca.get(placa) || null, t),
            solicitacoes: f ? f.solicitacoes : 0,
            ultima_solicitacao: f ? f.ultima_solicitacao : null,
            motoristas: f ? f.motoristas.map((m) => ({ nome: m.nome || nomeDoCpf.get(m.cpf) || null,
              cpf: cpfFormatado(m.cpf), condutor_id: condutorDoCpf.get(m.cpf) || null })) : [],
            pares: f ? f.pares.map(normalizarPlaca) : [],
          };
        });
    }
    return { itens, veiculos, resumo, situacoes: SITUACOES, ativa: ativa(), atualizacao };
  }

  return { consultar, consultarPorCondutor, consultarDaLista, fichaDoForms, listar, carga, ativa, _cfg: cfg };
}

module.exports = {
  criar, classificar, precisaConsultar, interpretar, proprietariosPorCpf, veiculosDoForms, placaDoForms,
  motoristasDoForms, vinculoDoDatapar, vinculoDoVeiculo,
  cpfMascarado, cpfFormatado, mascararTexto, soData, diaSP, diasEntre,
  SITUACOES, SITUACAO, CODIGOS_CONCLUSIVOS, DIAS_AVISO,
};
