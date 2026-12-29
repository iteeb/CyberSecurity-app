import { Injectable } from '@nestjs/common';
import { VulnerabilitiesService } from '../vulnerabilities/vulnerabilities.service';
import {
  PRIORITY_LABELS,
  Recommendation,
  PriorityLevel,
  comparePriority,
  toRecommendation,
} from './recommendation.rules';

export interface RecoFilter {
  priority?: PriorityLevel;
  vendor?: string;
}

// colonnes du rapport CSV
const COLUMNS: {
  header: string;
  value: (r: Recommendation) => string | number | null;
}[] = [
  { header: 'Priorité', value: (r) => PRIORITY_LABELS[r.priority] },
  { header: 'Score', value: (r) => r.score },
  { header: 'CVE', value: (r) => r.id },
  { header: 'Éditeur', value: (r) => r.vendor },
  { header: 'Produit', value: (r) => r.product },
  { header: 'Vulnérabilité', value: (r) => r.vulnerabilityName },
  { header: 'Gravité', value: (r) => r.severity },
  { header: 'CVSS', value: (r) => r.cvssScore },
  { header: 'Vecteur', value: (r) => r.vector },
  { header: 'Complexité', value: (r) => r.complexity },
  { header: "Type d'action", value: (r) => r.actionType },
  { header: 'Échéance', value: (r) => r.dueDate },
  { header: 'Échéance dépassée', value: (r) => (r.overdue ? 'Oui' : 'Non') },
  { header: 'Raison', value: (r) => r.reason },
  { header: 'Action recommandée', value: (r) => r.action },
  { header: 'Action requise (CISA)', value: (r) => r.requiredAction },
];

// Une cellule CSV entre guillemets. Les textes qui commencent par = + - @ sont neutralisés
// (sinon Excel les exécuterait comme une formule : « injection CSV »).
function cell(value: string | number | null): string {
  if (value === null) return '""';
  // virgule décimale : avec « 9.8 », Excel (français) afficherait une date
  let s = (
    typeof value === 'number' ? String(value).replace('.', ',') : value
  ).replace(/\r?\n/g, ' ');
  if (typeof value === 'string' && /^[=+\-@\t]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

@Injectable()
export class RecommendationsService {
  constructor(private readonly vulns: VulnerabilitiesService) {}

  // toutes les recommandations (filtre éditeur), de la plus urgente à la moins urgente
  private ranked(vendor?: string): Recommendation[] {
    return this.vulns
      .findAll()
      .filter((v) => !vendor || v.vendor === vendor)
      .sort(comparePriority)
      .map(toRecommendation);
  }

  list(f: RecoFilter, page: number, pageSize: number) {
    const base = this.ranked(f.vendor);
    const count = (p: PriorityLevel) =>
      base.filter((r) => r.priority === p).length;

    // le résumé ne dépend pas du filtre de priorité, pour garder les compteurs visibles
    const summary = {
      total: base.length,
      urgent: count('URGENT'),
      high: count('HIGH'),
      normal: count('NORMAL'),
      toAssess: count('TO_ASSESS'),
      endOfLife: base.filter((r) => r.actionType === 'End-of-life').length,
      overdue: base.filter((r) => r.overdue).length,
    };

    const filtered = f.priority
      ? base.filter((r) => r.priority === f.priority)
      : base;
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
      summary,
    };
  }

  // rapport CSV : séparateur « ; » et BOM UTF-8 pour que Excel (français) affiche bien les accents
  exportCsv(f: RecoFilter) {
    const rows = this.ranked(f.vendor).filter(
      (r) => !f.priority || r.priority === f.priority,
    );
    const lines = [
      COLUMNS.map((c) => cell(c.header)).join(';'),
      ...rows.map((r) => COLUMNS.map((c) => cell(c.value(r))).join(';')),
    ];
    return { csv: '\uFEFF' + lines.join('\r\n') + '\r\n', count: rows.length };
  }
}
