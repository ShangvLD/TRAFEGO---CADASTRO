/* ============================================================================
   Usuários no visual do protótipo aprovado (docs/v2/visual-geral, tela 7.x).

   Usa SÓ as rotas que já existem (nada muda no servidor):
     GET   /api/admin/usuarios            lista + papéis + senha mínima
     POST  /api/admin/usuarios            cria
     PATCH /api/admin/usuarios/:id        papel e/ou ativo
     POST  /api/admin/usuarios/:id/senha  senha nova

   Do protótipo ficou: tabela com papel e situação em chips, edição em gaveta,
   e janelas próprias no lugar do prompt() do navegador. O "Excluir" do
   protótipo NÃO entra: não existe rota para isso, e "Inativo" já tira o
   acesso sem perder o histórico. Nome e e-mail aparecem na edição só para
   leitura, porque o servidor não os altera.
   ========================================================================== */
(function () {
  const C = window.CVG;
  const { $, $$, esc } = C;
  const ic = (n, c) => window.ic(n, c);

  let PAPEIS = [];
  let MEU_ID = null;
  let SENHA_MINIMA = 8;
  let USUARIOS = [];

  const raiz = () => document.getElementById('av-pagina');
  const rotuloPapel = (v) => (PAPEIS.find((p) => p.valor === v) || {}).rotulo || v;

  function resumoAcesso(u) {
    const partes = [];
    if (u.formularios && u.formularios.length) partes.push('preenche: ' + u.formularios.join(', '));
    if (u.paineis && u.paineis.length) partes.push('acompanha: ' + u.paineis.join(', '));
    return partes.length ? partes.join(' · ') : '—';
  }

  function gerarSenha() {
    // Sem caracteres ambíguos (0/O, 1/l/I): a senha costuma ser ditada.
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const b = new Uint32Array(12);
    crypto.getRandomValues(b);
    return Array.from(b, (n) => abc[n % abc.length]).join('');
  }

  async function chamar(url, metodo, corpo) {
    const r = await fetch(url, {
      method: metodo || 'GET',
      headers: corpo ? { 'Content-Type': 'application/json' } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    if (r.status === 401) { window.location.href = '/login'; return new Promise(() => {}); }
    const j = await r.json().catch(() => ({}));
    return { r, j };
  }

  /* ---- Página -------------------------------------------------------- */
  function desenhar() {
    const ativos = USUARIOS.filter((u) => u.ativo).length;
    raiz().innerHTML = `
      <section class="pcab"><div class="pcab__linha">
        <div class="pcab__tit"><h2>Usuários</h2>
          <p class="mudo">Quem entra no Portal e o que cada um pode fazer · ${USUARIOS.length} pessoa(s), ${ativos} ativa(s)</p></div>
        <div class="pcab__acoes">
          <button class="btn" id="btn-atualizar">${ic('refresh')}Atualizar</button>
          <button class="btn btn--pri" id="btn-novo">${ic('person_add')}Novo usuário</button>
        </div>
      </div></section>

      <section class="cartao cartao--tabela">
        ${USUARIOS.length ? `<div class="grade-caixa"><table class="grade">
          <thead><tr><th><span>Pessoa</span></th><th><span>Papel</span></th><th><span>Acessa</span></th>
            <th><span>Situação</span></th><th class="dir"><span>Ações</span></th></tr></thead>
          <tbody>${USUARIOS.map(linha).join('')}</tbody>
        </table></div>` : C.estado('vazio', 'Nenhum usuário', 'Crie o primeiro acesso em Novo usuário.')}
      </section>
      <p class="nota">${ic('info')} O papel decide quais formulários a pessoa preenche e quais painéis acompanha.
        Para tirar o acesso de alguém, deixe a pessoa <b>Inativa</b>: ela para de entrar e o histórico fica.</p>`;

    $('#btn-atualizar').addEventListener('click', carregar);
    $('#btn-novo').addEventListener('click', novo);
    $$('[data-editar]').forEach((b) => b.addEventListener('click', () => editar(USUARIOS.find((u) => String(u.id) === b.dataset.editar))));
    $$('[data-senha]').forEach((b) => b.addEventListener('click', () => senha(USUARIOS.find((u) => String(u.id) === b.dataset.senha))));
  }

  function linha(u) {
    const eu = Number(u.id) === Number(MEU_ID);
    const tom = u.papel === 'admin' ? 'info' : String(u.papel).startsWith('responsavel') ? 'neu' : 'contorno';
    return `<tr class="${u.ativo ? '' : 'linha-inativa'}" data-id="${u.id}">
      <td class="c-nome"><span class="resp"><span class="avatar avatar--p">${esc(C.iniciais(u.nome || u.email || '?'))}</span>
        <span><span class="principal-txt">${esc(u.nome)}${eu ? ' ' + C.chip('info', 'você') : ''}</span><span class="sub">${esc(u.email)}</span></span></span></td>
      <td>${C.chip(tom, u.papelRotulo || rotuloPapel(u.papel))}</td>
      <td><span class="sub">${esc(resumoAcesso(u))}</span></td>
      <td>${u.ativo ? C.chip('ok', 'Ativo', 'check') : C.chip('neu', 'Inativo', 'close')}</td>
      <td class="dir nw"><button class="btn btn--pequeno" data-editar="${u.id}">${ic('edit')}Editar</button>
        <button class="btn btn--pequeno" data-senha="${u.id}">${ic('lightbulb')}Nova senha</button></td>
    </tr>`;
  }

  /* ---- Novo usuário (gaveta) ------------------------------------------- */
  function novo() {
    C.gaveta({
      titulo: 'Novo usuário',
      sub: 'A senha inicial fica visível para você copiar e enviar à pessoa.',
      corpo: `
        <div class="secao-f">
          <label class="campo" data-campo="nome"><span>Nome completo</span><input id="n-nome" maxlength="120" placeholder="Nome e sobrenome" autocomplete="off"><small class="campo__erro" hidden></small></label>
          <label class="campo" data-campo="email"><span>E-mail</span><input id="n-email" type="email" maxlength="254" placeholder="pessoa@jomedlog.com.br" autocomplete="off"><small class="campo__erro" hidden></small></label>
          <div class="campo" data-campo="senha"><span>Senha inicial</span>
            <div style="display:flex;gap:8px"><input id="n-senha" maxlength="72" placeholder="mínimo ${SENHA_MINIMA} caracteres" autocomplete="off" style="flex:1">
              <button type="button" class="btn" id="n-gerar">${ic('sync')}Gerar</button></div>
            <small class="campo__erro" hidden></small></div>
        </div>
        <div class="secao-f"><h3>Papel</h3>
          <div class="campo" data-campo="papel">
            <div class="radios radios--col">${PAPEIS.map((p) => `<label class="radio"><input type="radio" name="n-papel" value="${esc(p.valor)}">
              <span>${esc(p.rotulo)}<small class="mudo" style="display:block">${esc(resumoAcesso(p))}</small></span></label>`).join('')}</div>
            <small class="campo__erro" hidden></small></div>
        </div>`,
      pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--pri" id="n-criar">${ic('person_add')}Criar usuário</button>`,
      aoAbrir: (g) => {
        $('#n-gerar', g).addEventListener('click', () => { $('#n-senha', g).value = gerarSenha(); });
        $('#n-criar', g).addEventListener('click', async () => {
          $$('[data-campo]', g).forEach((c) => { c.classList.remove('campo--erro'); const e = $('.campo__erro', c); e.hidden = true; e.textContent = ''; });
          const marcado = $('input[name="n-papel"]:checked', g);
          const dados = { nome: $('#n-nome', g).value, email: $('#n-email', g).value, senha: $('#n-senha', g).value, papel: marcado ? marcado.value : '' };
          const b = $('#n-criar', g); b.disabled = true;
          try {
            const { r, j } = await chamar('/api/admin/usuarios', 'POST', dados);
            if (!r.ok || !j.ok) {
              const erros = j.erros || { nome: j.erro || 'Não foi possível criar.' };
              Object.keys(erros).forEach((k) => {
                const c = $(`[data-campo="${k}"]`, g); if (!c) return;
                c.classList.add('campo--erro'); const e = $('.campo__erro', c); e.hidden = false; e.textContent = erros[k];
              });
              return;
            }
            C.fecharCamada();
            await carregar();
            C.modal({
              titulo: 'Usuário criado',
              sub: esc(dados.email),
              corpo: `<div class="alerta alerta--ok">${ic('check_circle')}<span><strong>Envie a senha inicial à pessoa</strong>
                e peça que ela troque no primeiro acesso.</span></div>
                <label class="campo"><span>Senha inicial</span><input value="${esc(dados.senha)}" readonly id="n-mostra"></label>`,
              pe: `<button class="btn" id="n-copiar">${ic('content_copy')}Copiar senha</button><button class="btn btn--pri" data-fechar>Pronto</button>`,
              aoAbrir: (m) => $('#n-copiar', m).addEventListener('click', () => {
                const i = $('#n-mostra', m); i.select();
                (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(
                  () => C.toast('Senha copiada', 'content_copy'), () => C.toast('Selecione e copie a senha', 'info'));
              }),
            });
          } finally { b.disabled = false; }
        });
      },
    });
  }

  /* ---- Editar (gaveta) ------------------------------------------------- */
  function editar(u) {
    if (!u) return;
    const eu = Number(u.id) === Number(MEU_ID);
    const temPapel = PAPEIS.some((p) => p.valor === u.papel);
    const opcoes = (temPapel ? [] : [{ valor: u.papel, rotulo: u.papelRotulo || u.papel, legado: true }]).concat(PAPEIS);
    C.gaveta({
      titulo: 'Editar usuário',
      sub: esc(u.email),
      corpo: `
        <div class="secao-f">
          <label class="campo"><span>Nome</span><input value="${esc(u.nome)}" readonly></label>
          <label class="campo"><span>E-mail</span><input value="${esc(u.email)}" readonly></label>
          <p class="mudo" style="font-size:.88rem;margin:0">Nome e e-mail não são alterados por esta tela.</p>
        </div>
        <div class="secao-f"><h3>Papel</h3>
          <p class="mudo" style="font-size:.88rem;margin:0 0 6px">O papel decide quais formulários a pessoa preenche e quais painéis ela acompanha.</p>
          <div class="radios radios--col">${opcoes.map((p) => `<label class="radio"><input type="radio" name="e-papel" value="${esc(p.valor)}" ${p.valor === u.papel ? 'checked' : ''}>
            <span>${esc(p.rotulo)}${p.legado ? ' <small class="mudo">(papel antigo)</small>' : `<small class="mudo" style="display:block">${esc(resumoAcesso(p))}</small>`}</span></label>`).join('')}</div>
        </div>
        <div class="secao-f"><h3>Situação</h3>
          <label class="radio"><input type="radio" name="e-sit" value="1" ${u.ativo ? 'checked' : ''}><span>Ativo: pode entrar</span></label>
          <label class="radio"><input type="radio" name="e-sit" value="0" ${u.ativo ? '' : 'checked'}><span>Inativo: não entra, mas o histórico fica</span></label>
          ${eu ? '<p class="mudo" style="font-size:.88rem;margin:6px 0 0">Esta é a sua conta.</p>' : ''}
        </div>
        <div class="alerta alerta--err" id="e-erro" hidden></div>`,
      pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--pri" id="e-salvar">${ic('save')}Salvar</button>`,
      aoAbrir: (g) => {
        $('#e-salvar', g).addEventListener('click', async () => {
          const papel = ($('input[name="e-papel"]:checked', g) || {}).value;
          const ativo = ($('input[name="e-sit"]:checked', g) || {}).value === '1';
          const corpo = {};
          if (papel && papel !== u.papel) corpo.papel = papel;
          if (ativo !== !!u.ativo) corpo.ativo = ativo;
          if (!Object.keys(corpo).length) { C.fecharCamada(); return; }
          const b = $('#e-salvar', g); b.disabled = true;
          try {
            const { r, j } = await chamar('/api/admin/usuarios/' + u.id, 'PATCH', corpo);
            if (!r.ok || !j.ok) {
              const e = $('#e-erro', g); e.hidden = false;
              e.innerHTML = ic('error') + '<span>' + esc(j.erro || 'Não foi possível salvar.') + '</span>';
              return;
            }
            C.fecharCamada(); C.toast('Alterações salvas', 'check_circle'); carregar();
          } finally { b.disabled = false; }
        });
      },
    });
  }

  /* ---- Nova senha (janela, no lugar do prompt) --------------------------- */
  function senha(u) {
    if (!u) return;
    C.modal({
      titulo: 'Nova senha para ' + u.nome,
      sub: esc(u.email),
      corpo: `<div class="campo" id="s-campo"><span>Nova senha</span>
          <div style="display:flex;gap:8px"><input id="s-senha" maxlength="72" placeholder="mínimo ${SENHA_MINIMA} caracteres" autocomplete="off" style="flex:1">
            <button type="button" class="btn" id="s-gerar">${ic('sync')}Gerar</button></div>
          <small class="campo__erro" hidden></small></div>
        <p class="mudo" style="font-size:.88rem;margin:0">Informe a nova senha à pessoa. Ela não é mostrada de novo depois.</p>`,
      pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--pri" id="s-salvar">Definir senha</button>`,
      aoAbrir: (m) => {
        $('#s-gerar', m).addEventListener('click', () => { $('#s-senha', m).value = gerarSenha(); });
        $('#s-salvar', m).addEventListener('click', async () => {
          const campo = $('#s-campo', m), err = $('.campo__erro', campo);
          campo.classList.remove('campo--erro'); err.hidden = true;
          const b = $('#s-salvar', m); b.disabled = true;
          try {
            const { r, j } = await chamar('/api/admin/usuarios/' + u.id + '/senha', 'POST', { senha: $('#s-senha', m).value });
            if (!r.ok || !j.ok) { campo.classList.add('campo--erro'); err.hidden = false; err.textContent = j.erro || 'Não foi possível trocar a senha.'; return; }
            C.fecharCamada(); C.toast('Senha alterada. Informe a nova senha à pessoa.', 'check_circle');
          } finally { b.disabled = false; }
        });
      },
    });
  }

  /* ---- Carga ----------------------------------------------------------- */
  async function carregar() {
    const el = raiz();
    if (!USUARIOS.length) el.innerHTML = `<section class="cartao">${C.esqueleto(6)}</section>`;
    try {
      const { r, j } = await chamar('/api/admin/usuarios');
      if (r.status === 403) { el.innerHTML = C.estado('semacesso', 'Somente administradores', 'Esta tela é do administrador do Portal.'); return; }
      if (!j.ok) throw new Error(j.erro || 'Erro ao carregar.');
      PAPEIS = j.papeis || [];
      MEU_ID = j.meuId;
      SENHA_MINIMA = j.senhaMinima || 8;
      USUARIOS = j.usuarios || [];
      desenhar();
    } catch (e) {
      el.innerHTML = C.estado('erro', 'Não foi possível carregar', e.message || 'Tente atualizar.',
        '<button class="btn btn--pri" id="btn-tentar">Tentar de novo</button>');
      const b = $('#btn-tentar'); if (b) b.addEventListener('click', carregar);
    }
  }

  carregar();
})();
