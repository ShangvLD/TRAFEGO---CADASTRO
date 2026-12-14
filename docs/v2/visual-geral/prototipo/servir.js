/* ============================================================================
   Servidor estático do protótipo (lê só os arquivos desta pasta).

   NÃO usa o server.js do sistema, NÃO lê .env e NÃO conecta em banco nenhum.
   Uso, na raiz do repositório:

       node docs/v2/visual-geral/prototipo/servir.js
       -> http://localhost:5181/v1/

       node docs/v2/visual-geral/prototipo/servir.js 5199   (outra porta)

   Também abre direto pelo arquivo: docs/v2/visual-geral/prototipo/v1/index.html
   Sem dependências: só módulos nativos do Node.
   ========================================================================== */

const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = __dirname;
const PORTA = Number(process.argv[2]) || 5181;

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
    if (rel === '/') rel = '/v1/';
    if (rel.endsWith('/')) rel += 'index.html';
    const arq = path.normalize(path.join(RAIZ, rel));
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
    console.log(`Protótipo visual em http://localhost:${PORTA}/v1/  (Ctrl+C para parar)`);
  });
