/* ============================================================================
   P5 — Fontes da memória de cadastro

   O portal SÓ LÊ daqui. Quem escreve nestas tabelas são os robôs do WR/Datapar
   que rodam na VM (`motoristas_wr` por CPF, `veiculos_wr` por placa,
   `parceiros_wr` por código). Nenhuma delas é criada por `src/db.js`: podem
   não existir, podem estar velhas, podem sumir. Por isso toda consulta aqui
   passa por `tabelaExiste` e responde "fonte indisponível" em vez de estourar.

   A REGRA QUE ORGANIZA O PACOTE (P5.0): o proprietário não tem fonte própria.
   O usuário informa a PLACA, o espelho devolve o veículo, e o proprietário vem
   junto. Não existe busca de proprietário por nome como entrada do usuário.

   O ELO FRACO, DITO EM VOZ ALTA: `veiculos_wr` traz o proprietário só pelo
   NOME. O documento está em `parceiros_wr`, e o único casamento possível entre
   as duas é o nome normalizado. Isso tem quatro desfechos, e os quatro saem
   daqui nomeados (ver `proprietarioPorNome`). Nome ambíguo NÃO se resolve por
   palpite: um CNPJ errado no Datapar é pior que um campo vazio, porque o vazio
   o Tráfego vê e o errado ninguém vê.
   ========================================================================== */

'use strict';

const { apenasDigitos, normalizarPlaca, cpfValido, cnpjValido } = require('../validacao');

// `src/db.js` estoura na carga se não houver DATABASE_URL. Exigir o banco só
// quando alguém realmente cria uma fonte deixa as funções puras daqui
// (normalização, papel do veículo, tipo de documento) testáveis sem banco.

const TABELAS = {
  motorista: 'motoristas_wr',
  veiculo: 'veiculos_wr',
  parceiro: 'parceiros_wr',
};

/** Teto duro de resultados. Vale para a rota E para quem chamar direto: o
    limite é da fonte, não da porta, senão basta outra porta para varrer. */
const TETO = 10;
/** Menos que isto não busca. "JO" devolveria meia base. */
const MINIMO_TERMO = 3;
/** Por quanto tempo a resposta de "a tabela existe?" vale. Sem isto, toda
    tecla digitada bate em information_schema. */
const CACHE_MS = 60000;

/* ---------------------------------------------------------------------------
   Normalização

   É A MESMA do robô de parceiros (`razao_norm`) e a mesma do resto do portal
   (NFD + descarte dos combinantes). Os dois lados precisam comparar exatamente
   a mesma coisa, senão o casamento por nome falha em acento e ninguém entende
   por quê.
   ------------------------------------------------------------------------- */
