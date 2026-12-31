import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ElasticsearchService } from './elasticsearch.service';
import { PERFUMES_INDEX_NAME, PERFUMES_INDEX_SETTINGS } from './index-mappings';

/**
 * Service responsible for creating and managing the Elasticsearch `perfumes` index.
 * On module initialization, checks if the index exists and creates it with the
 * configured settings and mappings if it does not.
 */
@Injectable()
export class IndexSetupService implements OnModuleInit {
  private readonly logger = new Logger(IndexSetupService.name);

  constructor(private readonly elasticsearchService: ElasticsearchService) {}

  async onModuleInit() {
    await this.ensureIndex();
  }

  /**
   * Ensures the perfumes index exists with the correct settings and mappings.
   * Creates the index if it doesn't exist, or updates mappings if it does.
   */
  async ensureIndex(): Promise<void> {
    try {
      const exists = await this.elasticsearchService.indexExists(PERFUMES_INDEX_NAME);

      if (!exists) {
        await this.createIndex();
      } else {
        await this.updateMappings();
      }
    } catch (error) {
      this.logger.error(
        'Failed to ensure perfumes index',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Creates the perfumes index with full settings and mappings.
   */
  private async createIndex(): Promise<void> {
    try {
      await this.elasticsearchService.createIndex(PERFUMES_INDEX_NAME, PERFUMES_INDEX_SETTINGS);
      this.logger.log(`Created Elasticsearch index: ${PERFUMES_INDEX_NAME}`);
    } catch (error) {
      this.logger.error(
        `Failed to create index: ${PERFUMES_INDEX_NAME}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Updates mappings on an existing index to add any new fields.
   * Note: Existing field mappings cannot be changed, only new fields can be added.
   */
  private async updateMappings(): Promise<void> {
    try {
      const client = this.elasticsearchService.getClient();
      await client.indices.putMapping({
        index: PERFUMES_INDEX_NAME,
        body: PERFUMES_INDEX_SETTINGS.mappings as Record<string, unknown>,
      });
      this.logger.log(`Updated mappings for index: ${PERFUMES_INDEX_NAME}`);
    } catch (error) {
      this.logger.warn(
        `Failed to update mappings for index: ${PERFUMES_INDEX_NAME}. This may be expected if no new fields were added.`,
        error instanceof Error ? error.message : String(error),
      );
    }
  }
}
