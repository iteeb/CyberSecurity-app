export interface SegmentPoint {
  x: number;
  y: number;
  cveId: string;
}

export interface Segment {
  id: number;
  name: string;
  description: string;
  color: string;
  size: number;
  avgCvss: number;
  avgAgeYears: number; // ancienneté moyenne de la CVE à son ajout au catalogue KEV
  pctNetwork: number; // 0..1
  pctLocal: number;
  pctHighComplexity: number;
  pctEndOfLife: number;
  pctCritical: number;
  dominantVendor: string;
  dominantCwe: string | null;
  keyTerms: string[];
  points: SegmentPoint[]; // projection en 2D (une CVE par point)
}

export interface EvaluationRow {
  representation: string;
  algorithm: string;
  k: number;
  silhouette: number;
  daviesBouldin: number;
}

export interface SegmentationResult {
  algorithm: string;
  k: number;
  nCves: number;
  nTotal: number;
  silhouette: number;
  daviesBouldin: number;
  ward: { silhouette: number; daviesBouldin: number };
  ariKmeansWard: number;
  ariSeeds: number;
  evaluation: EvaluationRow[];
  segments: Segment[];
}
