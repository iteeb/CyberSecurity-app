import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserEntity } from '../users/user.entity';

export type NotificationType =
  | 'REGISTRATION_PENDING'
  | 'SUSPICIOUS_LOGINS'
  | 'ACCOUNT_UPDATED'
  | 'ACCOUNT_ACTIVATED'
  | 'VULNERABILITY_DIGEST';

export type NotificationLevel = 'info' | 'warning' | 'danger';

// table « notifications » : une ligne par destinataire (l'état « lu » est donc propre à chaque utilisateur).
// Unicité (destinataire, clé de déduplication) : une même alerte n'est jamais créée deux fois pour la même personne.
@Entity({ name: 'notifications' })
@Index(['userId', 'dedupeKey'], { unique: true })
export class NotificationEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  // si le compte est supprimé, ses notifications le sont aussi
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;

  @Column({ type: 'varchar', length: 40 })
  type!: NotificationType;

  @Column({ type: 'varchar', length: 10 })
  level!: NotificationLevel;

  @Column({ type: 'varchar', length: 120 })
  title!: string;

  @Column({ type: 'varchar', length: 400 })
  message!: string;

  // page de l'application à ouvrir au clic (« /users »), ou null
  @Column({ type: 'varchar', length: 100, nullable: true })
  link!: string | null;

  @Column({ name: 'dedupe_key', type: 'varchar', length: 120, nullable: true })
  dedupeKey!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt!: Date | null;
}
