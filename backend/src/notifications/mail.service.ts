import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';

export type EmailStatus = 'sent' | 'failed' | 'disabled';

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private readonly from =
    process.env.MAIL_FROM ?? 'CyberSec <no-reply@localhost>';
  private readonly appUrl = process.env.APP_URL ?? 'http://localhost:4200';

  onModuleInit() {
    const host = process.env.SMTP_HOST;
    if (!host) {
      this.logger.warn(
        "SMTP_HOST absent : les emails sont désactivés (rien n'est envoyé).",
      );
      return;
    }
    const user = process.env.SMTP_USER;
    this.transporter = createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === 'true', // true pour le port 465
      requireTLS: process.env.SMTP_REQUIRE_TLS === 'true', // refuse d'envoyer sans chiffrement
      auth: user ? { user, pass: process.env.SMTP_PASS ?? '' } : undefined,
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 10_000,
    });
    this.logger.log(`Emails activés via ${host}`);
  }

  // l'envoi ne doit jamais faire échouer l'action d'origine : on renvoie seulement son résultat
  async send(to: string, subject: string, text: string): Promise<EmailStatus> {
    if (!this.transporter) return 'disabled';
    try {
      await this.transporter.sendMail({ from: this.from, to, subject, text });
      return 'sent';
    } catch (e) {
      this.logger.error(
        `Email non envoyé à ${to}`,
        e instanceof Error ? e.message : String(e),
      );
      return 'failed';
    }
  }

  // compte créé par un administrateur (le mot de passe n'est JAMAIS envoyé par email)
  accountCreated(u: { fullName: string; email: string }): Promise<EmailStatus> {
    return this.send(
      u.email,
      'Votre compte CyberSec a été créé',
      [
        `Bonjour ${u.fullName},`,
        '',
        'Un administrateur a créé votre compte sur la plateforme CyberSec.',
        `Adresse de connexion : ${this.appUrl}/login`,
        `Identifiant : ${u.email}`,
        '',
        "Votre mot de passe provisoire vous sera communiqué séparément par l'administrateur.",
        "Pour votre sécurité, il n'est jamais envoyé par email.",
        '',
        "Si vous n'attendiez pas ce message, vous pouvez l'ignorer.",
      ].join('\n'),
    );
  }

  // compte validé par un administrateur (après une inscription, ou réactivation)
  accountActivated(u: {
    fullName: string;
    email: string;
  }): Promise<EmailStatus> {
    return this.send(
      u.email,
      'Votre compte CyberSec a été activé',
      [
        `Bonjour ${u.fullName},`,
        '',
        'Un administrateur a validé votre compte : vous pouvez maintenant vous connecter.',
        `Adresse de connexion : ${this.appUrl}/login`,
        '',
        "Si vous n'attendiez pas ce message, vous pouvez l'ignorer.",
      ].join('\n'),
    );
  }
}
