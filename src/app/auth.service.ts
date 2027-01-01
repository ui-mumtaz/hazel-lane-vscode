import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** The server remembers the login in a cookie that this app cannot read. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  login(password: string): Observable<void> {
    return this.http.post<void>('/api/login', { password }, { timeout: 15_000 });
  }

  logout(): Observable<void> {
    return this.http.post<void>('/api/logout', {}, { timeout: 15_000 });
  }

  /** Fails with 401 if nobody is logged in. */
  session(): Observable<void> {
    return this.http.get<void>('/api/session', { timeout: 15_000 });
  }
}
