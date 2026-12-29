import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap, tap } from 'rxjs';
import { ThreatService } from '../../core/services/threat';
import { KpiCard } from '../../shared/components/kpi-card/kpi-card';
import { ChartComp } from '../../shared/components/chart/chart';
import { DashboardFilter } from '../../core/models/dashboard.model';

@Component({
  selector: 'app-dashboard',
  imports: [KpiCard, ChartComp],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  private threatService = inject(ThreatService);

  readonly severities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'N/A'];

  severity = signal('');
  vendor = signal('');
  monthFrom = signal('');
  monthTo = signal('');
  error = signal<string | null>(null);

  vendors = toSignal(this.threatService.getVendors(), { initialValue: [] });

  private filter = computed<DashboardFilter>(() => ({
    severity: this.severity(),
    vendor: this.vendor(),
    monthFrom: this.monthFrom(),
    monthTo: this.monthTo(),
  }));

  // à chaque changement de filtre, on recharge les données
  // (catchError DANS le switchMap : une erreur ne coupe pas le flux)
  stats = toSignal(
    toObservable(this.filter).pipe(
      switchMap((f) =>
        this.threatService.getDashboardStats(f).pipe(
          tap(() => this.error.set(null)),
          catchError(() => {
            this.error.set(
              'Impossible de charger les données. Vérifiez le back-end.',
            );
            return of(undefined);
          }),
        ),
      ),
    ),
  );

  priority = toSignal(
    toObservable(this.filter).pipe(
      switchMap((f) =>
        this.threatService.getPriorityVulnerabilities(f, 5).pipe(catchError(() => of([]))),
      ),
    ),
    { initialValue: [] },
  );

  severityLabels = computed(() => this.stats()?.bySeverity.map((p) => p.label) ?? []);
  severityData = computed(() => this.stats()?.bySeverity.map((p) => p.value) ?? []);
  vendorLabels = computed(() => this.stats()?.byVendor.map((p) => p.label) ?? []);
  vendorData = computed(() => this.stats()?.byVendor.map((p) => p.value) ?? []);
  monthLabels = computed(() => this.stats()?.byMonth.map((p) => p.label) ?? []);
  monthData = computed(() => this.stats()?.byMonth.map((p) => p.value) ?? []);

  severityColors = ['#22c55e', '#eab308', '#f97316', '#ef4444', '#699bf1'];

  onSeverity(event: Event) {
    this.severity.set((event.target as HTMLSelectElement).value);
  }

  onVendor(event: Event) {
    this.vendor.set((event.target as HTMLSelectElement).value);
  }

  onMonthFrom(event: Event) {
    this.monthFrom.set((event.target as HTMLInputElement).value);
  }

  onMonthTo(event: Event) {
    this.monthTo.set((event.target as HTMLInputElement).value);
  }

  reset() {
    this.severity.set('');
    this.vendor.set('');
    this.monthFrom.set('');
    this.monthTo.set('');
  }
}
