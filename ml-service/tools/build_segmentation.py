"""
build_segmentation.py : exporte la segmentation du notebook CISA_Vulnerability_DataMining1 en segmentation.json.

Même pipeline que le notebook (section 1) : nom + description -> TF-IDF -> LSA (30 dimensions), caractéristiques
standardisées, les deux blocs ramenés à la même énergie, K-Means (k retenu par la silhouette moyenne, k entre 3 et 8),
projection PCA en 2D pour le nuage de points.

Usage :
    python build_segmentation.py <cisa_kev_clean.csv> <segmentation.json>
    ex. : python build_segmentation.py ../../data/cisa_kev_clean.csv ../../data/segmentation.json

À relancer si le dataset ou le notebook changent. Utiliser les mêmes versions que l'entraînement (requirements_ml.txt).
"""
import json
import sys

import numpy as np
import pandas as pd
from sklearn.cluster import AgglomerativeClustering, KMeans
from sklearn.decomposition import PCA, TruncatedSVD
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from sklearn.metrics import adjusted_rand_score, davies_bouldin_score, silhouette_score
from sklearn.preprocessing import Normalizer, StandardScaler

RS = 42
SRC = sys.argv[1] if len(sys.argv) > 1 else 'cisa_kev_clean.csv'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'segmentation.json'

df = pd.read_csv(SRC, parse_dates=['date_added', 'due_date', 'pub_date'])

# CVE avec CVSS (les 165 autres sont exclues : valeurs manquantes structurelles)
cl = df[df['has_cvss'] & df['kev_lag_days'].notna()].copy().reset_index(drop=True)

# --- Bloc TEXTE : nom + description -> TF-IDF -> LSA (30 dimensions) ---
extra_stop = {'vulnerability', 'vulnerabilities', 'allows', 'allow', 'attacker', 'attackers', 'remote', 'could',
              'via', 'versions', 'version', 'before', 'earlier', 'prior', 'affected', 'used', 'use', 'using',
              'certain', 'cve', 'product', 'products', 'microsoft', 'windows', 'adobe', 'cisco', 'apple', 'google',
              'oracle', 'apache', 'may', 'also', 'related', 'specially', 'crafted', 'unspecified', 'vectors',
              'different'}
stop = list(ENGLISH_STOP_WORDS | extra_stop)
cl['text'] = (cl['vulnerability_name'].fillna('') + '. ' + cl['short_description'].fillna('')).str.lower()
tfidf_c = TfidfVectorizer(stop_words=stop, ngram_range=(1, 2), min_df=3, max_df=0.5, sublinear_tf=True,
                          token_pattern=r'(?u)\b[a-zA-Z][a-zA-Z\-]{2,}\b')
T_c = tfidf_c.fit_transform(cl['text'])
terms_c = np.array(tfidf_c.get_feature_names_out())
Z_txt = Normalizer().fit_transform(TruncatedSVD(30, random_state=RS).fit_transform(T_c))

# --- Bloc CARACTÉRISTIQUES ---
X_car = pd.DataFrame({
    'cvss': cl['cvss'],
    'age_au_kev_ans': cl['kev_lag_days'] / 365,
    'vecteur_reseau': (cl['vector'] == 'NETWORK').astype(int),
    'vecteur_local': (cl['vector'] == 'LOCAL').astype(int),
    'complexite_haute': (cl['complexity'] == 'HIGH').astype(int),
    'fin_de_vie': (cl['action_type'] == 'End-of-life').astype(int),
})
Xs_car = StandardScaler().fit_transform(X_car)

# chaque bloc est ramené à la même « énergie » pour que ni le texte ni les caractéristiques ne dominent
unit = lambda M: np.asarray(M) / np.sqrt((np.asarray(M) ** 2).sum(axis=1).mean())
REPS = {'Texte (LSA)': unit(Z_txt), 'Caractéristiques': unit(Xs_car),
        'Texte + caractéristiques': np.hstack([unit(Z_txt), unit(Xs_car)])}

# --- Évaluation : 3 représentations x 2 algorithmes x k = 2..10 ---
rows = []
for rep, M in REPS.items():
    for k in range(2, 11):
        for algo, lab in [('K-Means', KMeans(n_clusters=k, n_init=10, random_state=RS).fit_predict(M)),
                          ('Ward', AgglomerativeClustering(n_clusters=k, linkage='ward').fit_predict(M))]:
            rows.append({'representation': rep, 'algorithm': algo, 'k': k,
                         'silhouette': round(float(silhouette_score(M, lab)), 4),
                         'daviesBouldin': round(float(davies_bouldin_score(M, lab)), 4)})
ev = pd.DataFrame(rows)

# k retenu : meilleure silhouette moyenne (K-Means, Ward) avec k entre 3 et 8, sur « texte + caractéristiques »
combined = ev[(ev['representation'] == 'Texte + caractéristiques') & ev['k'].between(3, 8)]
best_k = int(combined.groupby('k')['silhouette'].mean().idxmax())

M = REPS['Texte + caractéristiques']
lab_km = KMeans(n_clusters=best_k, n_init=10, random_state=RS).fit_predict(M)
lab_hc = AgglomerativeClustering(n_clusters=best_k, linkage='ward').fit_predict(M)
seeds = [KMeans(best_k, n_init=10, random_state=s).fit_predict(M) for s in range(10)]
ari_seeds = float(np.mean([adjusted_rand_score(seeds[0], s) for s in seeds[1:]]))
cl['cluster'] = lab_km

