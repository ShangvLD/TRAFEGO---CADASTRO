// Print de uma tela LOCAL do portal (ou do protótipo) com o Edge sem janela, via CDP.
// Uso: node captura.js <email|-> <caminho|url> <saida.png> [largura] [altura] [rolar_px]
//   email "-"      não faz login (protótipo estático).
//   CAPTURA_SENHA  senha do usuário de teste LOCAL (variável de ambiente; nunca em arquivo).
//   PORTAL_URL     padrão http://localhost:3010
//   EDGE           caminho do msedge.exe (padrão: instalação do Windows)
//   PRE_JS         JS rodado antes de recarregar a página (ex.: localStorage)
//   POS_JS         JS rodado depois de carregar (ex.: clicar num botão)
//   CLIP           "x,y,largura,altura,zoom": recorta e amplia um pedaço da tela
// Só aceita localhost/127.0.0.1: nunca aponte para produção.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const [email, caminho, saida, larg = '1280', alt = '900', rolar = '0'] = process.argv.slice(2);
if (!email || !caminho || !saida) { console.error('uso: node captura.js <email|-> <caminho|url> <saida.png> [largura] [altura] [rolar_px]'); process.exit(2); }
const B = process.env.PORTAL_URL || 'http://localhost:3010';
const alvoUrl = caminho.startsWith('http') ? caminho : B + caminho;
const local = (u) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u);
if (!local(B + '/') || !local(alvoUrl)) { console.error('recusado: só localhost/127.0.0.1'); process.exit(2); }
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let nome = null, valor = null;
  if (email !== '-') {
    if (!process.env.CAPTURA_SENHA) throw new Error('defina CAPTURA_SENHA (senha do usuário de teste local)');
    const r = await fetch(B + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, senha: process.env.CAPTURA_SENHA }) });
    if (!r.ok) throw new Error('login local falhou (HTTP ' + r.status + ')');
    [nome, valor] = r.headers.get('set-cookie').split(';')[0].split('=');
  }
  // Perfil e porta novos a cada execução: um Edge anterior ainda fechando não "engole" a página.
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'captura-edge-'));
  const porta = 9300 + Math.floor(Math.random() * 600);
  const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=' + porta,
    '--user-data-dir=' + perfil, `--window-size=${larg},${alt}`, 'about:blank'], { stdio: 'ignore' });
  let aba;
  for (let i = 0; i < 50 && !aba; i++) {
    await pausa(200);
    try { aba = (await (await fetch(`http://127.0.0.1:${porta}/json`)).json()).find((t) => t.type === 'page'); } catch (e) { /* ainda subindo */ }
  }
  if (!aba) throw new Error('Edge não abriu a porta de depuração');
  const ws = new WebSocket(aba.webSocketDebuggerUrl);
  await new Promise((res) => ws.addEventListener('open', res));
  let n = 0; const esperando = {};
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && esperando[m.id]) { esperando[m.id](m.error ? { erro: m.error.message } : m.result); delete esperando[m.id]; }
    if (m.method === 'Page.javascriptDialogOpening') { console.log('diálogo:', m.params.type); ws.send(JSON.stringify({ id: 999999, method: 'Page.handleJavaScriptDialog', params: { accept: true } })); }
    if (m.method === 'Runtime.exceptionThrown') console.log('erro JS na página:', String((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text).split('\n')[0]);
  });
  const cdp = (method, params = {}) => new Promise((res) => { const id = ++n; esperando[id] = res; ws.send(JSON.stringify({ id, method, params })); });
  await cdp('Network.enable');
  if (nome) await cdp('Network.setCookie', { name: nome, value: valor, url: B });
  await cdp('Emulation.setDeviceMetricsOverride', { width: Number(larg), height: Number(alt), deviceScaleFactor: 1, mobile: Number(larg) < 700 });
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  const nav = await cdp('Page.navigate', { url: alvoUrl });
  if (nav && nav.erro) throw new Error('navegação falhou: ' + nav.erro);
  await pausa(3500);
  if (process.env.PRE_JS) { await cdp('Runtime.evaluate', { expression: process.env.PRE_JS }); await cdp('Page.reload'); await pausa(3500); }
  if (process.env.POS_JS) {
    // Runtime.evaluate não aceita await solto no topo: vira SyntaxError e o JS
    // simplesmente não roda (foi assim que um clique "sumiu" em 21/12/2026).
    // Por isso embrulhamos sempre numa função async, e o erro é mostrado.
    const r = await cdp('Runtime.evaluate', {
      expression: '(async () => {' + process.env.POS_JS + '})()',
      awaitPromise: true, returnByValue: true,
    });
    if (r && r.exceptionDetails) {
      const e = r.exceptionDetails;
      console.error('POS_JS falhou: ' + ((e.exception && e.exception.description) || e.text));
      process.exit(1);
    }
    await pausa(800);
  }
  if (Number(rolar)) { await cdp('Runtime.evaluate', { expression: `window.scrollTo(0, ${Number(rolar)})` }); await pausa(500); }
  const est = await cdp('Runtime.evaluate', { expression: 'location.pathname + location.hash', returnByValue: true });
  // CLIP="x,y,largura,altura,zoom" recorta e amplia um pedaço (para conferir detalhe de 1 px).
  const clip = process.env.CLIP ? process.env.CLIP.split(',').map(Number) : null;
  const shot = await cdp('Page.captureScreenshot', clip
    ? { format: 'png', clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3], scale: clip[4] || 3 } }
    : { format: 'png' });
  fs.writeFileSync(saida, Buffer.from(shot.data, 'base64'));
  ws.close(); edge.kill();
  try { fs.rmSync(perfil, { recursive: true, force: true }); } catch (e) { /* Edge pode segurar o perfil por um instante */ }
  console.log('ok', est && est.result && est.result.value, '->', saida);
  process.exit(0);
})().catch((e) => { console.error('falhou:', e.message); process.exit(1); });
