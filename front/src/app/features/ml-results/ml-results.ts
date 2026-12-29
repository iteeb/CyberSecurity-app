import { Component, DestroyRef, PLATFORM_ID, inject, signal } from '@angular/core';
import { DecimalPipe, NgTemplateOutlet, PercentPipe, isPlatformBrowser } from '@angular/common';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { ThreatService } from '../../core/services/threat';
import { MetricCi, TaskResults } from '../../core/models/prediction.model';
import { FigureInfo } from '../../core/models/figure.model';

@Component({
  selector: 'app-ml-results',
  imports: [DecimalPipe, PercentPipe, NgTemplateOutlet],
  templateUrl: './ml-results.html',
  styleUrl: './ml-results.css',
  // la touche Échap ferme la fenêtre d'agrandissement
  host: { '(document:keydown.escape)': 'closeZoom()' },
})
export class MlResults {
  private threatService = inject(ThreatService);
  private sanitizer = inject(DomSanitizer);

  tasks = signal<TaskResults[]>([]);
  loading = signal(true);
  error = signal('');

  // figures des notebooks : la liste est chargée tout de suite, chaque image seulement
  // quand on ouvre la section correspondante
  figures = signal<FigureInfo[]>([]);
  // adresse de chaque image une fois téléchargée ; '' = indisponible ; absente = pas encore chargée
  images = signal<Record<string, SafeUrl | ''>>({});
  private objectUrls: string[] = [];
  private requested = new Set<string>();

  // image affichée en grand (null = fenêtre fermée)
  zoomed = signal<{ src: SafeUrl; title: string } | null>(null);

  // préfixe des figures de chaque section
  private readonly figurePrefix: Record<string, string> = {
    severity: 'gravite_',
    vector: 'vecteur_',
    cweFamily: 'familles_',
    synthese: 'synthese_',
  };

  // une phrase courte par tâche
  readonly notes: Record<string, string> = {
    severity: "Le modèle préfère signaler trop de CVE critiques que d'en rater.",
    vector: 'Tâche la plus fiable des trois.',
    cweFamily: 'Tâche la plus difficile : les scores baissent sur les CVE récentes.',
  };

  // définitions affichées au survol du nom de la métrique
  private readonly help: Record<string, string> = {
    Rappel: 'Parmi les vraies CVE de cette classe, combien le modèle en retrouve.',
    Précision: 'Quand le modèle annonce cette classe, combien de fois il a raison.',
    'Exactitude équilibrée': 'Moyenne des rappels de chaque classe.',
    Exactitude: 'Part des CVE bien classées.',
    'ROC-AUC': 'Qualité du classement des CVE par probabilité (0.5 = hasard).',
    'PR-AUC': 'Comme ROC-AUC, mieux adaptée quand une classe est rare.',
    F1: 'Compromis entre précision et rappel.',
    'F1 macro': 'F1 moyen sur toutes les classes (chaque classe pèse autant).',
  };

  constructor() {
    // les adresses d'images créées par le navigateur sont libérées quand on quitte la page
    inject(DestroyRef).onDestroy(() => this.objectUrls.forEach((u) => URL.revokeObjectURL(u)));

    this.threatService.getMlResults().subscribe({
      next: (r) => {
        this.tasks.set(r);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(
          'Impossible de charger les résultats. Vérifiez que le back-end est démarré.',
        );
        this.loading.set(false);
      },
    });

    // pas de rendu serveur pour les figures (pas de token côté serveur)
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      this.threatService.getFigureList().subscribe({
        next: (list) => this.figures.set(list),
        error: () => undefined, // les figures sont un complément : le reste de la page reste utilisable
      });
    }
  }

  tip(name: string) {
    return this.help[name] ?? '';
  }

  // une barre par modèle, sur la métrique utilisée pour choisir le modèle
  compare(t: TaskResults) {
    return t.models.map((m) => ({
      name: m.modelName,
      value: m.metrics[t.mainMetric]?.mean ?? 0,
      selected: m.isSelected,
      baseline: m.isBaseline,
    }));
  }

  // noms des métriques = colonnes du tableau détaillé
  metricNames(task: TaskResults): string[] {
    return Object.keys(task.models[0]?.metrics ?? {});
  }

  // { Rappel: {...}, Précision: {...} } devient [{ name: 'Rappel', ... }, ...]
  rows(values: Record<string, MetricCi>) {
    return Object.entries(values).map(([name, ci]) => ({ name, ...ci }));
  }

  // ---------- Figures ----------
  figuresOf(section: string): FigureInfo[] {
    const prefix = this.figurePrefix[section] ?? '';
    return this.figures().filter((f) => f.name.startsWith(prefix));
  }

  // les images d'une section ne sont téléchargées qu'à sa première ouverture
  onFiguresToggle(event: Event, section: string) {
    if (!(event.target as HTMLDetailsElement).open) return;
    this.figuresOf(section).forEach((f) => this.loadFigure(f.name));
  }

  zoom(src: SafeUrl, title: string) {
    this.zoomed.set({ src, title });
  }

  closeZoom() {
    this.zoomed.set(null);
  }

  private loadFigure(name: string) {
    if (this.requested.has(name)) return;
    this.requested.add(name);
    this.threatService.getFigure(name).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        this.objectUrls.push(url);
        // adresse créée par nous-mêmes à partir d'une image servie par notre API : on peut l'autoriser
        this.images.update((m) => ({ ...m, [name]: this.sanitizer.bypassSecurityTrustUrl(url) }));
      },
      error: () => this.images.update((m) => ({ ...m, [name]: '' })),
    });
  }
}
