import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { Role } from '../models/user.model';

// bloque les pages si l'utilisateur n'est pas connecté
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn() ? true : router.createUrlTree(['/login']);
};

// bloque les pages réservées à certains rôles : roleGuard('admin')
export const roleGuard =
  (...roles: Role[]): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const user = auth.currentUser();
    return user && roles.includes(user.role) ? true : router.createUrlTree(['/dashboard']);
  };

export const adminGuard = roleGuard('admin');
