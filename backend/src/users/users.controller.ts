import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Ip,
  Logger,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Roles } from '../auth/decorators';
import { MailService, type EmailStatus } from '../notifications/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService, type PublicUser, type Role } from './users.service';

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrateur',
  security_manager: 'Responsable sécurité',
};

class CreateUserDto {
  @IsString() @MinLength(2) @MaxLength(100) fullName!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
  @IsIn(['admin', 'security_manager']) role!: Role;
  @IsBoolean() active!: boolean;
}

class UpdateUserDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) fullName?: string;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(128) password?: string;
  @IsOptional() @IsIn(['admin', 'security_manager']) role?: Role;
  @IsOptional() @IsBoolean() active?: boolean;
}

// toutes les routes de ce contrôleur sont réservées aux administrateurs
@Roles('admin')
@Controller('users')
export class UsersController {
  private readonly logger = new Logger(UsersController.name);

  constructor(
    private readonly users: UsersService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
  ) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  async create(
    @Body() dto: CreateUserDto,
    @CurrentUser() admin: PublicUser,
    @Ip() ip: string,
  ) {
    const user = await this.users.create(dto);
    this.logger.log(
      `Admin ${admin.email} a créé l'utilisateur ${user.email} (id ${user.id})`,
    );
    await this.audit.log({
      action: 'USER_CREATED',
      actorEmail: admin.email,
      targetEmail: user.email,
      ip,
      details: `rôle=${dto.role}, actif=${String(dto.active)}`,
    });

    // email seulement si le compte est actif tout de suite ;
    // on attend le résultat pour pouvoir dire à l'administrateur si l'email est parti
    const emailStatus = user.active
      ? await this.mail.accountCreated(user)
      : undefined;
    return { ...this.users.toPublic(user), emailStatus };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @CurrentUser() admin: PublicUser,
    @Ip() ip: string,
  ) {
    // un administrateur ne peut pas se retirer ses propres droits (il resterait toujours un admin actif)
    const changesOwnRole = dto.role !== undefined && dto.role !== admin.role;
    if (id === admin.id && (changesOwnRole || dto.active === false)) {
      throw new ForbiddenException(
        'Vous ne pouvez pas modifier votre propre rôle ni désactiver votre compte',
      );
    }

    // état avant modification : sert à savoir quoi dire à la personne concernée
    const before = await this.users.findById(id);
    const oldRole = before?.role;
    const wasActive = before?.active;

    const user = await this.users.update(id, dto);
    const resetPassword = dto.password ? ' (mot de passe réinitialisé)' : '';
    this.logger.log(
      `Admin ${admin.email} a modifié l'utilisateur ${user.email} (id ${user.id})${resetPassword}`,
    );

    // dans le journal : les champs modifiés (jamais la valeur d'un mot de passe)
    const changes = Object.entries(dto)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) =>
        key === 'password'
          ? 'mot de passe réinitialisé'
          : key === 'role' || key === 'active'
            ? `${key}=${String(value)}`
            : key,
      )
      .join(', ');
    await this.audit.log({
      action: 'USER_UPDATED',
      actorEmail: admin.email,
      targetEmail: user.email,
      ip,
      details: changes,
    });

    // résultat de l'email d'activation (reste undefined s'il n'y a pas eu d'activation)
    let emailStatus: EmailStatus | undefined;

    // notifications pour la personne concernée (pas pour l'administrateur qui modifie son propre compte)
    if (user.id !== admin.id) {
      if (dto.role !== undefined && dto.role !== oldRole) {
        await this.notifications.notifyUser(user.id, {
          type: 'ACCOUNT_UPDATED',
          level: 'info',
          title: 'Votre rôle a été modifié',
          message: `Votre rôle est maintenant : ${ROLE_LABELS[user.role]}.`,
        });
      }
      if (dto.password) {
        await this.notifications.notifyUser(user.id, {
          type: 'ACCOUNT_UPDATED',
          level: 'warning',
          title: 'Mot de passe réinitialisé',
          message:
            "Un administrateur a réinitialisé votre mot de passe. Si vous n'êtes pas à l'origine de cette demande, contactez-le.",
        });
      }
      if (dto.active === true && wasActive === false) {
        await this.notifications.notifyUser(user.id, {
          type: 'ACCOUNT_ACTIVATED',
          level: 'info',
          title: 'Votre compte a été activé',
          message:
            'Un administrateur a validé votre compte : vous pouvez utiliser la plateforme.',
          link: '/dashboard',
        });
        emailStatus = await this.mail.accountActivated(user);
      }
    }
    return { ...this.users.toPublic(user), emailStatus };
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() admin: PublicUser,
    @Ip() ip: string,
  ) {
    if (id === admin.id) {
      throw new ForbiddenException(
        'Vous ne pouvez pas supprimer votre propre compte',
      );
    }
    const user = await this.users.remove(id);
    this.logger.log(
      `Admin ${admin.email} a supprimé l'utilisateur ${user.email} (id ${user.id})`,
    );
    await this.audit.log({
      action: 'USER_DELETED',
      actorEmail: admin.email,
      targetEmail: user.email,
      ip,
    });
  }
}
