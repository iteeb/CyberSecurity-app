import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { hash } from 'bcryptjs';
import { existsSync, readFileSync, renameSync } from 'fs';
import { join } from 'path';
import { QueryFailedError, Repository } from 'typeorm';
import { Role, UserEntity } from './user.entity';
import { MailService } from 'src/notifications/mail.service';

export type { Role };

// ce que l'on peut renvoyer au front : jamais le hash du mot de passe
export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  active: boolean;
}

export interface UserChanges {
  fullName?: string;
  email?: string;
  password?: string;
  role?: Role;
  active?: boolean;
}

export const BCRYPT_ROUNDS = 12;

// code d'erreur PostgreSQL « unique_violation »
const isUniqueViolation = (e: unknown): boolean =>
  e instanceof QueryFailedError &&
  (e as { driverError?: { code?: string } }).driverError?.code === '23505';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(UserEntity) private readonly repo: Repository<UserEntity>,
    private readonly mail: MailService,
  ) {}

  async onModuleInit() {
    // base déjà remplie : rien à faire
    if ((await this.repo.count()) > 0) return;
    // sinon : on reprend les comptes de l'ancien users.json, ou on crée l'admin du .env
    if (!(await this.importFromJson())) await this.seedAdmin();
  }

  // migration unique : users.json vers PostgreSQL (les hash et les id sont conservés)
  private async importFromJson(): Promise<boolean> {
    const file = join(
      process.cwd(),
      process.env.DATA_DIR ?? '../data',
      'users.json',
    );
    if (!existsSync(file)) return false;

    const rows = JSON.parse(readFileSync(file, 'utf-8')) as {
      id: number;
      fullName: string;
      email: string;
      role: Role;
      active: boolean;
      passwordHash: string;
    }[];
    if (!Array.isArray(rows) || rows.length === 0) return false;

    await this.repo.insert(
      rows.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email.trim().toLowerCase(),
        role: u.role,
        active: u.active,
        passwordHash: u.passwordHash,
      })),
    );
    // les id ont été fournis à la main : on recale la séquence pour que les prochains id continuent
    await this.repo.query(
      `SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT MAX(id) FROM users))`,
    );
    // on garde une copie (à supprimer une fois la migration vérifiée)
    renameSync(file, `${file}.migrated`);
    this.logger.log(
      `${rows.length} utilisateur(s) importé(s) depuis users.json vers PostgreSQL`,
    );
    return true;
  }

  // premier démarrage : on crée l'administrateur à partir du .env
  private async seedAdmin() {
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
      throw new Error(
        'ADMIN_EMAIL et ADMIN_PASSWORD sont obligatoires dans le fichier .env',
      );
    }
    if (password.length < 8) {
      throw new Error('ADMIN_PASSWORD doit contenir au moins 8 caractères');
    }
    await this.repo.save(
      this.repo.create({
        fullName: 'Administrateur',
        email: email.trim().toLowerCase(),
        role: 'admin',
        active: true,
        passwordHash: await hash(password, BCRYPT_ROUNDS),
      }),
    );
    this.logger.log('Compte administrateur créé à partir du .env');
  }

  findByEmail(email: string) {
    return this.repo.findOneBy({ email: email.trim().toLowerCase() });
  }

  findById(id: number) {
    return this.repo.findOneBy({ id });
  }

  async list(): Promise<PublicUser[]> {
    const users = await this.repo.find({ order: { id: 'ASC' } });
    return users.map((u) => this.toPublic(u));
  }

  async create(data: Required<UserChanges>) {
    try {
      const user = await this.repo.save(
        this.repo.create({
          fullName: data.fullName.trim(),
          email: data.email.trim().toLowerCase(),
          role: data.role,
          active: data.active,
          passwordHash: await hash(data.password, BCRYPT_ROUNDS),
        }),
      );
      if (user.active) void this.mail.accountCreated(user);
      return user;
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('Cet email est déjà utilisé');
      throw e;
    }
  }



  async update(id: number, data: UserChanges) {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('Utilisateur introuvable');

    const wasActive = user.active;

    if (data.fullName !== undefined) user.fullName = data.fullName.trim();
    if (data.email !== undefined) user.email = data.email.trim().toLowerCase();
    if (data.role !== undefined) user.role = data.role;
    if (data.active !== undefined) user.active = data.active;
    if (data.password)
      user.passwordHash = await hash(data.password, BCRYPT_ROUNDS);

    try {
      const saved = await this.repo.save(user);
      if (!wasActive && saved.active) void this.mail.accountActivated(saved);
      return saved;
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('Cet email est déjà utilisé');
      throw e;
    }
  }

  async remove(id: number) {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('Utilisateur introuvable');
    const copy = { ...user }; // repo.remove() efface l'id de l'objet : on garde une copie pour les logs
    await this.repo.remove(user);
    return copy;
  }

  toPublic(u: UserEntity): PublicUser {
    return {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      active: u.active,
    };
  }
}
