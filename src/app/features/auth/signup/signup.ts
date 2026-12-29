import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-signup',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './signup.html',
  styleUrl: '../auth.css',
})
export class Signup {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);

  error = signal('');
  loading = signal(false);
  done = signal(false);

  form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
    confirm: ['', Validators.required],
  });

  onSubmit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { fullName, email, password, confirm } = this.form.getRawValue();
    if (password !== confirm) {
      this.error.set('Les deux mots de passe ne sont pas identiques');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.auth.register(fullName, email, password).subscribe({
      next: () => {
        this.done.set(true);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        if (err.status === 429) {
          this.error.set('Trop de demandes. Réessayez plus tard.');
        } else if (err.status === 400) {
          this.error.set('Informations invalides. Vérifiez les champs.');
        } else {
          this.error.set('Serveur injoignable. Réessayez plus tard.');
        }
      },
    });
  }
}
