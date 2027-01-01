import { CurrencyPipe, KeyValuePipe } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MAX_NOTE_LENGTH, MAX_PER_PRODUCT, formatDay } from '../../../shared/order-rules';
import { OrderStore } from './order.store';

@Component({
  selector: 'app-order',
  imports: [CurrencyPipe, KeyValuePipe, RouterLink],
  templateUrl: './order.html',
  styleUrl: './order.css',
})
export class Order {
  protected readonly store = inject(OrderStore);
  protected readonly formatDay = formatDay;
  protected readonly maxPerProduct = MAX_PER_PRODUCT;
  protected readonly maxNoteLength = MAX_NOTE_LENGTH;

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    const injector = inject(Injector);
    this.store.open();

    // After a try to send, bring the visitor to what needs attention.
    effect(() => {
      this.store.errors();
      this.store.confirmation();
      afterNextRender(
        () => host.querySelector<HTMLElement>('[aria-invalid="true"], .thanks h1')?.focus(),
        { injector },
      );
    });
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected send(event: Event): void {
    event.preventDefault();
    this.store.send();
  }
}
