export default () => ({
  port: parseInt(process.env.API_PORT || '3000', 10),
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
  },
  database: {
    url: process.env.DATABASE_URL || 'postgresql://perfumemind:perfumemind@localhost:5432/perfumemind',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },
  neo4j: {
    uri: process.env.NEO4J_URI || 'bolt://localhost:7687',
    username: process.env.NEO4J_USERNAME || 'neo4j',
    password: process.env.NEO4J_PASSWORD || 'perfumemind',
  },
  elasticsearch: {
    node: process.env.ELASTICSEARCH_NODE || 'http://localhost:9200',
    username: process.env.ELASTICSEARCH_USERNAME || 'elastic',
    password: process.env.ELASTICSEARCH_PASSWORD || 'perfumemind',
  },
  nvidia: {
    apiKey: process.env.NVIDIA_API_KEY || '',
    baseUrl: process.env.NVIDIA_API_BASE_URL || 'https://integrate.api.nvidia.com/v1',
  },
  storage: {
    basePath: process.env.STORAGE_BASE_PATH || '/storage/perfumes',
  },
  encryptionKey: process.env.ENCRYPTION_KEY,
  services: {
    searchService: process.env.SEARCH_SERVICE_URL || 'http://search-service:4004',
    aiAnalysisService: process.env.AI_ANALYSIS_SERVICE_URL || 'http://ai-analysis-service:4002',
  },
});
