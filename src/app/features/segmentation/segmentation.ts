import { Component, DestroyRef, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { DecimalPipe, PercentPipe, isPlatformBrowser } from '@angular/common';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { ThreatService } from '../../core/services/threat';
import { FigureInfo } from '../../core/models/figure.model';
import { SegmentationResult } from '../../core/models/segmentation.model';
import { ScatterChart, ScatterSeries } from '../../shared/components/scatterChart/scatter-chart';
import { buildEvalTable, quality } from '../utils/segmentation.utils';

@Component({
  selector: 'app-segmentation',
  imports: [DecimalPipe, PercentPipe, ScatterChart],
  templateUrl: './segmentation.html',
  styleUrl: './segmentation.css',
})
export class Segmentation {
  private threatService = inject(ThreatService);
  private sanitizer = inject(DomSanitizer);

  data = signal<SegmentationResult | null>(null);
  loading = signal(true);
  error = signal('');
  selectedId = signal<number | null>(null);

  // nuage de points : tous les segments, ou seulement celui qu'on a sélectionné
  series = computed<ScatterSeries[]>(() =>
    (this.data()?.segments ?? [])
      .filter((s) => this.selectedId() === null || s.id === this.selectedId())
      .map((s) => ({ label: s.name, color: s.color, points: s.points })),
  );

  evalTable = computed(() => buildEvalTable(this.data()?.evaluation ?? []));
  verdict = computed(() => quality(this.data()?.silhouette ?? 0));

  // figures du notebook : la liste est chargée tout de suite, chaque image seulement à l'ouverture de la section
  figures = signal<FigureInfo[]>([]);
  segFigures = computed(() => this.figures().filter((f) => f.name.startsWith('segmentation_')));
  // adresse de chaque image une fois téléchargée ; '' = indisponible ; absente = pas encore chargée
  images = signal<Record<string, SafeUrl | ''>>({});
  private objectUrls: string[] = [];
  private requested = new Set<string>();

  constructor() {
    // les adresses d'images créées par le navigateur sont libérées quand on quitte la page
    inject(DestroyRef).onDestroy(() => this.objectUrls.forEach((u) => URL.revokeObjectURL(u)));

    this.threatService.getSegmentation().subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(
          'Impossible de charger la segmentation. Vérifiez que le back-end est démarré.',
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

  toggle(id: number) {
    this.selectedId.update((current) => (current === id ? null : id));
  }

  onFiguresToggle(event: Event) {
    if (!(event.target as HTMLDetailsElement).open) return;
    this.segFigures().forEach((f) => this.loadFigure(f.name));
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
