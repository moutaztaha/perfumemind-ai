import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { ElasticsearchService } from '../elasticsearch/elasticsearch.service';
import { PERFUMES_INDEX_NAME } from '../elasticsearch/index-mappings';

/**
 * Perfume data as received from the search-index queue.
 * Contains all fields that may be present in the incoming perfume document.
 */
export interface PerfumeIndexDocument {
  id: string;
  name: string;
  nameAr?: string;
  brand: string;
  perfumer?: string;
  gender?: string;
  concentration?: string;
  description?: string;
  aiSummary?: string;
  personality?: string;
  notes?: Array<{ name: string; layer: string }>;
  accords?: string[];
  categories?: string[];
  scentFamily?: string[];
  style?: string[];
  mood?: string[];
  seasons?: string[];
  scentTags?: string[];
  longevity?: number;
  projection?: number;
  sillage?: number;
  priceMin?: number;
  priceMax?: number;
  releaseYear?: number;
  dna?: {
    freshness?: number;
    aquatic?: number;
    citrus?: number;
    woody?: number;
    sweetness?: number;
    masculinity?: number;
    summer?: number;
    office?: number;
    luxuryFeel?: number;
  };
  embedding?: number[];
  thumbnailPath?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SearchIndexJobData {
  action: 'index' | 'delete';
  index?: string;
  documentId: string;
  document?: PerfumeIndexDocument | Record<string, unknown>;
}

/**
 * Worker that processes perfume data from the `search-index` queue
 * and upserts/deletes documents in Elasticsearch.
 * Validates: Requirements 8.7
 */
@Processor('search-index', { concurrency: 5 })
export class SearchIndexWorker extends WorkerHost {
  private readonly logger = new Logger(SearchIndexWorker.name);

  constructor(private readonly elasticsearchService: ElasticsearchService) {
    super();
  }

  async process(job: Job<SearchIndexJobData>): Promise<void> {
    const { action, documentId, document } = job.data;
    const index = job.data.index || PERFUMES_INDEX_NAME;

    this.logger.log(
      `Processing search-index job ${job.id}: ${action} document ${documentId} in index ${index}`,
    );

    try {
      switch (action) {
        case 'index':
          if (!document) {
            throw new Error('Document body is required for index action');
          }
          await this.indexPerfumeDocument(index, documentId, document);
          this.logger.log(`Indexed document ${documentId} in ${index}`);
          break;

        case 'delete':
          await this.elasticsearchService.deleteDocument(index, documentId);
          this.logger.log(`Deleted document ${documentId} from ${index}`);
          break;

        default:
          throw new Error(`Unknown action: ${action}`);
      }
    } catch (error) {
      this.logger.error(
        `Failed to process search-index job ${job.id}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  /**
   * Maps incoming perfume data to the Elasticsearch index schema and upserts the document.
   * Includes all searchable fields from index-mappings.ts, including embedding vectors when available.
   */
  private async indexPerfumeDocument(
    index: string,
    documentId: string,
    document: PerfumeIndexDocument | Record<string, unknown>,
  ): Promise<void> {
    const esDocument = this.mapToElasticsearchDocument(document);
    await this.elasticsearchService.indexDocument(index, documentId, esDocument);
  }

  /**
   * Maps perfume data to the Elasticsearch index schema.
   * All fields from index-mappings.ts are mapped, with optional fields omitted when not present.
   */
  private mapToElasticsearchDocument(
    document: PerfumeIndexDocument | Record<string, unknown>,
  ): Record<string, unknown> {
    const doc = document as PerfumeIndexDocument;
    const esDoc: Record<string, unknown> = {};

    // Required fields
    if (doc.id !== undefined) esDoc.id = doc.id;
    if (doc.name !== undefined) esDoc.name = doc.name;
    if (doc.brand !== undefined) esDoc.brand = doc.brand;

    // Optional text fields
    if (doc.nameAr !== undefined) esDoc.nameAr = doc.nameAr;
    if (doc.perfumer !== undefined) esDoc.perfumer = doc.perfumer;
    if (doc.gender !== undefined) esDoc.gender = doc.gender;
    if (doc.concentration !== undefined) esDoc.concentration = doc.concentration;
    if (doc.description !== undefined) esDoc.description = doc.description;
    if (doc.aiSummary !== undefined) esDoc.aiSummary = doc.aiSummary;
    if (doc.personality !== undefined) esDoc.personality = doc.personality;

    // Nested notes array
    if (doc.notes !== undefined) {
      esDoc.notes = doc.notes.map((note) => ({
        name: note.name,
        layer: note.layer,
      }));
    }

    // Array/keyword fields
    if (doc.accords !== undefined) esDoc.accords = doc.accords;
    if (doc.categories !== undefined) esDoc.categories = doc.categories;
    if (doc.scentFamily !== undefined) esDoc.scentFamily = doc.scentFamily;
    if (doc.style !== undefined) esDoc.style = doc.style;
    if (doc.mood !== undefined) esDoc.mood = doc.mood;
    if (doc.seasons !== undefined) esDoc.seasons = doc.seasons;
    if (doc.scentTags !== undefined) esDoc.scentTags = doc.scentTags;

    // Numeric fields
    if (doc.longevity !== undefined) esDoc.longevity = doc.longevity;
    if (doc.projection !== undefined) esDoc.projection = doc.projection;
    if (doc.sillage !== undefined) esDoc.sillage = doc.sillage;
    if (doc.priceMin !== undefined) esDoc.priceMin = doc.priceMin;
    if (doc.priceMax !== undefined) esDoc.priceMax = doc.priceMax;
    if (doc.releaseYear !== undefined) esDoc.releaseYear = doc.releaseYear;

    // DNA object
    if (doc.dna !== undefined) {
      esDoc.dna = {
        freshness: doc.dna.freshness ?? 0,
        aquatic: doc.dna.aquatic ?? 0,
        citrus: doc.dna.citrus ?? 0,
        woody: doc.dna.woody ?? 0,
        sweetness: doc.dna.sweetness ?? 0,
        masculinity: doc.dna.masculinity ?? 0,
        summer: doc.dna.summer ?? 0,
        office: doc.dna.office ?? 0,
        luxuryFeel: doc.dna.luxuryFeel ?? 0,
      };
    }

    // Embedding vector (dense_vector, 768 dims)
    if (doc.embedding !== undefined && Array.isArray(doc.embedding)) {
      esDoc.embedding = doc.embedding;
    }

    // Metadata fields
    if (doc.thumbnailPath !== undefined) esDoc.thumbnailPath = doc.thumbnailPath;
    if (doc.createdAt !== undefined) esDoc.createdAt = doc.createdAt;
    if (doc.updatedAt !== undefined) {
      esDoc.updatedAt = doc.updatedAt;
    } else {
      esDoc.updatedAt = new Date().toISOString();
    }

    return esDoc;
  }
}
