import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../auth.service';

@Injectable({ providedIn: 'root' })
export class LoginStore {
  private readonly service = inject(AuthService);
  private readonly router = inject(Router);

  readonly password = signal('');
  readonly error = signal('');
  readonly sending = signal(false);

  open(): void {
    this.password.set('');
    this.error.set('');
  }

  login(): void {
    if (this.sending()) return;
    if (!this.password()) {
      this.error.set('Please type the password.');
      return;
    }
    this.sending.set(true);
    this.error.set('');
    this.service.login(this.password()).subscribe({
      next: () => {
        this.sending.set(false);
        this.password.set('');
        this.router.navigateByUrl('/admin');
      },
      error: (error: HttpErrorResponse) => {
        this.sending.set(false);
        this.password.set('');
        this.error.set(
          error.status === 401
            ? 'That password is not right.'
            : error.status === 429
              ? 'Too many wrong tries. Please wait one minute, then try again.'
              : 'We could not log you in. Please check that the server is running.',
        );
      },
    });
  }
}
