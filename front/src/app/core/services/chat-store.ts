import { Service, effect, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ChatSource } from '../models/chat.model';
import { AuthService } from './auth.service';
import { ThreatService } from './threat';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'error';
  text: string;
  sources?: ChatSource[];
}

const MAX_MESSAGES = 50;
const ROLES = ['user', 'assistant', 'error'];

@Service()
export class ChatStore {
  private threatService = inject(ThreatService);
  private auth = inject(AuthService);

  readonly messages = signal<ChatMessage[]>([]);
  readonly loading = signal(false);
  readonly open = signal(false);

  // utilisateur dont on affiche la conversation (null = personne de connecté)
  private ownerId: string | null = null;

  constructor() {
    // la conversation suit l'utilisateur connecté : chargée à la connexion, effacée à la déconnexion
    effect(() => {
      const user = this.auth.currentUser();
      const id = user ? String(user.id) : null;
      if (id === this.ownerId) return;

      if (this.ownerId !== null) this.remove(this.ownerId);
      this.ownerId = id;
      this.loading.set(false);
      this.open.set(false);
      this.messages.set(id ? this.read(id) : []);
    });
  }

  ask(text: string) {
    const q = text.trim();
    const owner = this.ownerId;
    if (q.length < 2 || this.loading() || owner === null) return;

    this.add({ role: 'user', text: q });
    this.loading.set(true);

    this.threatService.askChat(q).subscribe({
      next: (r) => {
        if (this.ownerId !== owner) return; // déconnexion pendant l'attente
        this.add({ role: 'assistant', text: r.answer, sources: r.sources });
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        if (this.ownerId !== owner) return;
        this.add({ role: 'error', text: this.messageFor(err) });
        this.loading.set(false);
      },
    });
  }

  clear() {
    this.messages.set([]);
    this.save();
  }

  private add(m: ChatMessage) {
    this.messages.update((list) => [...list, m].slice(-MAX_MESSAGES));
    this.save();
  }

  private messageFor(err: HttpErrorResponse): string {
    if (err.status === 429) return 'Trop de questions. Réessayez dans une minute.';
    if (err.status === 400) return 'Question invalide (2 à 500 caractères).';
    if (err.status === 502 || err.status === 503) {
      return "L'assistant est indisponible. Réessayez plus tard.";
    }
    return 'La réponse a échoué. Réessayez dans un instant.';
  }

  // ---------- sessionStorage : une conversation par utilisateur ----------
  private key(id: string) {
    return `cybersec_chat_${id}`;
  }

  private save() {
    if (this.ownerId === null || typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(this.key(this.ownerId), JSON.stringify(this.messages()));
    } catch {
      // stockage plein ou refusé : la conversation reste en mémoire
    }
  }

  private read(id: string): ChatMessage[] {
    if (typeof sessionStorage === 'undefined') return [];
    try {
      const data: unknown = JSON.parse(sessionStorage.getItem(this.key(id)) ?? '[]');
      if (!Array.isArray(data)) return [];
      return data
        .filter(
          (m): m is ChatMessage => !!m && ROLES.includes(m.role) && typeof m.text === 'string',
        )
        .slice(-MAX_MESSAGES);
    } catch {
      return [];
    }
  }

  private remove(id: string) {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(this.key(id));
  }
}
