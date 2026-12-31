import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { Neo4jService } from './neo4j.service';

const mockSession = {
  run: jest.fn().mockResolvedValue({ records: [] }),
  close: jest.fn().mockResolvedValue(undefined),
};

const mockDriver = {
  verifyConnectivity: jest.fn().mockResolvedValue(undefined),
  session: jest.fn().mockReturnValue(mockSession),
  close: jest.fn().mockResolvedValue(undefined),
};

jest.mock('neo4j-driver', () => ({
  __esModule: true,
  default: {
    driver: jest.fn().mockImplementation(() => mockDriver),
    auth: {
      basic: jest.fn().mockReturnValue({ scheme: 'basic' }),
    },
  },
}));

describe('Neo4jService', () => {
  let service: Neo4jService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        Neo4jService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: string) => {
              const config: Record<string, string> = {
                'neo4j.uri': 'bolt://localhost:7687',
                'neo4j.username': 'neo4j',
                'neo4j.password': 'testpassword',
              };
              return config[key] ?? defaultValue;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<Neo4jService>(Neo4jService);
  });

  describe('onModuleInit', () => {
    it('should connect to Neo4j and create indexes', async () => {
      await service.onModuleInit();

      expect(mockDriver.verifyConnectivity).toHaveBeenCalled();
      // 6 index creation queries
      expect(mockSession.run).toHaveBeenCalledTimes(6);
      expect(mockSession.close).toHaveBeenCalledTimes(6);
    });

    it('should create all required indexes', async () => {
      await service.onModuleInit();

      const calls = mockSession.run.mock.calls.map((c: unknown[]) => c[0]);
      expect(calls).toContain('CREATE INDEX perfume_id IF NOT EXISTS FOR (p:Perfume) ON (p.id)');
      expect(calls).toContain('CREATE INDEX perfume_name IF NOT EXISTS FOR (p:Perfume) ON (p.name)');
      expect(calls).toContain('CREATE INDEX note_name IF NOT EXISTS FOR (n:Note) ON (n.name)');
      expect(calls).toContain('CREATE INDEX brand_name IF NOT EXISTS FOR (b:Brand) ON (b.name)');
      expect(calls).toContain('CREATE INDEX accord_name IF NOT EXISTS FOR (a:Accord) ON (a.name)');
      expect(calls).toContain(
        'CREATE FULLTEXT INDEX perfume_search IF NOT EXISTS FOR (p:Perfume) ON EACH [p.name, p.brand]',
      );
    });

    it('should throw if connectivity check fails', async () => {
      mockDriver.verifyConnectivity.mockRejectedValueOnce(new Error('Connection refused'));

      await expect(service.onModuleInit()).rejects.toThrow('Connection refused');
    });
  });

  describe('onModuleDestroy', () => {
    it('should close the driver', async () => {
      await service.onModuleInit();
      await service.onModuleDestroy();

      expect(mockDriver.close).toHaveBeenCalled();
    });
  });

  describe('getSession', () => {
    it('should return a new session from the driver', async () => {
      await service.onModuleInit();
      const session = service.getSession();

      expect(mockDriver.session).toHaveBeenCalled();
      expect(session).toBe(mockSession);
    });
  });

  describe('runQuery', () => {
    it('should execute a cypher query and close the session', async () => {
      await service.onModuleInit();
      jest.clearAllMocks();

      const result = await service.runQuery('MATCH (n) RETURN n', { limit: 10 });

      expect(mockSession.run).toHaveBeenCalledWith('MATCH (n) RETURN n', { limit: 10 });
      expect(mockSession.close).toHaveBeenCalled();
      expect(result).toEqual({ records: [] });
    });

    it('should close session even if query fails', async () => {
      await service.onModuleInit();
      jest.clearAllMocks();

      mockSession.run.mockRejectedValueOnce(new Error('Query failed'));

      await expect(service.runQuery('INVALID CYPHER')).rejects.toThrow('Query failed');
      expect(mockSession.close).toHaveBeenCalled();
    });
  });
});
