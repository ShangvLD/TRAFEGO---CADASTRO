/* ============================================================================
   Conector manual assistido — o ÚNICO real desta rodada.

   POR QUE ELE EXISTE. Como o Datapar recebe dados (API? importação? digitação?)
   não está documentado em lugar nenhum — a Etapa 1 procurou e não achou, e a
   Etapa 2 confirmou que hoje é digitação. Então o caminho honesto não é fingir
   integração: é fazer a digitação doer menos e deixar rastro.

   O que ele faz, concretamente:
     - monta a ficha NA ORDEM DA TELA do destino (ficha fora de ordem faz a
       pessoa caçar campo, e caçar campo é onde o erro de digitação nasce);
     - separa o que veio do pedido do que é constante do sistema;
     - diz na cara o que FALTA e onde buscar, antes de a pessoa abrir o Datapar;
     - devolve um checklist, e só aceita "cadastrado" com identificador.

   Ele NÃO abre rede. Ele NÃO marca nada sozinho. `executar` devolve a ficha;
   quem conclui é `marcarCadastrado`, chamado por uma ação de uma pessoa.

   LGPD: a ficha carrega CPF porque é exatamente o que o cadastrador copia para
   o Datapar (decisão do Victor: na tela o CPF aparece inteiro). Ela vive na
   resposta HTTP e na tela, nunca em log e nunca em arquivo.
   ========================================================================== */

const contrato = require('./contrato');

function descrever() {
  return {
    destino: 'manual-assistido',
    rotulo: 'Digitação assistida',
    modo: 'assistido',
    versao: '1',
    abreRede: false,
    sabe: ['mapear', 'validar', 'montar ficha', 'checklist', 'marcar cadastrado com identificador'],
    naoSabe: ['enviar sozinho', 'consultar o destino', 'reconciliar automaticamente'],
  };
}

function mapear(destino, cadastro, payload, ctx) {
  return contrato.mapear(destino, cadastro, payload, ctx);
}

/**
 * Dá para digitar isto no destino? Sem rede.
 * `faltando` trava; `lacunas` não trava — avisa. A diferença é o ponto: travar
 * por RENAVAM impediria o cadastro que hoje é feito lendo o CRLV à mão.
 */
function validar(destino, payload) {
  const partes = contrato.cadastrosDe(destino, payload).map((c) => ({
    ...c,
    resultado: contrato.mapear(destino, c.cadastro, payload, c.ctx),
  }));

  const faltando = [];
  for (const p of partes) {
    for (const campo of p.resultado.faltando) {
      faltando.push({ cadastro: p.cadastro, rotulo: p.rotulo || null, campo });
    }
  }
  return { ok: faltando.length === 0, faltando, partes: partes.length };
}

/**
 * "Executar", no modo assistido, é montar a ficha. Devolve o que a tela precisa
 * para a pessoa digitar e conferir — nada é enviado.
 */
function executar(destino, payload, { solicitacaoId, modulo } = {}) {
  const cfg = contrato.destinos().destinos[destino];
  if (!cfg) throw new Error(`destino desconhecido: ${destino}`);
  if (cfg.modo === 'desligado') {
    throw new Error(`o destino ${destino} está desligado na configuração — nada foi montado`);
  }

  const fichas = contrato.cadastrosDe(destino, payload).map((c) => {
    const r = contrato.mapear(destino, c.cadastro, payload, c.ctx);
    return {
      cadastro: c.cadastro,
      rotulo: c.rotulo || c.cadastro,
      versao_mapa: r.versao_mapa,
      // Na ordem da tela do destino, como veio do mapa.
      campos: r.campos,
      faltando: r.faltando,
      lacunas: r.lacunas,
      confirmar: r.confirmar,
      // Copiar tudo: uma linha por campo preenchido, "Rótulo: valor".
      copiarTudo: r.campos
        .filter((x) => x.valor !== null)
        .map((x) => `${x.campo}: ${x.valor}`)
        .join('\n'),
    };
  });

  const versaoMapa = contrato.mapaDe(destino).versao;
  return {
    destino,
    rotulo: cfg.rotulo,
    modo: cfg.modo,
    obrigatorio: !!cfg.obrigatorio,
    versao_mapa: versaoMapa,
    chave: contrato.chaveDeEnvio({ modulo, solicitacaoId, destino, versaoMapa }),
    fichas,
    checklist: checklist(fichas),
    // O que a tela deve pedir para fechar.
    conclusao: {
      pede: 'identificador que o destino devolveu (ID ou protocolo)',
      por_que: 'sem ele não dá para conferir depois, nem reconciliar',
    },
  };
}

/** Uma linha por cadastro a digitar, mais as lacunas, na ordem de trabalho. */
function checklist(fichas) {
  const itens = [];
  for (const f of fichas) {
    itens.push({ tipo: 'digitar', texto: `Cadastrar ${f.rotulo} no destino`, pronto: f.faltando.length === 0 });
    for (const l of f.lacunas) {
      itens.push({
        tipo: 'buscar',
        texto: l.de_onde ? `${l.campo} — buscar em: ${l.de_onde}` : `${l.campo} — não vem do pedido`,
        pronto: false,
      });
    }
    for (const c of f.faltando) {
      itens.push({ tipo: 'bloqueio', texto: `${c} é obrigatório e não veio no pedido`, pronto: false });
    }
  }
  return itens;
}

/**
 * Registrar que uma PESSOA cadastrou no destino. Recusa sem identificador —
 * é a mesma regra da formalização no Datapar (P1.6), pelo mesmo motivo.
 */
function marcarCadastrado({ idExterno, quem } = {}) {
  const id = String(idExterno || '').trim();
  if (!id) {
    return { ok: false, erro: 'informe o identificador que o destino devolveu' };
  }
  if (!quem) {
    return { ok: false, erro: 'marcação precisa de autor' };
  }
  return { ok: true, situacao: 'cadastrado', id_externo: id, quem, em: new Date().toISOString() };
}

/** Sem rede não há status remoto, e dizer que há seria mentira. */
function consultarStatus() {
  return { ok: false, situacao: null, motivo: 'modo assistido não consulta o destino: quem sabe é quem digitou' };
}

/**
 * Reconciliar, aqui, é comparar com um espelho que ALGUÉM traz (o robô do WR,
 * uma exportação). Sem espelho, devolve a lista do que está em aberto — não
 * inventa resposta.
 */
function reconciliar({ emAberto = [], espelho = null } = {}) {
  if (!espelho) {
    return { ok: false, motivo: 'sem espelho para comparar', emAberto: emAberto.length };
  }
  const achadas = new Set((espelho.chaves || []).map((k) => String(k).trim().toUpperCase()));
  const fechar = emAberto.filter((x) => achadas.has(String(x.chave || '').trim().toUpperCase()));
  return { ok: true, fechar, continuam: emAberto.length - fechar.length };
}

module.exports = { descrever, mapear, validar, executar, marcarCadastrado, consultarStatus, reconciliar, checklist };
