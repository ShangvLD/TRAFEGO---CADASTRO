/* ============================================================================
   Armazenamento de arquivos — camada trocável

   POR QUE NÃO O DISCO DO SERVIDOR: o Vercel executa o app em funções
   serverless. O diretório do projeto é somente leitura, "/tmp" é descartado a
   cada invocação e nada é compartilhado entre instâncias — arquivo gravado ali
   desaparece sozinho. Guardar arquivo exige um serviço de objetos.

   PROVEDORES
     supabase  (padrão)  Supabase Storage, que já faz parte do projeto.
     memoria             só para teste automatizado; some ao reiniciar.

   O SharePoint entra aqui como um terceiro provedor quando o consentimento do
   Sites.Selected sair: o resto do sistema fala com esta interface e não sabe
   onde o arquivo está. Trocar o destino vira configuração, não reescrita.

   INTERFACE
     urlDeUpload(caminho, contentType)  -> { url, metodo, cabecalhos }
     enviar(caminho, buffer, contentType)
     baixar(caminho)                    -> Buffer
     urlDeLeitura(caminho, segundos)    -> URL temporária
     remover(caminho)
     disponivel()                       -> false quando não está configurado
   ========================================================================== */

require('dotenv').config();

const tiposDocumento = require('./tipos-documento');

const BUCKET = process.env.SUPABASE_BUCKET || 'cadastros';

/**
 * URL do projeto no Supabase.
 *
 * Pode ser deduzida da string de conexão do banco, que já existe — a
 * referência do projeto aparece nela. Mas em DOIS lugares diferentes,
 * conforme o tipo de conexão:
 *
 *   pooler:  postgresql://postgres.<REF>:senha@aws-1-....pooler.supabase.com
 *   direta:  postgresql://postgres:senha@db.<REF>.supabase.co
 *
 * Só a primeira forma era reconhecida. Com a conexão direta, a URL ficava
 * nula e o storage se dava por não configurado — mesmo com a chave presente,
 * porque disponivel() exige as duas. O sintoma era "Armazenamento não
 * configurado" sem nenhuma pista de que faltava a URL, e não a chave.
 */
function urlDoProjeto() {
  if (process.env.SUPABASE_URL) return process.env.SUPABASE_URL.replace(/\/+$/, '');

  const conn = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.SUPABASE_DB_URL || '';

  const ref =
    (conn.match(/postgres\.([a-z0-9]{20})/i) || [])[1] || // pooler
    (conn.match(/db\.([a-z0-9]{20})\.supabase\./i) || [])[1]; // conexão direta

  return ref ? `https://${ref}.supabase.co` : null;
}

const URL_BASE = urlDoProjeto();
const CHAVE = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// ---------------------------------------------------------------------------
// Nomes de arquivo e de pasta
// ---------------------------------------------------------------------------

/** Remove acentos, espaços e tudo que não seja letra, número, "_", "-" ou ".". */
function higienizar(texto, { permitirPonto = false } = {}) {
  const permitidos = permitirPonto ? /[^A-Za-z0-9._-]+/g : /[^A-Za-z0-9_-]+/g;
  return String(texto == null ? '' : texto)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(permitidos, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '');
}

/** Extensão do arquivo, em minúsculas e sem o ponto. */
function extensaoDe(nomeArquivo) {
  const m = String(nomeArquivo || '').match(/\.([A-Za-z0-9]{1,8})$/);
  return m ? m[1].toLowerCase() : '';
}

