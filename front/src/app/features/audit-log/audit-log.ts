import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ACTION_LABELS, AuditAction, AuditEntry } from '../../core/models/audit.model';
import { Page } from '../../core/models/vulnerability.model';
import { AuditApiService } from '../../core/services/audit';
import { ToastService } from '../../shared/components/toast/toast';

@Component({
  selector: 'app-audit-log',
  imports: [DatePipe],
  templateUrl: './audit-log.html',
  styleUrl: './audit-log.css',
  host: { '(document:keydown.escape)': 'cancelConfirm()' },
})
export class AuditLog {
  private api = inject(AuditApiService);

  readonly pageSize = 20;
  readonly labels = ACTION_LABELS;
  readonly actions = Object.keys(ACTION_LABELS) as AuditAction[];
  private toast = inject(ToastService);

  action = signal('');
  page = signal(1);
  result = signal<Page<AuditEntry> | null>(null);
  loading = signal(true);
  error = signal('');

  totalPages = computed(() => Math.max(1, Math.ceil((this.result()?.total ?? 0) / this.pageSize)));

  clearing = signal(false);
  deletingId = signal<number | string | null>(null);

  constructor() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.api.list(this.action(), this.page(), this.pageSize).subscribe({
      next: (r) => {
        this.result.set(r);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(
          err.status === 403
            ? 'Accès réservé aux administrateurs.'
            : 'Impossible de charger le journal. Vérifiez que le back-end est démarré.',
        );
        this.loading.set(false);
      },
    });
  }

  private readonly detailLabels: Record<string, string> = {
    fullName: 'Nom complet modifié',
    email: 'Email modifié',
    password: 'Mot de passe modifié',
    'mot de passe réinitialisé': 'Mot de passe réinitialisé',
    'role=admin': 'Rôle : Administrateur',
    'rôle=admin': 'Rôle : Administrateur',
    'role=security_manager': 'Rôle : Responsable sécurité',
    'rôle=security_manager': 'Rôle : Responsable sécurité',
    'active=true': 'Compte : actif',
    'actif=true': 'Compte : actif',
    'active=false': 'Compte : inactif',
    'actif=false': 'Compte : inactif',
  };

  formatDetails(details: string | null | undefined): string[] {
    if (!details) return ['—'];
    return details
      .split(/\s*[,·]\s*/)
      .map((part) =>
        (this.detailLabels[part] ?? part)
          .replace(/^priorité=/, 'Priorité : ')
          .replace(/^éditeur=/, 'Éditeur : '),
      );
  }

  onAction(event: Event) {
    this.action.set((event.target as HTMLSelectElement).value);
    this.page.set(1);
    this.load();
  }

  goTo(p: number) {
    if (p >= 1 && p <= this.totalPages()) {
      this.page.set(p);
      this.load();
    }
  }

  clearLogs() {
    const currentAction = this.action();
    const label = currentAction
      ? `les entrées « ${this.labels[currentAction as AuditAction]} »`
      : 'tout le journal d’accès';

    this.pendingConfirm.set({
      title: 'Vider le journal ?',
      message: `Supprimer ${label} ? Cette action est irréversible.`,
      run: () => this.doClear(currentAction),
    });
  }

  deleteEntry(entry: AuditEntry) {
    const who = entry.actorEmail ? ` de ${entry.actorEmail}` : '';
    this.pendingConfirm.set({
      title: 'Supprimer cette entrée ?',
      message: `L'entrée${who} sera supprimée définitivement.`,
      run: () => this.doDelete(entry),
    });
  }

  pendingConfirm = signal<{ title: string; message: string; run: () => void } | null>(null);

  cancelConfirm() {
    this.pendingConfirm.set(null);
  }

  accept() {
    const pending = this.pendingConfirm();
    this.pendingConfirm.set(null);
    pending?.run();
  }

  private doClear(currentAction: string) {
    this.clearing.set(true);

    this.api.clear(currentAction || undefined).subscribe({
      next: ({ deleted }) => {
        this.clearing.set(false);
        this.toast.success(`${deleted} entrée(s) supprimée(s).`);
        this.page.set(1);
        this.load();
      },
      error: (err: HttpErrorResponse) => {
        this.clearing.set(false);
        this.toast.error(
          err.status === 403
            ? 'Action réservée aux administrateurs.'
            : 'Impossible de vider le journal.',
        );
      },
    });
  }

  private doDelete(entry: AuditEntry) {
    this.deletingId.set(entry.id);

    this.api.deleteOne(entry.id).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.toast.success('Entrée supprimée.');
        const currentCount = this.result()?.items.length ?? 0;
        if (currentCount === 1 && this.page() > 1) {
          this.page.set(this.page() - 1);
        }
        this.load();
      },
      error: (err: HttpErrorResponse) => {
        this.deletingId.set(null);
        this.toast.error(
          err.status === 403
            ? 'Action réservée aux administrateurs.'
            : 'Impossible de supprimer cette entrée.',
        );
      },
    });
  }
}
