import { Test, TestingModule } from '@nestjs/testing';
import { GraphQueryService } from './graph-query.service';
import { Neo4jService } from './neo4j.service';

describe('GraphQueryService', () => {
  let service: GraphQueryService;

  const mockNeo4jService = {
    runQuery: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GraphQueryService,
        { provide: Neo4jService, useValue: mockNeo4jService },
      ],
    }).compile();

    service = module.get<GraphQueryService>(GraphQueryService);
    mockNeo4jService.runQuery.mockReset();
  });

  describe('getRelationshipGraph', () => {
    it('should return graph data on successful query', async () => {
      // queryGraph calls: 1) traversal query, 2) start node query
      mockNeo4jService.runQuery
        .mockResolvedValueOnce({
          records: [
            {
              get: (key: string): unknown => {
                if (key === 'connected') {
                  return {
                    identity: { toString: () => '2' },
                    properties: { id: 'perfume-2', name: 'Related Perfume', brand: 'OtherBrand' },
                    labels: ['Perfume'],
                  };
                }
                if (key === 'rels') {
                  return [
                    {
                      type: 'SIMILAR_TO',
                      properties: { score: 85, explanation: 'Similar notes' },
                      start: { toString: () => '1' },
                      end: { toString: () => '2' },
                    },
                  ];
                }
                return undefined;
              },
            },
          ],
        } as any)
        .mockResolvedValueOnce({
          records: [
            {
              get: () => ({
                identity: { toString: () => '1' },
                properties: { id: 'perfume-1', name: 'Test Perfume', brand: 'TestBrand' },
                labels: ['Perfume'],
              }),
            },
          ],
        } as any);

      const result = await service.getRelationshipGraph('perfume-1', 3, 30);

      expect(result.nodes).toHaveLength(2);
      expect(result.nodes).toContainEqual({
        id: 'perfume-1',
        name: 'Test Perfume',
        brand: 'TestBrand',
        type: 'Perfume',
      });
      expect(result.nodes).toContainEqual({
        id: 'perfume-2',
        name: 'Related Perfume',
        brand: 'OtherBrand',
        type: 'Perfume',
      });
      expect(result.relationships).toHaveLength(1);
      expect(result.relationships[0]).toEqual({
        from: 'perfume-1',
        to: 'perfume-2',
        type: 'SIMILAR_TO',
        score: 85,
        confidence: undefined,
        explanation: 'Similar notes',
      });
    });

    it('should clamp maxDepth to 5', async () => {
      mockNeo4jService.runQuery.mockResolvedValue({ records: [] } as any);

      await service.getRelationshipGraph('perfume-1', 10, 50);

      const firstCall = mockNeo4jService.runQuery.mock.calls[0];
      expect(firstCall[0]).toContain('*1..5');
    });

    it('should clamp maxNodes to 50', async () => {
      mockNeo4jService.runQuery.mockResolvedValue({ records: [] } as any);

      await service.getRelationshipGraph('perfume-1', 3, 100);

      const firstCall = mockNeo4jService.runQuery.mock.calls[0];
      expect(firstCall[1]).toEqual(expect.objectContaining({ limit: 50 }));
    });

    it('should retry on failure with exponential backoff', async () => {
      // Override sleep to be instant for testing
      (service as any).sleep = () => Promise.resolve();
      const error = new Error('Neo4j connection failed');

      // First two attempts fail, third succeeds (traversal + start node)
      mockNeo4jService.runQuery
        .mockRejectedValueOnce(error)
        .mockRejectedValueOnce(error)
        .mockResolvedValueOnce({ records: [] } as any)
        .mockResolvedValueOnce({ records: [] } as any);

      const result = await service.getRelationshipGraph('perfume-1');
      expect(result).toEqual({ nodes: [], relationships: [] });
      expect(mockNeo4jService.runQuery).toHaveBeenCalledTimes(4);
    });

    it('should serve cached data when all retries fail', async () => {
      // First call succeeds to populate cache (traversal + start node)
      mockNeo4jService.runQuery
        .mockResolvedValueOnce({ records: [] } as any)
        .mockResolvedValueOnce({
          records: [{
            get: () => ({
              identity: { toString: () => '1' },
              properties: { id: 'perfume-1', name: 'Cached', brand: 'Brand' },
              labels: ['Perfume'],
            }),
          }],
        } as any);

      await service.getRelationshipGraph('perfume-1');

      // Now all retries fail - override sleep to be instant
      (service as any).sleep = () => Promise.resolve();
      mockNeo4jService.runQuery.mockImplementation(async () => {
        throw new Error('Neo4j down');
      });

      const result = await service.getRelationshipGraph('perfume-1');

      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].name).toBe('Cached');
    });

    it('should throw when all retries fail and no cache exists', async () => {
      // Override sleep to be instant
      (service as any).sleep = () => Promise.resolve();
      mockNeo4jService.runQuery.mockImplementation(async () => {
        throw new Error('Neo4j down');
      });

      await expect(
        service.getRelationshipGraph('no-cache-perfume'),
      ).rejects.toThrow('Neo4j down');
    });

    it('should use default values when maxDepth and maxNodes are not provided', async () => {
      mockNeo4jService.runQuery.mockResolvedValue({ records: [] } as any);

      await service.getRelationshipGraph('perfume-1');

      const firstCall = mockNeo4jService.runQuery.mock.calls[0];
      expect(firstCall[0]).toContain('*1..5');
      expect(firstCall[1]).toEqual(expect.objectContaining({ limit: 50 }));
    });
  });

  describe('cleanExpiredCache', () => {
    it('should remove expired cache entries', async () => {
      // Populate cache
      mockNeo4jService.runQuery.mockResolvedValue({ records: [] } as any);
      await service.getRelationshipGraph('perfume-1');

      // Reset and set up for failure
      mockNeo4jService.runQuery.mockReset();

      // Manually set the cache entry timestamp to be expired
      const cacheMap = (service as any).cache as Map<string, { data: unknown; timestamp: number }>;
      const entry = cacheMap.get('perfume-1');
      if (entry) {
        entry.timestamp = Date.now() - 6 * 60 * 1000; // 6 minutes ago
      }

      service.cleanExpiredCache();

      // Now all retries fail - should throw since cache was cleaned
      (service as any).sleep = () => Promise.resolve();
      mockNeo4jService.runQuery.mockImplementation(async () => {
        throw new Error('Neo4j down');
      });

      await expect(
        service.getRelationshipGraph('perfume-1'),
      ).rejects.toThrow('Neo4j down');
    });
  });
});
