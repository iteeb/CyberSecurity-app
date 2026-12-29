"""
main.py : service d'inférence ML (FastAPI).

Expose triage_api.predire() en HTTP pour le back-end (Nest), et les informations de surveillance
(modèles déployés, performance du service, dérive des données).
Ce service n'est PAS fait pour être appelé par le navigateur : le back-end est le seul client.

Lancer (depuis le dossier ml-service, avec models/*.joblib présents) :
    python -m uvicorn main:app --env-file .env --host 127.0.0.1 --port 8001
"""
import hmac
import json
import os
import time
from pathlib import Path

import pandas as pd
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

import triage_api
from monitoring.performance import LOG_FILE, log_prediction

INTERNAL_TOKEN = os.environ.get('ML_SERVICE_TOKEN', '')
DRIFT_FILE = Path(__file__).resolve().parent / 'monitoring' / 'reports' / 'drift_alerts.json'

# Pas de documentation interactive exposée : le service est interne.
app = FastAPI(title='KEV-Triage ML service', docs_url=None, redoc_url=None)


def check_token(x_internal_token: str = Header(default='')):
    """Jeton partagé avec le back-end. Sans ML_SERVICE_TOKEN défini, tout est refusé (échec fermé)."""
    if not INTERNAL_TOKEN or not hmac.compare_digest(
        x_internal_token.encode(), INTERNAL_TOKEN.encode()
    ):
        raise HTTPException(status_code=401, detail='Non autorisé')


def _plain(value):
    """Valeur simple pour le JSON : les types numpy deviennent des nombres Python."""
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if hasattr(value, 'item'):
        return value.item()
    return str(value)


class PredictRequest(BaseModel):
    vulnerabilityName: str = Field(min_length=1, max_length=200)
    shortDescription: str = Field(min_length=20, max_length=2000)


@app.get('/health')
def health():
    return {'status': 'ok', 'models': triage_api.modeles_disponibles()}


@app.post('/predict', dependencies=[Depends(check_token)])
def predict(req: PredictRequest):
    models = triage_api.modeles_disponibles()
    if len(models) < 3:
        raise HTTPException(status_code=503, detail='Modèles non chargés')

    # Même format de texte qu'à l'entraînement : « nom. description »
    text = f'{req.vulnerabilityName.strip()}. {req.shortDescription.strip()}'

    start = time.perf_counter()
    try:
        r = triage_api.predire(text)
    except Exception:
        # on journalise l'échec (jamais le texte saisi : seulement sa longueur)
        log_prediction('error', time.perf_counter() - start, len(text), models)
        raise HTTPException(status_code=500, detail='Erreur de prédiction')
    log_prediction('success', time.perf_counter() - start, len(text), models)

    g, v, f = r['gravite'], r['vecteur'], r['famille_cwe']

    # Mapping vers le contrat du front (camelCase, types Python natifs pour la sérialisation JSON)
    return {
        'severity': {
            'probaCritical': float(g['proba_critical']),
            'critical': bool(g['critical']),
            'threshold': float(g['seuil']),
        },
        'vector': {
            'vector': str(v['vecteur']),
            'probaNetwork': float(v['proba_network']),
        },
        'cweFamily': {
            'family': str(f['famille']),
            'probabilities': {str(k): float(p) for k, p in f['probabilites'].items()},
        },
    }


# ---------------------------------------------------------------------------
# Surveillance (lue par le back-end, réservée aux administrateurs côté Nest)
# ---------------------------------------------------------------------------
@app.get('/models', dependencies=[Depends(check_token)])
def deployed_models():
    """Modèles réellement chargés par le service (informations enregistrées dans chaque fichier .joblib)."""
    bundles = getattr(triage_api, '_BUNDLES', {})
    result = []
    for task in ('gravite', 'vecteur', 'familles'):
        b = bundles.get(task)
        if not isinstance(b, dict):
            result.append({'task': task, 'loaded': False})
            continue
        result.append({
            'task': task,
            'loaded': True,
            'modelName': _plain(b.get('model_name')),
            'trainedAt': _plain(b.get('date')),
            'trainSize': _plain(b.get('n_train')),
            'threshold': _plain(b.get('threshold')),
            'sklearnVersion': _plain(b.get('sklearn_version')),
        })
    return result


@app.get('/monitoring/performance', dependencies=[Depends(check_token)])
def performance():
    """Résumé du journal des prédictions (predictions_log.csv)."""
    empty = {
        'total': 0, 'success': 0, 'errors': 0, 'successRate': None,
        'avgSeconds': None, 'p95Seconds': None, 'lastAt': None, 'recent': [],
    }
    if not LOG_FILE.exists():
        return empty
    try:
        df = pd.read_csv(LOG_FILE)
        df['duration_seconds'] = pd.to_numeric(df['duration_seconds'], errors='coerce')
        df = df.dropna(subset=['duration_seconds'])
    except Exception:
        return empty
    if df.empty:
        return empty

    total = len(df)
    success = int((df['status'] == 'success').sum())
    return {
        'total': total,
        'success': success,
        'errors': int((df['status'] == 'error').sum()),
        'successRate': round(success / total, 4),
        'avgSeconds': round(float(df['duration_seconds'].mean()), 4),
        'p95Seconds': round(float(df['duration_seconds'].quantile(0.95)), 4),
        'lastAt': str(df['timestamp'].iloc[-1]),
        'recent': [round(float(x), 4) for x in df['duration_seconds'].tail(20)],
    }


@app.get('/monitoring/drift', dependencies=[Depends(check_token)])
def drift():
    """Dernier résultat de l'analyse de dérive (drift_alerts.json, produit par monitoring/drift.py)."""
    if not DRIFT_FILE.exists():
        return {'available': False}
    try:
        data = json.loads(DRIFT_FILE.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return {'available': False}
    if not isinstance(data, dict):
        return {'available': False}

    features = data.get('drifted_features')
    if not isinstance(features, list):
        features = []
    return {
        'available': True,
        'datasetDrift': bool(data.get('dataset_drift', False)),
        'driftShare': _plain(data.get('drift_share')),
        'driftThreshold': _plain(data.get('drift_threshold')),
        'driftedCount': _plain(data.get('drifted_features_count')),
        'totalFeatures': _plain(data.get('total_features')),
        'timestamp': _plain(data.get('timestamp')),
                # seulement les champs utiles, 50 lignes au maximum
        'driftedFeatures': [
            {
                'feature': str(item.get('feature', '')),
                'pValue': _plain(item.get('p_value')),
                'threshold': _plain(item.get('threshold')),
            }
            for item in features[:50]
            if isinstance(item, dict)
        ],
    }