/* Cópia de docs/v2/visual-geral/prototipo/v1/js/icones.js (gerada). */
/* ============================================================================
   Ícones do protótipo: SVG embutido, sem CDN.

   Os NOMES seguem o Material Symbols usado no sistema real (local_shipping,
   fact_check, block...). Na implementação, a troca é direta: ou se hospeda a
   fonte Material Symbols em public/fonts (sem CDN), ou se mantém este sprite.
   Traço único de 1.8px, cantos arredondados, caixa 24x24.
   ========================================================================== */

(function () {
  const P = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.6 7l8.4 6 8.4-6"/>',
    mark_email_unread: '<path d="M3 8.6V18a2 2 0 002 2h14a2 2 0 002-2V9.5"/><path d="M3.6 7.2L12 13l3.2-2.3"/><path d="M3 8.6A2 2 0 015 6.5h9.2"/><circle cx="18.5" cy="5.5" r="2.6"/>',
    folder: '<path d="M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V18a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
    database: '<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6"/><path d="M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8"/>',
    person_add: '<circle cx="9.5" cy="8" r="3.2"/><path d="M3.8 19c0-3.1 2.6-5.3 5.7-5.3 1 0 1.9.2 2.7.6"/><path d="M17.5 14v6M14.5 17h6"/>',
    rule: '<path d="M3.5 7.5l2 2 3.5-3.5M3.5 16.5l2 2L9 15"/><path d="M12.5 8h8M12.5 17h8"/>',
    groups: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><circle cx="17" cy="8" r="2.2"/><path d="M16 13.2c2.6.2 4.5 2.1 4.5 4.8"/>',
    query_stats: '<path d="M4 20V9M9 20v-5M14 20v-9"/><circle cx="18.2" cy="7.2" r="2.6"/><path d="M20.2 9.2L22 11"/>',
    leaderboard: '<rect x="3.5" y="12" width="5" height="8" rx="1"/><rect x="9.5" y="5" width="5" height="15" rx="1"/><rect x="15.5" y="9" width="5" height="11" rx="1"/>',
    delete: '<path d="M4 7h16M10 4h4M6 7l1 12.5a1.5 1.5 0 001.5 1.5h7A1.5 1.5 0 0017 19.5L18 7M10 11v6M14 11v6"/>',
    list_alt: '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M7.5 9h9M7.5 12.5h9M7.5 16h5"/>',
    folder_zip: '<path d="M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V18a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M13 10.5h2M13 13h2M13 15.5h2"/>',
    sort: '<path d="M4 7h16M6 12h12M9 17h6"/>',
    assignment: '<rect x="4.5" y="4.5" width="15" height="16" rx="2"/><path d="M9 4.5h6v2.5H9z"/><path d="M8 11h8M8 14.5h8M8 18h5"/>',
    priority: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 1.8"/>',
    view_week: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14M15 5v14"/>',
    table_rows: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M3 14.5h18"/>',
    hub: '<circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="12" cy="20" r="2"/><path d="M6.6 7.2l3.5 3M17.4 7.2l-3.5 3M12 14.5V18"/>',
    verified_user: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
    chevron_left: '<path d="M15 5l-7 7 7 7"/>',
    chevron_right: '<path d="M9 5l7 7-7 7"/>',
    expand_more: '<path d="M6 9l6 6 6-6"/>',
    expand_less: '<path d="M6 15l6-6 6 6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    inbox: '<path d="M3.5 13.5l2.6-7.2A1.5 1.5 0 0 1 7.5 5.3h9a1.5 1.5 0 0 1 1.4 1l2.6 7.2"/><path d="M3.5 13.5V18a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5v-4.5H15.5a3.5 3.5 0 0 1-7 0z"/>',
    fact_check: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M7 9h4M7 13h4M7 16.5h2"/><path d="M13.5 12l1.7 1.7 3.3-3.4"/>',
    travel_explore: '<circle cx="10.5" cy="10.5" r="7"/><path d="M3.5 10.5h14M10.5 3.5c2 2 2.8 4.5 2.8 7s-.8 5-2.8 7c-2-2-2.8-4.5-2.8-7s.8-5 2.8-7z"/><path d="M15.5 15.5l5 5"/>',
    school: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.2c1.4 1.4 3.4 2.3 5.5 2.3s4.1-.9 5.5-2.3v-4.2"/><path d="M21.5 9.5v5"/>',
    workspace_premium: '<circle cx="12" cy="9" r="5.5"/><path d="M9 13.8L8 20.5l4-2 4 2-1-6.7"/><path d="M10 9l1.4 1.4L14.2 7.6"/>',
    monitoring: '<path d="M4 19.5h16"/><path d="M6.5 16v-4M10.5 16V8M14.5 16v-6M18.5 16V5.5"/>',
    block: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    group: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.3c1.8.7 3 2.3 3.5 4.7"/>',
    tune: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    lightbulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
    person: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20c.8-3.9 3.7-6 7.5-6s6.7 2.1 7.5 6"/>',
    local_shipping: '<path d="M2.5 6.5h11v9.5h-11z"/><path d="M13.5 9.5h4l3 3.5V16h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    rv_hookup: '<rect x="2.5" y="6" width="14" height="9.5" rx="1"/><path d="M16.5 13h5"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="12" cy="17.5" r="1.8"/>',
    badge: '<rect x="3" y="5.5" width="18" height="14" rx="2"/><circle cx="9" cy="11.5" r="2.2"/><path d="M5.8 16.5c.6-1.6 1.7-2.4 3.2-2.4s2.6.8 3.2 2.4M14.5 10.5h4M14.5 14h3"/>',
    business: '<path d="M4 20.5V5.5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15"/><path d="M14 9.5h5a1 1 0 0 1 1 1v10"/><path d="M3 20.5h18M7.5 8.5h3M7.5 12h3M7.5 15.5h3M16.5 13h1M16.5 16.5h1"/>',
    description: '<path d="M6.5 3h7.5l4.5 4.5V20a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M13.5 3v5h5M9 13h6M9 16.5h6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    check_circle: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.7 2.7L16 9.7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    cancel: '<circle cx="12" cy="12" r="8.5"/><path d="M9 9l6 6M15 9l-6 6"/>',
    warning: '<path d="M12 3.8L21.2 19.5H2.8z"/><path d="M12 10v4.2M12 17v.1"/>',
    error: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.3v.1"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.1"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.2-.9.7-.9 1.3v.6M12 16.5v.1"/>',
    schedule: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    hourglass: '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 4 4 5 4 8.5S8 16.5 8 20.5M16 3.5c0 4-4 5-4 8.5s4 4.5 4 8.5"/>',
    filter_list: '<path d="M4 6.5h16M7 12h10M10 17.5h4"/>',
    swap_vert: '<path d="M8 4v15M4.5 7.5L8 4l3.5 3.5M16 20V5M12.5 16.5L16 20l3.5-3.5"/>',
    arrow_up: '<path d="M12 19V5M6.5 10.5L12 5l5.5 5.5"/>',
    arrow_down: '<path d="M12 5v14M6.5 13.5L12 19l5.5-5.5"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M4.5 19.5h15"/>',
    upload: '<path d="M12 15.5v-11M7 9l5-5 5 5M4.5 19.5h15"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
    more_vert: '<path d="M12 5.5v.1M12 12v.1M12 18.5v.1"/>',
    visibility: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    history: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5v4h4M12 8v4.3l2.8 1.7"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 9.5h.1M9 9.5h.1M12 9.5h.1M15 9.5h.1M18 9.5h.1M6 12.5h.1M18 12.5h.1M8.5 15h7"/>',
    dark_mode: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
    light_mode: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    print: '<path d="M7 8.5V3.5h10v5"/><rect x="3.5" y="8.5" width="17" height="8" rx="1.5"/><path d="M7 14h10v6.5H7z"/>',
    notifications: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    logout: '<path d="M14 4.5H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h8"/><path d="M10.5 12H20M16.5 8.5L20 12l-3.5 3.5"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4.5 19.5l1-4.2L15.8 5a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.7 18.5z"/><path d="M14 6.8l3.2 3.2"/>',
    smart_toy: '<rect x="4" y="8" width="16" height="11" rx="2.5"/><path d="M12 4.5V8M9 13v.1M15 13v.1M9.5 16h5M2.5 12.5v2.5M21.5 12.5v2.5"/><circle cx="12" cy="4" r="1"/>',
    api: '<path d="M8 8.5L4.5 12 8 15.5M16 8.5l3.5 3.5-3.5 3.5M13.5 6l-3 12"/>',
    edit_note: '<path d="M4 6.5h10M4 11h10M4 15.5h5"/><path d="M13 20l.6-2.6 5.5-5.5a1.6 1.6 0 0 1 2.3 2.3L16 19.7z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    attach_file: '<path d="M16.5 7.5l-7.8 7.8a2 2 0 0 0 2.8 2.8l8-8a4 4 0 0 0-5.7-5.7l-8 8a6 6 0 0 0 8.5 8.5l6.2-6.2"/>',
    comment: '<path d="M4 5.5h16v10.5H9l-5 4z"/>',
    flag: '<path d="M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11"/>',
    bolt: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>',
    content_copy: '<rect x="8.5" y="8.5" width="11" height="12" rx="1.5"/><path d="M15.5 8.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v10A1.5 1.5 0 0 0 5 16.5h3.5"/>',
    compare: '<rect x="3" y="4.5" width="7.5" height="15" rx="1.5"/><rect x="13.5" y="4.5" width="7.5" height="15" rx="1.5"/><path d="M5.5 9h2.5M5.5 12h2.5M16 9h2.5M16 12h2.5"/>',
    density: '<path d="M4 5.5h16M4 10h16M4 14.5h16M4 19h16"/>',
    density_large: '<path d="M4 7h16M4 17h16"/>',
    send: '<path d="M4 12L20.5 4 15 20.5l-3.5-6.5z"/><path d="M11.5 14L20.5 4"/>',
    undo: '<path d="M8.5 5L4 9.5 8.5 14"/><path d="M4 9.5h10.5a5.5 5.5 0 0 1 0 11H9"/>',
    playlist_add_check: '<path d="M4 6.5h11M4 11h11M4 15.5h6"/><path d="M13.5 16.5l2.5 2.5 4.5-4.5"/>',
    open_in_new: '<path d="M13.5 4.5h6v6M19.5 4.5L11 13"/><path d="M17.5 14v4.5a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18.5V8A1.5 1.5 0 0 1 6 6.5h4.5"/>',
    sync: '<path d="M19.5 9A7.5 7.5 0 0 0 6 6.3L4.5 8"/><path d="M4.5 4v4h4M4.5 15A7.5 7.5 0 0 0 18 17.7l1.5-1.7"/><path d="M19.5 20v-4h-4"/>',
    label: '<path d="M3.5 5.5v6.2a1 1 0 0 0 .3.7l8.3 8.3a1 1 0 0 0 1.4 0l6.2-6.2a1 1 0 0 0 0-1.4L11.4 4.8a1 1 0 0 0-.7-.3H4.5a1 1 0 0 0-1 1z"/><path d="M8 9v.1"/>',
    priority_high: '<path d="M12 4v10M12 19v.1"/>',
    star: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>',
    save: '<path d="M5 4h11.5L20 7.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 4v5h7V4M7.5 20v-6h9v6"/>',
    home: '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5V20h12V9.5"/>',
  };

  const sprite =
    '<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">' +
    Object.entries(P)
      .map(([n, d]) => `<symbol id="i-${n}" viewBox="0 0 24 24">${d}</symbol>`)
      .join('') +
    '</svg>';

  document.addEventListener('DOMContentLoaded', () => {
    document.body.insertAdjacentHTML('afterbegin', sprite);
  });

  /** Ícone em linha. Decorativo por padrão (aria-hidden); o rótulo vem do texto ao lado. */
  window.ic = function (nome, classe) {
    const n = P[nome] ? nome : 'help';
    return `<svg class="ic${classe ? ' ' + classe : ''}" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
  };
})();
