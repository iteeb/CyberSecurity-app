import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Role, SavedUser, User } from '../../core/models/user.model';
import { UserApiService } from '../../core/services/user.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../shared/components/toast/toast';

@Component({
  selector: 'app-users',
  imports: [ReactiveFormsModule],
  templateUrl: './users.html',
  styleUrl: './users.css',
  // la touche Échap ferme la fenêtre de confirmation
  host: { '(document:keydown.escape)': 'cancelDelete()' },
})
export class Users {
  private fb = inject(FormBuilder);
  private api = inject(UserApiService);
  private toast = inject(ToastService);
  auth = inject(AuthService);

  users = signal<User[]>([]);
  loading = signal(true);
  saving = signal(false);
  showForm = signal(false);
  editingId = signal<number | null>(null);

  // utilisateur en attente de confirmation de suppression (null = fenêtre fermée)
  pendingDelete = signal<User | null>(null);
  deleting = signal(false);

  roles: Role[] = ['admin', 'security_manager'];

  roleLabels: Record<Role, string> = {
    admin: 'Administrateur',
    security_manager: 'Responsable sécurité',
  };

  form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    role: ['security_manager' as Role, Validators.required],
    active: [true],
    password: [''],
  });

  constructor() {
    this.loadUsers();
  }

  loadUsers() {
    this.loading.set(true);
    this.api.getAll().subscribe({
      next: (list) => {
        this.users.set(list);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.notifyError(err, 'Chargement impossible');
      },
    });
  }

  openAdd() {
    this.editingId.set(null);
    this.form.reset({
      fullName: '',
      email: '',
      role: 'security_manager',
      active: true,
      password: '',
    });
    // à la création, le mot de passe provisoire est obligatoire
    this.form.controls.password.setValidators([
      Validators.required,
      Validators.minLength(8),
      Validators.maxLength(128),
    ]);
    this.form.controls.password.updateValueAndValidity();
    this.showForm.set(true);
  }

  openEdit(user: User) {
    this.editingId.set(user.id);
    this.form.reset({
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      active: user.active,
      password: '',
    });
    // à la modification, le mot de passe est facultatif (vide = inchangé)
    this.form.controls.password.setValidators([Validators.minLength(8), Validators.maxLength(128)]);
    this.form.controls.password.updateValueAndValidity();
    this.showForm.set(true);
  }

  closeForm() {
    this.showForm.set(false);
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Vérifiez les champs du formulaire.');
      return;
    }
    const { password, ...rest } = this.form.getRawValue();
    const id = this.editingId();

    // en modification : garder seulement les champs changés
    const original = this.users().find((u) => u.id === id);
    const changes = Object.fromEntries(
      Object.entries(rest).filter(([k, v]) => original?.[k as keyof typeof rest] !== v),
    ) as typeof rest;

    if (id !== null && !password && Object.keys(changes).length === 0) {
      this.toast.warning('Aucune modification à enregistrer.');
      return;
    }

    const request =
      id === null
        ? this.api.add({ ...rest, password })
        : this.api.update(id, password ? { ...changes, password } : changes);

    this.saving.set(true);
    request.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.announce(saved, id === null ? 'créé' : 'modifié');
        this.closeForm();
        this.loadUsers();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        if (err.status === 409) this.form.controls.email.setErrors({ taken: true });
        this.notifyError(err, id === null ? 'Ajout impossible' : 'Modification impossible');
      },
    });
  }

  // ---------- Suppression avec confirmation (fenêtre de l'application, pas celle du navigateur) ----------
  askDelete(user: User) {
    this.pendingDelete.set(user);
  }

  cancelDelete() {
    if (!this.deleting()) this.pendingDelete.set(null);
  }

  confirmDelete() {
    const user = this.pendingDelete();
    if (!user || this.deleting()) return;

    this.deleting.set(true);
    this.api.delete(user.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.pendingDelete.set(null);
        this.toast.success(`Utilisateur « ${user.fullName} » supprimé.`);
        this.loadUsers();
      },
      error: (err: HttpErrorResponse) => {
        this.deleting.set(false);
        this.pendingDelete.set(null);
        this.notifyError(err, 'Suppression impossible');
        if (err.status === 404) this.loadUsers();
      },
    });
  }

  // ---------- Messages ----------
  // succès, avec le résultat de l'envoi de l'email quand il y en a eu un
  private announce(u: SavedUser, action: 'créé' | 'modifié') {
    // sur une modification, un email n'est envoyé que lorsque le compte vient d'être activé
    const activation = action === 'modifié' && u.emailStatus !== undefined;
    const base = activation
      ? `Compte de « ${u.fullName} » activé.`
      : `Utilisateur « ${u.fullName} » ${action}.`;

    if (u.emailStatus === 'sent') {
      this.toast.success(`${base} Email envoyé à ${u.email}.`);
    } else if (u.emailStatus === 'failed') {
      this.toast.warning(`${base} L'email n'a pas pu être envoyé à ${u.email}.`);
    } else {
      this.toast.success(base);
    }
  }

  // 403, serveur injoignable et erreurs 5xx sont déjà signalés par l'intercepteur :
  // ici seulement les erreurs liées à la saisie (400, 404, 409...)
  private notifyError(err: HttpErrorResponse, action: string) {
    // 0, 403 et 5xx : déjà signalés par l'intercepteur
    if (err.status === 0 || err.status === 403 || err.status >= 500) return;
    this.toast.error(`${action}. ${this.messageFor(err)}`);
  }

  private messageFor(err: HttpErrorResponse): string {
    const message = (err.error as { message?: unknown } | null)?.message;
    if (err.status === 409) return 'Cet email est déjà utilisé.';
    if (err.status === 404) return 'Utilisateur introuvable.';
    if (typeof message === 'string') return message;
    if (err.status === 400) return 'Informations invalides.';
    return 'Une erreur est survenue.';
  }

  showPassword = signal(false);

  togglePassword() {
    this.showPassword.update((v) => !v);
  }
}
