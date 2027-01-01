import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { addDays, dayOf } from '../../../shared/order-rules';
import type { SavedOrder } from '../../../shared/order-rules';
import { OrdersService } from '../orders.service';
import { AdminStore } from './admin.store';

const today = dayOf(new Date());

function order(number: number, days: number, quantity: number): SavedOrder {
  return {
    number,
    name: 'Ada',
    phone: '555 0100',
    pickupDay: addDays(today, days),
    note: '',
    status: 'new',
    items: [{ productId: 'country-loaf', quantity, cents: 550 }],
  };
}

function storeWith(list: OrdersService['list'], more: Partial<OrdersService> = {}): AdminStore {
  TestBed.configureTestingModule({
    providers: [{ provide: OrdersService, useValue: { list, ...more } }],
  });
  const store = TestBed.inject(AdminStore);
  store.load();
  return store;
}

describe('AdminStore', () => {
  it('shows the next pickup day first and earlier days last', () => {
    const orders = [order(1, -2, 1), order(2, -1, 1), order(3, 0, 1), order(4, 3, 1)];
    const store = storeWith(() => of(orders));
    expect(store.days().map((day) => day.orders[0].number)).toEqual([3, 4, 2, 1]);
  });

  it('adds up what to bake for each day', () => {
    const store = storeWith(() => of([order(1, 1, 2), order(2, 1, 3)]));
    const [day] = store.days();
    expect(day.bake).toEqual([{ name: 'Country loaf', quantity: 5 }]);
    expect(day.orders[0].totalCents).toBe(1100);
  });

  it('does not count collected orders in what to bake', () => {
    const first = order(1, 1, 2);
    const store = storeWith(() => of([first, order(2, 1, 3)]), {
      change: () => of({ ...first, status: 'collected' }),
    });
    store.setStatus(1, 'collected');
    expect(store.days()[0].bake).toEqual([{ name: 'Country loaf', quantity: 3 }]);
    expect(store.days()[0].orders.length).toBe(2);
  });

  it('deletes only the one order', () => {
    const store = storeWith(() => of([order(1, 1, 2), order(2, 1, 3)]), {
      remove: () => of(undefined),
    });
    store.remove(1);
    expect(store.days()[0].orders.map((o) => o.number)).toEqual([2]);
  });

  it('forgets the orders when the login has ended', () => {
    const store = storeWith(() => of([order(1, 1, 2)]), {
      remove: () => throwError(() => new HttpErrorResponse({ status: 401 })),
    });
    const goTo = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    store.remove(1);
    expect(store.days()).toEqual([]);
    expect(goTo).toHaveBeenCalledWith('/login');
  });

  it('keeps a product that is no longer on the menu', () => {
    const old: SavedOrder = {
      ...order(1, 1, 2),
      items: [
        { productId: 'country-loaf', quantity: 2, cents: 550 },
        { productId: 'old-bun', quantity: 5, cents: 200 },
      ],
    };
    const change = vi.fn((..._: Parameters<OrdersService['change']>) => of(old));
    const store = storeWith(() => of([old]), { change });

    const [day] = store.days();
    expect(day.orders[0].totalCents).toBe(2100);
    expect(day.bake).toEqual([
      { name: 'Country loaf', quantity: 2 },
      { name: 'old-bun', quantity: 5 },
    ]);

    // The server only takes products from the menu, and keeps the others itself.
    store.edit(old);
    store.save();
    expect(change).toHaveBeenCalledWith(1, {
      pickupDay: old.pickupDay,
      items: [{ productId: 'country-loaf', quantity: 2, cents: 550 }],
    });
  });

  it('says when the orders cannot be loaded', () => {
    const store = storeWith(() => throwError(() => new Error('offline')));
    expect(store.state()).toBe('failed');
  });
});
