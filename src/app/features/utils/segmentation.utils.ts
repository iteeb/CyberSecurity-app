import { EvaluationRow } from '../../core/models/segmentation.model';

export interface EvalLine {
  representation: string;
  algorithm: string;
  values: (number | null)[]; // silhouette pour chaque k, dans l'ordre de `ks`
}

// tableau « silhouette selon k » : une ligne par (représentation, algorithme), une colonne par k
export function buildEvalTable(rows: EvaluationRow[]): { ks: number[]; lines: EvalLine[] } {
  const ks = [...new Set(rows.map((r) => r.k))].sort((a, b) => a - b);
  const keys = [...new Set(rows.map((r) => `${r.representation}|${r.algorithm}`))];
  const lines = keys.map((key) => {
    const [representation, algorithm] = key.split('|') as [string, string];
    return {
      representation,
      algorithm,
      values: ks.map(
        (k) =>
          rows.find(
            (r) => r.representation === representation && r.algorithm === algorithm && r.k === k,
          )?.silhouette ?? null,
      ),
    };
  });
  return { ks, lines };
}

// lecture simple de la silhouette (seuils usuels)
export function quality(silhouette: number): string {
  if (silhouette >= 0.5) return 'Segments bien séparés.';
  if (silhouette >= 0.25) {
    return 'Séparation modérée : les segments se chevauchent en partie, à interpréter avec prudence.';
  }
  return 'Séparation faible : les segments se chevauchent beaucoup.';
}