function normalizarNome(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A mesma normalização, em SQL. `translate` não precisa de extensão: o
 * `unaccent` exigiria CREATE EXTENSION, que é mudança de schema em produção.
 *
 * O `btrim` NÃO é enfeite. A versão em JS termina com `.trim()`, e um nome que
 * começa ou termina em pontuação ("ACME LTDA." ou " ACME") vira " ACME LTDA "
 * aqui e "ACME LTDA" lá: a comparação falha e o parceiro some. Medido em
 * produção (23/12/2026): 43 dos 4.279 parceiros caem nesse caso — 1% que viraria
 * "não encontrado" em silêncio.
 */
const SQL_NORM = (col) =>
  `btrim(regexp_replace(translate(upper(coalesce(${col}, '')),` +
  ` 'ÁÀÃÂÄÉÈÊËÍÌÎÏÓÒÕÔÖÚÙÛÜÇÑ', 'AAAAAEEEEIIIIOOOOOUUUUCN'), '[^A-Z0-9]+', ' ', 'g'))`;

/** `PROPRIO` no campo proprietário do espelho não é nome de empresa: é frota
    própria da Jomed. São 32% dos veículos. Tratar como nome a procurar produz
    milhares de buscas fracassadas e um alarme falso de cobertura baixa. */
const MARCA_FROTA_PROPRIA = 'PROPRIO';

/* ---------------------------------------------------------------------------
   Papel do veículo (cavalo / carreta)

   O espelho não diz "cavalo" nem "carreta": diz "02 Eixos Tracionadores" e
   "Semi-Reboque" em `tipo_veiculo`, e "1 - CAVALO MECÂNICO" em `frota`. O
   formulário precisa do papel para saber em qual campo a placa entra.
   ------------------------------------------------------------------------- */
function papelDoVeiculo(linha) {
  const l = linha || {};
  const tudo = `${normalizarNome(l.tipo_veiculo)} ${normalizarNome(l.frota)} ${normalizarNome(l.classe_veiculo)}`;

  if (/TRACIONADOR|CAVALO/.test(tudo)) return 'cavalo';
  if (/SEMI REBOQUE|REBOQUE|CARRETA|CONTAINER/.test(tudo)) return 'carreta';
  // TRUCK, TOCO, VUC e afins são veículos inteiros, não conjunto. Não forçamos
  // nenhum dos dois campos: quem decide é a tela, com o papel na mão.
  return 'outro';
}

function tipoDeDocumento(digitos) {
  if (!digitos) return null;
  if (digitos.length === 14 && cnpjValido(digitos)) return 'PJ';
  if (digitos.length === 11 && cpfValido(digitos)) return 'PF';
  // Documento com tamanho certo mas dígito verificador errado existe no
  // cadastro do WR. Dizemos o tamanho e não afirmamos validade.
  if (digitos.length === 14) return 'PJ';
  if (digitos.length === 11) return 'PF';
  return null;
}

/* ========================================================================= */

function criar(opcoes) {
  const { db = require('../db'), agora = () => Date.now() } = opcoes || {};
  const cache = new Map(); // tabela -> { existe, em }

  async function tabelaExiste(tabela) {
    const guardado = cache.get(tabela);
    if (guardado && agora() - guardado.em < CACHE_MS) return guardado.existe;

    let existe = false;
    try {
      const linha = await db
        .prepare(
          "SELECT 1 AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ?"
        )
        .get(tabela);
      existe = !!linha;
    } catch (err) {
      // Banco fora do ar não é "tabela não existe", mas o efeito para o
      // formulário é o mesmo: segue em digitação livre marcada.
      existe = false;
    }
    cache.set(tabela, { existe, em: agora() });
    return existe;
  }

  function esquecer() {
    cache.clear();
  }

  /** O que cada fonte tem, para a tela escrever "dados do Datapar de DD/MM".
      Dado velho avisa, não trava. */
  async function disponibilidade() {
    const saida = {};
    for (const nome of Object.keys(TABELAS)) {
      const tabela = TABELAS[nome];
      if (!(await tabelaExiste(tabela))) {
        saida[nome] = { fonte: 'ausente', tabela, linhas: 0, vistoEm: null };
        continue;
      }
      try {
        const r = await db
          .prepare(`SELECT count(*)::int AS linhas, max(visto_em) AS visto_em FROM ${tabela}`)
          .get();
        saida[nome] = {
          fonte: 'espelho',
          tabela,
          linhas: Number(r && r.linhas) || 0,
          vistoEm: (r && r.visto_em) || null,
        };
      } catch (err) {
        saida[nome] = { fonte: 'ausente', tabela, linhas: 0, vistoEm: null };
      }
    }
    return saida;
  }

  /* -------------------------------------------------------------------------
     Proprietário a partir do nome que veio na linha do veículo

     Quatro desfechos, todos nomeados. A tela trata os quatro; nenhum deles é
     "escolhe o primeiro".
     ----------------------------------------------------------------------- */
  async function proprietarioPorNome(nome) {
    const limpo = String(nome || '').trim();
    const chave = normalizarNome(limpo);

    if (!chave) return { desfecho: 'sem_nome', nome: '', documento: null, tipo: null, wrId: null };

    if (chave === MARCA_FROTA_PROPRIA) {
      return {
        desfecho: 'frota_propria',
        nome: limpo,
        documento: null,
        tipo: null,
        wrId: null,
        aviso: 'Frota própria da Jomed — o proprietário é a própria empresa.',
      };
    }

    if (!(await tabelaExiste(TABELAS.parceiro))) {
      return {
        desfecho: 'fonte_ausente',
        nome: limpo,
        documento: null,
        tipo: null,
        wrId: null,
        aviso: 'O espelho de parceiros ainda não existe; o documento precisa ser digitado.',
      };
    }

    const linhas = await db
      .prepare(
        `SELECT codigo, razao_social, documento, classificacao, situacao
           FROM ${TABELAS.parceiro}
          WHERE ${SQL_NORM('razao_social')} = ?
          LIMIT 50`
      )
      .all(chave);

    if (!linhas.length) {
      return {
        desfecho: 'nao_encontrado',
        nome: limpo,
        documento: null,
        tipo: null,
        wrId: null,
        aviso: 'Este proprietário não está no cadastro de parceiros do Datapar.',
      };
    }

    // A coluna do robô se chama `documento`, não `cnpj`: ela guarda CNPJ para
    // pessoa jurídica e CPF para o carreteiro pessoa física, só dígitos.
    const comDoc = linhas.filter((l) => apenasDigitos(l.documento));
    const distintos = [...new Set(comDoc.map((l) => apenasDigitos(l.documento)))];

    if (distintos.length === 0) {
      return {
        desfecho: 'sem_documento',
        nome: linhas[0].razao_social || limpo,
        documento: null,
        tipo: null,
        wrId: String(linhas[0].codigo || '') || null,
        aviso: 'O parceiro existe no Datapar, mas está sem documento cadastrado.',
      };
    }

    if (distintos.length > 1) {
      // AQUI NÃO SE ESCOLHE. Nem "o primeiro", nem "o ativo", nem "o de código
      // menor": são empresas diferentes com o mesmo nome, e o espelho não tem
      // como saber qual é a dona deste veículo.
      return {
        desfecho: 'ambiguo',
        nome: limpo,
        documento: null,
        tipo: null,
        wrId: null,
        quantos: distintos.length,
        aviso:
          `Há ${distintos.length} parceiros com esta razão social e documentos diferentes. ` +
          'Confirme o documento com o Tráfego.',
      };
    }

    const documento = distintos[0];
    const escolhida = comDoc.find((l) => apenasDigitos(l.documento) === documento);
    return {
      desfecho: 'unico',
      nome: escolhida.razao_social || limpo,
      documento,
      tipo: tipoDeDocumento(documento),
      wrId: String(escolhida.codigo || '') || null,
      situacao: escolhida.situacao || null,
      classificacao: escolhida.classificacao || null,
    };
  }

  /* -------------------------------------------------------------------------
     Veículo pela placa — o caminho normal do P5.3
     ----------------------------------------------------------------------- */
  const COLUNAS_VEICULO = `placa, codigo_veiculo, tipo_veiculo, marca, modelo, classificacao,
                           proprietario, ano_fabricacao, ano_modelo, renavam, chassi, rntrc,
                           cidade_registro, estado_registro, situacao, licenca_antt, frota,
                           classe_veiculo, visto_em`;

  function montarVeiculo(linha) {
    const marcaModelo = [linha.marca, linha.modelo].filter(Boolean).join(' ').trim();
    return {
      placa: linha.placa,
      wrId: String(linha.codigo_veiculo || '') || null,
      papel: papelDoVeiculo(linha),
      tipoEspelho: linha.tipo_veiculo || null,
      frota: linha.frota || null,
      marcaModelo: marcaModelo || null,
      ano: linha.ano_fabricacao || linha.ano_modelo || null,
      renavam: linha.renavam || null,
      chassi: linha.chassi || null,
      rntrc: linha.rntrc || null,
      licencaAntt: linha.licenca_antt || null,
      municipioRegistro: linha.cidade_registro || null,
      ufRegistro: linha.estado_registro || null,
      situacao: linha.situacao || null,
      proprietarioNome: linha.proprietario || null,
      vistoEm: linha.visto_em || null,
    };
  }

  async function veiculoPorPlaca(valor) {
    const placa = normalizarPlaca(valor);
    if (!placa) return { fonte: 'espelho', achado: false, motivo: 'placa_vazia' };
    if (!(await tabelaExiste(TABELAS.veiculo))) {
      return { fonte: 'ausente', achado: false, motivo: 'fonte_ausente' };
    }

    const linha = await db
      .prepare(`SELECT ${COLUNAS_VEICULO} FROM ${TABELAS.veiculo} WHERE placa = ? LIMIT 1`)
      .get(placa);

    if (!linha) return { fonte: 'espelho', achado: false, motivo: 'nao_encontrado', placa };

    const veiculo = montarVeiculo(linha);
    veiculo.proprietario = await proprietarioPorNome(linha.proprietario);
    return { fonte: 'espelho', achado: true, veiculo };
  }

  /* -------------------------------------------------------------------------
     Buscas. Teto de 10, mínimo de 3 caracteres, nunca a lista inteira — e o
     termo digitado nunca entra em log.
     ----------------------------------------------------------------------- */
  function prepararTermo(termo) {
    const bruto = String(termo || '').trim();
    return { bruto, digitos: apenasDigitos(bruto), chave: normalizarNome(bruto) };
  }

  async function buscarVeiculo(termo, opcoes) {
    const { limite = TETO } = opcoes || {};
    const { bruto, digitos, chave } = prepararTermo(termo);
    const teto = Math.min(Math.max(1, Number(limite) || TETO), TETO);

    const placa = normalizarPlaca(bruto);
    if (chave.length < MINIMO_TERMO && !placa) {
      return { fonte: 'espelho', itens: [], motivo: 'termo_curto', minimo: MINIMO_TERMO };
    }

    if (!(await tabelaExiste(TABELAS.veiculo))) {
      return { fonte: 'ausente', itens: [], motivo: 'fonte_ausente' };
    }

    // Placa completa tem caminho próprio: é busca exata, não varredura.
    if (placa && placa.length === 7) {
      const r = await veiculoPorPlaca(placa);
      return { fonte: 'espelho', itens: r.achado ? [r.veiculo] : [], exato: true };
    }

    const linhas = await db
      .prepare(
        `SELECT ${COLUNAS_VEICULO}
           FROM ${TABELAS.veiculo}
          WHERE placa LIKE ?
             OR ${SQL_NORM('proprietario')} LIKE ?
             OR coalesce(renavam, '') = ?
             OR upper(coalesce(chassi, '')) = ?
          ORDER BY CASE WHEN upper(coalesce(situacao, '')) = 'ATIVA' THEN 0 ELSE 1 END,
                   placa
          LIMIT ?`
      )
      .all(`${placa || chave}%`, `%${chave}%`, digitos, chave, teto);

    return { fonte: 'espelho', itens: linhas.map(montarVeiculo) };
  }

  async function buscarMotorista(termo, opcoes) {
    const { limite = TETO } = opcoes || {};
    const { digitos, chave } = prepararTermo(termo);
    const teto = Math.min(Math.max(1, Number(limite) || TETO), TETO);

    if (chave.length < MINIMO_TERMO && digitos.length < MINIMO_TERMO) {
      return { fonte: 'espelho', itens: [], motivo: 'termo_curto', minimo: MINIMO_TERMO };
    }
    if (!(await tabelaExiste(TABELAS.motorista))) {
      return { fonte: 'ausente', itens: [], motivo: 'fonte_ausente' };
    }

    // CPF completo: exato. A mesma razão da placa — e evita que um CPF inteiro
    // vire um LIKE que varre a tabela. Sem dígito nenhum no termo, a condição
    // de CPF simplesmente não entra no WHERE: um valor-sentinela aqui seria
    // uma condição sempre falsa fingindo ser uma busca.
    const exato = digitos.length === 11;
    const condicoes = [];
    const valores = [];
    if (exato) {
      condicoes.push('cpf = ?');
      valores.push(digitos);
    } else if (digitos.length >= MINIMO_TERMO) {
      condicoes.push("coalesce(cpf, '') LIKE ?");
      valores.push(`${digitos}%`);
    }
    if (chave.length >= MINIMO_TERMO) {
      condicoes.push(`${SQL_NORM('nome')} LIKE ?`);
      valores.push(`%${chave}%`);
    }
    if (!condicoes.length) {
      return { fonte: 'espelho', itens: [], motivo: 'termo_curto', minimo: MINIMO_TERMO };
    }

    const linhas = await db
      .prepare(
        `SELECT cpf, nome, tipo, situacao, status_gr, classificacao, centro_custo, visto_em
           FROM ${TABELAS.motorista}
          WHERE ${condicoes.join(' OR ')}
          ORDER BY CASE WHEN upper(coalesce(situacao, '')) = 'ATIVO' THEN 0 ELSE 1 END,
                   nome
          LIMIT ?`
      )
      .all(...valores, teto);

    return {
      fonte: 'espelho',
      itens: linhas.map((l) => ({
        cpf: l.cpf,
        nome: l.nome,
        tipo: l.tipo || null,
        situacao: l.situacao || null,
        statusGr: l.status_gr || null,
        classificacao: l.classificacao || null,
        centroCusto: l.centro_custo || null,
        vistoEm: l.visto_em || null,
      })),
    };
  }

  /* -------------------------------------------------------------------------
     Confirmação de cadastro por CPF (P5.9)

     A formalização no Datapar deixou de ser marcada à mão: o robô de motorista
     sobe `motoristas_wr` e, se o CPF já existe lá, é porque já foi cadastrado no
     Rodopar. Então o portal confirma pelo CPF e mostra o ID do motorista ao
     lado do nome. O ID é `wr_id` — a primeira coluna "ID" do grid Datapar, que
     existe para todos. Sem casamento, devolve achado=false e a tela não mostra
     nada: ausência de prova não é prova de ausência, só "ainda não casou".

     Exato por CPF, nunca varredura. Tolerante à tabela ausente, como todo o
     pacote: no banco local a tabela não existe e o recurso fica quieto.
     ----------------------------------------------------------------------- */
  async function cadastroPorCpf(cpf) {
    const digitos = apenasDigitos(cpf);
    if (digitos.length !== 11) {
      return { fonte: 'espelho', achado: false, motivo: 'cpf_invalido' };
    }
    if (!(await tabelaExiste(TABELAS.motorista))) {
      return { fonte: 'ausente', achado: false, motivo: 'fonte_ausente' };
    }

    const linha = await db
      .prepare(
        `SELECT wr_id, nome, situacao, registrado, visto_em
           FROM ${TABELAS.motorista}
          WHERE cpf = ? AND wr_id IS NOT NULL
          ORDER BY visto_em DESC NULLS LAST
          LIMIT 1`
      )
      .get(digitos);

    if (!linha) return { fonte: 'espelho', achado: false, motivo: 'nao_encontrado' };

    return {
      fonte: 'espelho',
      achado: true,
      // O ID que vai ao lado do nome. String para a tela não se preocupar com
      // tipo; a origem é inteiro.
      wrId: linha.wr_id != null ? String(linha.wr_id) : null,
      situacao: linha.situacao || null,
      registrado: linha.registrado || null,
      vistoEm: linha.visto_em || null,
    };
  }

  async function buscar(tipo, termo, opcoes) {
    if (tipo === 'motorista') return buscarMotorista(termo, opcoes);
    if (tipo === 'veiculo') return buscarVeiculo(termo, opcoes);
    const erro = new Error('tipo de busca desconhecido');
    erro.codigo = 'tipo_invalido';
    throw erro;
  }

  return {
    TETO,
    MINIMO_TERMO,
    disponibilidade,
    buscar,
    buscarMotorista,
    buscarVeiculo,
    veiculoPorPlaca,
    proprietarioPorNome,
    cadastroPorCpf,
    esquecer,
  };
}

module.exports = {
  criar,
  normalizarNome,
  papelDoVeiculo,
  tipoDeDocumento,
  TABELAS,
  TETO,
  MINIMO_TERMO,
  MARCA_FROTA_PROPRIA,
  SQL_NORM,
};
