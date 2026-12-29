import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const AUDIT_ACTIONS = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'LOGIN_BLOCKED',
  'REGISTER',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_DELETED',
  'REPORT_EXPORTED',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

// table « audit_log » dans PostgreSQL
@Entity({ name: 'audit_log' })
export class AuditLogEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Index()
  @Column({ type: 'varchar', length: 40 })
  action!: AuditAction;

  @Column({ type: 'boolean', default: true })
  success!: boolean;

  // celui qui fait l'action (null pour une inscription anonyme)
  @Column({ name: 'actor_email', type: 'varchar', length: 254, nullable: true })
  actorEmail!: string | null;

  // celui qui subit l'action (compte créé, modifié, supprimé...)
  @Column({
    name: 'target_email',
    type: 'varchar',
    length: 254,
    nullable: true,
  })
  targetEmail!: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip!: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  details!: string | null;
}
