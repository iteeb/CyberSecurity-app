import { Body, Controller, Get, Ip, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import type { PublicUser } from '../users/users.service';
import { AuthService } from './auth.service';
import { CurrentUser, Public } from './decorators';

class LoginDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(1) @MaxLength(128) password!: string;
}

class RegisterDto {
  @IsString() @MinLength(2) @MaxLength(100) fullName!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // 5 tentatives par minute et par adresse IP
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.auth.login(dto.email, dto.password, ip);
  }

  // 3 inscriptions par heure et par adresse IP ; le rôle n'est jamais choisi par le client
  @Public()
  @Throttle({ default: { limit: 3, ttl: 3_600_000 } })
  @Post('register')
  async register(@Body() dto: RegisterDto, @Ip() ip: string) {
    await this.auth.register(dto.fullName, dto.email, dto.password, ip);
    return {
      message:
        'Demande enregistrée. Un administrateur doit valider votre compte avant votre première connexion.',
    };
  }

  // utilisateur du token (sert au front pour restaurer la session)
  @Get('me')
  me(@CurrentUser() user: PublicUser) {
    return user;
  }
}
