import { Body, Controller, Get, Post } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { MlService } from './ml.service';
import { Roles } from 'src/auth/decorators';

class PredictDto {
  @IsString() @MinLength(1) @MaxLength(200) vulnerabilityName!: string;
  @IsString() @MinLength(20) @MaxLength(2000) shortDescription!: string;
}

@Controller('ml')
export class MlController {
  constructor(private readonly ml: MlService) {}

  @Post('predict')
  predict(@Body() dto: PredictDto) {
    return this.ml.predict(dto);
  }

  @Get('results')
  results() {
    return this.ml.results();
  }

  @Get('clusters')
  clusters() {
    return this.ml.clusters();
  }

  @Roles('admin')
  @Get('monitoring')
  monitoring() {
    return this.ml.monitoring();
  }
}
