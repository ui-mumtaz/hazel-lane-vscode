import { Injectable, computed, signal } from '@angular/core';
import { addDays, dayOf, formatDay, pickupDays } from '../../../shared/order-rules';
import products from '../../../shared/products.json';

export interface Product {
  id: string;
  name: string;
  cents: number;
}

@Injectable({ providedIn: 'root' })
export class HomeStore {
  readonly products = signal<readonly Product[]>(products).asReadonly();
  private readonly now = signal(new Date());

  /** Names the first day that can really be ordered for. */
  readonly orderLabel = computed(() => {
    const today = dayOf(this.now());
    const first = pickupDays(this.now())[0];
    if (!first) return 'Order bread';
    if (first === addDays(today, 1)) return 'Order for tomorrow';
    // Within a week the weekday is clear. Later, the date is needed too.
    const day = formatDay(first);
    return `Order for ${first < addDays(today, 7) ? day.split(/,? /)[0] : day}`;
  });

  /** Called when the page opens, because the day may have changed. */
  open(): void {
    this.now.set(new Date());
  }
}
