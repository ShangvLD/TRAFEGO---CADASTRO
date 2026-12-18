/* ============================================================================
   Servidor estático do PROTÓTIPO (somente leitura de arquivos desta pasta).

   Não usa o server.js do sistema, não lê .env, não conecta em banco.
   Uso, na raiz do repositório:

       node docs/v2/prototipo/servir.js          -> http://localhost:5180/v3/  (v1 e v2 continuam em /v1/ e /v2/)
       node docs/v2/prototipo/servir.js 5190     -> outra porta

   Sem dependências: só módulos nativos do Node.
   ========================================================================== */

const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = __dirname;
const PORTA = Number(process.argv[2]) || 5180;

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.md': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

http
  .createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split('?')[0]);
    if (rel === '/') rel = '/v3/';
    if (rel.endsWith('/')) rel += 'index.html';
    const arq = path.normalize(path.join(RAIZ, rel));
    // Não sai da pasta do protótipo.
    if (!arq.startsWith(RAIZ)) {
      res.writeHead(403);
      return res.end('Fora da pasta do protótipo');
    }
    fs.readFile(arq, (erro, conteudo) => {
      if (erro) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Não encontrado: ' + rel);
      }
      res.writeHead(200, {
        'Content-Type': TIPOS[path.extname(arq).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(conteudo);
    });
  })
  .listen(PORTA, '127.0.0.1', () => {
    console.log(`Protótipo em http://localhost:${PORTA}/v3/  (v1 e v2 continuam servidas; Ctrl+C para parar)`);
  });