/**
 * Pasta de uma solicitação, no formato NOVO:
 *
 *     terceiro/012000/012435_JOAO_DA_SILVA_12345678900
 *     └ módulo  └ faixa  └ id      └ quem é, para quem navega
 *
 * A faixa é o id truncado no milhar: a solicitação 435 mora em "000000/",
 * a 12.435 em "012000/".
 *
 * TRÊS NÍVEIS, TRÊS RAZÕES DIFERENTES.
 *
 * MÓDULO na raiz porque a tabela "documentos" serve os três e cada um tem
 * regra própria: o espelho do canal do Teams copia terceiro e agregado e
 * deixa candidato de fora (processo de RH), e isso vira um prefixo em vez de
 * um filtro linha a linha.
 *
 * FAIXA (o id dividido por mil) porque listar objeto no Supabase é por
 * prefixo, e prefixo com cem mil entradas é lento no painel e paginado na
 * API. Com a faixa, nenhum nível passa de mil — em qualquer volume, para
 * sempre, sem manutenção: o número sai do próprio id.
 *
 * ID na frente do nome porque é o que amarra o arquivo a UM cadastro. Sem
 * ele, a identificação dependia de nome e CPF, que quase nenhum cadastro do
 * Forms tem — a pasta saía batizada com o e-mail de quem abriu o chamado e
 * terminada em "_SEM_CPF", COMPARTILHADA por todas as solicitações daquela
 * pessoa. Isso não é hipótese: três pastas em produção ficaram com o RDO de
 * dois cadastros diferentes cada (302 e 438, 377 e 450, 426 e 435). Só não
 * houve perda porque as extensões diferiam, e o upload usa upsert.
 *
 * NOME E CPF continuam no fim, e não por enfeite: esta mesma estrutura é
 * espelhada na pasta do canal do Teams (src/sincronizar-canal.js), onde
 * quem procura um documento procura por pessoa, não por número.
 *
 * Zeros à esquerda para a listagem sair em ordem numérica.
 *
 * @param modulo         terceiro | agregado | candidato
 * @param solicitacaoId  obrigatório; sem ele não há pasta possível
 * @param dono           { nome, cpf } — opcional, só melhora a leitura
 */
const POR_FAIXA = 1000;

function pastaDaSolicitacao(modulo, solicitacaoId, dono = {}) {
  const id = Number(solicitacaoId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(`Solicitação inválida para montar a pasta: "${solicitacaoId}"`);
  }

  const mod = higienizar(modulo).toLowerCase() || 'terceiro';
  const faixa = String(Math.floor(id / POR_FAIXA) * POR_FAIXA).padStart(6, '0');
  const numero = String(id).padStart(6, '0');

  // Nome e CPF são opcionais: a pasta precisa ser válida mesmo quando o
  // cadastro veio do Forms sem nenhum dos dois. Só o id é obrigatório.
  const n = higienizar(dono && dono.nome);
  const d = String((dono && dono.cpf) || '').replace(/\D+/g, '');
  const sufixo = [n, d].filter(Boolean).join('_');

  return `${mod}/${faixa}/${numero}${sufixo ? '_' + sufixo : ''}`;
}

/**
 * Pasta no formato ANTIGO: "CADASTROS/00377_JOAO_DA_SILVA_12345678900".
 *
 * Continua aqui porque os 12 arquivos que já estão em produção usam este
 * formato, e a migração (src/migrar-storage.js) precisa saber montá-lo para
 * encontrá-los. Nada novo é gravado aqui.
 *
 * @deprecated use pastaDaSolicitacao
 */
function pastaDoCadastro(nome, cpf, solicitacaoId) {
  const n = higienizar(nome) || 'SEM_NOME';
  const d = String(cpf || '').replace(/\D+/g, '') || 'SEM_CPF';

  const id = Number(solicitacaoId);
  const prefixo = Number.isInteger(id) && id > 0 ? `${String(id).padStart(5, '0')}_` : '';

  return `CADASTROS/${prefixo}${n}_${d}`;
}

/**
 * Caminho final do arquivo. O nome vem do TIPO do documento, não do arquivo
 * original — é o que garante "CNH.pdf" em vez de
 * "WhatsApp Image 2026-07-29 at 08.13.12_Melissa Pontes.jpeg".
 *
 * O tipo passa pelo código canônico (src/tipos-documento.js) antes de virar
 * nome de arquivo: era assim que "RESULTADO RDO", com espaço, chegava aqui e
 * saía "RESULTADO_RDO.pdf" — o nome do arquivo já estava certo, e era o
 * código no banco que estava errado. Agora os dois vêm da mesma função.
 *
 * @param sufixo  usado quando o mesmo tipo é enviado mais de uma vez (CNH_2)
 */
function caminhoDoArquivo(pasta, tipo, nomeOriginal, sufixo = 0) {
  const ext = extensaoDe(nomeOriginal);
  const base = tiposDocumento.canonico(tipo) || 'DOCUMENTO';
  const numero = sufixo > 0 ? `_${sufixo + 1}` : '';
  return `${pasta}/${base}${numero}${ext ? '.' + ext : ''}`;
}

