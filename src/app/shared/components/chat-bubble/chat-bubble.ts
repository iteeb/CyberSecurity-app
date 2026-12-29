import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatStore } from '../../../core/services/chat-store';

@Component({
  selector: 'app-chat-bubble',
  imports: [FormsModule],
  host: { '(document:keydown.escape)': 'store.open.set(false)' },
  template: `
    <button
      type="button"
      class="fab"
      (click)="store.open.set(!store.open())"
      [attr.aria-expanded]="store.open()"
      aria-label="Assistant"
    >
      <i [class]="store.open() ? 'pi pi-times' : 'pi pi-comments'"></i>
    </button>

    @if (store.open()) {
      <section class="panel" role="dialog" aria-label="Assistant">
        <header>
          <strong>Assistant</strong>
          <span class="actions">
            <button
              type="button"
              class="link"
              [disabled]="store.messages().length === 0"
              (click)="store.clear()"
            >
              Effacer
            </button>
            <button type="button" class="icon" (click)="store.open.set(false)" aria-label="Fermer">
              ×
            </button>
          </span>
        </header>

        <div class="list" #list aria-live="polite">
          @if (store.messages().length === 0) {
            <p class="hint">
              Réponses basées uniquement sur les documents du projet. Aucun contenu d'exploitation.
              Exemples :
            </p>
            <div class="examples">
              @for (e of examples; track e) {
                <button type="button" class="example" (click)="store.ask(e)">{{ e }}</button>
              }
            </div>
          }

          @for (m of store.messages(); track $index) {
            <div [class]="'msg ' + m.role">
              <p class="text">{{ m.text }}</p>
              @if (m.sources?.length) {
                <div class="sources">
                  <span>Sources :</span>
                  @for (s of m.sources; track $index) {
                    <span class="chip" [title]="s.excerpt ?? ''">{{ s.title }}</span>
                  }
                </div>
              }
            </div>
          }

          @if (store.loading()) {
            <div class="msg assistant typing" role="status" aria-label="Réponse en cours">
              <span></span><span></span><span></span>
            </div>
          }
        </div>

        <form class="composer" (ngSubmit)="send()">
          <textarea
            name="question"
            rows="2"
            placeholder="Votre question..."
            [maxLength]="maxLength"
            [(ngModel)]="question"
            (keydown.enter)="onEnter($event)"
          ></textarea>
          <button type="submit" [disabled]="store.loading() || question.trim().length < 2">
            Envoyer
          </button>
        </form>
      </section>
    }
  `,
  styles: `
    :host {
      position: fixed;
      right: 1.25rem;
      bottom: 1.25rem;
      z-index: 900;
    }
    @media print {
      :host {
        display: none;
      }
    }

    .fab {
      width: 56px;
      height: 56px;
      border: 0;
      border-radius: 50%;
      background: #2563eb;
      color: #fff;
      font-size: 1.4rem;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
    }

    .panel {
      position: absolute;
      right: 0;
      bottom: 70px;
      width: min(380px, calc(100vw - 2.5rem));
      height: min(560px, calc(100vh - 8rem));
      display: flex;
      flex-direction: column;
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
      overflow: hidden;
    }

    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.7rem 0.9rem;
      background: #111827;
      color: #fff;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }
    .link {
      background: none;
      border: 0;
      color: #d1d5db;
      font: inherit;
      font-size: 0.8rem;
      cursor: pointer;
    }
    .link:disabled {
      opacity: 0.4;
      cursor: default;
    }
    .icon {
      background: none;
      border: 0;
      color: #fff;
      font-size: 1.4rem;
      line-height: 1;
      cursor: pointer;
    }

    .list {
      flex: 1;
      overflow-y: auto;
      padding: 0.8rem;
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }
    .hint {
      margin: 0;
      color: #6b7280;
      font-size: 0.82rem;
    }
    .examples {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }
    .example {
      text-align: left;
      padding: 0.4rem 0.7rem;
      border: 1px solid #d1d5db;
      border-radius: 10px;
      background: #f9fafb;
      font: inherit;
      font-size: 0.82rem;
      cursor: pointer;
    }
    .example:hover {
      background: #eff6ff;
    }

    .msg {
      max-width: 88%;
      padding: 0.5rem 0.8rem;
      border-radius: 12px;
      font-size: 0.88rem;
    }
    .msg .text {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .msg.user {
      align-self: flex-end;
      background: #2563eb;
      color: #fff;
    }
    .msg.assistant {
      align-self: flex-start;
      background: #f3f4f6;
    }
    .msg.error {
      align-self: flex-start;
      background: #fee2e2;
      color: #991b1b;
    }

    .sources {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.3rem;
      margin-top: 0.4rem;
      font-size: 0.74rem;
      color: #6b7280;
    }
    .chip {
      padding: 0.05rem 0.5rem;
      border-radius: 999px;
      background: #e0e7ff;
      color: #3730a3;
    }

    .typing {
      display: flex;
      gap: 4px;
      padding: 0.7rem 0.9rem;
    }
    .typing span {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #9ca3af;
      animation: blink 1.2s infinite ease-in-out;
    }
    .typing span:nth-child(2) {
      animation-delay: 0.2s;
    }
    .typing span:nth-child(3) {
      animation-delay: 0.4s;
    }
    @keyframes blink {
      0%,
      80%,
      100% {
        opacity: 0.3;
      }
      40% {
        opacity: 1;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .typing span {
        animation: none;
        opacity: 0.6;
      }
    }

    .composer {
      display: flex;
      gap: 0.4rem;
      padding: 0.6rem;
      border-top: 1px solid #e5e7eb;
    }
    .composer textarea {
      flex: 1;
      padding: 0.4rem 0.6rem;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      font: inherit;
      font-size: 0.88rem;
      resize: none;
    }
    .composer button {
      padding: 0 0.9rem;
      border: 0;
      border-radius: 8px;
      background: #2563eb;
      color: #fff;
      cursor: pointer;
    }
    .composer button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `,
})
export class ChatBubble {
  store = inject(ChatStore);

  readonly maxLength = 500;
  question = '';

  // questions qui marchent avec les documents indexés (voir evaluation.py de vos collègues)
  readonly examples = [
    'Quel est le score CVSS de CVE-2021-27104 ?',
    'Que faire pour CVE-2021-27104 ?',
    'Combien de CVE sont critiques ?',
    'Quelles sont les CVE à corriger en priorité ?',
  ];

  private list = viewChild<ElementRef<HTMLElement>>('list');

  constructor() {
    // défilement automatique vers le dernier message
    effect(() => {
      this.store.messages();
      this.store.loading();
      this.store.open();
      setTimeout(() => {
        const el = this.list()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });
  }

  send() {
    this.store.ask(this.question);
    this.question = '';
  }

  // Entrée envoie, Maj+Entrée fait un retour à la ligne
  onEnter(event: Event) {
    const e = event as KeyboardEvent;
    if (e.shiftKey) return;
    e.preventDefault();
    this.send();
  }
}
