// ---------- Prédiction (POST /ml/predict) ----------

export interface PredictionRequest {
  vulnerabilityName: string;
  shortDescription: string;
}

export interface PredictionResult {
  severity: { probaCritical: number; critical: boolean; threshold: number };
  vector: { vector: 'NETWORK' | 'LOCAL'; probaNetwork: number };
  cweFamily: { family: string; probabilities: Record<string, number> };
}

// ---------- Résultats ML (GET /ml/results) ----------

export type MlTask = 'severity' | 'vector' | 'cweFamily';

// moyenne et écart-type en validation croisée
export interface MetricValue {
  mean: number;
  std: number;
}

// valeur et intervalle de confiance à 95 %
export interface MetricCi {
  value: number;
  low: number;
  high: number;
}

export interface ModelCvResult {
  modelName: string;
  isBaseline: boolean;
  isSelected: boolean;
  metrics: Record<string, MetricValue>;
}

export interface TaskResults {
  task: MlTask;
  title: string;
  mainMetric: string; // métrique de sélection du modèle
  nSamples: number;
  selectedModel: string;
  threshold?: number; // seuil de décision (gravité et vecteur seulement)
  models: ModelCvResult[];
  test: Record<string, MetricCi>; // modèle retenu, jeu de test
  temporal: Record<string, MetricCi>; // modèle retenu, validation temporelle
}
