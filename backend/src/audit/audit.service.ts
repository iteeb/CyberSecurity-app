import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, MoreThan, Repository } from 'typeorm';
import { AuditAction, AuditLogEntity } from './audit-log.entity';

export interface AuditEntry {
  action: AuditAction;
  success?: boolean;
  actorEmail?: string | null;
  targetEmail?: string | null;
  ip?: string | null;
  details?: string | null;
}

const cut = (s: string | null | undefined, max: number) => (s ? s.slice(0, max) : null);
const email = (s: string | null | undefined) => (s ? s.trim().toLowerCase().slice(0, 254) : null);

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLogEntity)
    private readonly repo: Repository<AuditLogEntity>,
  ) {}

  // le journal ne doit jamais faire échouer l'action elle-même
  async log(entry: AuditEntry) {
    try {
      await this.repo.insert({
        action: entry.action,
        success: entry.success ?? true,
        actorEmail: email(entry.actorEmail),
        targetEmail: email(entry.targetEmail),
        ip: cut(entry.ip, 45),
        details: cut(entry.details, 300),
      });
    } catch (e) {
      this.logger.error(
        'Écriture du journal impossible',
        e instanceof Error ? e.stack : String(e),
      );
    }
  }

  async list(q: { action?: string; page: number; pageSize: number }) {
    const [items, total] = await this.repo.findAndCount({
      where: q.action ? { action: q.action as AuditAction } : {},
      order: { id: 'DESC' }, // les plus récents d'abord
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    });
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  // nombre d'échecs de connexion depuis une date, pour un email OU pour une adresse IP
  // nombre d'échecs de connexion depuis une date, pour un email OU pour une adresse IP
  countFailedLogins(since: Date, by: { email?: string; ip?: string }) {
    const where: FindOptionsWhere<AuditLogEntity> = {
      action: 'LOGIN_FAILED',
      createdAt: MoreThan(since),
    };
    // on ajoute le filtre seulement s'il est rempli (donc jamais de null dans le where)
    if (by.email)
      where.actorEmail = by.email.trim().toLowerCase().slice(0, 254);
    if (by.ip) where.ip = by.ip.slice(0, 45);

    return this.repo.count({ where });
  }

  async clear(action?: string) {
    const result = action
      ? await this.repo.delete({ action: action as AuditAction })
      : await this.repo
          .createQueryBuilder()
          .delete()
          .from(AuditLogEntity)
          .execute();

    const deleted = result.affected ?? 0;
    // Optionnel : sajjel fi logger elli l'journal t'fassakh
    this.logger.warn(
      `Journal d'accès vidé (${deleted} entrée(s))${action ? ` [action=${action}]` : ''}`,
    );
    return { deleted };
  }

  async remove(id: number) {
    const result = await this.repo.delete(id);
    if (!result.affected) {
      throw new NotFoundException('Entrée de journal introuvable');
    }
    return { deleted: result.affected };
  }
}