# nuage de points : projection PCA en 2D (comme dans le notebook)
P = PCA(2, random_state=RS).fit_transform(M)

# --- Profil de chaque segment ---
def profile(g):
    cen = np.asarray(T_c[(cl['cluster'] == g).values].mean(axis=0)).ravel()
    sub = cl[cl['cluster'] == g]
    informative = sub[sub['cwe_informative']]
    return {
        'size': int(len(sub)),
        'avgCvss': round(float(sub['cvss'].mean()), 2),
        'avgAgeYears': round(float(sub['kev_lag_days'].mean() / 365), 1),
        'pctNetwork': round(float((sub['vector'] == 'NETWORK').mean()), 3),
        'pctLocal': round(float((sub['vector'] == 'LOCAL').mean()), 3),
        'pctHighComplexity': round(float((sub['complexity'] == 'HIGH').mean()), 3),
        'pctEndOfLife': round(float((sub['action_type'] == 'End-of-life').mean()), 3),
        'pctCritical': round(float((sub['severity'] == 'CRITICAL').mean()), 3),
        'dominantVendor': str(sub['vendor_project'].mode()[0]),
        'dominantCwe': str(informative['cwe_main'].mode()[0]) if len(informative) else None,
        'keyTerms': [str(t) for t in terms_c[cen.argsort()[::-1][:6]]],
    }

profiles = {g: profile(g) for g in range(best_k)}

# Nom donné d'après le profil (interprétation de la conclusion du notebook), mais jamais d'après le numéro du segment :
# le numéro peut changer d'une exécution à l'autre.
LABELS = {
    'local': ('Élévations de privilèges locales',
              "Failles locales : l'attaquant doit déjà avoir un accès à la machine. Termes dominants : élévation de privilèges, noyau.",
              '#3b82f6'),
    'rce': ('Exécution de code à distance',
            "Failles réseau permettant d'exécuter du code arbitraire à distance. C'est le groupe le plus important.",
            '#ef4444'),
    'eol': ('Produits en fin de vie',
            "CVE visant des produits qui ne reçoivent plus de correctifs (Flash Player, D-Link...) : il faut remplacer ou retirer le produit.",
            '#8b5cf6'),
    'complex': ('Failles complexes (navigateur / Office)',
                "Attaques de complexité élevée, plus anciennes, surtout sur Internet Explorer et Office, presque jamais critiques.",
                '#f59e0b'),
}

def kind(p):
    if p['pctEndOfLife'] > 0.5: return 'eol'
    if p['pctHighComplexity'] > 0.5: return 'complex'
    if p['pctLocal'] > 0.5: return 'local'
    return 'rce'

kinds = {g: kind(p) for g, p in profiles.items()}
if best_k != 4 or sorted(kinds.values()) != sorted(LABELS):
    raise SystemExit(f"Le profil des segments a changé (k={best_k}, types={sorted(kinds.values())}) : "
                     "revoir les noms dans LABELS avant d'exporter.")

# ordre d'affichage stable : local, rce, eol, complex  (= numérotation du notebook)
order = [g for k in ['local', 'rce', 'eol', 'complex'] for g, v in kinds.items() if v == k]
new_id = {g: i for i, g in enumerate(order)}

segments = []
for g in order:
    name, desc, color = LABELS[kinds[g]]
    members = np.where(cl['cluster'].values == g)[0]
    segments.append({
        'id': new_id[g], 'name': name, 'description': desc, 'color': color, **profiles[g],
        'points': [{'x': round(float(P[i, 0]), 3), 'y': round(float(P[i, 1]), 3), 'cveId': str(cl.loc[i, 'cve_id'])}
                   for i in members],
    })

ev_ward = ev[(ev['representation'] == 'Texte + caractéristiques') & (ev['algorithm'] == 'Ward') & (ev['k'] == best_k)].iloc[0]
ev_km = ev[(ev['representation'] == 'Texte + caractéristiques') & (ev['algorithm'] == 'K-Means') & (ev['k'] == best_k)].iloc[0]

result = {
    'algorithm': 'K-Means', 'k': best_k, 'nCves': int(len(cl)), 'nTotal': int(len(df)),
    'silhouette': float(ev_km['silhouette']), 'daviesBouldin': float(ev_km['daviesBouldin']),
    'ward': {'silhouette': float(ev_ward['silhouette']), 'daviesBouldin': float(ev_ward['daviesBouldin'])},
    'ariKmeansWard': round(float(adjusted_rand_score(lab_km, lab_hc)), 3),
    'ariSeeds': round(ari_seeds, 3),
    'evaluation': ev.to_dict(orient='records'),
    'segments': segments,
}
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(result, f, ensure_ascii=False)

print(f"k = {best_k} | {len(cl)} CVE | silhouette K-Means {result['silhouette']} / DB {result['daviesBouldin']} "
      f"| Ward {result['ward']} | ARI K-Means/Ward {result['ariKmeansWard']} | ARI graines {result['ariSeeds']}")
for c in segments:
    print(f"  [{c['id']}] {c['name']:<42} n={c['size']:<4} cvss={c['avgCvss']}  réseau={c['pctNetwork']}  local={c['pctLocal']}  "
          f"EOL={c['pctEndOfLife']}  critique={c['pctCritical']}  {c['dominantVendor']}  {c['dominantCwe']}  {c['keyTerms'][:3]}")
print('→', OUT)