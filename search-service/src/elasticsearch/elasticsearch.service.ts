import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from '@elastic/elasticsearch';

@Injectable()
export class ElasticsearchService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ElasticsearchService.name);
  private client: Client;

  constructor(private readonly configService: ConfigService) {
    const node = this.configService.get<string>(
      'ELASTICSEARCH_URL',
      'http://localhost:9200',
    );

    this.client = new Client({
      node,
      auth: {
        username: this.configService.get<string>('ELASTICSEARCH_USERNAME', ''),
        password: this.configService.get<string>('ELASTICSEARCH_PASSWORD', ''),
      },
      maxRetries: 3,
      requestTimeout: 30000,
    });
  }

  async onModuleInit() {
    try {
      const info = await this.client.info();
      this.logger.log(
        `Connected to Elasticsearch cluster: ${info.cluster_name} (v${info.version.number})`,
      );
    } catch (error) {
      this.logger.error(
        'Failed to connect to Elasticsearch',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  async onModuleDestroy() {
    await this.client.close();
    this.logger.log('Elasticsearch client closed');
  }

  getClient(): Client {
    return this.client;
  }

  async checkHealth(): Promise<{ status: string; clusterName?: string }> {
    try {
      const health = await this.client.cluster.health();
      return {
        status: health.status,
        clusterName: health.cluster_name,
      };
    } catch (error) {
      return {
        status: 'unavailable',
      };
    }
  }

  async indexDocument(index: string, id: string, body: Record<string, unknown>): Promise<void> {
    await this.client.index({
      index,
      id,
      body,
      refresh: 'wait_for',
    });
  }

  async deleteDocument(index: string, id: string): Promise<void> {
    await this.client.delete({
      index,
      id,
      refresh: 'wait_for',
    });
  }

  async search(index: string, body: Record<string, unknown>): Promise<unknown> {
    const result = await this.client.search({
      index,
      body,
    });
    return result;
  }

  async indexExists(index: string): Promise<boolean> {
    return await this.client.indices.exists({ index });
  }

  async createIndex(index: string, settings: Record<string, unknown>): Promise<void> {
    await this.client.indices.create({
      index,
      body: settings,
    });
  }
}
