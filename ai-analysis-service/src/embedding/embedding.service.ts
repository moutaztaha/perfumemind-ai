import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from '@elastic/elasticsearch';
import { NvidiaService } from '../nvidia/nvidia.service';
import { PerfumeContext } from '../dna/dna.interfaces';
import { PerfumeEmbeddingInput } from './embedding.interfaces';

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private readonly esClient: Client;
  private readonly esIndex: string;

  constructor(
    private readonly nvidiaService: NvidiaService,
    private readonly configService: ConfigService,
  ) {
    const esNode =
      this.configService.get<string>('ELASTICSEARCH_URL') ||
      'http://localhost:9200';
    this.esIndex =
      this.configService.get<string>('ELASTICSEARCH_PERFUME_INDEX') ||
      'perfumes';

    this.esClient = new Client({ node: esNode });
  }

  /**
   * Generate a 768-dimension embedding for a perfume based on its available data sources.
   *
   * Counts available sources:
   * - name (1 source if present)
   * - brand (1 source if present)
   * - notes (1 source if any notes exist across top/middle/base)
   * - accords (1 source if any accords exist)
   * - AI summary (1 source if present)
   * - personality (1 source if present)
   * - reviews (each review counts as 1 source, up to 5)
   *
   * If fewer than 3 sources are available, returns null (pending enrichment).
   *
   * Validates: Requirements 5.6, 5.7, 5.8, 12.4
   */
  async generatePerfumeEmbedding(
    perfumeData: PerfumeEmbeddingInput,
  ): Promise<number[] | null> {
    const sources = this.gatherTextSources(perfumeData);
    const sourceCount = sources.length;

    this.logger.debug(
      `Perfume ${perfumeData.id}: ${sourceCount} data sources available for embedding`,
    );

    // Skip embedding if < 3 data sources available; mark as pending enrichment
    if (sourceCount < 3) {
      this.logger.log(
        `Perfume ${perfumeData.id}: Skipping embedding generation (${sourceCount} sources < 3 minimum). Marked as pending enrichment.`,
      );
      return null;
    }

    // Construct composite text from all sources
    const compositeText = sources.join(' | ');

    this.logger.debug(
      `Generating embedding for perfume ${perfumeData.id} with ${sourceCount} sources (${compositeText.length} chars)`,
    );

    try {
      // Call NVIDIA embedding API (nv-embedqa-e5-v5) for 768-dim vector
      const response = await this.nvidiaService.generateEmbedding({
        model: 'nvidia/nv-embedqa-e5-v5',
        input: compositeText,
      });

      const embedding = response.data[0]?.embedding;

      if (!embedding || embedding.length !== 768) {
        this.logger.error(
          `Perfume ${perfumeData.id}: Invalid embedding response - expected 768 dimensions, got ${embedding?.length ?? 0}`,
        );
        return null;
      }

      this.logger.log(
        `Perfume ${perfumeData.id}: Successfully generated 768-dim embedding from ${sourceCount} sources`,
      );

      return embedding;
    } catch (error) {
      this.logger.error(
        `Perfume ${perfumeData.id}: Embedding generation failed: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Store the embedding vector in the Elasticsearch dense_vector field.
   *
   * Updates the perfume document in Elasticsearch with the embedding.
   */
  async storeEmbedding(
    perfumeId: string,
    embedding: number[],
  ): Promise<void> {
    try {
      await this.esClient.update({
        index: this.esIndex,
        id: perfumeId,
        body: {
          doc: {
            embedding,
          },
          doc_as_upsert: true,
        },
      });

      this.logger.log(
        `Perfume ${perfumeId}: Embedding stored in Elasticsearch (${embedding.length} dimensions)`,
      );
    } catch (error) {
      this.logger.error(
        `Perfume ${perfumeId}: Failed to store embedding in Elasticsearch: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Gather text sources from perfume data for composite embedding input.
   * Supports both English and Arabic text.
   *
   * Each source is counted individually:
   * - name: 1 source
   * - brand: 1 source
   * - notes (all layers combined): 1 source
   * - accords: 1 source
   * - AI summary: 1 source
   * - personality: 1 source
   * - reviews: each review counts as 1 source (up to 5)
   */
  private gatherTextSources(perfumeData: PerfumeEmbeddingInput): string[] {
    const sources: string[] = [];

    // Name (1 source)
    if (perfumeData.name && perfumeData.name.trim().length > 0) {
      sources.push(`Name: ${perfumeData.name.trim()}`);
    }

    // Brand (1 source)
    if (perfumeData.brand && perfumeData.brand.trim().length > 0) {
      sources.push(`Brand: ${perfumeData.brand.trim()}`);
    }

    // Notes - all layers combined count as 1 source
    const allNotes = [
      ...(perfumeData.notes?.top || []),
      ...(perfumeData.notes?.middle || []),
      ...(perfumeData.notes?.base || []),
    ].filter((n) => n && n.trim().length > 0);

    if (allNotes.length > 0) {
      const topNotes = (perfumeData.notes?.top || []).join(', ');
      const middleNotes = (perfumeData.notes?.middle || []).join(', ');
      const baseNotes = (perfumeData.notes?.base || []).join(', ');

      const noteParts: string[] = [];
      if (topNotes) noteParts.push(`Top: ${topNotes}`);
      if (middleNotes) noteParts.push(`Middle: ${middleNotes}`);
      if (baseNotes) noteParts.push(`Base: ${baseNotes}`);

      sources.push(`Notes: ${noteParts.join('; ')}`);
    }

    // Accords (1 source)
    const accords = (perfumeData.accords || []).filter(
      (a) => a && a.trim().length > 0,
    );
    if (accords.length > 0) {
      sources.push(`Accords: ${accords.join(', ')}`);
    }

    // AI Summary (1 source)
    if (perfumeData.aiSummary && perfumeData.aiSummary.trim().length > 0) {
      sources.push(`Summary: ${perfumeData.aiSummary.trim()}`);
    }

    // Personality (1 source)
    if (perfumeData.personality && perfumeData.personality.trim().length > 0) {
      sources.push(`Personality: ${perfumeData.personality.trim()}`);
    }

    // Reviews - each counts as 1 source, up to 5
    const reviews = (perfumeData.reviews || [])
      .filter((r) => r && r.trim().length > 0)
      .slice(0, 5);

    for (const review of reviews) {
      sources.push(`Review: ${review.trim()}`);
    }

    return sources;
  }

  /**
   * Count the number of available data sources for a perfume.
   * Useful for checking if embedding generation should proceed.
   */
  countAvailableSources(perfumeData: PerfumeEmbeddingInput): number {
    return this.gatherTextSources(perfumeData).length;
  }
}
