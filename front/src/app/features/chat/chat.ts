import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ThreatService } from '../../core/services/threat';
import { ChatSource } from '../../core/models/chat.model';

interface Message {
  role: 'user' | 'assistant' | 'error';
  text: string;
  sources?: ChatSource[];
}

@Component({
  selector: 'app-chat',
  imports: [FormsModule],
  templateUrl: './chat.html',
  styleUrl: './chat.css',
})
export class Chat {
  private threatService = inject(ThreatService);

  readonly maxLength = 500;

  // à adapter aux documents réellement indexés par vos collègues
  readonly examples = [
    'Quel est le score CVSS de CVE-2021-27104 ?',
    'Que faire pour CVE-2021-27104 ?',
    'Combien de CVE sont critiques ?',
    'Quelles sont les CVE à corriger en priorité ?',
    'Quelle est la prédiction pour CVE-2021-27104 ?',
  ];

  messages = signal<Message[]>([]);
  loading = signal(false);
  question = '';

  private list = viewChild<ElementRef<HTMLElement>>('list');

  send(text: string = this.question) {
    const q = text.trim();
    if (q.length < 2 || this.loading()) return;

    this.messages.update((m) => [...m, { role: 'user', text: q }]);
    this.question = '';
    this.loading.set(true);
    this.scrollDown();

    this.threatService.askChat(q).subscribe({
      next: (r) => {
        this.messages.update((m) => [
          ...m,
          { role: 'assistant', text: r.answer, sources: r.sources },
        ]);
        this.loading.set(false);
        this.scrollDown();
      },
      error: (err: HttpErrorResponse) => {
        this.messages.update((m) => [...m, { role: 'error', text: this.messageFor(err) }]);
        this.loading.set(false);
        this.scrollDown();
      },
    });
  }

  // Entrée envoie la question, Maj+Entrée fait un retour à la ligne
  onEnter(event: Event) {
    const e = event as KeyboardEvent;
    if (e.shiftKey) return;
    e.preventDefault();
    this.send();
  }

  private messageFor(err: HttpErrorResponse): string {
    if (err.status === 429) return 'Trop de questions. Réessayez dans une minute.';
    if (err.status === 400) return 'Question invalide (2 à 500 caractères).';
    if (err.status === 502 || err.status === 503) {
      return "L'assistant est indisponible. Réessayez plus tard.";
    }
    return 'La réponse a échoué. Réessayez dans un instant.';
  }

  private scrollDown() {
    setTimeout(() => {
      const el = this.list()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