/**
 * Valida um caminho lógico e devolve a forma normalizada.
 *
 * Fica AQUI, e não dentro de um provedor, porque o caminho volta pelo navegador
 * na hora de gravar e de registrar — e cada provedor "confia" de um jeito. O
 * Supabase aceita qualquer chave: sem esta conferência, um caminho trocado
 * escreve na raiz do bucket. Em disco, escreve fora da pasta do canal.
 *
 * DUAS FORMAS SÃO ACEITAS, e a segunda tem prazo:
 *
 *   nova     <modulo>/<faixa>/<pasta da solicitação>/<arquivo>
 *   legada   CADASTROS/<pasta do cadastro>/<arquivo>
 *
 * A legada continua valendo porque os 12 arquivos em produção estão nela e o
 * registro no banco aponta para lá. Recusá-la aqui não "limparia" nada —
 * apenas faria o download desses documentos parar de funcionar. Ela sai no
 * dia em que "SELECT count(*) FROM documentos WHERE caminho LIKE 'CADASTROS/%'"
 * devolver zero.
 */
const CAMINHO_NOVO = /^[a-z][a-z0-9_-]*\/\d{6}\/\d{6}(_[A-Z0-9_-]+)?\/[^/]+$/;
const CAMINHO_LEGADO = /^CADASTROS\/[^/]+\/[^/]+$/;

function validarCaminhoLogico(logico) {
  const limpo = String(logico == null ? '' : logico).replace(/\\/g, '/');

  if (!CAMINHO_NOVO.test(limpo) && !CAMINHO_LEGADO.test(limpo)) {
    throw new Error(`Caminho inválido: "${logico}"`);
  }
  // ".." nunca aparece num caminho que nós geramos (higienizar() remove ponto
  // das pontas), então a presença dele significa caminho adulterado.
  if (limpo.split('/').some((p) => p === '.' || p === '..')) {
    throw new Error(`Caminho inválido: "${logico}"`);
  }
  return limpo;
}

/**
 * Este caminho é mesmo DESTA solicitação?
 *
 * BURACO QUE ISTO TAPA: a rota /registrar recebe o caminho pelo navegador e
 * só conferia o FORMATO. Quem tinha acesso ao próprio cadastro podia
 * registrar, nele, um caminho apontando para a pasta de OUTRO — e a rota de
 * download aprovava, porque ela pergunta "este documento é desta
 * solicitação?" e a linha, recém-criada, dizia que sim. O resultado era ler a
 * CNH e o comprovante de residência de terceiros sabendo só o nome da pasta.
 *
 * Com a estrutura nova dá para conferir de verdade, porque módulo e id estão
 * NO caminho. No formato legado não dá: a pasta era nome+CPF, sem id. Por
 * isso ele devolve false aqui — nada novo é gravado nele, e a migração
 * atualiza o banco direto, sem passar por esta rota.
 */
function caminhoPertenceA(logico, modulo, solicitacaoId) {
  const partes = String(logico || '').replace(/\\/g, '/').split('/');
  if (partes.length !== 4) return false;

  const id = Number(solicitacaoId);
  if (!Number.isInteger(id) || id <= 0) return false;

  const numero = String(id).padStart(6, '0');
  const esperado = higienizar(modulo).toLowerCase();

  // A pasta da solicitação é "000435" ou "000435_JOAO_...": o id sozinho ou
  // seguido de "_". Sem a segunda condição, "000435" casaria com "0004351".
  const alvo = partes[2];
  const bate = alvo === numero || alvo.startsWith(numero + '_');

  return partes[0] === esperado && bate;
}

/** O caminho está no formato antigo? Usado pela migração e pelo diagnóstico. */
function caminhoLegado(logico) {
  return CAMINHO_LEGADO.test(String(logico || '').replace(/\\/g, '/'));
}


// ---------------------------------------------------------------------------
// Tipos e tamanho aceitos
// ---------------------------------------------------------------------------
const TIPOS_ACEITOS = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
};

const EXTENSOES_ACEITAS = ['pdf', 'jpg', 'jpeg', 'png'];

/**
 * Documento que é FOTO (hoje: FOTO_CONDUTOR_CNH, "Foto segurando a CNH"): só
 * imagem. A janela de análise mostra o rosto do motorista em miniatura, e PDF
 * não vira miniatura (decisão de 18/12/2026: "para o formulário nativo isso
 * tem que funcionar").
 */
