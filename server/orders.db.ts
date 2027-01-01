import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { addDays } from '../shared/order-rules.ts';
import type { NewOrder, OrderItem, OrderStatus, SavedOrder } from '../shared/order-rules.ts';

const KEEP_DAYS = 30;

export function openOrders(file: string) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      pickup_day TEXT NOT NULL,
      note TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'ready', 'collected'))
    );
    CREATE TABLE IF NOT EXISTS order_items (
      order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      cents INTEGER NOT NULL,
      PRIMARY KEY (order_id, product_id)
    );
  `);

  function transaction<T>(work: () => T): T {
    db.exec('BEGIN');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function addItems(orderId: number, items: OrderItem[]): void {
    const addItem = db.prepare(
      'INSERT INTO order_items (order_id, product_id, quantity, cents) VALUES (?, ?, ?, ?)',
    );
    for (const item of items) {
      addItem.run(orderId, item.productId, item.quantity, item.cents);
    }
  }

  return {
    /** Saves an order that has passed checkOrder and returns its number. */
    add(order: NewOrder, createdAt: Date): number {
      return transaction(() => {
        const { lastInsertRowid } = db
          .prepare(
            'INSERT INTO orders (created_at, name, phone, pickup_day, note) VALUES (?, ?, ?, ?, ?)',
          )
          .run(createdAt.toISOString(), order.name, order.phone, order.pickupDay, order.note);
        addItems(Number(lastInsertRowid), order.items);
        return Number(lastInsertRowid);
      });
    },

    setStatus(number: number, status: OrderStatus): void {
      db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, number);
    },

    /** Replaces pickup day and products of one order. */
    update(number: number, pickupDay: string, items: OrderItem[]): void {
      transaction(() => {
        db.prepare('UPDATE orders SET pickup_day = ? WHERE id = ?').run(pickupDay, number);
        db.prepare('DELETE FROM order_items WHERE order_id = ?').run(number);
        addItems(number, items);
      });
    },

    /** Returns false if there is no order with this number. */
    remove(number: number): boolean {
      return db.prepare('DELETE FROM orders WHERE id = ?').run(number).changes > 0;
    },

    /** All saved orders, by pickup day and then by number. */
    list(): SavedOrder[] {
      const items = db.prepare(
        `SELECT product_id AS productId, quantity, cents
         FROM order_items WHERE order_id = ? ORDER BY rowid`,
      );
      const rows = db
        .prepare(
          `SELECT id AS number, name, phone, pickup_day AS pickupDay, note, status
           FROM orders ORDER BY pickup_day, id`,
        )
        .all() as unknown as Omit<SavedOrder, 'items'>[];
      return rows.map((row) => ({
        ...row,
        items: items.all(row.number).map((item) => ({ ...item }) as unknown as OrderItem),
      }));
    },

    /** Removes every order whose pickup day was 30 or more days ago. */
    deleteOld(today: string): void {
      db.prepare('DELETE FROM orders WHERE pickup_day <= ?').run(addDays(today, -KEEP_DAYS));
    },

    close(): void {
      db.close();
    },
  };
}

export type Orders = ReturnType<typeof openOrders>;
