import { Component, computed, inject, signal } from '@angular/core';
import { PercentPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ThreatService } from '../../core/services/threat';
import { PredictionResult } from '../../core/models/prediction.model';
import { HttpErrorResponse } from '@angular/common/http';

@Component({
  selector: 'app-prediction',
  imports: [ReactiveFormsModule, PercentPipe],
  templateUrl: './prediction.html',
  styleUrl: './prediction.css',
})
export class Prediction {
  private fb = inject(FormBuilder);
  private threatService = inject(ThreatService);

  form = this.fb.nonNullable.group({
    vulnerabilityName: ['', [Validators.required, Validators.maxLength(200)]],
    shortDescription: [
      '',
      [Validators.required, Validators.minLength(20), Validators.maxLength(2000)],
    ],
  });

  loading = signal(false);
  error = signal('');
  result = signal<PredictionResult | null>(null);

  // les 6 familles de CWE, de la plus probable à la moins probable
  families = computed(() => {
    const probas = this.result()?.cweFamily.probabilities ?? {};
    return Object.entries(probas)
      .map(([name, proba]) => ({ name, proba }))
      .sort((a, b) => b.proba - a.proba);
  });

  fillExample() {
    this.form.setValue({
      vulnerabilityName: 'Example Corp Web Server Remote Code Execution Vulnerability',
      shortDescription:
        'Example Corp Web Server contains a memory corruption vulnerability that allows a remote, unauthenticated attacker to execute arbitrary code via a crafted HTTP request.',
    });
  }

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set('');

    this.threatService.predict(this.form.getRawValue()).subscribe({
      next: (r) => {
        this.result.set(r);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(
          err.status === 400
            ? 'Texte invalide : la description doit faire au moins 20 caractères.'
            : err.status === 429
              ? 'Trop de requêtes. Réessayez dans une minute.'
              : err.status === 502 || err.status === 503
                ? 'Le service de prédiction est indisponible. Réessayez plus tard.'
                : "L'analyse a échoué. Réessayez dans un instant.",
        );
        this.loading.set(false);
      },
    });
  }

  clear() {
    this.form.reset();
    this.result.set(null);
    this.error.set('');
  }
}
