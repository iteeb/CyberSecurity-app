import {
  BadGatewayException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

export interface ChatSource {
  title: string;
  excerpt?: string;
}

export interface ChatAnswer {
  answer: string;
  sources: ChatSource[];
}

const cut = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly url =
    process.env.CHAT_SERVICE_URL ?? 'http://127.0.0.1:8002';
  private readonly token = process.env.CHAT_SERVICE_TOKEN ?? '';

  async ask(question: string): Promise<ChatAnswer> {
    try {
      const res = await fetch(`${this.url}/chat`, {
        // ← à adapter à api.py
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.token ? { 'X-Internal-Token': this.token } : {}),
        },
        body: JSON.stringify({ question }), // ← à adapter à api.py
        signal: AbortSignal.timeout(180_000), // un modèle de langage local peut être lent
      });

      // le détail va dans les logs du serveur, jamais vers le client
      if (!res.ok) {
        const detail = (await res.text()).slice(0, 300);
        this.logger.error(
          `Le service de chat a répondu ${res.status} : ${detail}`,
        );
        throw new BadGatewayException("Erreur de l'assistant");
      }
      return this.normalize(await res.json());
    } catch (e) {
      if (e instanceof HttpException) throw e;
      const cause =
        e instanceof Error && e.cause instanceof Error
          ? ` (${e.cause.message})`
          : '';
      this.logger.error(
        `Service de chat injoignable (${this.url}) : ${String(e)}${cause}`,
      );
      throw new ServiceUnavailableException('Assistant indisponible');
    }
  }

  // met la réponse de api.py au format attendu par le front : { answer, sources[] }
  // → adapter ici si api.py utilise d'autres noms de champs
  private normalize(data: unknown): ChatAnswer {
    const d = (data ?? {}) as Record<string, unknown>;
    const answer =
      typeof d.answer === 'string'
        ? d.answer
        : typeof d.reponse === 'string'
          ? d.reponse
          : '';
    if (!answer) {
      this.logger.error(
        `Réponse inattendue du service de chat : ${JSON.stringify(data).slice(0, 300)}`,
      );
      throw new BadGatewayException("Réponse inattendue de l'assistant");
    }

    const raw = Array.isArray(d.sources) ? d.sources.slice(0, 10) : [];
    const sources = raw.map((s): ChatSource => {
      if (typeof s === 'string') return { title: cut(s, 200) };
      const o = (s ?? {}) as Record<string, unknown>;
      // premier champ texte trouvé parmi les noms les plus probables
      const pick = (...keys: string[]) => {
        for (const k of keys) {
          if (typeof o[k] === 'string' && o[k]) return o[k];
        }
        return undefined;
      };
      const title =
        pick(
          'title',
          'titre',
          'source',
          'document',
          'cve_id',
          'cve',
          'id',
          'nom',
        ) ?? JSON.stringify(o);
      const excerpt = pick('excerpt', 'extrait', 'text', 'texte', 'contenu');
      return {
        title: cut(title, 200),
        excerpt: excerpt ? cut(excerpt, 300) : undefined,
      };
    });
    const unique = sources.filter(
      (s, i) => sources.findIndex((x) => x.title === s.title) === i,
    );
    return { answer: cut(answer, 4000), sources: unique };
  }
}
