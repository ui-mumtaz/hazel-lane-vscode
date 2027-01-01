import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { checkChange, checkOrder, totalCents } from '../shared/order-rules.ts';
import type { Confirmation } from '../shared/order-rules.ts';
import products from '../shared/products.json' with { type: 'json' };
import { clearedCookie, createAuth, sessionCookie } from './auth.ts';
import type { Auth } from './auth.ts';
import type { Orders } from './orders.db.ts';
import { serveApp } from './static.ts';

const MAX_BODY_BYTES = 10_000;

interface Options {
  orders: Orders;
  webRoot: string;
  password: string;
  now?: () => Date;
}

function sendJson(res: ServerResponse, status: number, body: object): void {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

/** Returns null if the body is too long. */
async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  return size <= MAX_BODY_BYTES ? Buffer.concat(chunks).toString('utf8') : null;
}

/** Returns undefined if the request was refused. The answer is then already sent. */
async function readJson(req: IncomingMessage, res: ServerResponse): Promise<unknown> {
  // Other websites cannot send this type from a visitor's browser without permission.
  if (!req.headers['content-type']?.startsWith('application/json')) {
    return void sendJson(res, 415, { message: 'Send the order as JSON.' });
  }
  const body = await readBody(req);
  if (body === null) return void sendJson(res, 413, { message: 'The order is too long.' });

  try {
    return JSON.parse(body);
  } catch {
    sendJson(res, 400, { message: 'The order could not be read.' });
  }
}

async function patchOrder(
  req: IncomingMessage,
  res: ServerResponse,
  orders: Orders,
  number: number,
  now: Date,
): Promise<void> {
  const input = await readJson(req, res);
  if (input === undefined) return;

  const find = () => orders.list().find((order) => order.number === number);
  const current = find();
  if (!current) return sendJson(res, 404, { message: 'There is no such order.' });

  const result = checkChange(input, current, now);
  if (!result.ok) return sendJson(res, 422, { errors: result.errors });

  const { change } = result;
  if ('status' in change) orders.setStatus(number, change.status);
  else orders.update(number, change.pickupDay, change.items);
  sendJson(res, 200, find()!);
}

async function postOrder(
  req: IncomingMessage,
  res: ServerResponse,
  orders: Orders,
  now: Date,
): Promise<void> {
  const input = await readJson(req, res);
  if (input === undefined) return;

  const result = checkOrder(input, now);
  if (!result.ok) return sendJson(res, 422, { errors: result.errors });

  const { order } = result;
  const confirmation: Confirmation = {
    number: orders.add(order, now),
    pickupDay: order.pickupDay,
    totalCents: totalCents(order.items),
    items: order.items.map((item) => ({
      ...item,
      name: products.find((p) => p.id === item.productId)!.name,
    })),
  };
  sendJson(res, 201, confirmation);
}

async function login(req: IncomingMessage, res: ServerResponse, auth: Auth): Promise<void> {
  const input = await readJson(req, res);
  if (input === undefined) return;

  const password = (input as { password?: unknown } | null)?.password;
  const result = auth.login(req.socket.remoteAddress ?? '', password);
  if (result === 'wrong') return sendJson(res, 401, { message: 'Wrong password.' });
  if ('waitSeconds' in result) {
    res.setHeader('retry-after', result.waitSeconds);
    return sendJson(res, 429, { message: 'Too many wrong tries.' });
  }
  res.writeHead(204, { 'set-cookie': sessionCookie(result.token) }).end();
}

export function createApp({ orders, webRoot, password, now = () => new Date() }: Options): Server {
  const auth = createAuth(password, now);

  /** Everything under /api. Only what is listed before the check is open to everybody. */
  async function api(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
    const { method } = req;
    if (method === 'POST' && path === '/api/orders') return postOrder(req, res, orders, now());
    if (method === 'POST' && path === '/api/login') return login(req, res, auth);
    if (method === 'POST' && path === '/api/logout') {
      auth.logout(req.headers.cookie);
      res.writeHead(204, { 'set-cookie': clearedCookie }).end();
      return;
    }

    if (!auth.isLoggedIn(req.headers.cookie)) {
      return sendJson(res, 401, { message: 'Please log in.' });
    }

    const number = Number(/^\/api\/orders\/([1-9]\d{0,14})$/.exec(path)?.[1]);
    if (method === 'GET' && path === '/api/session') {
      res.writeHead(204, { 'cache-control': 'no-store' }).end();
    } else if (method === 'GET' && path === '/api/orders') {
      sendJson(res, 200, orders.list());
    } else if (method === 'PATCH' && number) {
      await patchOrder(req, res, orders, number, now());
    } else if (method === 'DELETE' && number) {
      if (orders.remove(number)) res.writeHead(204).end();
      else sendJson(res, 404, { message: 'There is no such order.' });
    } else {
      sendJson(res, 404, { message: 'Not found' });
    }
  }

  return createServer(async (req, res) => {
    try {
      const path = (req.url ?? '/').split('?')[0];
      if (path === '/api' || path.startsWith('/api/')) await api(req, res, path);
      else await serveApp(req, res, webRoot);
    } catch (error) {
      console.error(error);
      if (!res.headersSent) sendJson(res, 500, { message: 'Something went wrong.' });
      else res.end();
    }
  });
}
