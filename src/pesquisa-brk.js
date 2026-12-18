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
   tela Pesquisa motorista recebe também o CPF inteiro (campo `cpf`, formatado):
   decisão de 18/12/2026 — "na página o CPF não pode estar mascarado, eles usam
   para os cadastros" (o time copia para o Datapar e as gerenciadoras). A
   consulta individual e as mensagens de erro continuam só com o mascarado, e
   a tela age sempre pelo id do condutor: o CPF não vai para URL.
   ========================================================================== */

'use strict';

const { apenasDigitos, cpfValido } = require('./validacao');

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

  /** Mesma consulta, mas pelo id do condutor: a tela nunca precisa saber o CPF. */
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
    const resumo = { total: linhas.length };
    SITUACOES.forEach((s) => { resumo[s.id] = 0; });

    const itens = linhas.map((l) => {
      const reg = l.consultado_em ? l : null; // LEFT JOIN sem linha = nunca consultado
      const c = classificar(reg, t);
      resumo[c.situacao] += 1;
      // CPF inteiro só na lista da tela de trabalho (ver o cabeçalho deste arquivo).
      return Object.assign({ condutor_id: l.condutor_id, nome: l.nome, cpf: cpfFormatado(l.cpf) }, publico(l.cpf, reg, {}));
    });
    return { itens, resumo, situacoes: SITUACOES, ativa: ativa() };
  }

  return { consultar, consultarPorCondutor, listar, ativa, _cfg: cfg };
}

module.exports = {
  criar, classificar, precisaConsultar, interpretar,
  cpfMascarado, cpfFormatado, mascararTexto, soData, diaSP, diasEntre,
  SITUACOES, SITUACAO, CODIGOS_CONCLUSIVOS, DIAS_AVISO,
};
