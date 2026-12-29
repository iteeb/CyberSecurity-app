import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';

@Injectable()
export class SegmentationService {
  private cache: unknown;

  // segmentation.json est produit par ml-service/tools/build_segmentation.py (même pipeline que le notebook de data mining)
  get() {
    if (!this.cache) {
      const file = join(
        process.cwd(),
        process.env.DATA_DIR ?? '../data',
        'segmentation.json',
      );
      try {
        this.cache = JSON.parse(readFileSync(file, 'utf-8')) as unknown;
      } catch {
        throw new ServiceUnavailableException(
          'Résultats de segmentation indisponibles',
        );
      }
    }
    return this.cache;
  }
}
