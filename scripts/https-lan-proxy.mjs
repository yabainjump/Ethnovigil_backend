import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';

const listenHost = process.env.ETHNOVIGIL_HTTPS_HOST;
const listenPort = Number(process.env.ETHNOVIGIL_HTTPS_PORT ?? 3443);
const backendUrl = new URL(process.env.ETHNOVIGIL_BACKEND_URL ?? 'http://127.0.0.1:3000');
const pfxPath = process.env.ETHNOVIGIL_TLS_PFX_PATH;
const passphrase = process.env.ETHNOVIGIL_TLS_PFX_PASSWORD;

if (!listenHost || !pfxPath || !passphrase || backendUrl.protocol !== 'http:') {
  throw new Error('HTTPS proxy configuration is incomplete or invalid');
}
if (!Number.isInteger(listenPort) || listenPort < 1 || listenPort > 65_535) {
  throw new Error('ETHNOVIGIL_HTTPS_PORT must be a valid TCP port');
}

const server = https.createServer({ pfx: readFileSync(pfxPath), passphrase }, (request, response) => {
  const upstream = http.request({
    hostname: backendUrl.hostname,
    port: backendUrl.port || 80,
    method: request.method,
    path: request.url,
    headers: {
      ...request.headers,
      host: backendUrl.host,
      'x-forwarded-for': request.socket.remoteAddress ?? '',
      'x-forwarded-proto': 'https',
    },
  }, (upstreamResponse) => {
    response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
    upstreamResponse.pipe(response);
  });
  upstream.on('error', () => {
    if (!response.headersSent) response.writeHead(502, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ statusCode: 502, message: 'Backend unavailable' }));
  });
  request.on('aborted', () => upstream.destroy());
  request.pipe(upstream);
});

server.requestTimeout = 30_000;
server.headersTimeout = 35_000;
server.listen(listenPort, listenHost, () => {
  console.log(`EthnoVigil HTTPS LAN proxy listening on https://${listenHost}:${listenPort}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
