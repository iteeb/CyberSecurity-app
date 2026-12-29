import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ThreatService } from '../../core/services/threat';
import {
  PRIORITIES,
  PRIORITY_CSS,
  PRIORITY_LABELS,
  Priority,
  RecommendationPage,
} from '../../core/models/recommendation.model';

@Component({
  selector: 'app-recommendations',
  imports: [DatePipe],
  templateUrl: './recommendations.html',
  styleUrl: './recommendations.css',
})
export class Recommendations {
  private threatService = inject(ThreatService);

  readonly pageSize = 10;
  readonly labels = PRIORITY_LABELS;
  readonly today = new Date();

  priority = signal<Priority | ''>('');
  vendor = signal('');
  page = signal(1);

  vendors = signal<string[]>([]);
  result = signal<RecommendationPage | null>(null);
  loading = signal(true);
  exporting = signal(false);
  error = signal('');

  // un compteur pour ignorer une réponse arrivée en retard (clics rapides sur les filtres)
  private requestId = 0;

  // les 4 cartes de résumé : les compteurs viennent du back-end
  cards = computed(() => {
    const s = this.result()?.summary;
    if (!s) return [];
    const counts: Record<Priority, number> = {
      URGENT: s.urgent,
      HIGH: s.high,
      NORMAL: s.normal,
      TO_ASSESS: s.toAssess,
    };
    return PRIORITIES.map((p) => ({ priority: p, count: counts[p] }));
  });

  totalPages = computed(() => Math.max(1, Math.ceil((this.result()?.total ?? 0) / this.pageSize)));

  constructor() {
    this.threatService.getVendors().subscribe({
      next: (v) => this.vendors.set(v),
      error: () => undefined, // le filtre éditeur est facultatif : l'erreur est déjà visible via le chargement principal
    });
    this.load();
  }

  load() {
    const id = ++this.requestId;
    this.loading.set(true);
    this.error.set('');

    this.threatService
      .getRecommendations({
        priority: this.priority(),
        vendor: this.vendor(),
        page: this.page(),
        pageSize: this.pageSize,
      })
      .subscribe({
        next: (r) => {
          if (id !== this.requestId) return;
          this.result.set(r);
          this.loading.set(false);
        },
        error: () => {
          if (id !== this.requestId) return;
          this.error.set(
            'Impossible de charger les recommandations. Vérifiez que le back-end est démarré.',
          );
          this.loading.set(false);
        },
      });
  }

  cssClass(p: Priority) {
    return PRIORITY_CSS[p];
  }

  toggle(p: Priority) {
    this.priority.update((current) => (current === p ? '' : p));
    this.page.set(1);
    this.load();
  }

  onVendor(event: Event) {
    this.vendor.set((event.target as HTMLSelectElement).value);
    this.page.set(1);
    this.load();
  }

  reset() {
    this.priority.set('');
    this.vendor.set('');
    this.page.set(1);
    this.load();
  }

  goTo(p: number) {
    if (p >= 1 && p <= this.totalPages()) {
      this.page.set(p);
      this.load();
    }
  }

  print() {
    window.print();
  }

  // télécharge le rapport CSV du filtre courant (toutes les lignes, pas seulement la page affichée)
  exportCsv() {
    this.exporting.set(true);
    this.error.set('');

    this.threatService
      .exportRecommendations({ priority: this.priority(), vendor: this.vendor() })
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'rapport-recommandations.csv';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url));
          this.exporting.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.error.set(
            err.status === 429
              ? "Trop d'exports en peu de temps. Réessayez dans une minute."
              : "L'export a échoué. Réessayez dans un instant.",
          );
          this.exporting.set(false);
        },
      });
  }
}
