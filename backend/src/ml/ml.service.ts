import {
  BadGatewayException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

// ce que le front attend (même format que la réponse du service Python)
export interface PredictionResult {
  severity: { probaCritical: number; critical: boolean; threshold: number };
  vector: { vector: string; probaNetwork: number };
  cweFamily: { family: string; probabilities: Record<string, number> };
}

const isPrediction = (x: unknown): x is PredictionResult => {
  const r = x as Partial<PredictionResult> | null;
  return (
    typeof r?.severity?.probaCritical === 'number' &&
    typeof r?.vector?.probaNetwork === 'number' &&
    typeof r?.cweFamily?.family === 'string' &&
    typeof r?.cweFamily?.probabilities === 'object'
  );
};

@Injectable()
export class MlService implements OnModuleInit {
  private readonly logger = new Logger(MlService.name);
  private readonly url = process.env.ML_SERVICE_URL ?? 'http://127.0.0.1:8001';
  private readonly token = process.env.ML_SERVICE_TOKEN ?? '';

  onModuleInit() {
    this.logger.log(`Service ML : ${this.url}`);
    if (!this.token) {
      this.logger.warn(
        'ML_SERVICE_TOKEN est vide : le service ML refusera toutes les prédictions (401).',
      );
    }
  }

  async predict(body: {
    vulnerabilityName: string;
    shortDescription: string;
  }): Promise<PredictionResult> {
    try {
      const res = await fetch(`${this.url}/predict`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Token': this.token,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });

      // le détail va dans les logs du serveur, jamais vers le client
      if (!res.ok) {
        const detail = (await res.text()).slice(0, 300);
        this.logger.error(`Le service ML a répondu ${res.status} : ${detail}`);
        throw new BadGatewayException('Erreur du service de prédiction');
      }

      const data: unknown = await res.json();
      if (!isPrediction(data)) {
        this.logger.error(
          `Réponse inattendue du service ML : ${JSON.stringify(data).slice(0, 300)}`,
        );
        throw new BadGatewayException(
          'Réponse inattendue du service de prédiction',
        );
      }
      return data;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      this.logger.error(
        `Service ML injoignable (${this.url}) : ${this.describe(e)}`,
      );
      throw new ServiceUnavailableException(
        'Service de prédiction indisponible',
      );
    }
  }

  // résultats déjà calculés par l'équipe ML (fichiers JSON dans le dossier data)
  results() {
    return this.readJson('ml-results.json');
  }

  clusters() {
    return this.readJson('clusters.json');
  }

  private readJson(name: string): unknown {
    const file = join(process.cwd(), process.env.DATA_DIR ?? '../data', name);
    if (!existsSync(file)) {
      throw new NotFoundException(`Fichier ${name} introuvable`);
    }
    return JSON.parse(readFileSync(file, 'utf-8')) as unknown;
  }

  // « fetch failed » cache la vraie cause (ECONNREFUSED...) dans error.cause
  private describe(e: unknown): string {
    if (!(e instanceof Error)) return String(e);
    const cause = e.cause instanceof Error ? ` (${e.cause.message})` : '';
    return `${e.name}: ${e.message}${cause}`;
  }

  // surveillance : modèles déployés, performance du service et dérive (réservé aux administrateurs côté contrôleur)
  async monitoring() {
    const [models, performance, drift] = await Promise.all([
      this.internal('/models'),
      this.internal('/monitoring/performance'),
      this.internal('/monitoring/drift'),
    ]);
    return { models, performance, drift };
  }

  private async internal(path: string): Promise<unknown> {
    try {
      const res = await fetch(`${this.url}${path}`, {
        headers: { 'X-Internal-Token': this.token },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        this.logger.error(`Le service ML a répondu ${res.status} pour ${path}`);
        throw new BadGatewayException('Erreur du service de surveillance');
      }
      return (await res.json()) as unknown;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      this.logger.error(
        `Service ML injoignable pour ${path} : ${this.describe(e)}`,
      );
      throw new ServiceUnavailableException(
        'Service de surveillance indisponible',
      );
    }
  }
}
