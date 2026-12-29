import { Controller, Get, Header, Ip, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { CurrentUser } from '../auth/decorators';
import type { PublicUser } from '../users/users.service';
import { PRIORITY_LEVELS, type PriorityLevel } from './recommendation.rules';
import { RecommendationsService } from './recommendations.service';

class RecoFilterDto {
  @IsOptional() @IsIn([...PRIORITY_LEVELS]) priority?: PriorityLevel;
  @IsOptional() @IsString() @MaxLength(100) vendor?: string;
}

class RecoListDto extends RecoFilterDto {
  @Type(() => Number) @IsInt() @Min(1) page: number = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize: number = 10;
}

// accessible à tout utilisateur connecté (administrateur ou responsable sécurité)
@Controller('recommendations')
export class RecommendationsController {
  constructor(
    private readonly reco: RecommendationsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@Query() q: RecoListDto) {
    const { page, pageSize, ...filter } = q;
    return this.reco.list(filter, page, pageSize);
  }

  // export du rapport (toutes les lignes du filtre, sans pagination) ; chaque export est journalisé
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header(
    'Content-Disposition',
    'attachment; filename="recommandations-cybersec.csv"',
  )
  @Get('export')
  async export(
    @Query() q: RecoFilterDto,
    @CurrentUser() user: PublicUser,
    @Ip() ip: string,
  ) {
    const { csv, count } = this.reco.exportCsv(q);
    await this.audit.log({
      action: 'REPORT_EXPORTED',
      actorEmail: user.email,
      ip,
      details: `${count} ligne(s) · priorité=${q.priority ?? 'toutes'} · éditeur=${q.vendor ?? 'tous'}`,
    });
    return csv;
  }
}
