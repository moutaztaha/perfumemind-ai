import { Controller, Get } from '@nestjs/common';
import { ElasticsearchService } from '../elasticsearch/elasticsearch.service';

@Controller('health')
export class HealthController {
  constructor(private readonly elasticsearchService: ElasticsearchService) {}

  @Get()
  async checkHealth() {
    const esHealth = await this.elasticsearchService.checkHealth();

    const isHealthy = esHealth.status === 'green' || esHealth.status === 'yellow';

    return {
      status: isHealthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        elasticsearch: {
          status: esHealth.status,
          clusterName: esHealth.clusterName,
        },
      },
    };
  }
}