const EXTENSOES_FOTO = ['jpg', 'jpeg', 'png'];
const ehTipoFoto = (tipo) => /FOTO|SELFIE/i.test(String(tipo || ''));

/** Tamanho máximo por arquivo, em MB (configurável). */
const TAMANHO_MAXIMO_MB = Number(process.env.UPLOAD_MAX_MB || 15);
const TAMANHO_MAXIMO = TAMANHO_MAXIMO_MB * 1024 * 1024;

function validarArquivo({ nome, contentType, tamanho, tipo }) {
  const ext = extensaoDe(nome);

  if (!EXTENSOES_ACEITAS.includes(ext)) {
    return { ok: false, erro: `Formato não aceito. Envie ${EXTENSOES_ACEITAS.join(', ')}.` };
  }
  if (ehTipoFoto(tipo) && (!EXTENSOES_FOTO.includes(ext) || (contentType && !/^image\//i.test(String(contentType))))) {
    return { ok: false, erro: 'Esta foto precisa ser uma imagem (JPG ou PNG), não PDF: é ela que mostra o rosto do motorista na análise.' };
  }
  // O content-type vem do navegador e é falsificável; a extensão também. Aqui
  // os dois precisam bater, o que já barra o engano comum (renomear .exe
  // para .pdf não passa, porque o navegador manda o tipo real).
  if (contentType && !TIPOS_ACEITOS[String(contentType).toLowerCase()]) {
    return { ok: false, erro: `Tipo de arquivo não aceito (${contentType}).` };
  }
  if (tamanho != null && Number(tamanho) > TAMANHO_MAXIMO) {
    return { ok: false, erro: `Arquivo maior que ${TAMANHO_MAXIMO_MB} MB.` };
  }
  if (tamanho != null && Number(tamanho) <= 0) {
    return { ok: false, erro: 'Arquivo vazio.' };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Provedor: Supabase Storage (via API REST, sem dependência nova)
// ---------------------------------------------------------------------------
function cabecalhos(extra = {}) {
  return { Authorization: `Bearer ${CHAVE}`, apikey: CHAVE, ...extra };
}

async function conferir(resposta, oQue) {
  if (resposta.ok) return resposta;
  const corpo = await resposta.text().catch(() => '');
  throw new Error(`${oQue} falhou (HTTP ${resposta.status}): ${corpo.slice(0, 300)}`);
}

const supabase = {
  nome: 'supabase',

  /**
   * Contêiner onde o arquivo é gravado, guardado junto com o registro.
   *
   * "provedor" diz o SERVIÇO; o bucket diz ONDE dentro dele. Como ele vem de
   * SUPABASE_BUCKET, trocar a variável tornaria ilegal todo arquivo anterior
   * — o registro apontaria para um bucket que não é mais o atual, e a leitura
   * falharia sem dizer por quê. Gravado na linha, o arquivo antigo continua
   * sendo procurado no bucket antigo.
   */
  bucket: BUCKET,

  disponivel() {
    return !!(URL_BASE && CHAVE);
  },

  /**
   * O que falta, quando não está disponível.
   *
   * São duas exigências (URL do projeto e chave) e o sintoma das duas é
   * idêntico: "armazenamento não configurado". Sem separar, a única saída é
   * adivinhar — foi o que aconteceu aqui, com a variável criada mas vazia.
   */
  oQueFalta() {
    const faltas = [];
    if (!URL_BASE) {
      faltas.push('a URL do projeto (defina SUPABASE_URL, ou confira a DATABASE_URL)');
    }
    if (!CHAVE) {
      faltas.push('a chave SUPABASE_SERVICE_KEY (a variável existe mas está vazia?)');
    }
    return faltas;
  },

  /**
   * Garante que o bucket existe. Idempotente; roda uma vez por processo.
   *
   * Consulta ANTES de criar porque o Supabase responde "já existe" com HTTP
   * 400 (e "statusCode":"409" no corpo), não com 409 no status — conferir só o
   * status trataria o caso normal como erro.
   */
  async prepararBucket() {
    if (this._pronto) return;

    const existe = await fetch(`${URL_BASE}/storage/v1/bucket/${BUCKET}`, {
      headers: cabecalhos(),
    });
    if (existe.ok) {
      this._pronto = true;
      return;
    }

    const r = await fetch(`${URL_BASE}/storage/v1/bucket`, {
      method: 'POST',
      headers: cabecalhos({ 'Content-Type': 'application/json' }),
      // Privado: os arquivos só são acessíveis por URL assinada, com validade.
      body: JSON.stringify({
        id: BUCKET,
        name: BUCKET,
        public: false,
        file_size_limit: TAMANHO_MAXIMO,
        allowed_mime_types: Object.keys(TIPOS_ACEITOS),
      }),
    });

    if (!r.ok) {
      // Corrida entre duas instâncias criando ao mesmo tempo: se o motivo for
      // "já existe", o objetivo foi alcançado de qualquer forma.
      const corpo = await r.text().catch(() => '');
      if (!/already exists|Duplicate|"409"/i.test(corpo)) {
        throw new Error(`Criar bucket falhou (HTTP ${r.status}): ${corpo.slice(0, 300)}`);
      }
    }
    this._pronto = true;
  },

  /**
   * URL assinada para o NAVEGADOR enviar direto ao storage.
   *
   * Por que direto: a função do Vercel tem limite de ~4,5 MB no corpo da
   * requisição. Passando o arquivo por ela, um PDF grande falharia — e ainda
   * gastaria tempo de execução à toa.
   *
   * upsert: sem isso o Supabase recusa com 409 quando a chave já existe, e o
   * envio quebra para sempre naquele caminho. Acontece com objeto órfão (o
   * registro do banco sumiu e o arquivo ficou), e aí a tela mostra "Erro
   * interno" sem que ninguém consiga consertar pelo portal. Sobrescrever é o
   * comportamento certo: chegar no mesmo caminho significa reenviar o mesmo
   * documento — envio de um tipo repetido já ganha sufixo antes de chegar aqui.
   */
  async urlDeUpload(caminho) {
    await this.prepararBucket();
    const r = await conferir(
      await fetch(`${URL_BASE}/storage/v1/object/upload/sign/${BUCKET}/${encodeURI(caminho)}`, {
        method: 'POST',
        // O upsert vai no CABEÇALHO; no corpo o Supabase ignora e responde 409.
        headers: cabecalhos({ 'Content-Type': 'application/json', 'x-upsert': 'true' }),
        body: JSON.stringify({ expiresIn: 60 * 10 }),
      }),
      'Assinar upload'
    );
    const j = await r.json();
    // O token traz o upsert, mas o PUT também precisa do cabeçalho.
    return { url: `${URL_BASE}/storage/v1${j.url}`, metodo: 'PUT', cabecalhos: { 'x-upsert': 'true' } };
  },

  async enviar(caminho, buffer, contentType) {
    await this.prepararBucket();
    await conferir(
      await fetch(`${URL_BASE}/storage/v1/object/${BUCKET}/${encodeURI(caminho)}`, {
        method: 'POST',
        headers: cabecalhos({ 'Content-Type': contentType || 'application/octet-stream', 'x-upsert': 'true' }),
        body: buffer,
      }),
      'Enviar arquivo'
    );
    return { caminho };
  },

  /**
   * Assina VÁRIOS caminhos numa requisição só.
   *
   * Medido: assinar um caminho custa ~900ms (ida e volta até o Supabase), e
   * esse tempo é quase todo latência — sete em paralelo davam 1023ms, sete em
   * série davam 1820ms. Em lote, os sete saem no mesmo ~900ms de uma
   * requisição, e não abrem sete conexões.
   *
   * @returns Map de caminho -> URL (o caminho que falhar simplesmente não entra)
   */
  async urlsDeLeitura(caminhos, segundos = 600) {
    const mapa = new Map();
    const lista = [...new Set((caminhos || []).filter(Boolean))];
    if (!lista.length) return mapa;

    const r = await fetch(`${URL_BASE}/storage/v1/object/sign/${BUCKET}`, {
      method: 'POST',
      headers: cabecalhos({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ expiresIn: segundos, paths: lista }),
    });
    if (!r.ok) return mapa; // quem chamou cai para a assinatura individual

    for (const item of await r.json()) {
      // O Supabase devolve um item por caminho, com "error" preenchido quando
      // aquele falhou — um arquivo ausente não pode derrubar os outros seis.
      if (item && item.signedURL && !item.error) {
        mapa.set(String(item.path).replace(/^\/+/, ''), `${URL_BASE}/storage/v1${item.signedURL}`);
      }
    }
    return mapa;
  },

  async baixar(caminho) {
    const r = await conferir(
      await fetch(`${URL_BASE}/storage/v1/object/${BUCKET}/${encodeURI(caminho)}`, {
        headers: cabecalhos(),
      }),
      'Baixar arquivo'
    );
    return Buffer.from(await r.arrayBuffer());
  },

  /** URL temporária de leitura — o navegador baixa sem passar pelo servidor. */
  async urlDeLeitura(caminho, segundos = 600) {
    const r = await conferir(
      await fetch(`${URL_BASE}/storage/v1/object/sign/${BUCKET}/${encodeURI(caminho)}`, {
        method: 'POST',
        headers: cabecalhos({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ expiresIn: segundos }),
      }),
      'Assinar leitura'
    );
    const j = await r.json();
    return `${URL_BASE}/storage/v1${j.signedURL || j.signedUrl}`;
  },

  async remover(caminho) {
    const r = await fetch(`${URL_BASE}/storage/v1/object/${BUCKET}/${encodeURI(caminho)}`, {
      method: 'DELETE',
      headers: cabecalhos(),
    });
    // 404 = já não existe; para quem chamou, o efeito é o mesmo.
    if (!r.ok && r.status !== 404) await conferir(r, 'Remover arquivo');
    return true;
  },
};

// ---------------------------------------------------------------------------
// Provedor: PASTA — grava numa pasta do disco (canal do Teams via OneDrive)
//
// Para que serve: gravar direto na pasta do canal sincronizada pelo OneDrive.
// O arquivo aparece no Teams sem passar por serviço nenhum e sem depender do
// consentimento do SharePoint.
//
// LIMITAÇÃO INCONTORNÁVEL: só funciona com o app rodando na MÁQUINA que tem a
// pasta. Em produção (Vercel) o app roda num datacenter e não alcança disco de
// ninguém — lá o provedor se declara indisponível.
//
// Diferença de fluxo: no Supabase o navegador envia direto ao storage por URL
// assinada. Aqui não existe URL para gravar em disco, então o arquivo PASSA
// PELO SERVIDOR (uploadDireto = false). Rodando local isso não é problema; o
// limite de 4,5 MB no corpo da requisição é do Vercel, que não está no caminho.
// ---------------------------------------------------------------------------
const fs = require('node:fs');
const caminhoDeSistema = require('node:path');

const PASTA_BASE = process.env.PASTA_CANAL || '';

/**
 * Converte o caminho lógico ("CADASTROS/JOAO_.../CNH.pdf") em caminho de disco.
 *
 * O prefixo "CADASTROS/" é descartado: a pasta configurada JÁ é a raiz dos
 * cadastros, e repetir criaria ".../CADASTROS/CADASTROS/...".
 *
 * Valida contra travessia de diretório: o caminho volta do navegador na hora de
 * registrar o arquivo, então ".." ou caminho absoluto poderia escrever fora da
 * pasta. O resultado é conferido para estar DENTRO da base.
 */
function caminhoEmDisco(logico) {
  const limpo = validarCaminhoLogico(logico);
  const relativo = limpo.replace(/^CADASTROS\//, '');
  const destino = caminhoDeSistema.resolve(PASTA_BASE, ...relativo.split('/'));
  const base = caminhoDeSistema.resolve(PASTA_BASE);
  if (destino !== base && !destino.startsWith(base + caminhoDeSistema.sep)) {
    throw new Error(`Caminho fora da pasta permitida: "${logico}"`);
  }
  return destino;
}

const pasta = {
  nome: 'pasta',
  bucket: null, // grava em disco; não há contêiner a registrar
  uploadDireto: false, // o arquivo passa pelo servidor

  disponivel() {
    if (!PASTA_BASE) return false;
    try {
      return fs.statSync(PASTA_BASE).isDirectory();
    } catch {
      return false;
    }
  },

  /** Não há URL para gravar em disco: o servidor recebe e grava. */
  async urlDeUpload() {
    return { url: null, metodo: 'POST', direto: false };
  },

  async enviar(logico, buffer, _contentType) {
    const destino = caminhoEmDisco(logico);
    fs.mkdirSync(caminhoDeSistema.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, buffer);
    return { caminho: logico };
  },

  async baixar(logico) {
    return fs.readFileSync(caminhoEmDisco(logico));
  },

  /** Sem URL pública: quem lê é o próprio servidor, pela rota de download. */
  async urlDeLeitura() {
    return null;
  },

  async remover(logico) {
    const destino = caminhoEmDisco(logico);
    try {
      fs.unlinkSync(destino);
      // Remove a pasta do cadastro se ficou vazia, para não acumular pasta
      // órfã no canal a cada exclusão.
      const dir = caminhoDeSistema.dirname(destino);
      if (fs.readdirSync(dir).filter((n) => n !== 'desktop.ini').length === 0) {
        fs.rmdirSync(dir);
      }
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    return true;
  },
};

// ---------------------------------------------------------------------------
// Provedor: memória (teste automatizado)
// ---------------------------------------------------------------------------
const memoria = {
  nome: 'memoria',
  bucket: null,
  _arquivos: new Map(),
  disponivel: () => true,
  async urlDeUpload(caminho) {
    return { url: `memoria://${caminho}`, metodo: 'PUT' };
  },
  async enviar(caminho, buffer, contentType) {
    this._arquivos.set(caminho, { buffer: Buffer.from(buffer), contentType });
    return { caminho };
  },
  async baixar(caminho) {
    const a = this._arquivos.get(caminho);
    if (!a) throw new Error(`Arquivo não encontrado: ${caminho}`);
    return a.buffer;
  },
  async urlDeLeitura(caminho) {
    return `memoria://${caminho}`;
  },
  async remover(caminho) {
    this._arquivos.delete(caminho);
    return true;
  },
};

const PROVEDORES = { supabase, pasta, memoria };

/**
 * Provedor em uso.
 *
 * STORAGE_PROVEDOR manda, quando definido — mas só se estiver DISPONÍVEL: pedir
 * "pasta" em produção não faria o upload gravar em lugar nenhum.
 *
 * Na dúvida, Supabase. É o único que o site alcança rodando no Vercel; gravar
 * na pasta por engano deixaria o documento sem abrir em produção, e isso só
 * aparece depois, quando alguém precisa do arquivo.
 */
function provedor() {
  const escolhido = process.env.STORAGE_PROVEDOR;
  if (escolhido && PROVEDORES[escolhido] && PROVEDORES[escolhido].disponivel()) {
    return PROVEDORES[escolhido];
  }
  if (supabase.disponivel()) return supabase;
  if (pasta.disponivel()) return pasta;

  // Nunca cair em "memoria" sozinho. Memória aceita o arquivo e o perde no
  // reinício — em produção isso seria upload que parece funcionar e some, e
  // ninguém descobre até precisarem do documento. Devolvendo o Supabase
  // indisponível, prepararEnvio() recusa com "armazenamento não configurado",
  // que é a verdade. Para teste automatizado, peça memoria explicitamente.
  return supabase;
}

/**
 * Provedor pelo NOME gravado junto com o documento.
 *
 * O mesmo banco atende dois ambientes: a máquina local (que grava na pasta do
 * canal) e o Vercel (que grava no Supabase). Um arquivo que está na pasta não
 * está no Supabase. Ler sempre pelo provedor atual devolveria link assinado
 * para um objeto inexistente — erro sem explicação, do tipo que faz perder
 * tempo procurando.
 *
 * Devolve null quando aquele provedor não existe neste ambiente; quem chama
 * transforma isso numa mensagem que diz o que houve.
 */
function provedorDe(nome) {
  if (!nome) return provedor(); // registro antigo, sem provedor gravado
  const p = PROVEDORES[nome];
  return p && p.disponivel() ? p : null;
}

/** O upload passa pelo servidor (true) ou vai direto ao storage (false)? */
function uploadPassaPeloServidor() {
  return provedor().uploadDireto === false;
}

module.exports = {
  provedor,
  provedorDe,
  uploadPassaPeloServidor,
  PROVEDORES,
  BUCKET,
  TAMANHO_MAXIMO,
  TAMANHO_MAXIMO_MB,
  EXTENSOES_ACEITAS,
  EXTENSOES_FOTO,
  ehTipoFoto,
  TIPOS_ACEITOS,
  higienizar,
  extensaoDe,
  pastaDaSolicitacao,
  pastaDoCadastro,
  caminhoDoArquivo,
  validarCaminhoLogico,
  caminhoPertenceA,
  caminhoLegado,
  URL_PROJETO: URL_BASE,
  validarArquivo,
};
