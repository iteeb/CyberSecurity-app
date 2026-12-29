export type AuditAction =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGIN_BLOCKED'
  | 'REGISTER'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'USER_DELETED'
  | 'REPORT_EXPORTED';

export const ACTION_LABELS: Record<AuditAction, string> = {
  LOGIN_SUCCESS: 'Connexion réussie',
  LOGIN_FAILED: 'Connexion échouée',
  LOGIN_BLOCKED: 'Connexion refusée (compte inactif)',
  REGISTER: "Demande d'inscription",
  USER_CREATED: 'Utilisateur créé',
  USER_UPDATED: 'Utilisateur modifié',
  USER_DELETED: 'Utilisateur supprimé',
  REPORT_EXPORTED: 'Rapport exporté',
};

export interface AuditEntry {
  id: number;
  createdAt: string;
  action: AuditAction;
  success: boolean;
  actorEmail: string | null;
  targetEmail: string | null;
  ip: string | null;
  details: string | null;
}
