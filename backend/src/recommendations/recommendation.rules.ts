import type { Vulnerability } from '../vulnerabilities/vulnerabilities.service';

export const PRIORITY_LEVELS = [
  'URGENT',
  'HIGH',
  'NORMAL',
  'TO_ASSESS',
] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  URGENT: 'Urgente',
  HIGH: 'Élevée',
  NORMAL: 'Normale',
  TO_ASSESS: 'À évaluer',
};

// Date du jeu de données (CISA KEV enrichi par le NVD, 8 juin 2022) :
// elle sert à savoir si l'échéance de correction était déjà dépassée à cette date.
export const DATASET_DATE = '2022-06-08';

export interface Recommendation {
  id: string;
  vendor: string;
  product: string;
  vulnerabilityName: string;
  severity: string | null;
  cvssScore: number | null;
  vector: string | null;
  complexity: string | null;
  actionType: string;
  dueDate: string;
  overdue: boolean;
  score: number | null;
  priority: PriorityLevel;
  reason: string;
  action: string;
  requiredAction: string | null; // action officielle demandée par la CISA
}

const SEVERITY_POINTS: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};
const VECTOR_POINTS: Record<string, number> = {
  NETWORK: 2,
  ADJACENT_NETWORK: 1,
};

/**
 * RÈGLE v1 (à valider avec l'équipe et l'encadrant) : score sur 7 =
 *   gravité (LOW 1 ... CRITICAL 4)
 * + exploitable à distance (2) ou depuis le réseau local (1)
 * + complexité d'attaque faible (1).
 * Les CVE sans score CVSS v3 n'ont pas de score : elles sont « à évaluer ».
 * Toutes les CVE du catalogue KEV sont déjà exploitées : la probabilité d'exploitation ne peut donc pas
 * départager les CVE, et le cluster n'est pas encore exporté par l'équipe data mining.
 */
export function scoreOf(v: Vulnerability): number | null {
  if (v.severity === null) return null;
  return (
    (SEVERITY_POINTS[v.severity] ?? 0) +
    (VECTOR_POINTS[v.vector ?? ''] ?? 0) +
    (v.complexity === 'LOW' ? 1 : 0)
  );
}

export function priorityOf(score: number | null): PriorityLevel {
  if (score === null) return 'TO_ASSESS';
  if (score >= 7) return 'URGENT';
  if (score >= 5) return 'HIGH';
  return 'NORMAL';
}

function vectorText(vector: string | null): string {
  switch (vector) {
    case 'NETWORK':
      return 'exploitable à distance';
    case 'ADJACENT_NETWORK':
      return 'exploitable depuis le réseau local';
    case 'LOCAL':
      return 'nécessite un accès local';
    default:
      return 'vecteur inconnu';
  }
}

// explication lisible du score (pour que le décideur comprenne pourquoi une CVE est prioritaire)
export function reasonOf(v: Vulnerability): string {
  if (v.severity === null) return 'Pas de score CVSS v3 : gravité inconnue';
  const parts = [`Gravité ${v.severity}`, vectorText(v.vector)];
  if (v.complexity === 'LOW') parts.push("complexité d'attaque faible");
  if (v.complexity === 'HIGH') parts.push("complexité d'attaque élevée");
  return parts.join(' · ');
}

export function actionOf(v: Vulnerability, priority: PriorityLevel): string {
  if (v.actionType === 'End-of-life') {
    return "Produit en fin de vie : plus de correctif. Remplacer ou retirer le produit, ou l'isoler du réseau.";
  }
  if (v.actionType === 'Autre') {
    return "Appliquer les mesures d'atténuation de l'éditeur, puis le correctif dès qu'il existe.";
  }
  switch (priority) {
    case 'URGENT':
      return 'Appliquer le correctif en priorité absolue.';
    case 'HIGH':
      return 'Planifier le correctif dans les meilleurs délais.';
    case 'NORMAL':
      return 'Intégrer le correctif au cycle de mise à jour habituel.';
    default:
      return "Gravité non évaluée : l'estimer avec la page « Analyser une CVE », puis prioriser.";
  }
}

// tri : score (les « à évaluer » à la fin), puis CVSS, puis échéance la plus proche, puis id (ordre stable)
export function comparePriority(a: Vulnerability, b: Vulnerability): number {
  return (
    (scoreOf(b) ?? -1) - (scoreOf(a) ?? -1) ||
    (b.cvssScore ?? -1) - (a.cvssScore ?? -1) ||
    a.dueDate.localeCompare(b.dueDate) ||
    a.id.localeCompare(b.id)
  );
}

export function toRecommendation(v: Vulnerability): Recommendation {
  const score = scoreOf(v);
  const priority = priorityOf(score);
  return {
    id: v.id,
    vendor: v.vendor,
    product: v.product,
    vulnerabilityName: v.vulnerabilityName,
    severity: v.severity,
    cvssScore: v.cvssScore,
    vector: v.vector,
    complexity: v.complexity,
    actionType: v.actionType,
    dueDate: v.dueDate,
    overdue: v.dueDate !== '' && v.dueDate < DATASET_DATE,
    score,
    priority,
    reason: reasonOf(v),
    action: actionOf(v, priority),
    requiredAction: v.requiredAction,
  };
}
