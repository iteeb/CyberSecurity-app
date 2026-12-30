# Plateforme d'analyse, de segmentation et de prédiction des vulnérabilités

Plateforme web sécurisée construite sur le catalogue **CISA KEV** (774 CVE, enrichi par le NVD). Elle permet de :

- **analyser** les vulnérabilités (catalogue, tableau de bord avec filtres, recommandations de correction) ;
- les **segmenter** (K-Means, confirmé par la classification hiérarchique de Ward) ;
- **prédire** la gravité (critique ou non), le vecteur d'attaque et la famille de faiblesse (CWE) à partir du texte ;
- consulter les **résultats des modèles** et leur **surveillance** (performance du service, dérive des données) ;
- poser des questions à un **assistant** (RAG) qui répond à partir des documents du projet.

## 1. Architecture

```
Navigateur (Angular, :4200)
      │  HTTP + jeton JWT
      ▼
API Nest (:3001) ──► PostgreSQL (utilisateurs, journal d'accès, notifications)
      │  ├─► lit data/ : cisa_kev_clean.csv, ml-results.json, segmentation.json, figures
      │  ├─► ml-service (FastAPI, :8001) : prédiction (3 modèles .joblib) + surveillance, jeton interne
      │  ├─► assistant  (FastAPI, :8002) : RAG (Ollama + ChromaDB)
      │  └─► serveur SMTP (Brevo) : emails de création et d'activation de compte
```

Le navigateur ne contacte jamais les services Python : seul Nest les appelle.

| Composant | Port | Technologie |
|---|---|---|
| Front-end | 4200 | Angular |
| API | 3001 | Nest (TypeScript), routes sans préfixe (`/auth/login`, `/users`...) |
| Service de prédiction | 8001 | FastAPI, scikit-learn |
| Assistant | 8002 | FastAPI, LangChain, ChromaDB, Ollama (`llama3.2:3b`, `bge-m3`) |
| Base de données | 5432 | PostgreSQL (service Windows) |
| Ollama | 11434 | modèles de langage locaux |

## 2. Organisation des dossiers

| Dossier | Contenu |
|---|---|
| `front/` | Front Angular |
| `backend/` | API Nest : authentification, rôles, utilisateurs, catalogue, dashboard, recommandations, segmentation, ML, figures, assistant, notifications, journal d'accès |
| `ml-service/` | Service de prédiction et assistant (voir ci-dessous) |
| `data/` | Données et résultats du travail ML |

```
ml-service/
  main.py                    API de prédiction et de surveillance (:8001)
  triage_api.py              chargement des 3 modèles (fourni par l'équipe ML)
  models/                    gravite.joblib, vecteur.joblib, familles.joblib
  monitoring/                performance.py (journal des prédictions), reports/ (drift_alerts.json)
  chatbot/                   assistant RAG (api.py, generation.py, recherche.py, indexation.py...)
  fiches_modeles/            fiches des modèles (lues par l'assistant)
  cisa_kev_clean.csv         copie du jeu de données (lue par l'assistant)
  tools/build_segmentation.py  produit segmentation.json
  requirements.txt, requirements_ml.txt

data/
  cisa_kev_clean.csv         jeu de données nettoyé (774 CVE)
  ml-results.json            résultats d'évaluation des modèles
  segmentation.json          résultat de la segmentation
  figures_ml/                figures des notebooks ML
  figures_segmentation/      figures du notebook de data mining
```

## 3. Prérequis

- Node.js, npm et Angular CLI
- Python 3.11 ou plus
- PostgreSQL (service Windows) avec une base et un utilisateur dédiés
- Ollama (application ouverte) avec les modèles `bge-m3` et `llama3.2:3b`
- Facultatif : un compte Brevo (SMTP) pour les emails

## 4. Installation (une seule fois)

```bash
# 1. PostgreSQL : créer l'utilisateur et la base (mêmes valeurs que les variables DB_* de backend/.env)
#    CREATE USER <utilisateur> WITH PASSWORD '<mot de passe>';
#    CREATE DATABASE <base> OWNER <utilisateur>;
#    Les tables sont créées automatiquement au démarrage (DB_SYNC=true, pour le développement).

# 2. Back-end
cd backend
npm install
# créer backend/.env (voir section 5)

# 3. Front-end
cd ../front
npm install
# vérifier src/environments/environment.ts : apiUrl = http://localhost:3001

# 4. Service de prédiction
cd ../ml-service
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt -r requirements_ml.txt python-dotenv
# créer ml-service/.env (voir section 5)

# 5. Assistant (environnement séparé : il a besoin des dépendances ML et RAG)
python -m venv .venv-chat
.venv-chat/Scripts/python.exe -m pip install -r requirements_ml.txt -r chatbot/requirements.txt
ollama pull bge-m3
ollama pull llama3.2:3b
.venv-chat/Scripts/python.exe chatbot/indexation.py
```

