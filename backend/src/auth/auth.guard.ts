import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PublicUser, Role, UsersService } from '../users/users.service';
import { IS_PUBLIC, ROLES_KEY } from './decorators';

type AuthRequest = { headers: Record<string, string | undefined>; user?: PublicUser };

// appliqué à TOUTES les routes (voir auth.module.ts)
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly users: UsersService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];

    // 1. route publique (login, inscription)
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    // 2. token « Authorization: Bearer xxx »
    const req = ctx.switchToHttp().getRequest<AuthRequest>();
    const [type, token] = (req.headers['authorization'] ?? '').split(' ');
    if (type !== 'Bearer' || !token) throw new UnauthorizedException();

    let payload: { sub: string };
    try {
      payload = await this.jwt.verifyAsync<{ sub: string }>(token);
    } catch {
      throw new UnauthorizedException();
    }

    // 3. l'utilisateur doit toujours exister et être actif (rôle relu depuis la base, pas depuis le token)
    const user = await this.users.findById(Number(payload.sub));
    if (!user || !user.active) throw new UnauthorizedException();
    req.user = this.users.toPublic(user);

    // 4. rôle autorisé ?
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    if (roles && !roles.includes(user.role)) throw new ForbiddenException();

    return true;
  }
}