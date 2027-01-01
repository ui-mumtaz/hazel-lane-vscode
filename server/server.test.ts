import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, describe, it } from 'node:test';
import { createApp } from './api.ts';
import { openOrders } from './orders.db.ts';
import type { SavedOrder as Saved } from '../shared/order-rules.ts';

const now = () => new Date(2027, 0, 5, 10, 0);
const good = {
  name: 'Ada',
  phone: '555 0100',
  pickupDay: '2027-01-06',
  note: 'No nuts, please',
  items: [{ productId: 'country-loaf', quantity: 2, cents: 1 }],
};

const folder = mkdtempSync(join(tmpdir(), 'hazel-'));
const webRoot = join(folder, 'web');
const file = join(folder, 'data', 'orders.db');

function count(table: 'orders' | 'order_items'): number {
  const db = new DatabaseSync(file);
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get();
  db.close();
  return Number(row!['n']);
}

const password = randomUUID();

describe('server', () => {
  let orders = openOrders(file);
  let server = createApp({ orders, webRoot, password, now });
  let base = '';
  let cookie = '';

  async function start() {
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const login = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    cookie = login.headers.get('set-cookie')!.split(';')[0];
  }

  const list = () => fetch(`${base}/api/orders`, { headers: { cookie } });

  async function stop() {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
    orders.close();
  }

  const post = (body: string, type = 'application/json') =>
    fetch(`${base}/api/orders`, { method: 'POST', headers: { 'content-type': type }, body });

  before(async () => {
    mkdirSync(webRoot);
    writeFileSync(join(webRoot, 'index.html'), '<app-root></app-root>');
    writeFileSync(join(folder, 'secret.txt'), 'secret');
    await start();
  });

  after(async () => {
    await stop();
    rmSync(folder, { recursive: true, force: true });
  });

  it('saves a good order with the price of the shop', async () => {
    const response = await post(JSON.stringify(good));
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), {
      number: 1,
      pickupDay: '2027-01-06',
      totalCents: 1100,
      items: [{ productId: 'country-loaf', quantity: 2, cents: 550, name: 'Country loaf' }],
    });
    assert.equal(count('orders'), 1);
  });

  it('refuses a bad order and saves nothing', async () => {
    const response = await post(JSON.stringify({ ...good, name: '', pickupDay: '2027-01-10' }));
    assert.equal(response.status, 422);
    const { errors } = (await response.json()) as { errors: Record<string, string> };
    assert.deepEqual(Object.keys(errors).sort(), ['name', 'pickupDay']);
    assert.equal(count('orders'), 1);
  });

  it('refuses what is not a readable order', async () => {
    assert.equal((await post('{nonsense')).status, 400);
    assert.equal((await post(JSON.stringify(good), 'text/plain')).status, 415);
    assert.equal((await post(JSON.stringify({ note: 'a'.repeat(20_000) }))).status, 413);
    assert.equal(count('orders'), 1);
  });

  it('lists the saved orders', async () => {
    const response = await list();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [
      {
        number: 1,
        name: 'Ada',
        phone: '555 0100',
        pickupDay: '2027-01-06',
        note: 'No nuts, please',
        status: 'new',
        items: [{ productId: 'country-loaf', quantity: 2, cents: 550 }],
      },
    ]);
  });

  it('delivers the app, also for /order', async () => {
    for (const path of ['/', '/order']) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      assert.match(await response.text(), /app-root/);
    }
    assert.equal((await fetch(`${base}/missing.js`)).status, 404);
  });

  it('delivers nothing outside the app folder', async () => {
    // fetch would tidy the address, so the raw one is sent here.
    for (const path of ['/../secret.txt', '/%2e%2e%2fsecret.txt', '/..%5csecret.txt']) {
      const status = await new Promise((done) => {
        request(base, { path }, (res) => {
          res.resume();
          done(res.statusCode);
        }).end();
      });
      assert.equal(status, 404, path);
    }
  });

  it('keeps the orders after a restart', async () => {
    await stop();
    orders = openOrders(file);
    server = createApp({ orders, webRoot, password, now });
    await start();
    const response = await post(JSON.stringify(good));
    assert.equal(((await response.json()) as { number: number }).number, 2);
    assert.equal(count('orders'), 2);
  });

  it('deletes an order 30 days after its pickup day', () => {
    orders.deleteOld('2027-02-04'); // 29 days after 6 January
    assert.equal(count('orders'), 2);
    orders.deleteOld('2027-02-05'); // 30 days after
    assert.equal(count('orders'), 0);
    assert.equal(count('order_items'), 0);
  });

  const add = async () => ((await (await post(JSON.stringify(good))).json()) as Saved).number;
  const patch = (number: number, change: object) =>
    fetch(`${base}/api/orders/${number}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify(change),
    });
  const saved = async () => (await (await list()).json()) as Saved[];

  it('changes the status, the day and the products', async () => {
    const number = await add();
    assert.equal((await patch(number, { status: 'ready' })).status, 200);

    const response = await patch(number, {
      pickupDay: '2027-01-07',
      items: [
        { productId: 'country-loaf', quantity: 3, cents: 1 },
        { productId: 'oat-cookie', quantity: 1 },
      ],
    });
    assert.equal(response.status, 200);
    const [order] = await saved();
    assert.equal(order.status, 'ready');
    assert.equal(order.pickupDay, '2027-01-07');
    assert.deepEqual(order.items, [
      { productId: 'country-loaf', quantity: 3, cents: 550 },
      { productId: 'oat-cookie', quantity: 1, cents: 190 },
    ]);
    assert.deepEqual(await response.json(), order);
  });

  it('refuses a bad change and keeps the order', async () => {
    const before = await saved();
    const { number } = before[0];
    const items = [{ productId: 'country-loaf', quantity: 1 }];
    for (const change of [
      { status: 'lost' },
      { pickupDay: '2027-01-10', items },
      { pickupDay: '2027-01-07', items: [] },
      {},
    ]) {
      assert.equal((await patch(number, change)).status, 422, JSON.stringify(change));
    }
    assert.equal((await patch(999, { status: 'ready' })).status, 404);
    assert.deepEqual(await saved(), before);
  });

  it('keeps a product that is no longer on the menu', async () => {
    const bun = { productId: 'old-bun', quantity: 5, cents: 200 };
    const number = orders.add({ ...good, items: [bun] }, now());
    const response = await patch(number, {
      pickupDay: '2027-01-07',
      items: [{ productId: 'oat-cookie', quantity: 1 }],
    });
    assert.equal(response.status, 200);
    assert.deepEqual(((await response.json()) as Saved).items, [
      { productId: 'oat-cookie', quantity: 1, cents: 190 },
      bun,
    ]);
    orders.remove(number);
  });

  it('deletes only the one order', async () => {
    const [first] = await saved();
    const second = await add();
    const remove = () =>
      fetch(`${base}/api/orders/${first.number}`, { method: 'DELETE', headers: { cookie } });
    assert.equal((await remove()).status, 204);
    assert.deepEqual(
      (await saved()).map((order) => order.number),
      [second],
    );
    assert.equal(count('order_items'), 1);
    assert.equal((await remove()).status, 404);
  });
});
