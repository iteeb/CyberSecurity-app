import { Controller, Get } from '@nestjs/common';
import { SegmentationService } from './segmentation.service';

// accessible à tout utilisateur connecté (le garde global exige un token)
@Controller('segmentation')
export class SegmentationController {
  constructor(private readonly segmentation: SegmentationService) {}

  @Get()
  get() {
    return this.segmentation.get();
  }
}
