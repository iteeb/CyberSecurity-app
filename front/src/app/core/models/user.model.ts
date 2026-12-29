export type Role = 'admin' | 'security_manager';

export interface User {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  active: boolean;
}

// création par l'administrateur : le mot de passe provisoire est obligatoire
export type NewUser = Omit<User, 'id'> & { password: string };

// modification : tous les champs sont facultatifs ; password = réinitialisation
export type UpdateUser = Partial<Omit<User, 'id'>> & { password?: string };

export type EmailStatus = 'sent' | 'failed' | 'disabled';

// réponse du back à une création ou une modification :
// l'utilisateur, et le résultat de l'email s'il y en a eu un
export type SavedUser = User & { emailStatus?: EmailStatus };
