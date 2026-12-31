import { Test, TestingModule } from '@nestjs/testing';
import { GraphSyncService } from './graph-sync.service';
import { PrismaService } from '../../prisma/prisma.service';
import { Neo4jService } from './neo4j.service';

describe('GraphSyncService', () => {
  let service: GraphSyncService;
  let prisma: jest.Mocked<PrismaService>;
  let neo4j: jest.Mocked<Neo4jService>;

  const mockTx = {
    run: jest.fn().mockResolvedValue({ records: [] }),
    commit: jest.fn().mockResolvedValue(undefined),
    rollback: jest.fn().mockResolvedValue(undefined),
  };

  const mockSession = {
    beginTransaction: jest.fn().mockReturnValue(mockTx),
    close: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GraphSyncService,
        {
          provide: PrismaService,
          useValue: {
            perfume: {
              findUnique: jest.fn(),
            },
            similarityRelation: {
              findMany: jest.fn(),
            },
            cloneRelation: {
              findMany: jest.fn(),
              findFirst: jest.fn(),
            },
          },
        },
        {
          provide: Neo4jService,
          useValue: {
            getSession: jest.fn().mockReturnValue(mockSession),
            runQuery: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<GraphSyncService>(GraphSyncService);
    prisma = module.get(PrismaService);
    neo4j = module.get(Neo4jService);

    jest.clearAllMocks();
    mockSession.beginTransaction.mockReturnValue(mockTx);
  });

  describe('syncPerfume', () => {
    it('should skip sync when perfume not found', async () => {
      (prisma.perfume.findUnique as jest.Mock).mockResolvedValue(null);

      await service.syncPerfume('non-existent-id');

      expect(neo4j.getSession).not.toHaveBeenCalled();
    });

    it('should create perfume node with DNA dimensions and relationships', async () => {
      const mockPerfume = {
        id: 'perfume-1',
        name: 'Bleu de Chanel',
        concentration: 'EDP',
        gender: 'MASCULINE',
        brand: { id: 'brand-1', name: 'Chanel', isArabic: false },
        perfumeLine: null,
        dna: {
          freshness: 0.8,
          aquatic: 0.5,
          citrus: 0.7,
          woody: 0.6,
          sweetness: 0.3,
          masculinity: 0.9,
          summer: 0.7,
          office: 0.8,
          luxuryFeel: 0.9,
        },
        notes: [
          {
            note: { id: 'note-1', name: 'Bergamot', category: 'citrus' },
            layer: 'TOP',
            prominence: 8,
          },
        ],
        accords: [
          {
            accord: { id: 'accord-1', name: 'Woody' },
            strength: 0.75,
          },
        ],
        seasons: [{ season: 'SUMMER', score: 0.85 }],
      };

      (prisma.perfume.findUnique as jest.Mock).mockResolvedValue(mockPerfume);

      await service.syncPerfume('perfume-1');

      expect(neo4j.getSession).toHaveBeenCalled();
      expect(mockTx.commit).toHaveBeenCalled();
      expect(mockTx.rollback).not.toHaveBeenCalled();
      // Verify Perfume node creation (first call)
      expect(mockTx.run).toHaveBeenCalledWith(
        expect.stringContaining('MERGE (p:Perfume {id: $id})'),
        expect.objectContaining({
          id: 'perfume-1',
          name: 'Bleu de Chanel',
          brand: 'Chanel',
        }),
      );
      // Verify Brand node creation
      expect(mockTx.run).toHaveBeenCalledWith(
        expect.stringContaining('MERGE (b:Brand {id: $brandId})'),
        expect.objectContaining({
          brandId: 'brand-1',
          brandName: 'Chanel',
        }),
      );
    });

    it('should sync perfume line when present', async () => {
      const mockPerfume = {
        id: 'perfume-2',
        name: 'Sauvage EDP',
        concentration: 'EDP',
        gender: 'MASCULINE',
        brand: { id: 'brand-2', name: 'Dior', isArabic: false },
        perfumeLine: { id: 'line-1', name: 'Sauvage' },
        dna: null,
        notes: [],
        accords: [],
        seasons: [],
      };

      (prisma.perfume.findUnique as jest.Mock).mockResolvedValue(mockPerfume);

      await service.syncPerfume('perfume-2');

      expect(mockTx.run).toHaveBeenCalledWith(
        expect.stringContaining('MERGE (l:PerfumeLine {id: $lineId})'),
        expect.objectContaining({
          lineId: 'line-1',
          lineName: 'Sauvage',
        }),
      );
    });

    it('should rollback transaction on error', async () => {
      const mockPerfume = {
        id: 'perfume-3',
        name: 'Test',
        concentration: 'EDT',
        gender: 'UNISEX',
        brand: { id: 'brand-3', name: 'Test Brand', isArabic: false },
        perfumeLine: null,
        dna: null,
        notes: [],
        accords: [],
        seasons: [],
      };

      (prisma.perfume.findUnique as jest.Mock).mockResolvedValue(mockPerfume);
      mockTx.run.mockRejectedValueOnce(new Error('Neo4j connection failed'));

      await expect(service.syncPerfume('perfume-3')).rejects.toThrow(
        'Neo4j connection failed',
      );
      expect(mockTx.rollback).toHaveBeenCalled();
    });
  });

  describe('syncSimilarityRelations', () => {
    it('should skip when no relations found', async () => {
      (prisma.similarityRelation.findMany as jest.Mock).mockResolvedValue([]);

      await service.syncSimilarityRelations('perfume-1');

      expect(neo4j.getSession).not.toHaveBeenCalled();
    });

    it('should create SIMILAR_TO relationships', async () => {
      const mockRelations = [
        {
          fromPerfumeId: 'perfume-1',
          toPerfumeId: 'perfume-2',
          score: 85,
          method: 'HYBRID',
          explanation: 'Both share citrus and woody notes',
        },
      ];

      (prisma.similarityRelation.findMany as jest.Mock).mockResolvedValue(
        mockRelations,
      );

      await service.syncSimilarityRelations('perfume-1');

      expect(mockTx.run).toHaveBeenCalledWith(
        expect.stringContaining('MERGE (from)-[r:SIMILAR_TO]->(to)'),
        expect.objectContaining({
          fromId: 'perfume-1',
          toId: 'perfume-2',
          score: 85,
          method: 'HYBRID',
        }),
      );
      expect(mockTx.commit).toHaveBeenCalled();
    });
  });

  describe('syncCloneRelations', () => {
    it('should skip when no relations found', async () => {
      (prisma.cloneRelation.findMany as jest.Mock).mockResolvedValue([]);

      await service.syncCloneRelations('perfume-1');

      expect(neo4j.getSession).not.toHaveBeenCalled();
    });

    it('should create CLONE_OF relationships', async () => {
      const mockRelations = [
        {
          cloneId: 'perfume-1',
          originalId: 'perfume-2',
          confidence: 0.92,
          sourceRef: 'fragrantica.com',
        },
      ];

      (prisma.cloneRelation.findMany as jest.Mock).mockResolvedValue(
        mockRelations,
      );

      await service.syncCloneRelations('perfume-1');

      expect(mockTx.run).toHaveBeenCalledWith(
        expect.stringContaining('MERGE (clone)-[r:CLONE_OF]->(original)'),
        expect.objectContaining({
          cloneId: 'perfume-1',
          originalId: 'perfume-2',
          confidence: 0.92,
          source: 'fragrantica.com',
        }),
      );
      expect(mockTx.commit).toHaveBeenCalled();
    });
  });

  describe('fullSync', () => {
    it('should call all sync methods in sequence', async () => {
      const syncPerfumeSpy = jest
        .spyOn(service, 'syncPerfume')
        .mockResolvedValue(undefined);
      const syncSimilaritySpy = jest
        .spyOn(service, 'syncSimilarityRelations')
        .mockResolvedValue(undefined);
      const syncCloneSpy = jest
        .spyOn(service, 'syncCloneRelations')
        .mockResolvedValue(undefined);
      const syncExtendedSpy = jest
        .spyOn(service, 'syncExtendedRelations')
        .mockResolvedValue(undefined);

      await service.fullSync('perfume-1');

      expect(syncPerfumeSpy).toHaveBeenCalledWith('perfume-1');
      expect(syncSimilaritySpy).toHaveBeenCalledWith('perfume-1');
      expect(syncCloneSpy).toHaveBeenCalledWith('perfume-1');
      expect(syncExtendedSpy).toHaveBeenCalledWith('perfume-1');
    });
  });
});
