import { Component, Service, inject, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: number;
  type: ToastType;
  text: string;
}

@Service()
export class ToastService {
  readonly messages = signal<ToastMessage[]>([]);
  private nextId = 1;

  success(text: string) {
    this.show('success', text);
  }

  error(text: string) {
    this.show('error', text, 6000);
  }

  warning(text: string) {
    this.show('warning', text, 7000);
  }

  info(text: string) {
    this.show('info', text);
  }

  dismiss(id: number) {
    this.messages.update((list) => list.filter((m) => m.id !== id));
  }

  private show(type: ToastType, text: string, duration = 4000) {
    // pas deux fois le même message en même temps (ex. serveur injoignable sur 4 requêtes)
    if (this.messages().some((m) => m.text === text)) return;

    const id = this.nextId++;
    this.messages.update((list) => [...list, { id, type, text }]);
    setTimeout(() => this.dismiss(id), duration);
  }
}

@Component({
  selector: 'app-toast',
  template: `
    <div class="toasts" aria-live="polite">
      @for (m of toast.messages(); track m.id) {
        <div [class]="'toast ' + m.type" [attr.role]="m.type === 'error' ? 'alert' : 'status'">
          <span>{{ m.text }}</span>
          <button type="button" (click)="toast.dismiss(m.id)" aria-label="Fermer">×</button>
        </div>
      }
    </div>
  `,
  styles: `
    .toasts {
      position: fixed;
      top: 1rem;
      right: 1rem;
      z-index: 1100;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      max-width: 380px;
    }
    .toast {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.75rem 1rem;
      border-radius: 8px;
      color: #fff;
      font-size: 0.9rem;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    }
    .toast.success {
      background: #15803d;
    }
    .toast.error {
      background: #b91c1c;
    }
    .toast.info {
      background: #1d4ed8;
    }
    .toast.warning {
      background: #b45309;
    }
    .toast button {
      background: none;
      border: none;
      color: inherit;
      font-size: 1.1rem;
      line-height: 1;
      cursor: pointer;
    }
  `,
})
export class Toast {
  toast = inject(ToastService);
}
