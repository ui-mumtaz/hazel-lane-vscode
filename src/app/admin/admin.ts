import { Component, DestroyRef, inject } from '@angular/core';
import { formatDay } from '../../../shared/order-rules';
import { AdminStore } from './admin.store';
import { OrderCard } from './order-card';

@Component({
  selector: 'app-admin',
  imports: [OrderCard],
  templateUrl: './admin.html',
  styleUrl: './admin.css',
})
export class Admin {
  protected readonly store = inject(AdminStore);
  protected readonly formatDay = formatDay;

  constructor() {
    this.store.load();
    inject(DestroyRef).onDestroy(this.store.watch());
  }
}
