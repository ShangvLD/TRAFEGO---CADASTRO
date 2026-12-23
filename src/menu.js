/* ============================================================================
   Menu de navegação, montado a partir das permissões

   Antes o menu era HTML fixo, repetido em cada view, com atributos
   `data-admin-only` para esconder itens. Com 3 módulos e 9 papéis isso não
   escala: cada módulo novo exigiria editar todas as páginas.

   Agora o servidor devolve o menu em /api/eu e o public/js/app.js o desenha.
   Acrescentar um módulo em src/modulos.js faz o item aparecer em TODAS as
   páginas, para os papéis certos, sem tocar em nenhuma view.
   ========================================================================== */

const { MODULOS, rotaFormulario, rotaPainel, dominioPermitido } = require('./modulos');
const papeis = require('./papeis');

/**
 * Itens de menu visíveis para um usuário.
 * @param usuario { papel, email }
 * @returns [{ href, rotulo, icone }]
 */
function menuPara(usuario) {
  if (!usuario) return [];

  const { papel, email } = usuario;
  const admin = papeis.ehAdmin(papel);
  const itens = [];

  // O item "Solicitar" — a página com o Microsoft Forms embutido — saiu: o
  // formulário nativo faz o mesmo trabalho com validação na hora, e manter as
  // duas portas de entrada só gerava cadastro chegando por dois caminhos com
  // regras diferentes. A ENTRADA por webhook continua funcionando: quem já
  // responde pelo Forms fora do Portal segue caindo aqui.

  // ---- Um item por formulário liberado ------------------------------------
  for (const m of MODULOS) {
    if (!papeis.podeFormulario(papel, m.slug)) continue;
    // Módulo em validação: só admin vê o item (o middleware também bloqueia,
    // mas mostrar um link que dá 403 é péssima experiência).
    if (m.somenteAdmin && !admin) continue;
    // Restrição de domínio: não anuncia formulário que a pessoa não pode abrir.
    if (!dominioPermitido(m, email)) continue;

    itens.push({ href: rotaFormulario(m.slug), rotulo: m.rotulo, icone: m.icone });
  }

  // ---- Acompanhamento das próprias solicitações ---------------------------
  // Aparece para quem preenche algum formulário — inclusive agregado e
  // candidato, que precisam acompanhar o que enviaram.
  // Desde 18/12/2026 "Minhas solicitações" e "Relatórios" são uma página só:
  // aparece para quem preenche algum formulário OU acompanha algum painel.
  if (papeis.formulariosDoPapel(papel).length || papeis.paineisDoPapel(papel).length) {
    itens.push({ href: '/acompanhamento', rotulo: 'Acompanhamento', icone: 'monitoring' });
  }

  // ---- Pesquisa GR (gerenciadora de risco) -------------------------------
  // Validade da pesquisa de cada motorista nas gerenciadoras de risco. Quem vê:
  // admin e quem acompanha painel (a mesma regra de /api/pesquisa-brk, em
  // src/rotas-pesquisa-brk.js). Quem só preenche formulário não tem o que
  // fazer aqui.
  if (admin || papeis.paineisDoPapel(papel).length) {
    itens.push({ href: '/pesquisa-motorista', rotulo: 'Pesquisa GR', icone: 'verified_user' });
  }

  // ---- Painéis de aprovação ----------------------------------------------
  const paineis = papeis.paineisDoPapel(papel);
  for (const slug of paineis) {
    const m = MODULOS.find((x) => x.slug === slug);
    if (!m) continue;
    itens.push({
      href: rotaPainel(slug),
      // Com um painel só, "Painel de aprovação" é mais claro; com vários,
      // precisa dizer de qual módulo é.
      rotulo: paineis.length === 1 ? 'Solicitações de cadastro' : `Solicitações ${m.rotuloCurto}`,
      // Ícone próprio do painel (definido no módulo): distingue "preencher o
      // formulário de X" de "acompanhar o painel de X", que ficariam com o
      // mesmo ícone se ambos usassem `icone`.
      icone: m.iconePainel || 'rule',
    });
  }

  return itens;
}

/** Itens do menu da conta (canto superior direito). */
function menuDaConta(usuario) {
  const itens = [];
  if (usuario && papeis.ehAdmin(usuario.papel)) {
    itens.push({ href: '/admin/usuarios', rotulo: 'Usuários', icone: 'group' });
    itens.push({ href: '/admin/formulario', rotulo: 'Configurar formulário', icone: 'tune' });
    // P5.8: as medidas da memória de cadastro. Entra aqui, e não na navegação
    // principal, pelo mesmo motivo dos Relatórios — é leitura de vez em
    // quando, não trabalho do dia.
    itens.push({ href: '/admin/memoria', rotulo: 'Memória de cadastro', icone: 'insights' });
  }

  // Relatórios fica no menu da CONTA, e não na navegação principal, porque é
  // uma leitura gerencial — consultada de vez em quando, não a cada cadastro.
  // Misturá-la com o trabalho do dia a dia foi o que deixou a tela de
  // acompanhamento poluída.
  //
  // Visível a quem enxerga algum painel: quem só preenche formulário vê apenas
  // as próprias solicitações, e um indicador sobre elas não diria nada.
  if (usuario && papeis.paineisDoPapel(usuario.papel).length) {
    // (Relatórios virou a visão "Todas" do Acompanhamento, no menu principal.)
    // Blacklist Jomed: mesma regra dos relatórios, e pelo mesmo motivo — é
    // ferramenta de quem ANALISA cadastro. Quem só preenche formulário não
    // tem o que fazer aqui, e a lista carrega o nome de quem foi recusado.
    itens.push({ href: '/blacklist', rotulo: 'Blacklist Jomed', icone: 'block' });
  }
  return itens;
}

module.exports = { menuPara, menuDaConta };
