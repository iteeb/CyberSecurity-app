import { Controller, Get, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { VulnerabilitiesService } from './vulnerabilities.service';

class ListQueryDto {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']) severity?: string;
  @IsOptional() @IsString() @MaxLength(100) vendor?: string;
  @Type(() => Number) @IsInt() @Min(1) page: number = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize: number = 10;
}

class DashboardFilterDto {
  @IsOptional()
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'N/A'])
  severity?: string;
  @IsOptional() @IsString() @MaxLength(100) vendor?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}$/) monthFrom?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}$/) monthTo?: string;
}

class PriorityQueryDto extends DashboardFilterDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(50) limit: number = 10;
}

@Controller('vulnerabilities')
export class VulnerabilitiesController {
  constructor(private readonly svc: VulnerabilitiesService) {}

  @Get()
  list(@Query() q: ListQueryDto) {
    return this.svc.list(q);
  }

  @Get('vendors')
  vendors() {
    return this.svc.vendors();
  }
}

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly svc: VulnerabilitiesService) {}

  @Get('stats')
  stats(@Query() f: DashboardFilterDto) {
    return this.svc.stats(f);
  }

  @Get('priority')
  priority(@Query() q: PriorityQueryDto) {
    const { limit, ...filter } = q;
    return this.svc.priority(filter, limit);
  }
}
