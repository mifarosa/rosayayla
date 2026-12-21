// Minimal static server with SPA fallback for testing the web build
// (node scripts/serve.mjs [dir] [port]). With WS_PROXY_PORT set it also forwards
// /ws/* (HTTP and WebSocket, prefix stripped) to the game server, like Caddy does.
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'dist');
const port = Number(process.argv[3] ?? 8081);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.css': 'text/css',
  '.ttf': 'font/ttf',
};

const proxyPort = Number(process.env.WS_PROXY_PORT ?? 0);
const strip = (path) => path.replace(/^\/ws/, '') || '/';

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (proxyPort && url.pathname.startsWith('/ws/')) {
    const upstream = request(
      {
        host: '127.0.0.1',
        port: proxyPort,
        path: strip(req.url),
        method: req.method,
        headers: req.headers,
      },
      (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      },
    );
    upstream.on('error', () => res.writeHead(502).end());
    req.pipe(upstream);
    return;
  }
  let file = normalize(join(root, decodeURIComponent(url.pathname)));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
  } catch {
    file = join(root, 'index.html');
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});

server.on('upgrade', (req, socket, head) => {
  if (!proxyPort || !req.url?.startsWith('/ws/')) return socket.destroy();
  const up = connect(proxyPort, '127.0.0.1', () => {
    const lines = [`${req.method} ${strip(req.url)} HTTP/1.1`];
    for (let i = 0; i < req.rawHeaders.length; i += 2)
      lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
    up.write(lines.join('\r\n') + '\r\n\r\n');
    if (head?.length) up.write(head);
    up.pipe(socket);
    socket.pipe(up);
  });
  up.on('error', () => socket.destroy());
  socket.on('error', () => up.destroy());
});

server.listen(port, () => console.log(`serving ${root} on http://localhost:${port}`));
