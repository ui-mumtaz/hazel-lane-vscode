import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { Subscription } from 'rxjs';
import { AuthService } from '../auth.service';
import { checkChange, dayOf, pickupDays, totalCents } from '../../../shared/order-rules';
import type { Errors, OrderStatus, SavedOrder } from '../../../shared/order-rules';
import products from '../../../shared/products.json';
import { OrdersService } from '../orders.service';

const RELOAD_MS = 60_000;

const nameOf = (id: string) => products.find((product) => product.id === id)?.name ?? id;

function toView(order: SavedOrder) {
  return {
    ...order,
    totalCents: totalCents(order.items),
    items: order.items.map((item) => ({ ...item, name: nameOf(item.productId) })),
  };
}

export type OrderView = ReturnType<typeof toView>;

function toDay(day: string, today: string, orders: SavedOrder[]) {
  const items = orders
    .filter((order) => order.status !== 'collected')
    .flatMap((order) => order.items);
  // The menu first, then what is no longer on it.
  const ids = new Set([...products.map((p) => p.id), ...items.map((item) => item.productId)]);
  return {
    day,
    past: day < today,
    bake: [...ids]
      .map((id) => ({
        name: nameOf(id),
        quantity: items
          .filter((item) => item.productId === id)
          .reduce((sum, item) => sum + item.quantity, 0),
      }))
      .filter((line) => line.quantity > 0),
    orders: orders.map(toView),
  };
}

/** The small form, with what is typed in it. */
interface Draft {
  number: number;
  pickupDay: string;
  quantities: Record<string, string>;
  days: string[];
}

interface Notice {
  number: number;
  text: string;
}

@Injectable({ providedIn: 'root' })
export class AdminStore {
  private readonly service = inject(OrdersService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly orders = signal<SavedOrder[]>([]);
  private readonly today = signal(dayOf(new Date()));

  readonly products = products;
  readonly state = signal<'loading' | 'loaded' | 'failed'>('loading');
  /** The order whose form is open. Only one at a time. */
  readonly draft = signal<Draft | null>(null);
  readonly errors = signal<Errors>({});
  /** The order Nora is asked about before it is deleted. */
  readonly asking = signal<number | null>(null);
  /** Orders that wait for the server. */
  readonly busy = signal<ReadonlySet<number>>(new Set());
  readonly saved = signal<number | null>(null);
  readonly problem = signal<Notice | null>(null);

  /** Today and later first, the nearest day on top. Earlier days follow, the latest on top. */
  readonly days = computed(() => {
    const today = this.today();
    const byDay = new Map<string, SavedOrder[]>();
    const sorted = [...this.orders()].sort((a, b) => a.number - b.number);
    for (const order of sorted) {
      byDay.set(order.pickupDay, [...(byDay.get(order.pickupDay) ?? []), order]);
    }
    const all = [...byDay.keys()].sort();
    return [
      ...all.filter((day) => day >= today),
      ...all.filter((day) => day < today).reverse(),
    ].map((day) => toDay(day, today, byDay.get(day)!));
  });

  /** The list could not be loaded again, so what is shown may be old. */
  readonly stale = signal(false);
  private request?: Subscription;

  load(): void {
    this.state.set('loading');
    this.draft.set(null);
    this.asking.set(null);
    this.saved.set(null);
    this.problem.set(null);
    this.stale.set(false);
    this.fetch(() => this.state.set('failed'));
  }

  /** Loads again every minute and when Nora comes back. Returns how to stop that. */
  watch(): () => void {
    // What is typed, asked or shown stays as it is. Only the orders are replaced.
    const again = () => {
      if (this.state() === 'loading') return;
      this.fetch(() => {
        if (this.state() === 'loaded') this.stale.set(true);
      });
    };
    const back = () => {
      if (document.visibilityState === 'visible') again();
    };
    const timer = setInterval(again, RELOAD_MS);
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
    };
  }

