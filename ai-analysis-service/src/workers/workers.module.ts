import { Module } from '@nestjs/common';
import { ExtractionWorker } from './extraction.worker';
import { EmbeddingWorker } from './embedding.worker';
import { SimilarityWorker } from './similarity.worker';
import { CategorizationWorker } from './categorization.worker';
import { ExtractionModule } from '../extraction/extraction.module';
import { EmbeddingModule } from '../embedding/embedding.module';
import { CategorizationModule } from '../categorization/categorization.module';
import { SimilarityModule } from '../similarity/similarity.module';

@Module({
  imports: [ExtractionModule, EmbeddingModule, CategorizationModule, SimilarityModule],
  providers: [
    ExtractionWorker,
    EmbeddingWorker,
    SimilarityWorker,
    CategorizationWorker,
  ],
  exports: [
    ExtractionWorker,
    EmbeddingWorker,
    SimilarityWorker,
    CategorizationWorker,
  ],
})
export class WorkersModule {}
