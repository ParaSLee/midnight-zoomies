import { createServer } from 'node:http';
import { bundle } from './build.mjs';
const port = Number(process.env.PORT || 4173);
createServer(async (req, res) => {
  try {
    const route = new URL(req.url, 'http://localhost').pathname;
    if (!['/', '/index.html', '/lite.html'].includes(route)) {
      res.writeHead(404).end();
      return;
    }
    const html = await bundle(true, route === '/lite.html');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }).end(html);
  } catch (err) {
    console.error(err);
    res.writeHead(500).end(String(err));
  }
}).listen(port, '127.0.0.1', () => console.log('Dev server http://127.0.0.1:' + port));
