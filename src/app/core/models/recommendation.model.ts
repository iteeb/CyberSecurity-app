import { Page } from './vulnerability.model';

export type Priority = 'URGENT' | 'HIGH' | 'NORMAL' | 'TO_ASSESS';

export const PRIORITIES: Priority[] = ['URGENT', 'HIGH', 'NORMAL', 'TO_ASSESS'];

export const PRIORITY_LABELS: Record<Priority, string> = {
  URGENT: 'Urgente',
  HIGH: 'Élevée',
  NORMAL: 'Normale',
  TO_ASSESS: 'À évaluer',
};

// classes CSS de recommendations.css
export const PRIORITY_CSS: Record<Priority, string> = {
  URGENT: 'urgent',
  HIGH: 'high',
  NORMAL: 'medium',
  TO_ASSESS: 'na',
};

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
  overdue: boolean; // échéance dépassée à la date du jeu de données (8 juin 2022)
  score: number | null; // sur 7 ; null = pas de CVSS v3
  priority: Priority;
  reason: string; // pourquoi cette priorité
  action: string; // action recommandée
  requiredAction: string | null; // action officielle demandée par la CISA
}

export interface RecommendationSummary {
  total: number;
  urgent: number;
  high: number;
  normal: number;
  toAssess: number;
  endOfLife: number;
  overdue: number;
}

export interface RecommendationPage extends Page<Recommendation> {
  summary: RecommendationSummary;
}

export interface RecommendationQuery {
  priority: Priority | '';
  vendor: string;
  page: number;
  pageSize: number;
}
