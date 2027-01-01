import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import type { Change, Confirmation, NewOrder, SavedOrder } from '../../shared/order-rules';

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);

  list(): Observable<SavedOrder[]> {
    return this.http.get<SavedOrder[]>('/api/orders', { timeout: 15_000 });
  }

  change(number: number, change: Change): Observable<SavedOrder> {
    return this.http.patch<SavedOrder>(`/api/orders/${number}`, change, { timeout: 15_000 });
  }

  remove(number: number): Observable<void> {
    return this.http.delete<void>(`/api/orders/${number}`, { timeout: 15_000 });
  }

  send(order: NewOrder): Observable<Confirmation> {
    return this.http.post<Confirmation>('/api/orders', order, { timeout: 15_000 });
  }
}
