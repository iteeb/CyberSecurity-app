import { PLATFORM_ID, Service, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, firstValueFrom, map, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { User } from '../models/user.model';
import { ToastService } from '../../shared/components/toast/toast';

interface LoginResponse {
  accessToken: string;
  user: User;
}

const TOKEN_KEY = 'cybersec_token';

@Service()
export class AuthService {
  private http = inject(HttpClient);
  private api = environment.apiUrl;

  // le serveur (SSR) n'a pas de sessionStorage : on ne l'utilise que dans le navigateur
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  // sessionStorage : la session disparaît quand on ferme l'onglet
  private _token = signal<string | null>(this.isBrowser ? sessionStorage.getItem(TOKEN_KEY) : null);
  private user = signal<User | null>(null);

  readonly token = this._token.asReadonly();
  readonly currentUser = this.user.asReadonly();
  readonly isLoggedIn = computed(() => this.user() !== null);
  readonly isAdmin = computed(() => this.user()?.role === 'admin');

  login(email: string, password: string): Observable<User> {
    return this.http.post<LoginResponse>(`${this.api}/auth/login`, { email, password }).pipe(
      tap((res) => {
        if (this.isBrowser) sessionStorage.setItem(TOKEN_KEY, res.accessToken);
        this._token.set(res.accessToken);
        this.user.set(res.user);
      }),
      map((res) => res.user),
    );
  }

  register(fullName: string, email: string, password: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.api}/auth/register`, {
      fullName,
      email,
      password,
    });
  }

  logout() {
    if (this.isBrowser) sessionStorage.removeItem(TOKEN_KEY);
    this._token.set(null);
    this.user.set(null);
  }

  // au démarrage de l'application : si un token existe, on récupère l'utilisateur
  // (sinon un F5 renverrait toujours vers la page de connexion)
  async restoreSession(): Promise<void> {
    if (!this._token()) return;
    try {
      this.user.set(await firstValueFrom(this.http.get<User>(`${this.api}/auth/me`)));
    } catch {
      this.logout();
    }
  }
}

// ---------- Intercepteur HTTP : ajoute le token à chaque requête vers notre API ----------
export const tokenInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);

  // le token n'est envoyé qu'à notre propre API
  const isApi = req.url.startsWith(environment.apiUrl);
  const token = auth.token();
  const authReq =
    isApi && token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      // login et inscription affichent leurs propres messages dans la page
      const isAuthCall = req.url.endsWith('/auth/login') || req.url.endsWith('/auth/register');

      if (err.status === 401 && isApi && !isAuthCall && auth.isLoggedIn()) {
        // session expirée ou token invalide : retour à la page de connexion
        auth.logout();
        toast.info('Session expirée. Veuillez vous reconnecter.');
        void router.navigate(['/login']);
      } else if (isApi && !isAuthCall) {
        if (err.status === 403) {
          // le serveur explique parfois la raison (ex. « vous ne pouvez pas modifier votre propre rôle »)
          const reason = (err.error as { message?: unknown } | null)?.message;
          toast.error(
            typeof reason === 'string'
              ? reason
              : "Vous n'avez pas le droit d'effectuer cette action.",
          );
        } else if (err.status === 0) {
          toast.error('Serveur injoignable.');
        } else if (err.status >= 500) {
          toast.error('Erreur du serveur. Réessayez plus tard.');
        }
      }
      return throwError(() => err);
    }),
  );
};
