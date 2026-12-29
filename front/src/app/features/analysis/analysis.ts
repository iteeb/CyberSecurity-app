import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, of, switchMap, tap } from 'rxjs';
import { ThreatService } from '../../core/services/threat';
import { VulnerabilityQuery } from '../../core/models/vulnerability.model';

@Component({
  selector: 'app-analysis',
  templateUrl: './analysis.html',
  styleUrl: './analysis.css',
})
export class Analysis {
  private threatService = inject(ThreatService);

  readonly pageSize = 10;
  readonly severities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

  search = signal('');
  severity = signal('');
  vendor = signal('');
  page = signal(1);
  error = signal<string | null>(null);

  vendors = toSignal(this.threatService.getVendors(), { initialValue: [] });

  private query = computed<VulnerabilityQuery>(() => ({
    search: this.search(),
    severity: this.severity(),
    vendor: this.vendor(),
    page: this.page(),
    pageSize: this.pageSize,
  }));

  // debounce : on attend 250 ms après la dernière frappe avant d'appeler le back-end
  // catchError DANS le switchMap : une erreur ne coupe pas le flux
  result = toSignal(
    toObservable(this.query).pipe(
      debounceTime(250),
      switchMap((q) =>
        this.threatService.getVulnerabilities(q).pipe(
          tap(() => this.error.set(null)),
          catchError(() => {
            this.error.set(
              'Impossible de charger les données. Vérifiez que le back-end est démarré.',
            );
            return of(undefined);
          }),
        ),
      ),
    ),
  );

  totalPages = computed(() => Math.max(1, Math.ceil((this.result()?.total ?? 0) / this.pageSize)));

  onSearch(event: Event) {
    this.search.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }

  onSeverity(event: Event) {
    this.severity.set((event.target as HTMLSelectElement).value);
    this.page.set(1);
  }

  onVendor(event: Event) {
    this.vendor.set((event.target as HTMLSelectElement).value);
    this.page.set(1);
  }

  reset() {
    this.search.set('');
    this.severity.set('');
    this.vendor.set('');
    this.page.set(1);
  }

  goTo(p: number) {
    if (p >= 1 && p <= this.totalPages()) this.page.set(p);
  }
}
