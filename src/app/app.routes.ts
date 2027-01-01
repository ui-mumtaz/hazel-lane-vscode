import { Routes } from '@angular/router';
import { Admin } from './admin/admin';
import { adminGuard } from './admin/admin.guard';
import { Home } from './home/home';
import { Login } from './login/login';
import { NotFound } from './not-found/not-found';
import { Order } from './order/order';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'order', component: Order },
  { path: 'admin', component: Admin, canActivate: [adminGuard] },
  { path: 'login', component: Login },
  { path: '**', component: NotFound },
];
