import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { Role } from '../../core/models/user.model';
import { NotificationBell } from '../../shared/components/notification-bell/notification-bell';
import { ChatBubble } from '../../shared/components/chat-bubble/chat-bubble';

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NotificationBell, ChatBubble],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
})
export class MainLayout {
  auth = inject(AuthService);
  private router = inject(Router);
  sidebarOpen = signal(true);

  menu: { label: string; icon: string; path: string; roles?: Role[] }[] = [
    { label: 'Dashboard', icon: 'pi pi-home', path: '/dashboard' },
    { label: 'Catalogue', icon: 'pi pi-list', path: '/analysis' },
    {
      label: 'Segmentation',
      icon: 'pi pi-sitemap',
      path: '/segmentation',
    },
    {
      label: 'Prédiction',
      icon: 'pi pi-bolt',
      path: '/prediction',
    },
    { label: 'Recommandations', icon: 'pi pi-check-square', path: '/recommendations' },
    {
      label: 'Résultats ML',
      icon: 'pi pi-cog',
      path: '/ml-results',
    },
    { label: 'Utilisateurs', icon: 'pi pi-users', path: '/users', roles: ['admin'] },
    { label: 'Monitoring', icon: 'pi pi-chart-line', path: '/monitoring', roles: ['admin'] },    
    { label: "Journal d'accès", icon: 'pi pi-history', path: '/audit', roles: ['admin'] },

  ];

  canSee(item: { roles?: Role[] }) {
    const user = this.auth.currentUser();
    return !item.roles || (!!user && item.roles.includes(user.role));
  }

  toggleSidebar() {
    this.sidebarOpen.update((v) => !v);
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
