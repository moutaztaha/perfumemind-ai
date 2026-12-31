import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Neo4jService } from './neo4j.service';

@Injectable()
export class GraphSyncService {
  private readonly logger = new Logger(GraphSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly neo4j: Neo4jService,
  ) {}

  /**
   * Synchronizes a perfume and all its relationships to Neo4j.
   * Creates/updates the Perfume node with DNA dimensions, Brand, Notes, Accords,
   * Seasons, and PerfumeLine relationships.
   */
  async syncPerfume(perfumeId: string): Promise<void> {
    this.logger.log(`Syncing perfume ${perfumeId} to Neo4j`);

    const perfume = await this.prisma.perfume.findUnique({
      where: { id: perfumeId },
      include: {
        brand: true,
        perfumeLine: true,
        dna: true,
        notes: { include: { note: true } },
        accords: { include: { accord: true } },
        seasons: true,
      },
    });

    if (!perfume) {
      this.logger.warn(`Perfume ${perfumeId} not found in PostgreSQL`);
      return;
    }

    const session = this.neo4j.getSession();
    const tx = session.beginTransaction();

    try {
      // 1. Create/update Perfume node with DNA dimensions
      await tx.run(
        `MERGE (p:Perfume {id: $id})
         SET p.name = $name,
             p.brand = $brand,
             p.concentration = $concentration,
             p.gender = $gender,
             p.freshness = $freshness,
             p.aquatic = $aquatic,
             p.citrus = $citrus,
             p.woody = $woody,
             p.sweetness = $sweetness,
             p.masculinity = $masculinity,
             p.summer = $summer,
             p.office = $office,
             p.luxuryFeel = $luxuryFeel`,
        {
          id: perfume.id,
          name: perfume.name,
          brand: perfume.brand.name,
          concentration: perfume.concentration,
          gender: perfume.gender,
          freshness: perfume.dna ? Number(perfume.dna.freshness) : 0,
          aquatic: perfume.dna ? Number(perfume.dna.aquatic) : 0,
          citrus: perfume.dna ? Number(perfume.dna.citrus) : 0,
          woody: perfume.dna ? Number(perfume.dna.woody) : 0,
          sweetness: perfume.dna ? Number(perfume.dna.sweetness) : 0,
          masculinity: perfume.dna ? Number(perfume.dna.masculinity) : 0,
          summer: perfume.dna ? Number(perfume.dna.summer) : 0,
          office: perfume.dna ? Number(perfume.dna.office) : 0,
          luxuryFeel: perfume.dna ? Number(perfume.dna.luxuryFeel) : 0,
        },
      );

      // 2. Create Brand node and BELONGS_TO_BRAND relationship
      await tx.run(
        `MERGE (b:Brand {id: $brandId})
         SET b.name = $brandName, b.isArabic = $isArabic
         WITH b
         MATCH (p:Perfume {id: $perfumeId})
         MERGE (p)-[:BELONGS_TO_BRAND]->(b)`,
        {
          brandId: perfume.brand.id,
          brandName: perfume.brand.name,
          isArabic: perfume.brand.isArabic,
          perfumeId: perfume.id,
        },
      );

      // 3. Sync Note nodes and HAS_NOTE relationships
      // First remove existing HAS_NOTE relationships for this perfume
      await tx.run(
        `MATCH (p:Perfume {id: $perfumeId})-[r:HAS_NOTE]->()
         DELETE r`,
        { perfumeId: perfume.id },
      );

      for (const pn of perfume.notes) {
        await tx.run(
          `MERGE (n:Note {id: $noteId})
           SET n.name = $noteName, n.category = $category
           WITH n
           MATCH (p:Perfume {id: $perfumeId})
           MERGE (p)-[r:HAS_NOTE]->(n)
           SET r.layer = $layer, r.prominence = $prominence`,
          {
            noteId: pn.note.id,
            noteName: pn.note.name,
            category: pn.note.category || null,
            perfumeId: perfume.id,
            layer: pn.layer,
            prominence: pn.prominence || 0,
          },
        );
      }

      // 4. Sync Accord nodes and HAS_ACCORD relationships
      await tx.run(
        `MATCH (p:Perfume {id: $perfumeId})-[r:HAS_ACCORD]->()
         DELETE r`,
        { perfumeId: perfume.id },
      );

      for (const pa of perfume.accords) {
        await tx.run(
          `MERGE (a:Accord {id: $accordId})
           SET a.name = $accordName
           WITH a
           MATCH (p:Perfume {id: $perfumeId})
           MERGE (p)-[r:HAS_ACCORD]->(a)
           SET r.strength = $strength`,
          {
            accordId: pa.accord.id,
            accordName: pa.accord.name,
            perfumeId: perfume.id,
            strength: pa.strength ? Number(pa.strength) : 0,
          },
        );
      }

      // 5. Sync BEST_FOR_SEASON relationships
      await tx.run(
        `MATCH (p:Perfume {id: $perfumeId})-[r:BEST_FOR_SEASON]->()
         DELETE r`,
        { perfumeId: perfume.id },
      );

      for (const ps of perfume.seasons) {
        await tx.run(
          `MERGE (s:Season {name: $season})
           WITH s
           MATCH (p:Perfume {id: $perfumeId})
           MERGE (p)-[r:BEST_FOR_SEASON]->(s)
           SET r.score = $score`,
          {
            season: ps.season,
            perfumeId: perfume.id,
            score: Number(ps.score),
          },
        );
      }

      // 6. Sync PerfumeLine node and PART_OF_LINE relationship
      if (perfume.perfumeLine) {
        await tx.run(
          `MERGE (l:PerfumeLine {id: $lineId})
           SET l.name = $lineName
           WITH l
           MATCH (p:Perfume {id: $perfumeId})
           MERGE (p)-[:PART_OF_LINE]->(l)`,
          {
            lineId: perfume.perfumeLine.id,
            lineName: perfume.perfumeLine.name,
            perfumeId: perfume.id,
          },
        );
      } else {
        // Remove PART_OF_LINE if no longer associated
        await tx.run(
          `MATCH (p:Perfume {id: $perfumeId})-[r:PART_OF_LINE]->()
           DELETE r`,
          { perfumeId: perfume.id },
        );
      }

      await tx.commit();
      this.logger.log(`Perfume ${perfumeId} synced to Neo4j successfully`);
    } catch (error) {
      await tx.rollback();
      this.logger.error(
        `Failed to sync perfume ${perfumeId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    } finally {
      await session.close();
    }
  }

  /**
   * Synchronizes similarity relations for a perfume to Neo4j.
   * Creates SIMILAR_TO relationships with score, method, and explanation.
   */
  async syncSimilarityRelations(perfumeId: string): Promise<void> {
    this.logger.log(`Syncing similarity relations for perfume ${perfumeId}`);

    const relations = await this.prisma.similarityRelation.findMany({
      where: {
        OR: [{ fromPerfumeId: perfumeId }, { toPerfumeId: perfumeId }],
      },
    });

    if (relations.length === 0) {
      this.logger.log(`No similarity relations found for perfume ${perfumeId}`);
      return;
    }

    const session = this.neo4j.getSession();
    const tx = session.beginTransaction();

    try {
      // Remove existing SIMILAR_TO relationships for this perfume
      await tx.run(
        `MATCH (p:Perfume {id: $perfumeId})-[r:SIMILAR_TO]-()
         DELETE r`,
        { perfumeId },
      );

      for (const rel of relations) {
        await tx.run(
          `MATCH (from:Perfume {id: $fromId})
           MATCH (to:Perfume {id: $toId})
           MERGE (from)-[r:SIMILAR_TO]->(to)
           SET r.score = $score, r.method = $method, r.explanation = $explanation`,
          {
            fromId: rel.fromPerfumeId,
            toId: rel.toPerfumeId,
            score: rel.score,
            method: rel.method,
            explanation: rel.explanation || '',
          },
        );
      }

      await tx.commit();
      this.logger.log(
        `Synced ${relations.length} similarity relations for perfume ${perfumeId}`,
      );
    } catch (error) {
      await tx.rollback();
      this.logger.error(
        `Failed to sync similarity relations for ${perfumeId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    } finally {
      await session.close();
    }
  }

  /**
   * Synchronizes clone relations for a perfume to Neo4j.
   * Creates CLONE_OF relationships with confidence and source.
   */
  async syncCloneRelations(perfumeId: string): Promise<void> {
    this.logger.log(`Syncing clone relations for perfume ${perfumeId}`);

    const relations = await this.prisma.cloneRelation.findMany({
      where: {
        OR: [{ originalId: perfumeId }, { cloneId: perfumeId }],
      },
    });

    if (relations.length === 0) {
      this.logger.log(`No clone relations found for perfume ${perfumeId}`);
      return;
    }

    const session = this.neo4j.getSession();
    const tx = session.beginTransaction();

    try {
      // Remove existing CLONE_OF relationships for this perfume
      await tx.run(
        `MATCH (p:Perfume {id: $perfumeId})-[r:CLONE_OF]-()
         DELETE r`,
        { perfumeId },
      );

      for (const rel of relations) {
        await tx.run(
          `MATCH (clone:Perfume {id: $cloneId})
           MATCH (original:Perfume {id: $originalId})
           MERGE (clone)-[r:CLONE_OF]->(original)
           SET r.confidence = $confidence, r.source = $source`,
          {
            cloneId: rel.cloneId,
            originalId: rel.originalId,
            confidence: Number(rel.confidence),
            source: rel.sourceRef || '',
          },
        );
      }

      await tx.commit();
      this.logger.log(
        `Synced ${relations.length} clone relations for perfume ${perfumeId}`,
      );
    } catch (error) {
      await tx.rollback();
      this.logger.error(
        `Failed to sync clone relations for ${perfumeId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    } finally {
      await session.close();
    }
  }

  /**
   * Synchronizes extended relationships for a perfume to Neo4j.
   * Creates: SMELLS_LIKE, INSPIRED_BY, STRONGER_THAN, SWEETER_THAN,
   * FRESHER_THAN, MORE_MASCULINE_THAN, MORE_LUXURIOUS_THAN
   *
   * Extended relations are derived from DNA dimension comparisons
   * between perfumes that have similarity relations.
   */
  async syncExtendedRelations(perfumeId: string): Promise<void> {
    this.logger.log(`Syncing extended relations for perfume ${perfumeId}`);

    const perfume = await this.prisma.perfume.findUnique({
      where: { id: perfumeId },
      include: { dna: true },
    });

    if (!perfume || !perfume.dna) {
      this.logger.log(
        `Perfume ${perfumeId} has no DNA data, skipping extended relations`,
      );
      return;
    }

    // Get similarity relations to find related perfumes
    const similarRelations = await this.prisma.similarityRelation.findMany({
      where: {
        OR: [{ fromPerfumeId: perfumeId }, { toPerfumeId: perfumeId }],
      },
    });

    const relatedPerfumeIds = similarRelations.map((r) =>
      r.fromPerfumeId === perfumeId ? r.toPerfumeId : r.fromPerfumeId,
    );

    if (relatedPerfumeIds.length === 0) {
      return;
    }

    // Fetch DNA data for related perfumes
    const relatedPerfumes = await this.prisma.perfume.findMany({
      where: { id: { in: relatedPerfumeIds } },
      include: { dna: true },
    });

    const session = this.neo4j.getSession();
    const tx = session.beginTransaction();

    try {
      // Remove existing extended relationships for this perfume
      const extendedRelTypes = [
        'SMELLS_LIKE',
        'INSPIRED_BY',
        'STRONGER_THAN',
        'SWEETER_THAN',
        'FRESHER_THAN',
        'MORE_MASCULINE_THAN',
        'MORE_LUXURIOUS_THAN',
      ];

      for (const relType of extendedRelTypes) {
        await tx.run(
          `MATCH (p:Perfume {id: $perfumeId})-[r:${relType}]-()
           DELETE r`,
          { perfumeId },
        );
      }

      const currentDna = perfume.dna;

      for (const related of relatedPerfumes) {
        if (!related.dna) continue;

        const relatedDna = related.dna;

        // SMELLS_LIKE: high similarity (from similarity relations with score >= 80)
        const simRel = similarRelations.find(
          (r) =>
            (r.fromPerfumeId === perfumeId && r.toPerfumeId === related.id) ||
            (r.toPerfumeId === perfumeId && r.fromPerfumeId === related.id),
        );
        if (simRel && simRel.score >= 80) {
          await tx.run(
            `MATCH (from:Perfume {id: $fromId})
             MATCH (to:Perfume {id: $toId})
             MERGE (from)-[r:SMELLS_LIKE]->(to)
             SET r.confidence = $confidence`,
            {
              fromId: perfumeId,
              toId: related.id,
              confidence: simRel.score / 100,
            },
          );
        }

        // INSPIRED_BY: from clone relations (handled separately, but also add here for completeness)
        const cloneRel = await this.prisma.cloneRelation.findFirst({
          where: { cloneId: perfumeId, originalId: related.id },
        });
        if (cloneRel) {
          await tx.run(
            `MATCH (from:Perfume {id: $fromId})
             MATCH (to:Perfume {id: $toId})
             MERGE (from)-[r:INSPIRED_BY]->(to)
             SET r.confidence = $confidence, r.source = $source`,
            {
              fromId: perfumeId,
              toId: related.id,
              confidence: Number(cloneRel.confidence),
              source: cloneRel.sourceRef || '',
            },
          );
        }

        // DNA dimension comparisons (delta > 0.2 threshold for meaningful difference)
        const sweetDelta =
          Number(currentDna.sweetness) - Number(relatedDna.sweetness);
        if (sweetDelta > 0.2) {
          await tx.run(
            `MATCH (from:Perfume {id: $fromId})
             MATCH (to:Perfume {id: $toId})
             MERGE (from)-[r:SWEETER_THAN]->(to)
             SET r.delta = $delta`,
            { fromId: perfumeId, toId: related.id, delta: sweetDelta },
          );
        }

        const freshDelta =
          Number(currentDna.freshness) - Number(relatedDna.freshness);
        if (freshDelta > 0.2) {
          await tx.run(
            `MATCH (from:Perfume {id: $fromId})
             MATCH (to:Perfume {id: $toId})
             MERGE (from)-[r:FRESHER_THAN]->(to)
             SET r.delta = $delta`,
            { fromId: perfumeId, toId: related.id, delta: freshDelta },
          );
        }

        const mascDelta =
          Number(currentDna.masculinity) - Number(relatedDna.masculinity);
        if (mascDelta > 0.2) {
          await tx.run(
            `MATCH (from:Perfume {id: $fromId})
             MATCH (to:Perfume {id: $toId})
             MERGE (from)-[r:MORE_MASCULINE_THAN]->(to)
             SET r.delta = $delta`,
            { fromId: perfumeId, toId: related.id, delta: mascDelta },
          );
        }

        const luxDelta =
          Number(currentDna.luxuryFeel) - Number(relatedDna.luxuryFeel);
        if (luxDelta > 0.2) {
          await tx.run(
            `MATCH (from:Perfume {id: $fromId})
             MATCH (to:Perfume {id: $toId})
             MERGE (from)-[r:MORE_LUXURIOUS_THAN]->(to)
             SET r.delta = $delta`,
            { fromId: perfumeId, toId: related.id, delta: luxDelta },
          );
        }

        // STRONGER_THAN: based on projection/sillage (using overall "strength" from multiple dimensions)
        const strengthCurrent =
          (Number(currentDna.woody) + Number(currentDna.sweetness)) / 2;
        const strengthRelated =
          (Number(relatedDna.woody) + Number(relatedDna.sweetness)) / 2;
        const strengthDelta = strengthCurrent - strengthRelated;
        if (strengthDelta > 0.2) {
          await tx.run(
            `MATCH (from:Perfume {id: $fromId})
             MATCH (to:Perfume {id: $toId})
             MERGE (from)-[r:STRONGER_THAN]->(to)
             SET r.dimension = $dimension, r.delta = $delta`,
            {
              fromId: perfumeId,
              toId: related.id,
              dimension: 'overall',
              delta: strengthDelta,
            },
          );
        }
      }

      await tx.commit();
      this.logger.log(
        `Synced extended relations for perfume ${perfumeId}`,
      );
    } catch (error) {
      await tx.rollback();
      this.logger.error(
        `Failed to sync extended relations for ${perfumeId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    } finally {
      await session.close();
    }
  }

  /**
   * Full synchronization: syncs perfume node, all core relationships,
   * similarity, clone, and extended relations.
   */
  async fullSync(perfumeId: string): Promise<void> {
    await this.syncPerfume(perfumeId);
    await this.syncSimilarityRelations(perfumeId);
    await this.syncCloneRelations(perfumeId);
    await this.syncExtendedRelations(perfumeId);
  }
}
