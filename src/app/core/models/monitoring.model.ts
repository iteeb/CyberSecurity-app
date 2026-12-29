// un modèle chargé par le service de prédiction (GET /ml/monitoring, partie « models »)
export interface DeployedModel {
  task: string; // 'gravite' | 'vecteur' | 'familles'
  loaded: boolean;
  modelName?: string | null;
  trainedAt?: string | null;
  trainSize?: number | null;
  threshold?: number | null;
  sklearnVersion?: string | null;
}

// résumé du journal des prédictions (partie « performance »)
export interface PerformanceStats {
  total: number;
  success: number;
  errors: number;
  successRate: number | null; // entre 0 et 1
  avgSeconds: number | null;
  p95Seconds: number | null;
  lastAt: string | null;
  recent: number[]; // durées des 20 dernières prédictions, en secondes
}

// une variable dont la distribution a changé (partie « drift »)
export interface DriftedFeature {
  feature: string;
  pValue: number | null;
  threshold: number | null;
}

// dernière analyse de dérive (partie « drift »)
export interface DriftStatus {
  available: boolean; // false tant que drift_alerts.json n'existe pas
  datasetDrift?: boolean;
  driftShare?: number | null; // part des variables en dérive, entre 0 et 1
  driftThreshold?: number | null; // seuil d'alerte, entre 0 et 1
  driftedCount?: number | null;
  totalFeatures?: number | null;
  timestamp?: string | null;
  driftedFeatures?: DriftedFeature[];
}

export interface MonitoringData {
  models: DeployedModel[];
  performance: PerformanceStats;
  drift: DriftStatus;
}