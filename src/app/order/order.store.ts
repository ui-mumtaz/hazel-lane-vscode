import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { checkOrder, pickupDays, totalCents } from '../../../shared/order-rules';
import type { Confirmation, Errors } from '../../../shared/order-rules';
import products from '../../../shared/products.json';
import { OrdersService } from '../orders.service';

type Field = 'name' | 'phone' | 'pickupDay' | 'note';

const emptyFields: Record<Field, string> = { name: '', phone: '', pickupDay: '', note: '' };

@Injectable({ providedIn: 'root' })
export class OrderStore {
  private readonly service = inject(OrdersService);

  readonly products = products;
  readonly fields = signal(emptyFields);
  /** What the visitor typed, by product id. */
  readonly quantities = signal<Record<string, string>>({});
  readonly days = signal(pickupDays(new Date()));
  readonly errors = signal<Errors>({});
  readonly failure = signal('');
  readonly sending = signal(false);
  readonly confirmation = signal<Confirmation | null>(null);

  readonly totalCents = computed(() =>
    totalCents(
      this.items().map(({ quantity, cents }) => ({ quantity: quantity > 0 ? quantity : 0, cents })),
    ),
  );

  private readonly items = computed(() =>
    products.map((product) => {
      const typed = (this.quantities()[product.id] ?? '').trim();
      const quantity = /^\d*$/.test(typed) ? Number(typed) : NaN;
      return { productId: product.id, quantity, cents: product.cents };
    }),
  );

  /** Called when the page opens. Typed text stays, a finished order does not. */
  open(): void {
    this.confirmation.set(null);
    this.days.set(pickupDays(new Date()));
  }

  setField(field: Field, value: string): void {
    this.fields.update((fields) => ({ ...fields, [field]: value }));
  }

  setQuantity(productId: string, value: string): void {
    this.quantities.update((quantities) => ({ ...quantities, [productId]: value }));
  }

  send(): void {
    if (this.sending()) return;
    const now = new Date();
    this.days.set(pickupDays(now));
    this.failure.set('');

    const result = checkOrder({ ...this.fields(), items: this.items() }, now);
    this.errors.set(result.ok ? {} : result.errors);
    if (!result.ok) return;

    this.sending.set(true);
    this.service.send(result.order).subscribe({
      next: (confirmation) => {
        this.sending.set(false);
        this.fields.set(emptyFields);
        this.quantities.set({});
        this.confirmation.set(confirmation);
      },
      error: (error: HttpErrorResponse) => {
        this.sending.set(false);
        if (error.status === 422 && error.error?.errors) {
          this.errors.set(error.error.errors);
        } else {
          this.failure.set(
            'We could not confirm your order. Please phone us on 555 0142 before you try again.',
          );
        }
      },
    });
  }
}