Les versions des bibliothèques ML sont fixées dans `requirements_ml.txt` (scikit-learn 1.8.0) : les modèles `.joblib` ne se chargent pas correctement avec une autre version.

## 5. Configuration

Les fichiers `.env` ne sont **jamais versionnés** (ils sont dans `.gitignore`). Aucune valeur secrète ne doit figurer dans le dépôt, ni dans un message.

Générer une valeur aléatoire (une valeur différente pour chaque secret) :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`backend/.env` (noms des variables) :

| Variable | Rôle |
|---|---|
| `PORT` | Port de l'API (3001) |
| `DATA_DIR` | Dossier des données (`../data`) |
| `JWT_SECRET` | Secret de signature des jetons (32 caractères minimum) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Compte administrateur créé au premier démarrage (mot de passe de 12 caractères minimum) |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SYNC` | Connexion à PostgreSQL (`DB_SYNC=true` : développement seulement) |
| `ML_SERVICE_URL`, `ML_SERVICE_TOKEN` | Adresse et jeton interne du service de prédiction |
| `CHAT_SERVICE_URL`, `CHAT_SERVICE_TOKEN` | Adresse (et jeton éventuel) de l'assistant |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_REQUIRE_TLS`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `APP_URL` | Envoi des emails.

`ml-service/.env` : `ML_SERVICE_TOKEN=` (même valeur que dans `backend/.env`).

## 6. Lancer la démonstration

Cinq éléments doivent tourner en même temps (un terminal chacun), dans cet ordre :

