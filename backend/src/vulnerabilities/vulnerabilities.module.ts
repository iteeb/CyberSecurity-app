import { Module } from '@nestjs/common';
import { VulnerabilitiesService } from './vulnerabilities.service';
import {
  DashboardController,
  VulnerabilitiesController,
} from './vulnerabilities.controller';

@Module({
  controllers: [VulnerabilitiesController, DashboardController],
  providers: [VulnerabilitiesService],
  exports: [VulnerabilitiesService],
})
export class VulnerabilitiesModule {}
