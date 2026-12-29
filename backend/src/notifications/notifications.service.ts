import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { IsNull, LessThan, Repository } from 'typeorm';
import { RecommendationsService } from '../recommendations/recommendations.service';
import { UserEntity } from '../users/user.entity';
import {
  NotificationEntity,
  NotificationLevel,
  NotificationType,
} from './notification.entity';

export interface NewNotification {
  type: NotificationType;
  level: NotificationLevel;
  title: string;
  message: string;
  link?: string | null;
}

// ce que l'on renvoie au front : jamais l'id du destinataire ni la clé de déduplication
export interface NotificationDto {
  id: number;
  type: NotificationType;
  level: NotificationLevel;
  title: string;
  message: string;
  link: string | null;
  createdAt: Date;
  readAt: Date | null;
}

const RETENTION_DAYS = 90;
const cut = (s: string, max: number) =>
  s.length > max ? s.slice(0, max - 1) + '…' : s;

@Injectable()
export class NotificationsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(NotificationEntity)
    private readonly notifs: Repository<NotificationEntity>,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    private readonly reco: RecommendationsService,
  ) {}

  // au démarrage (utilisateurs créés et données chargées) : nettoyage, puis résumé des vulnérabilités
  async onApplicationBootstrap() {
    await this.safe('nettoyage', () => this.purgeOld());
    await this.safe('résumé', () => this.publishDigest());
  }

  // ---------- Envoi : ne fait jamais échouer l'action d'origine ----------
  notifyUser(userId: number, n: NewNotification, dedupeKey?: string) {
    return this.safe('notifyUser', () => this.insert([userId], n, dedupeKey));
  }

  notifyAdmins(n: NewNotification, dedupeKey?: string) {
    return this.safe('notifyAdmins', async () => {
      const admins = await this.users.find({
        where: { role: 'admin', active: true },
        select: { id: true },
      });
      await this.insert(
        admins.map((a) => a.id),
        n,
        dedupeKey,
      );
    });
  }

  // alerte « tentatives suspectes » : au plus une par cible et par heure et par administrateur
  notifySuspiciousLogins(
    kind: 'email' | 'ip',
    target: string,
    count: number,
    windowMinutes: number,
  ) {
    const hour = new Date().toISOString().slice(0, 13); // « 2026-12-22T10 »
    const key = `bf:${kind}:${createHash('sha1').update(target).digest('hex')}:${hour}`;
    const where =
      kind === 'email'
        ? `sur le compte ${target}`
        : `depuis l'adresse ${target}`;
    return this.notifyAdmins(
      {
        type: 'SUSPICIOUS_LOGINS',
        level: 'warning',
        title: 'Tentatives de connexion suspectes',
        message: `${count} échecs de connexion en ${windowMinutes} minutes ${where}.`,
        link: '/audit-log',
      },
      key,
    );
  }

  // résumé pour tous les comptes actifs ; recréé seulement si les chiffres changent (donc pas à chaque redémarrage)
  private async publishDigest() {
    const s = this.reco.list({}, 1, 1).summary;
    const users = await this.users.find({
      where: { active: true },
      select: { id: true },
    });
    await this.insert(
      users.map((u) => u.id),
      {
        type: 'VULNERABILITY_DIGEST',
        level: s.urgent > 0 ? 'warning' : 'info',
        title: 'Résumé des vulnérabilités à traiter',
        message:
          `${s.urgent} urgente(s), ${s.high} élevée(s), ${s.toAssess} à évaluer. ` +
          `${s.overdue} échéance(s) dépassée(s) à la date du jeu de données (8 juin 2022).`,
        link: '/recommendations',
      },
      `digest:${s.total}:${s.urgent}:${s.high}:${s.overdue}`,
    );
  }

  private async insert(
    userIds: number[],
    n: NewNotification,
    dedupeKey?: string,
  ) {
    if (userIds.length === 0) return;
    const rows = userIds.map((userId) => ({
      userId,
      type: n.type,
      level: n.level,
      title: cut(n.title, 120),
      message: cut(n.message, 400),
      link: n.link ?? null,
      dedupeKey: dedupeKey ? cut(dedupeKey, 120) : null,
    }));
    // « ON CONFLICT DO NOTHING » : si la même alerte existe déjà pour ce destinataire, elle est ignorée
    await this.notifs
      .createQueryBuilder()
      .insert()
      .values(rows)
      .orIgnore()
      .execute();
  }

  // ---------- Lecture : toujours limitée à l'utilisateur connecté ----------
  async list(userId: number, limit: number) {
    const [items, unreadCount] = await Promise.all([
      this.notifs.find({
        where: { userId },
        order: { id: 'DESC' },
        take: limit,
      }),
      this.notifs.count({ where: { userId, readAt: IsNull() } }),
    ]);
    return { items: items.map((n) => this.toDto(n)), unreadCount };
  }

  async markRead(userId: number, id: number) {
    await this.notifs.update(
      { id, userId, readAt: IsNull() },
      { readAt: new Date() },
    );
  }

  async markAllRead(userId: number) {
    await this.notifs.update(
      { userId, readAt: IsNull() },
      { readAt: new Date() },
    );
  }

  private async purgeOld() {
    const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 3600 * 1000);
    await this.notifs.delete({ createdAt: LessThan(cutoff) });
  }

  private toDto(n: NotificationEntity): NotificationDto {
    return {
      id: n.id,
      type: n.type,
      level: n.level,
      title: n.title,
      message: n.message,
      link: n.link,
      createdAt: n.createdAt,
      readAt: n.readAt,
    };
  }

  private async safe(label: string, action: () => Promise<unknown>) {
    try {
      await action();
    } catch (e) {
      this.logger.error(
        `Notification (${label}) impossible`,
        e instanceof Error ? e.stack : String(e),
      );
    }
  }
}
