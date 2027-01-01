import { join } from 'node:path';
import { dayOf } from '../shared/order-rules.ts';
import { createApp } from './api.ts';
import { openOrders } from './orders.db.ts';

const PORT = 4710;
// Only this computer can reach the server. Before that changes, it needs HTTPS.
const HOST = '127.0.0.1';

const password = process.env['ADMIN_PASSWORD'] ?? '';
if (!password.trim()) {
  console.error(
    'The server did not start: the environment variable ADMIN_PASSWORD is missing or empty.\n' +
      'It is the password for /admin. Set it, then run "npm run server" again.',
  );
  process.exit(1);
}
if (password !== password.trim()) {
  console.error(
    'The server did not start: ADMIN_PASSWORD starts or ends with a space.\n' +
      'Set it again without that space. In cmd, write: set "ADMIN_PASSWORD=your password"',
  );
  process.exit(1);
}

const orders = openOrders(join(import.meta.dirname, 'data', 'orders.db'));

const deleteOld = () => orders.deleteOld(dayOf(new Date()));
deleteOld();
setInterval(deleteOld, 60 * 60 * 1000).unref();

const webRoot = join(import.meta.dirname, '..', 'dist', 'hazel-lane', 'browser');
createApp({ orders, webRoot, password }).listen(PORT, HOST, () =>
  console.log(`Hazel Lane Bakery runs on http://localhost:${PORT}`),
);
