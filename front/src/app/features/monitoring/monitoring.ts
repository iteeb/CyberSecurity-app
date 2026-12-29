import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe, PercentPipe } from '@angular/common';
import { ThreatService } from '../../core/services/threat';
import { MonitoringData } from '../../core/models/monitoring.model';

@Component({
  selector: 'app-monitoring',
  imports: [DecimalPipe, PercentPipe],
  templateUrl: './monitoring.html',
  styleUrl: './monitoring.css',
})
export class Monitoring {
  private threatService = inject(ThreatService);

  data = signal<MonitoringData | null>(null);
  loading = signal(true);
  error = signal('');

  readonly taskLabels: Record<string, string> = {
    gravite: 'Gravité (critique ou non)',
    vecteur: "Vecteur d'attaque",
    familles: 'Familles de CWE',
  };

  // durée la plus longue parmi les dernières prédictions : sert à tracer les barres
  maxRecent = computed(() => Math.max(0.001, ...(this.data()?.performance.recent ?? [])));

  constructor() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.threatService.getMonitoring().subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger la surveillance. Vérifiez que les services sont démarrés.');
        this.loading.set(false);
      },
    });
  }

  // « 2026-12-26T23:28:10+00:00 » devient « 2026-12-26 23:28 »
  shortDate(value: string | null | undefined): string {
    return value ? value.slice(0, 16).replace('T', ' ') : '—';
  }
}