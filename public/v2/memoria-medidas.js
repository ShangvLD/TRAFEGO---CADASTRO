/* ============================================================================
   P5.8 — Medidas da memória de cadastro (tela de administração)

   Lê GET /api/memoria/medidas e mostra cinco números. A regra que mais
   pesa aqui é a do projeto: SEM DADO NÃO É ZERO. Uma medida que o banco
   ainda não sabe responder aparece como "ainda não dá para medir", com o
   motivo, e não como 0 — que se leria como fracasso.

   Só leitura. Nenhum botão desta tela escreve nada.
   ========================================================================== */
(function () {
  const C = window.CVG;
  const { esc } = C;
  const ic = (n, c) => window.ic(n, c);
  const kpi = (o) => window.PECAS.kpi(o);

  const raiz = () => document.getElementById('av-pagina');

  let MEDIDAS = null;

  function dataBr(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(String(iso))) return '—';
    const [a, m, d] = String(iso).slice(0, 10).split('-');
    return `${d}/${m}/${a}`;
  }

  /** O rodapé de um KPI: ou o apoio, ou o motivo de não haver número. */
  function apoio(medida, texto) {
    if (!medida || medida.disponivel === false) {
      return `<span class="mudo">${esc((medida && medida.motivo) || 'Ainda não dá para medir.')}</span>`;
    }
    return texto;
  }

  function valor(medida, calcular) {
    if (!medida || medida.disponivel === false) return null; // o KPI mostra "—"
    const v = calcular(medida);
    return v == null ? null : v;
  }

  function cartaoFontes(fr) {
    if (!fr || fr.disponivel === false) {
      return `<p class="mudo">${esc((fr && fr.motivo) || 'Fontes indisponíveis.')}</p>`;
    }
    const f = fr.fontes || {};
    const linhas = Object.keys(f).map((nome) => {
      const d = f[nome] || {};
      const ausente = d.fonte !== 'espelho';
      return `<tr>
        <td>${esc(nome)}</td>
        <td>${ausente ? '<span class="chip chip--contorno">sem espelho</span>'
                      : `<span class="chip chip--ok">espelho</span>`}</td>
        <td class="num">${d.linhas == null ? '—' : esc(String(d.linhas))}</td>
        <td>${esc(dataBr(d.vistoEm))}</td>
      </tr>`;
    }).join('');

    return `<div class="grade-caixa"><table class="grade">
      <thead><tr><th><span>Fonte</span></th><th><span>Situação</span></th>
        <th><span>Registros</span></th><th><span>Dados de</span></th></tr></thead>
      <tbody>${linhas || '<tr><td colspan="4" class="mudo">Nenhuma fonte configurada.</td></tr>'}</tbody>
    </table></div>`;
  }

  function desenhar() {
    const m = MEDIDAS || {};
    const g = m.grafias;
    const o = m.origemDosValores;
    const d = m.decisoes;
    const r = m.renovacoes;

    raiz().innerHTML = `
      <section class="pcab"><div class="pcab__linha">
        <div class="pcab__tit"><h2>Memória de cadastro</h2>
          <p class="mudo">O que a sugestão do Datapar mudou no preenchimento ·
            medido em ${esc(m.medidoEm ? dataBr(m.medidoEm) : '—')}</p></div>
        <div class="pcab__acoes">
          <button class="btn" id="btn-atualizar">${ic('refresh')}Atualizar</button>
        </div>
      </div></section>

      <section class="grade-kpis">
        ${kpi({
          rotulo: 'Grafias por proprietário',
          valor: valor(g, (x) => (x.porDocumento == null ? null : x.porDocumento.toFixed(2).replace('.', ','))),
          apoio: apoio(
            g,
            !g || !g.linhas
              ? 'Nenhum proprietário cadastrado pelo portal ainda.'
              : `${g.grafias} jeito(s) de escrever para ${g.documentos} documento(s). O alvo é 1,00.`
          ),
          info: 'Quantos jeitos diferentes de escrever o mesmo proprietário existem no cadastro. Foi este número (514 grafias para 826 respostas do Forms) que motivou a memória de cadastro.',
        })}
        ${kpi({
          rotulo: 'Proprietário vindo da fonte',
          valor: valor(o, (x) => (x.percentual == null ? null : x.percentual + '%')),
          apoio: apoio(o, o ? `${o.doEspelho} de ${o.total} proprietário(s) escolhidos da lista, não digitados.` : ''),
          info: 'Percentual de proprietários cujo valor veio do espelho do Datapar em vez de digitação livre. Antes da memória era 0 por construção: não havia de onde escolher.',
        })}
        ${kpi({
          rotulo: 'Duplicidades conferidas',
          valor: valor(d, (x) => x.duplicidadeConfirmada),
          apoio: apoio(d, 'Vezes em que alguém viu o aviso e seguiu assim mesmo, conferindo.'),
          info: 'Não é "duplicidade evitada": quem desiste fecha a tela e não deixa rastro. Este é o número que dá para medir honestamente.',
        })}
        ${kpi({
          rotulo: 'Renovações',
          valor: valor(r, (x) => (x.percentual == null ? null : x.percentual + '%')),
          apoio: apoio(r, r ? `${r.renovacoes} de ${r.total} solicitação(ões) nasceram como renovação.` : ''),
          info: 'Antes da memória, nenhuma das 828 respostas do Forms era identificada como renovação.',
        })}
        ${kpi({
          rotulo: 'Renovações recusadas',
          valor: valor(d, (x) => x.renovacaoRecusada),
          apoio: apoio(d, 'A tela ofereceu renovar e a pessoa disse que não era o caso.'),
          info: 'O motivo de cada recusa fica no histórico da solicitação. Número alto aqui significa que a oferta está aparecendo na hora errada.',
        })}
      </section>

      <section class="cartao cartao--tabela">
        <div class="cartao__cab"><h3>De quando são os dados sugeridos</h3>
          <p class="mudo">Espelho velho sugere errado. Esta tabela é o primeiro lugar a olhar
            quando alguém disser que o portal trouxe um nome que não confere.</p></div>
        ${cartaoFontes(m.frescor)}
      </section>
    `;

    const btn = document.getElementById('btn-atualizar');
    if (btn) btn.addEventListener('click', carregar);
  }

  async function carregar() {
    raiz().innerHTML = '<div class="estado" role="status"><h3>Carregando…</h3></div>';
    try {
      const resp = await fetch('/api/memoria/medidas');
      if (resp.status === 401) { window.location.href = '/login'; return; }
      const j = await resp.json().catch(() => ({}));
      if (!resp.ok || !j.ok) {
        raiz().innerHTML =
          `<div class="estado"><h3>Não foi possível ler as medidas</h3>
           <p class="mudo">${esc(j.erro || 'Tente de novo em instantes.')}</p></div>`;
        return;
      }
      MEDIDAS = j.medidas;
      desenhar();
    } catch (e) {
      raiz().innerHTML =
        '<div class="estado"><h3>Sem resposta do servidor</h3><p class="mudo">Tente de novo em instantes.</p></div>';
    }
  }

  carregar();
})();
