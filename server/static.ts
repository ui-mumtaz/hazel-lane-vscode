import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function send(res: ServerResponse, status: number, type: string, body: string | Buffer): void {
  res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff' });
  res.end(body);
}

/** Delivers the finished Angular app. Addresses without a file ending get index.html. */
export async function serveApp(
  req: IncomingMessage,
  res: ServerResponse,
  webRoot: string,
): Promise<void> {
  const plain = 'text/plain; charset=utf-8';
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, plain, 'Not allowed');

  let path: string;
  try {
    path = decodeURIComponent((req.url ?? '/').split('?')[0]);
  } catch {
    return send(res, 400, plain, 'Bad address');
  }

  const root = resolve(webRoot);
  const file = extname(path) ? resolve(join(root, path)) : join(root, 'index.html');
  // Nothing outside the app folder is ever delivered.
  if (!file.startsWith(root + sep)) return send(res, 404, plain, 'Not found');

  try {
    send(res, 200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file));
  } catch {
    send(res, 404, plain, 'Not found. Did you run "npm run build"?');
  }
}
