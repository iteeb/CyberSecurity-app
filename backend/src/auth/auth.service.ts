import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hashSync } from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { BCRYPT_ROUNDS, UsersService } from '../users/users.service';

// alerte aux administrateurs : 5 échecs ou plus en 15 minutes (même email, ou même adresse IP)
const FAIL_THRESHOLD = 5;
const FAIL_WINDOW_MINUTES = 15;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  // hash factice : on fait la même vérification même si l'email n'existe pas,
  // pour ne pas révéler quels emails existent (temps de réponse identique)
  private readonly dummyHash = hashSync('mot-de-passe-factice', BCRYPT_ROUNDS);

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async login(email: string, password: string, ip: string) {
    const user = await this.users.findByEmail(email);
    const passwordOk = await compare(
      password,
      user?.passwordHash ?? this.dummyHash,
    );

    if (!user || !passwordOk) {
      this.logger.warn(`Échec de connexion : ${email} depuis ${ip}`);
      // le détail n'est visible que dans le journal (admin), jamais dans la réponse au client
      await this.audit.log({
        action: 'LOGIN_FAILED',
        success: false,
        actorEmail: email,
        ip,
        details: user ? 'mot de passe incorrect' : 'email inconnu',
      });
      await this.checkBruteForce(email, ip);
      // même message dans tous les cas
      throw new UnauthorizedException('Email ou mot de passe incorrect');
    }

    // mot de passe correct, mais compte pas encore validé (ou désactivé) par l'administrateur
    if (!user.active) {
      this.logger.warn(
        `Connexion refusée (compte inactif) : ${user.email} depuis ${ip}`,
      );
      await this.audit.log({
        action: 'LOGIN_BLOCKED',
        success: false,
        actorEmail: user.email,
        ip,
        details: 'compte inactif',
      });
      throw new ForbiddenException(
        'Compte en attente de validation par un administrateur',
      );
    }

    this.logger.log(
      `Connexion réussie : ${user.email} (id ${user.id}) depuis ${ip}`,
    );
    await this.audit.log({
      action: 'LOGIN_SUCCESS',
      actorEmail: user.email,
      ip,
    });
    return {
      accessToken: await this.jwt.signAsync({ sub: String(user.id) }),
      user: this.users.toPublic(user),
    };
  }

  // inscription : compte créé DÉSACTIVÉ, avec le rôle le moins privilégié
  async register(
    fullName: string,
    email: string,
    password: string,
    ip: string,
  ) {
    if (await this.users.findByEmail(email)) {
      // même réponse et même durée que pour une vraie création : on ne révèle pas quels emails existent
      await compare('x', this.dummyHash);
      this.logger.warn(
        `Inscription ignorée (email déjà utilisé) : ${email} depuis ${ip}`,
      );
      await this.audit.log({
        action: 'REGISTER',
        success: false,
        targetEmail: email,
        ip,
        details: 'email déjà utilisé',
      });
      return;
    }
    try {
      await this.users.create({
        fullName,
        email,
        password,
        role: 'security_manager',
        active: false,
      });
    } catch (e) {
      // deux inscriptions simultanées avec le même email : même réponse que pour un email déjà utilisé
      if (e instanceof ConflictException) {
        this.logger.warn(
          `Inscription ignorée (email déjà utilisé) : ${email} depuis ${ip}`,
        );
        await this.audit.log({
          action: 'REGISTER',
          success: false,
          targetEmail: email,
          ip,
          details: 'email déjà utilisé',
        });
        return;
      }
      throw e;
    }
    this.logger.log(
      `Inscription en attente de validation : ${email} depuis ${ip}`,
    );
    await this.audit.log({
      action: 'REGISTER',
      targetEmail: email,
      ip,
      details: 'en attente de validation',
    });
    await this.notifications.notifyAdmins({
      type: 'REGISTRATION_PENDING',
      level: 'info',
      title: "Nouvelle demande d'inscription",
      message: `${fullName.trim()} (${email.trim().toLowerCase()}) demande un accès à la plateforme.`,
      link: '/users',
    });
  }

  // compte les échecs récents (le dernier vient d'être journalisé) ; ne doit jamais bloquer la réponse de connexion
  private async checkBruteForce(email: string, ip: string) {
    try {
      const since = new Date(Date.now() - FAIL_WINDOW_MINUTES * 60_000);
      const byEmail = await this.audit.countFailedLogins(since, { email });
      if (byEmail >= FAIL_THRESHOLD) {
        await this.notifications.notifySuspiciousLogins(
          'email',
          email.trim().toLowerCase(),
          byEmail,
          FAIL_WINDOW_MINUTES,
        );
        return;
      }
      const byIp = await this.audit.countFailedLogins(since, { ip });
      if (byIp >= FAIL_THRESHOLD) {
        await this.notifications.notifySuspiciousLogins(
          'ip',
          ip,
          byIp,
          FAIL_WINDOW_MINUTES,
        );
      }
    } catch (e) {
      this.logger.error(
        'Détection des tentatives suspectes impossible',
        e instanceof Error ? e.stack : String(e),
      );
    }
  }
}