| # | Dossier | Commande |
|---|---|---|
| 1 | — | Vérifier que le service Windows **PostgreSQL** et l'application **Ollama** sont démarrés |
| 2 | `ml-service` | `.venv/Scripts/python.exe -m uvicorn main:app --env-file .env --host 127.0.0.1 --port 8001` |
| 3 | `ml-service` | `.venv-chat/Scripts/python.exe -m uvicorn api:app --app-dir chatbot --host 127.0.0.1 --port 8002` (attendre « Application startup complete » : l'assistant se prépare) |
| 4 | `backend` | `npm run start:dev` (attendre « Found 0 errors ») |
| 5 | `cyberPlatform` | `ng serve` |

Le front est disponible sur `http://localhost:4200`. Au premier démarrage, le compte administrateur est créé à partir de `ADMIN_EMAIL` et `ADMIN_PASSWORD` (seulement si la base ne contient aucun utilisateur).

Vérifications rapides :

```bash
curl -s http://127.0.0.1:8001/health        # {"status":"ok","models":["familles","gravite","vecteur"]}
```

## 7. Rôles

| Rôle | Accès |
|---|---|
| **Administrateur** | Toutes les pages, gestion des utilisateurs, journal d'accès, surveillance des modèles |
| **Responsable sécurité** | Dashboard, catalogue, recommandations, segmentation, prédiction, résultats ML, assistant |

Une inscription crée un compte **inactif** : un administrateur doit l'activer. Un compte créé par un administrateur est actif tout de suite, avec un mot de passe provisoire (12 caractères minimum) communiqué séparément : **il n'est jamais envoyé par email**.

## 8. Fonctionnalités

- **Authentification** : jeton JWT (1 heure), mots de passe hachés (bcrypt), limitation des tentatives (5 connexions par minute et par adresse IP, 3 inscriptions par heure), session conservée dans l'onglet.
- **Dashboard** : indicateurs, graphiques, liste des vulnérabilités prioritaires, filtres (gravité, éditeur, période).
- **Catalogue** : recherche, filtres et pagination sur les 774 CVE.
- **Recommandations** : priorisation des correctifs, export du rapport en CSV.
- **Segmentation** : segments de CVE, profil de chaque segment, nuage de points, qualité (silhouette, Davies-Bouldin), figures du notebook.
- **Prédiction** : gravité, vecteur d'attaque et famille de CWE à partir du nom et de la description.
- **Résultats ML** : comparaison des modèles (validation croisée, jeu de test avec intervalle de confiance, validation temporelle) et figures (matrices de confusion, ROC, mots influents).
- **Assistant** : bulle flottante, conversation conservée pendant la session, réponses fondées sur les documents du projet, sans contenu d'exploitation.
- **Notifications** : cloche dans la barre de navigation (inscriptions en attente, connexions suspectes, changements de compte), messages de confirmation et d'erreur.
- **Emails** : message à l'utilisateur lorsque son compte est créé (actif) ou activé.
- **Journal d'accès** (administrateur) : connexions, échecs, création, modification et suppression de comptes.
- **Surveillance** (administrateur) : modèles en service, performance du service de prédiction, dérive des données.

## 9. Sécurité

- Toutes les routes exigent un jeton, sauf la connexion et l'inscription ; le rôle est relu dans la base à chaque requête.
- Entrées validées côté serveur (types, longueurs) ; les champs non prévus sont rejetés.
- Messages d'erreur de connexion identiques quel que soit l'échec (pas de révélation des emails existants).
- Les services Python ne sont joignables que depuis la machine locale ; le service de prédiction exige un jeton interne.
- Les images (figures) ne sont servies que depuis une liste de noms autorisés.
- L'assistant refuse les demandes d'exploitation avant d'interroger le modèle de langage, et ses consignes lui interdisent de fournir du code d'exploitation.
- Le texte saisi pour une prédiction n'est jamais enregistré : le journal de surveillance ne garde que sa longueur.

## 10. Surveillance des modèles (MLOps)

- **Suivi des expériences** : `models/log_models.py` (dépôt MLOps) enregistre dans MLflow une exécution par modèle (paramètres, métriques de validation croisée, de test et temporelle, fichiers).
- **Performance du service** : chaque prédiction est journalisée (`ml-service/monitoring/predictions_log.csv` : date, durée, statut, longueur du texte). La page Surveillance affiche le résumé.
- **Dérive des données** : `monitoring/drift.py` (Evidently) compare les 70 % de CVE ajoutées en premier (référence) aux 30 % les plus récentes (courant). Le résultat `drift_alerts.json` est à placer dans `ml-service/monitoring/reports/`.
- **Intégration continue** : GitHub Actions lance les tests de l'API à chaque `push`.

Générer l'analyse de dérive (depuis le dépôt MLOps, environnement avec `evidently`) :

```bash
python monitoring/drift.py
```

## 11. Données et sources

- CISA, *Known Exploited Vulnerabilities Catalog* (KEV) ; NVD, *National Vulnerability Database* (NIST).
- Jeu de données Kaggle « Exploring cybersecurity risk via 2022 CISA vulnerabilities » (version du 8 juin 2022).
- Licences : à vérifier et à citer d'après les pages officielles de chaque source.

Le détail des colonnes se trouve dans `dictionnaire_des_donnees.md`.

## 12. Limites connues

- Jeu de données petit (774 CVE) : les intervalles de confiance des modèles sont larges.
- Toutes les CVE du catalogue sont déjà exploitées : les modèles ne prédisent pas l'exploitation (pas d'EPSS dans ce jeu).
- 165 CVE n'ont pas de score CVSS v3 : elles sont exclues de l'apprentissage et de la segmentation.
- La surveillance de la dérive compare deux périodes du même catalogue, sur les variables tabulaires ; elle ne surveille pas le texte, et la qualité réelle des prédictions ne peut pas être mesurée sans étiquettes sur de nouvelles données.
- Le filtre de l'assistant repose sur des mots-clés et des consignes au modèle : il reste contournable. L'assistant tourne en local sur processeur : une réponse prend de quelques secondes à plus de dix secondes.
- Non réalisés : réentraînement automatique, déploiement continu, HTTPS, conteneurisation complète de la plateforme.

## 13. Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| Prédiction : « service indisponible » | Le service de prédiction (8001) n'est pas démarré | Lancer l'étape 2 |
| Journal Nest : `a répondu 401 : Non autorisé` | `ML_SERVICE_TOKEN` différent dans les deux `.env` | Mettre la même valeur et redémarrer les deux |
| uvicorn : `[Errno 10048]` | Le port est déjà utilisé par un ancien processus | `netstat -ano \| grep ":8001"` puis `taskkill //PID <PID> //F` |
| Assistant : « indisponible » ou très lent | Ollama non démarré, ou modèle pas encore chargé | Ouvrir Ollama, attendre « Application startup complete » |
| `ModuleNotFoundError` au lancement | Mauvais environnement virtuel | `.venv` pour la prédiction, `.venv-chat` pour l'assistant |
| Retour à la page de connexion | Jeton expiré (1 heure) | Se reconnecter |
| Aucun email reçu | SMTP mal configuré, ou expéditeur non validé | Lire le journal Nest (`Email non envoyé ...`) ; vérifier le dossier Spam |
| Une modification du `.env` n'a aucun effet | Le `.env` est lu au démarrage seulement | Redémarrer le service concerné |
