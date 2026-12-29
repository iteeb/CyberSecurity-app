import { Routes } from '@angular/router';
import { MainLayout } from './layout/main-layout/main-layout';
import { authGuard, adminGuard } from './core/guards/auth-guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'signup',
    loadComponent: () => import('./features/auth/signup/signup').then((m) => m.Signup),
  },

  {
    path: '',
    component: MainLayout,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'analysis',
        loadComponent: () => import('./features/analysis/analysis').then((m) => m.Analysis),
      },
      {
        path: 'segmentation',
        loadComponent: () =>
          import('./features/segmentation/segmentation').then((m) => m.Segmentation),
      },
      {
        path: 'prediction',
        loadComponent: () => import('./features/prediction/prediction').then((m) => m.Prediction),
      },
      {
        path: 'ml-results',
        loadComponent: () => import('./features/ml-results/ml-results').then((m) => m.MlResults),
      },
      {
        path: 'users',
        canActivate: [adminGuard],
        loadComponent: () => import('./features/users/users').then((m) => m.Users),
      },
      {
        path: 'recommendations',
        loadComponent: () =>
          import('./features/recommendations/recommendations').then((m) => m.Recommendations),
      },
      {
        path: 'audit',
        canActivate: [adminGuard],
        loadComponent: () => import('./features/audit-log/audit-log').then((m) => m.AuditLog),
      },
      {
        path: 'monitoring',
        canActivate: [adminGuard],
        loadComponent: () => import('./features/monitoring/monitoring').then((m) => m.Monitoring),
      },
    ],
  },

  { path: '**', redirectTo: '' },
];