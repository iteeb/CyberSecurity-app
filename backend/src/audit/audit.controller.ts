import { Controller, Delete, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Roles } from '../auth/decorators';
import { AUDIT_ACTIONS } from './audit-log.entity';
import { AuditService } from './audit.service';

class AuditQueryDto {
  @IsOptional() @IsIn([...AUDIT_ACTIONS]) action?: string;
  @Type(() => Number) @IsInt() @Min(1) page: number = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize: number = 20;
}

// lecture seule, réservée aux administrateurs
@Roles('admin')
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(@Query() q: AuditQueryDto) {
    return this.audit.list(q);
  }

  @Delete()
  clear(@Query('action') action?: string) {
    return this.audit.clear(action || undefined);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.audit.remove(id);
  }
}