  private fetch(failed: () => void): void {
    this.request?.unsubscribe();
    this.request = this.service.list().subscribe({
      next: (orders) => {
        this.today.set(dayOf(new Date()));
        this.orders.set(orders);
        this.state.set('loaded');
        this.stale.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 401) this.leave();
        else failed();
      },
    });
  }

  readonly logoutFailed = signal(false);

  logout(): void {
    this.logoutFailed.set(false);
    this.auth.logout().subscribe({
      next: () => this.leave(),
      // Do not pretend: without the server, Nora is still logged in.
      error: () => this.logoutFailed.set(true),
    });
  }

  /** Forgets all names and numbers and shows the login page. */
  private leave(): void {
    this.request?.unsubscribe();
    this.orders.set([]);
    this.draft.set(null);
    this.busy.set(new Set());
    this.state.set('loading');
    this.router.navigateByUrl('/login');
  }

  setStatus(number: number, status: OrderStatus): void {
    if (!this.start(number)) return;
    this.service.change(number, { status }).subscribe({
      next: (order) => this.replace(order),
      error: (error: HttpErrorResponse) => this.fail(number, error),
    });
  }

  edit(order: SavedOrder): void {
    const days = pickupDays(new Date());
    this.errors.set({});
    this.asking.set(null);
    this.saved.set(null);
    this.draft.set({
      number: order.number,
      pickupDay: order.pickupDay,
      quantities: Object.fromEntries(
        order.items.map((item) => [item.productId, String(item.quantity)]),
      ),
      // The day the order has now can always be kept.
      days: days.includes(order.pickupDay) ? days : [order.pickupDay, ...days].sort(),
    });
  }

  cancel(): void {
    this.draft.set(null);
  }

  setPickupDay(pickupDay: string): void {
    this.draft.update((draft) => draft && { ...draft, pickupDay });
  }

  setQuantity(productId: string, value: string): void {
    this.draft.update(
      (draft) => draft && { ...draft, quantities: { ...draft.quantities, [productId]: value } },
    );
  }

  save(): void {
    const draft = this.draft();
    const current = this.orders().find((order) => order.number === draft?.number);
    if (!draft || !current) return;

    const items = products.map((product) => {
      const typed = (draft.quantities[product.id] ?? '').trim();
      return { productId: product.id, quantity: /^\d*$/.test(typed) ? Number(typed) : NaN };
    });
    const result = checkChange({ pickupDay: draft.pickupDay, items }, current, new Date());
    this.errors.set(result.ok ? {} : result.errors);
    if (!result.ok || !('items' in result.change) || !this.start(current.number)) return;

    // Send only what is on the menu. The server keeps the other products itself.
    const change = {
      ...result.change,
      items: result.change.items.filter((item) => products.some((p) => p.id === item.productId)),
    };
    this.service.change(current.number, change).subscribe({
      next: (order) => {
        this.replace(order);
        if (this.draft()?.number === order.number) this.draft.set(null);
        this.saved.set(order.number);
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 422 && error.error?.errors) {
          this.done(current.number);
          this.errors.set(error.error.errors);
        } else {
          this.fail(current.number, error);
        }
      },
    });
  }

  askToDelete(number: number): void {
    this.draft.set(null);
    this.saved.set(null);
    this.asking.set(number);
  }

  keep(): void {
    this.asking.set(null);
  }

  remove(number: number): void {
    if (!this.start(number)) return;
    this.service.remove(number).subscribe({
      next: () => {
        this.done(number);
        this.asking.set(null);
        this.orders.update((orders) => orders.filter((order) => order.number !== number));
      },
      error: (error: HttpErrorResponse) => this.fail(number, error),
    });
  }

  /** Returns false if this order already waits for the server. */
  private start(number: number): boolean {
    if (this.busy().has(number)) return false;
    this.busy.update((busy) => new Set([...busy, number]));
    this.problem.set(null);
    this.saved.set(null);
    return true;
  }

  private done(number: number): void {
    // A list that is still on its way may not know about this change. Drop it.
    if (this.state() !== 'loading') this.request?.unsubscribe();
    this.busy.update((busy) => new Set([...busy].filter((n) => n !== number)));
  }

  private replace(changed: SavedOrder): void {
    this.done(changed.number);
    this.orders.update((orders) =>
      orders.map((order) => (order.number === changed.number ? changed : order)),
    );
  }

  private fail(number: number, error: HttpErrorResponse): void {
    if (error.status === 401) return this.leave();
    this.done(number);
    this.problem.set({
      number,
      text: 'We could not confirm this. Please reload the page and check the order.',
    });
  }
}
