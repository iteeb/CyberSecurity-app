import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  StreamableFile,
} from '@nestjs/common';
import { createReadStream, existsSync } from 'fs';
import { join } from 'path';

// Figures des notebooks. Deux dossiers dans data/ :
//   figures_ml/            : produites par les notebooks ML (noms « {tâche}_{numéro}_{nom}.png »)
//   figures_segmentation/  : extraites du notebook de data mining
// Seuls les noms de cette liste sont servis : le nom reçu dans l'URL doit être une clé de la liste,
// donc aucun chemin de fichier ne peut être injecté.
type Figure = { title: string; folder: 'figures_ml' | 'figures_segmentation' };

export const FIGURES: Record<string, Figure> = {
  gravite_01_donnees: {
    folder: 'figures_ml',
    title:
      'Gravité : distribution de la cible et années de publication des CVE utilisées',
  },
  gravite_02_comparaison: {
    folder: 'figures_ml',
    title:
      'Gravité : PR-AUC de chaque modèle en validation croisée (barres = écart-type)',
  },
  gravite_03_seuil: {
    folder: 'figures_ml',
    title:
      'Gravité : compromis précision / rappel selon le seuil (seuil retenu : 0,36)',
  },
  gravite_04_test: {
    folder: 'figures_ml',
    title:
      'Gravité : matrice de confusion, courbes ROC et précision-rappel (jeu de test)',
  },
  gravite_05_mots: {
    folder: 'figures_ml',
    title: 'Gravité : mots qui poussent vers CRITICAL ou vers non critique',
  },
  gravite_07_illustration: {
    folder: 'figures_ml',
    title:
      'Gravité, illustration (pas une évaluation) : les 165 CVE sans score CVSS, surtout publiées entre 2002 et 2015, sont une extrapolation du modèle',
  },
  vecteur_01_donnees: {
    folder: 'figures_ml',
    title:
      "Vecteur d'attaque : distribution de la cible et années de publication des CVE utilisées",
  },
  vecteur_02_comparaison: {
    folder: 'figures_ml',
    title:
      "Vecteur d'attaque : exactitude équilibrée de chaque modèle en validation croisée (barres = écart-type)",
  },
  vecteur_04_test: {
    folder: 'figures_ml',
    title:
      "Vecteur d'attaque : matrice de confusion, courbes ROC et précision-rappel (jeu de test)",
  },
  vecteur_05_mots: {
    folder: 'figures_ml',
    title: "Vecteur d'attaque : mots qui poussent vers NETWORK ou vers LOCAL",
  },
  familles_01_familles: {
    folder: 'figures_ml',
    title: 'Familles de CWE : nombre de CVE par famille (cible déséquilibrée)',
  },
  familles_02_comparaison: {
    folder: 'figures_ml',
    title:
      'Familles de CWE : F1 macro de chaque modèle en validation croisée (barres = écart-type)',
  },
  familles_03_confusion: {
    folder: 'figures_ml',
    title:
      'Familles de CWE : matrice de confusion (effectifs) et rappel par famille',
  },
  synthese_comparatif: {
    folder: 'figures_ml',
    title:
      'Synthèse : métrique principale de chaque modèle, pour les trois tâches',
  },
  segmentation_choix_k: {
    folder: 'figures_segmentation',
    title:
      "Choix du nombre de segments : silhouette (plus haut = mieux) et Davies-Bouldin (plus bas = mieux), selon la représentation et l'algorithme",
  },
  segmentation_projection: {
    folder: 'figures_segmentation',
    title:
      'Projection en 2D des segments (K-Means et Ward, k = 4) et dendrogramme (Ward)',
  },
  segmentation_profil: {
    folder: 'figures_segmentation',
    title:
      'Profil des segments : écart à la moyenne, en écarts-types, pour chaque variable',
  },
};

const fileOf = (name: string) =>
  join(
    process.cwd(),
    process.env.DATA_DIR ?? '../data',
    FIGURES[name]!.folder,
    `${name}.png`,
  );

// accessible à tout utilisateur connecté (le garde global exige un token)
@Controller('figures')
export class FiguresController {
  // seulement les figures déclarées ET présentes dans leur dossier
  @Get()
  list() {
    return Object.entries(FIGURES)
      .filter(([name]) => existsSync(fileOf(name)))
      .map(([name, f]) => ({ name, title: f.title }));
  }

  @Header('Cache-Control', 'private, max-age=3600')
  @Header('X-Content-Type-Options', 'nosniff')
  @Get(':name')
  get(@Param('name') name: string) {
    if (!Object.hasOwn(FIGURES, name)) throw new NotFoundException();
    const file = fileOf(name);
    if (!existsSync(file)) throw new NotFoundException();
    return new StreamableFile(createReadStream(file), { type: 'image/png' });
  }
}
