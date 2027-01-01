import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkChange, checkOrder, pickupDays, totalCents } from './order-rules.ts';
import type { SavedOrder } from './order-rules.ts';

// Tuesday 5 January 2027, 10:00
const now = new Date(2027, 0, 5, 10, 0);

const good = {
  name: 'Ada',
  phone: '555 0100',
  pickupDay: '2027-01-06',
  note: '',
  items: [{ productId: 'country-loaf', quantity: 2 }],
};

function errorsFor(change: object, at = now) {
  const result = checkOrder({ ...good, ...change }, at);
  return result.ok ? {} : result.errors;
}

describe('pickup day', () => {
  it('allows tomorrow until 18:00', () => {
    assert.equal(pickupDays(new Date(2027, 0, 5, 17, 59))[0], '2027-01-06');
  });

  it('closes tomorrow at 18:00', () => {
    const evening = new Date(2027, 0, 5, 18, 0);
    assert.equal(pickupDays(evening)[0], '2027-01-07');
    assert.match(errorsFor({}, evening)['pickupDay'], /too late/);
  });

  it('refuses today and the past', () => {
    assert.match(errorsFor({ pickupDay: '2027-01-05' })['pickupDay'], /too late/);
    assert.match(errorsFor({ pickupDay: '2026-12-31' })['pickupDay'], /too late/);
  });

  it('refuses Sunday, Monday and closed dates', () => {
    assert.match(errorsFor({ pickupDay: '2027-01-10' })['pickupDay'], /closed/);
    assert.match(errorsFor({ pickupDay: '2027-01-11' })['pickupDay'], /closed/);
    // 1 January 2027 is a Friday, so only the list of closed dates refuses it.
    assert.ok(!pickupDays(new Date(2026, 11, 30, 10)).includes('2027-01-01'));
  });

  it('allows 28 days ahead, not more', () => {
    assert.deepEqual(errorsFor({ pickupDay: '2027-02-02' }), {});
    assert.match(errorsFor({ pickupDay: '2027-02-03' })['pickupDay'], /28 days/);
  });

  it('refuses what is not a day', () => {
    for (const pickupDay of ['', 'tomorrow', '2027-13-45', 5]) {
      assert.match(errorsFor({ pickupDay })['pickupDay'], /choose a pickup day/);
    }
  });
});

describe('quantities', () => {
  const loaves = (quantity: unknown) => ({ items: [{ productId: 'country-loaf', quantity }] });

  it('allows 20 of a product', () => {
    assert.deepEqual(errorsFor(loaves(20)), {});
  });

  it('refuses other numbers', () => {
    for (const quantity of [21, -1, 1.5, '2', null, NaN]) {
      assert.ok(errorsFor(loaves(quantity))['items.country-loaf'], String(quantity));
    }
  });

  it('needs at least one product', () => {
    assert.ok(errorsFor(loaves(0))['items']);
    assert.ok(errorsFor({ items: 'many' })['items']);
  });

  it('refuses unknown and repeated products', () => {
    const item = good.items[0];
    assert.ok(errorsFor({ items: [{ productId: 'cake', quantity: 1 }] })['items']);
    assert.ok(errorsFor({ items: [item, item] })['items']);
  });
});

describe('a change by Nora', () => {
  // Ordered for today, with an older price.
  const current: SavedOrder = {
    ...good,
    number: 1,
    status: 'new',
    pickupDay: '2027-01-05',
    items: [{ productId: 'country-loaf', quantity: 2, cents: 500 }],
  };
  const items = [{ productId: 'country-loaf', quantity: 4 }];

  it('can correct an order for today and keeps its price', () => {
    const result = checkChange({ pickupDay: '2027-01-05', items }, current, now);
    assert.deepEqual(result, {
      ok: true,
      change: {
        pickupDay: '2027-01-05',
        items: [{ productId: 'country-loaf', quantity: 4, cents: 500 }],
      },
    });
  });

  it('follows the rules for a new day', () => {
    for (const pickupDay of ['2027-01-04', '2027-01-10', '2027-02-03', '']) {
      assert.equal(checkChange({ pickupDay, items }, current, now).ok, false, pickupDay);
    }
  });

  it('keeps a product that is no longer on the menu', () => {
    const bun = { productId: 'old-bun', quantity: 5, cents: 200 };
    const withBun = { ...current, items: [...current.items, bun] };
    const result = checkChange({ pickupDay: '2027-01-06', items }, withBun, now);
    assert.deepEqual(result, {
      ok: true,
      change: {
        pickupDay: '2027-01-06',
        items: [{ productId: 'country-loaf', quantity: 4, cents: 500 }, bun],
      },
    });
    // It is enough on its own, so that the day can still be changed.
    const onlyBun = { ...current, items: [bun] };
    assert.deepEqual(checkChange({ pickupDay: '2027-01-06', items: [] }, onlyBun, now), {
      ok: true,
      change: { pickupDay: '2027-01-06', items: [bun] },
    });
  });

  it('takes a status alone', () => {
    assert.ok(checkChange({ status: 'collected' }, current, now).ok);
    assert.equal(checkChange({ status: 'gone' }, current, now).ok, false);
    assert.equal(checkChange({ status: 'ready', items }, current, now).ok, false);
  });
});

describe('the whole order', () => {
  it('takes the price from the shop, not from the input', () => {
    const result = checkOrder(
      { ...good, items: [{ productId: 'country-loaf', quantity: 2, cents: 1 }] },
      now,
    );
    assert.ok(result.ok);
    assert.equal(totalCents(result.order.items), 1100);
  });

  it('lets the note stay empty or be left out', () => {
    assert.deepEqual(errorsFor({ note: undefined }), {});
  });

  it('checks name, phone and note', () => {
    assert.ok(errorsFor({ name: '   ' })['name']);
    assert.ok(errorsFor({ name: 'a'.repeat(81) })['name']);
    assert.ok(errorsFor({ phone: '12' })['phone']);
    assert.ok(errorsFor({ phone: 'call me 5550100' })['phone']);
    assert.ok(errorsFor({ note: 'a'.repeat(301) })['note']);
  });

  it('survives nonsense', () => {
    for (const input of [null, 'hello', 7, [], { items: [null] }]) {
      assert.equal(checkOrder(input, now).ok, false);
    }
  });
});
