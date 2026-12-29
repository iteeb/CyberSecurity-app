import { Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { interval } from 'rxjs';
import { AppNotification } from '../../../core/models/notification.model';
import { NotificationService } from '../../../core/services/notification';

@Component({
  selector: 'app-notification-bell',
  imports: [DatePipe],
  templateUrl: './notification-bell.html',
  styleUrl: './notification-bell.css',
  host: { '(document:keydown.escape)': 'close()' },
})
export class NotificationBell {
  private api = inject(NotificationService);
  private router = inject(Router);

  // l'état vit dans le composant : il disparaît avec la barre de navigation à la déconnexion
  items = signal<AppNotification[]>([]);
  unreadCount = signal(0);
  open = signal(false);

  constructor() {
    // pas de rendu serveur : le rafraîchissement automatique ne tourne que dans le navigateur
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      this.refresh();
      interval(30_000)
        .pipe(takeUntilDestroyed())
        .subscribe(() => {
          if (document.visibilityState === 'visible') this.refresh();
        });
    }
  }

  refresh() {
    this.api.list().subscribe({
      next: (r) => {
        this.items.set(r.items);
        this.unreadCount.set(r.unreadCount);
      },
      error: () => undefined, // la cloche se remettra à jour au prochain essai
    });
  }

  toggle() {
    this.open.update((v) => !v);
    if (this.open()) this.refresh();
  }

  close() {
    this.open.set(false);
  }

  openItem(n: AppNotification) {
    if (!n.readAt) {
      // l'affichage change tout de suite, le serveur confirme ensuite
      const now = new Date().toISOString();
      this.items.update((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: now } : x)));
      this.unreadCount.update((c) => Math.max(0, c - 1));
      this.api.markRead(n.id).subscribe({ error: () => this.refresh() });
    }
    this.close();
    // seuls les chemins internes de l'application sont suivis
    if (n.link && n.link.startsWith('/') && !n.link.startsWith('//')) {
      void this.router.navigateByUrl(n.link);
    }
  }

  markAllRead() {
    const now = new Date().toISOString();
    this.items.update((list) => list.map((x) => ({ ...x, readAt: x.readAt ?? now })));
    this.unreadCount.set(0);
    this.api.markAllRead().subscribe({ error: () => this.refresh() });
  }
}
