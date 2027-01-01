import { Component, inject } from '@angular/core';
import { LoginStore } from './login.store';

@Component({
  selector: 'app-login',
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  protected readonly store = inject(LoginStore);

  constructor() {
    this.store.open();
  }

  protected type(event: Event): void {
    this.store.password.set((event.target as HTMLInputElement).value);
  }

  protected login(event: Event): void {
    event.preventDefault();
    this.store.login();
  }
}
