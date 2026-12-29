import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { PublicUser, Role } from '../users/users.service';

// route accessible sans login
export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

// route réservée à certains rôles : @Roles('admin')
export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

// utilisateur connecté (rempli par le guard)
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): PublicUser => {
    return ctx.switchToHttp().getRequest<{ user: PublicUser }>().user;
  },
);
