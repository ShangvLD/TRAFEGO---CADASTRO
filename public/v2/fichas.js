/* ============================================================================
   Fichas do cadastro (Condutor · Cavalo · Carreta · Proprietário) com dado REAL

   Como fichasCadastro() do protótipo (docs/v2/.../js/pecas.js), mas com as
   respostas de verdade: os campos do texto "Rótulo: valor | ..." vão para a
   ficha pelo rótulo, e os documentos pelo tipo. O que não se encaixa vai para
   "Outras respostas" e para a lista de documentos — nada é escondido.

   Só anexos RECEBIDOS aparecem: a lista do que o formulário exige não vem do
   servidor, então "faltando" não é dito (sinal inventado é pior que nenhum).

   Usado pelo Acompanhamento (public/v2/acompanhamento.js) e pelas duas telas
   de Solicitações de cadastro (views/responsavel.html e
   views/modulo-painel.html). Depende de window.ic (public/v2/icones.js).

   CPF: aparece INTEIRO (decisão de 18/12/2026 — o time copia para o Datapar
   e as gerenciadoras). Continua fora de log, URL e mensagem de erro.
   ========================================================================== */
(function () {
  'use strict';

  const ic = (n) => window.ic(n);
  const esc = (t) => String(t == null ? '' : t)
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Resultado do RDO? Espelha canonico() de src/tipos-documento.js. */
  const ehRdo = (tipo) =>
    String(tipo || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') === 'RESULTADO_RDO';
  const ehImagem = (nome) => /\.(png|jpe?g|gif|webp|bmp|heic)(\?|$)/i.test(String(nome || ''));

  /** CPF inteiro, como o time usa para cadastrar (000.000.000-00). Fora de 11 dígitos, como veio. */
  function formatarCpf(v) {
    const t = String(v == null ? '' : v).trim();
    const d = t.replace(/\D/g, '');
    return d.length === 11 ? d.slice(0, 3) + '.' + d.slice(3, 6) + '.' + d.slice(6, 9) + '-' + d.slice(9) : t;
  }

  /** Os campos do formulário, lidos do texto "Rótulo: valor | ...". Vazio e "." / "-" ficam de fora. */
  function campos(texto, opts) {
    const o = opts || {};
    return String(texto || '').split('|').map((p) => {
      const i = p.indexOf(':');
      if (i < 0) return null;
      const rot = p.slice(0, i).trim();
      let val = p.slice(i + 1).trim();
      if (!rot || !val || /^[.\-–—\s]*$/.test(val) || /^(n\/a|na)$/i.test(val) || /^prioridade$/i.test(rot)) return null;
      if (o.pular && o.pular.test(rot)) return null;
      if (/^cpf$|cpf do condutor/i.test(rot)) val = formatarCpf(val);
      return [rot, val];
    }).filter(Boolean);
  }

  /**
   * Anexos do Microsoft Forms ({ nome, url }, moram no SharePoint) no mesmo
   * formato dos documentos do portal, para entrarem nas fichas e na lista.
   * `origem` diz de onde vieram: no meio de uma análise, isso importa.
   */
  function anexosDoForms(anexos) {
    return (Array.isArray(anexos) ? anexos : []).map((a) => ({
      tipo: a.nome || 'Documento',
      nome_original: a.nome || 'Documento',
      nome_arquivo: a.nome || '',
      url: a.url || null,
      indisponivel: a.url ? null : 'Sem link disponível',
      origem: 'forms',
    }));
  }

  /** Cartão de um documento. */
  function docCard(d) {
    const nome = esc(d.tipo || d.nome_arquivo);
    const tam = d.tamanho ? Math.max(1, Math.round(d.tamanho / 1024)) + ' KB' : '';
    if (!d.url) {
      return `<div class="ac-doc ac-doc--fora">${ic('error')}<span><b>${nome}</b><small>${esc(d.indisponivel || 'Indisponível')}</small></span></div>`;
    }
    // Anexo do Forms mora no SharePoint: a imagem só abre logado no M365, então
    // a miniatura viria em branco. Fica o ícone; o link abre o arquivo.
    const visual = d.origem !== 'forms' && ehImagem(d.nome_arquivo || d.url)
      ? `<span class="ac-doc__thumb"><img src="${esc(d.url)}" alt="" loading="lazy" onerror="this.remove()"></span>`
      : `<span class="ac-doc__ic">${ic('description')}</span>`;
    const apoio = d.origem === 'forms'
      ? 'Microsoft Forms · abre no Microsoft 365'
      : esc(d.nome_original || d.nome_arquivo) + (tam ? ' · ' + tam : '');
    return `<a class="ac-doc" href="${esc(d.url)}" target="_blank" rel="noopener">${visual}
      <span><b>${nome}</b><small>${apoio}</small></span>${ic('open_in_new')}</a>`;
  }

  const NOME_BONITO = {
    'CONDUTOR': 'Nome do condutor', 'NOME': 'Nome do condutor', 'CPF': 'CPF do condutor',
    'EMAIL': 'E-mail do condutor', 'E-MAIL': 'E-mail do condutor', 'CONTATO MOT': 'Número do condutor',
    'NÚMERO DE TELEFONE': 'Número do condutor', 'CNH': 'Nº da CNH', 'CATEGORIA CNH': 'Categoria',
    'VALIDADE CNH': 'Validade da CNH', 'PLACA CAVALO': 'Placa', 'PLACA DO CAVALO': 'Placa',
    'PLACA CARRETA': 'Placa', 'PLACA DA CARRETA': 'Placa', 'PROPRIETÁRIO': 'Nome do proprietário',
    'CONTATO PROP': 'Contato', 'PIS PROPRIETÁRIO': 'PIS', 'RASTREADOR ID': 'ID do rastreador',
  };
  // Certificados de curso (Direção Defensiva/Segura, evitar acidentes, MOPP,
  // SEST SENAT...) têm card próprio, "Cursos" (pedido de 18/12/2026). Nomes
  // reais do Forms: "certificado evitar acidentes", "COMO EVITAR ACEIDE",
  // "emitircertificado", "Direção Defensiva - ...".
  const RE_CURSO = /CERTIFICAD|CURSO|DIRE[CÇ][AÃ]O|DEFENSIV|SEST|SENAT|ACIDENTE|ACEIDE|EVITAR|MOPP|TREINAMENTO/;
  function grupoDoCampo(rot) {
    const r = rot.toUpperCase();
    if (/CURSO|MOPP/.test(r)) return 'cursos';
    if (/PROPRIET|PAMBANK|\bPIS\b|CONTATO PROP/.test(r)) return 'proprietario';
    if (/CARRETA/.test(r)) return 'carreta';
    if (/CAVALO|\bTAG\b|RASTREADOR|CHASSI|RENAVAM|^PLACA/.test(r)) return 'cavalo';
    if (/CONDUTOR|^NOME$|CPF|E-?MAIL|CONTATO MOT|CNH|TELEFONE|MOTORISTA|LOCALIDADE/.test(r)) return 'condutor';
    return null;
  }
  function grupoDoDoc(d) {
    const t = String(d.tipo || d.nome_original || '').toUpperCase();
    if (/CARRETA/.test(t)) return 'carreta';
    if (/CRLV|CAVALO|VE[IÍ]CULO|ANTT|RNTRC|\bTAG\b/.test(t)) return 'cavalo';
    if (RE_CURSO.test(t)) return 'cursos';
    if (/PROPRIET|CONTRATO SOCIAL|CNPJ|PAMBANK/.test(t)) return 'proprietario';
    if (/CNH|CONDUTOR|MOTORISTA|RESID|ENDERE[CÇ]O|FOTO|SELFIE/.test(t)) return 'condutor';
    return null;
  }
  function rotuloDoCampo(rot, val) {
    const r = rot.toUpperCase();
    if (/^DOC PROPRIET|CPF ?\/ ?CNPJ/.test(r)) return String(val).replace(/\D/g, '').length === 14 ? 'CNPJ' : 'CPF';
    return NOME_BONITO[r] || rot;
  }

  /**
   * A foto do condutor segurando a CNH.
   *   Portal (formulário nativo): o arquivo está no armazenamento do portal, com
   *   link assinado: aparece em MINIATURA, mostrando o rosto. Só imagem é aceita
   *   no envio; a foto antiga que veio em PDF vira link.
   *   Microsoft Forms: chega como "SELFIE ..." ou "Foto ..." e mora no
   *   SharePoint, que só abre logado no M365: vira link (decisão de 18/12/2026).
   */
  const imagemDoPortal = (d) => d.url && d.origem !== 'forms'
    && (ehImagem(d.nome_arquivo || d.nome_original || d.url) || /^image\//i.test(d.content_type || ''));
  function acharFoto(docs) {
    const doPortal = docs.filter((d) => d.url && d.origem !== 'forms');
    const ehFoto = (d) => /FOTO|SELFIE/i.test(d.tipo || '');
    const nomeFoto = (d) => /condutor|motorista|foto|selfie/i.test(String(d.nome_original || d.nome_arquivo || ''));
    return doPortal.find((d) => ehFoto(d) && imagemDoPortal(d))
      || doPortal.find((d) => nomeFoto(d) && imagemDoPortal(d))
      || doPortal.find(ehFoto)
      || docs.find((d) => d.url && d.origem === 'forms' && /^\s*(selfie|foto)\b/i.test(String(d.nome_original || d.nome_arquivo || '')))
      || null;
  }
  function fotoDoCondutor(foto, carregando) {
    if (foto && imagemDoPortal(foto)) {
      return `<a class="foto-cnh ac-foto" href="${esc(foto.url)}" target="_blank" rel="noopener" title="Abrir a foto em tamanho real">
        <img src="${esc(foto.url)}" alt="Foto do condutor segurando a CNH" loading="lazy"
          onerror="this.parentNode.classList.add('foto-cnh--falhou');this.remove()">
        <span class="foto-cnh__leg">${ic('visibility')}Foto segurando a CNH</span></a>`;
    }
    if (foto) {
      const apoio = foto.origem === 'forms' ? 'Microsoft Forms · abre no Microsoft 365' : 'Enviada em PDF · abre o arquivo';
      return `<a class="foto-cnh foto-cnh--vazia foto-cnh--link" href="${esc(foto.url)}" target="_blank" rel="noopener"
        title="Abrir a foto do condutor com a CNH">${ic('person')}<span><b>Foto segurando a CNH</b>${apoio}</span>${ic('open_in_new')}</a>`;
    }
    if (carregando) return '';
    return `<div class="foto-cnh foto-cnh--vazia" role="img" aria-label="Foto segurando a CNH não anexada">
      ${ic('person')}<span><b>Foto segurando a CNH</b>não anexada</span></div>`;
  }

  /**
   * As fichas.
   * @param campos  [[rótulo, valor], ...] — de campos()
   * @param docs    documentos já recebidos ({ tipo, nome_arquivo, nome_original, url, indisponivel })
   * @param opts    { carregandoDocs: true } enquanto os documentos ainda estão a caminho
   * @returns { html, outros } — outros = campos que não couberam em nenhuma ficha
   */
  function fichas(listaCampos, docs, opts) {
    const o = opts || {};
    docs = docs || [];
    const G = { condutor: [], cavalo: [], carreta: [], proprietario: [], cursos: [] };
    const D2 = { condutor: [], cavalo: [], carreta: [], proprietario: [], cursos: [] };
    const outros = [];
    listaCampos.forEach((c) => { const g = grupoDoCampo(c[0]); (g ? G[g] : outros).push(c); });
    docs.forEach((d) => { const g = grupoDoDoc(d); if (g) D2[g].push(d); });
    const foto = acharFoto(D2.condutor.length ? D2.condutor : docs);
    const dl = (lista) => `<dl>${lista.map(([rot, val]) => {
      const cls = /PLACA/i.test(rot) ? 'placa' : /CPF|CNPJ|DOC|PIS|CHASSI|CNH$|CONTATO|TELEFONE|N[UÚ]MERO|RASTREADOR ID|PAMBANK/i.test(rot) ? 'num' : '';
      return `<dt>${esc(rotuloDoCampo(rot, val))}</dt><dd class="${cls}">${esc(val)}</dd>`;
    }).join('')}</dl>`;
    const anexos = (lista) => lista.length ? `<ul class="anexos">${lista.map((d) => d.url
      ? `<li class="anexos__i anexos__i--ok">${ic('check_circle')}<a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.tipo || d.nome_original || d.nome_arquivo)}</a><small>anexado</small></li>`
      : `<li class="anexos__i anexos__i--falta">${ic('error')}<span>${esc(d.tipo || d.nome_arquivo)}</span><small>${esc(d.indisponivel || 'indisponível')}</small></li>`).join('')}</ul>` : '';
    const cards = [];
    const ficha = (icone, titulo, g, extra) => {
      if (!G[g].length && !D2[g].length && !extra) return;
      // Cursos é feito de certificados: sem pergunta, não diz "sem respostas".
      const corpo = G[g].length ? dl(G[g]) : g === 'cursos' ? '' : '<p class="mudo">Sem respostas nesta parte.</p>';
      const docsDoCard = D2[g].filter((d) => d !== foto);
      cards.push(`<div class="ficha ficha--${g}"><h4>${ic(icone)}${titulo}${g === 'cursos' && docsDoCard.length
        ? `<span class="ficha__n">${docsDoCard.length} ${docsDoCard.length === 1 ? 'certificado' : 'certificados'}</span>` : ''}</h4>${extra || ''}
        ${corpo}${anexos(docsDoCard)}</div>`);
    };
    // O espaço da foto só existe quando há card do Condutor (e não no meio do carregamento).
    const temCondutor = G.condutor.length || D2.condutor.length;
    ficha('badge', 'Condutor', 'condutor', temCondutor || foto ? fotoDoCondutor(foto, o.carregandoDocs) : '');
    ficha('local_shipping', 'Cavalo', 'cavalo');
    ficha('rv_hookup', 'Carreta', 'carreta');
    ficha('business', 'Proprietário', 'proprietario');
    ficha('school', 'Cursos', 'cursos');
    const nota = o.carregandoDocs ? `<p class="nota">${ic('hourglass')} Carregando os documentos…</p>` : '';
    return { html: cards.length ? `<div class="fichas fichas--auto">${cards.join('')}</div>${nota}` : nota, outros };
  }

  window.FichasCadastro = { campos, fichas, docCard, anexosDoForms, formatarCpf, ehRdo, ehImagem };
})();
