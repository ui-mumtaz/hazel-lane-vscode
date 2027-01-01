import { CurrencyPipe, TitleCasePipe } from '@angular/common';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { MAX_PER_PRODUCT, STATUSES, formatDay } from '../../../shared/order-rules';
import { AdminStore } from './admin.store';
import type { OrderView } from './admin.store';

@Component({
  selector: 'app-order-card',
  imports: [CurrencyPipe, TitleCasePipe],
  templateUrl: './order-card.html',
  styleUrl: './order-card.css',
})
export class OrderCard {
  readonly order = input.required<OrderView>();

  protected readonly store = inject(AdminStore);
  protected readonly statuses = STATUSES;
  protected readonly maxPerProduct = MAX_PER_PRODUCT;
  protected readonly formatDay = formatDay;

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    const injector = inject(Injector);

    // A saved order may move to another day. Bring Nora to it.
    // Only once: loading the orders again must not pull her back.
    const justSaved = computed(() => this.store.saved() === this.order().number);
    effect(() => {
      if (justSaved()) {
        afterNextRender(() => host.querySelector<HTMLElement>('.saved')?.focus(), { injector });
      }
    });
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected save(event: Event): void {
    event.preventDefault();
    this.store.save();
  }
}
