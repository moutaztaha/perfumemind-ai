import { PerfumeContext } from '../dna/dna.interfaces';

/**
 * Result of the embedding generation pipeline.
 */
export interface EmbeddingGenerationResult {
  perfumeId: string;
  embedding: number[] | null;
  sourceCount: number;
  status: 'generated' | 'pending_enrichment' | 'failed';
  dimensions?: number;
}

/**
 * Extended perfume context with ID for embedding operations.
 */
export interface PerfumeEmbeddingInput extends PerfumeContext {
  id: string;
  aiSummary?: string;
  personality?: string;
}
