import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { VulnerabilitiesModule } from '../vulnerabilities/vulnerabilities.module';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';

@Module({
  imports: [VulnerabilitiesModule, AuditModule],
  controllers: [RecommendationsController],
  providers: [RecommendationsService],
  exports: [RecommendationsService],
})
export class RecommendationsModule {}
