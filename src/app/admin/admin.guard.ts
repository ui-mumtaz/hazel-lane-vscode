import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../auth.service';

/**
 * Only for comfort: the server is what protects the orders.
 * If the server cannot be reached, the page opens and says so.
 */
export const adminGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AuthService)
    .session()
    .pipe(
      map(() => true),
      catchError((error: HttpErrorResponse) =>
        of(error.status === 401 ? router.parseUrl('/login') : true),
      ),
    );
};
