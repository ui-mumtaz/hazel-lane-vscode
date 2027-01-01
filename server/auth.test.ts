import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from './api.ts';
import { openOrders } from './orders.db.ts';

const password = randomUUID();
let time = new Date(2027, 0, 5, 10, 0).getTime();
const wait = (seconds: number) => (time += seconds * 1000);

describe('login', () => {
  const orders = openOrders(':memory:');
  const server = createApp({ orders, webRoot: '.', password, now: () => new Date(time) });
  let base = '';

  const call = (method: string, path: string, cookie = '', body?: object) =>
    fetch(base + path, {
      method,
      headers: { cookie, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  const login = (typed: unknown) => call('POST', '/api/login', '', { password: typed });
  const cookieOf = (response: Response) => response.headers.get('set-cookie')!.split(';')[0];

  before(async () => {
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    orders.add(
      {
        name: 'Ada',
        phone: '555 0100',
        pickupDay: '2027-01-06',
        note: '',
        items: [{ productId: 'country-loaf', quantity: 1, cents: 550 }],
      },
      new Date(time),
    );
  });

  after(async () => {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
    orders.close();
  });

  it('refuses to show, change or delete without login', async () => {
    const before = orders.list();
    for (const cookie of ['', 'session=made-up']) {
      for (const [method, path, body] of [
        ['GET', '/api/orders'],
        ['HEAD', '/api/orders'],
        ['GET', '/api/orders?all=1'],
        ['GET', '/api/orders/1'],
        ['GET', '/api/session'],
        ['PATCH', '/api/orders/1', { status: 'collected' }],
        ['DELETE', '/api/orders/1'],
      ] as const) {
        const response = await call(method, path, cookie, body);
        assert.equal(response.status, 401, `${method} ${path}`);
        assert.doesNotMatch(await response.text(), /Ada|555/);
      }
    }
    assert.deepEqual(orders.list(), before);
  });

  it('lets Nora in, and out again', async () => {
    const response = await login(password);
    assert.equal(response.status, 204);
    assert.match(response.headers.get('set-cookie')!, /HttpOnly; SameSite=Strict/);
    const cookie = cookieOf(response);
    assert.equal((await call('GET', '/api/orders', cookie)).status, 200);

    assert.equal((await call('POST', '/api/logout', cookie)).status, 204);
    assert.equal((await call('GET', '/api/orders', cookie)).status, 401);
  });

  it('ends a login after 12 hours', async () => {
    const cookie = cookieOf(await login(password));
    wait(12 * 60 * 60 - 1);
    assert.equal((await call('GET', '/api/session', cookie)).status, 204);
    wait(1);
    assert.equal((await call('GET', '/api/session', cookie)).status, 401);
  });

  it('waits one minute after five wrong tries', async () => {
    for (let i = 0; i < 4; i++) assert.equal((await login('wrong')).status, 401);
    const fifth = await login(undefined);
    assert.equal(fifth.status, 429);
    assert.equal(fifth.headers.get('retry-after'), '60');
    wait(59);
    assert.equal((await login(password)).status, 429);
    wait(1);
    assert.equal((await login(password)).status, 204);
  });

  it('also counts tries that arrive at the same time', async () => {
    const answers = await Promise.all(Array.from({ length: 20 }, () => login('wrong')));
    assert.equal(answers.filter((answer) => answer.status === 401).length, 4);
    wait(60);
  });
});

describe('start', () => {
  it('does not start without ADMIN_PASSWORD, and says why', () => {
    const env = { ...process.env };
    delete env['ADMIN_PASSWORD'];
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'main.ts')], {
      env,
      encoding: 'utf8',
      timeout: 10_000,
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /ADMIN_PASSWORD is missing/);
  });

  it('does not start with a space around the password, and says why', () => {
    for (const spaced of [`${password} `, ` ${password}`]) {
      const result = spawnSync(process.execPath, [join(import.meta.dirname, 'main.ts')], {
        env: { ...process.env, ADMIN_PASSWORD: spaced },
        encoding: 'utf8',
        timeout: 3_000,
      });
      assert.equal(result.status, 1);
      assert.match(result.stderr, /space/);
      assert.ok(!result.stderr.includes(password), 'the password is not printed');
    }
  });
});
