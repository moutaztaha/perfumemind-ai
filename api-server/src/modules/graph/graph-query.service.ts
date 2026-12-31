import { Injectable, Logger } from '@nestjs/common';
import { Neo4jService } from './neo4j.service';

export interface PerfumeNode {
  id: string;
  name: string;
  brand: string;
  type: string;
}

export interface Relationship {
  from: string;
  to: string;
  type: string;
  score?: number;
  confidence?: number;
  explanation?: string;
}

export interface GraphResult {
  nodes: PerfumeNode[];
  relationships: Relationship[];
}

interface CacheEntry {
  data: GraphResult;
  timestamp: number;
}

@Injectable()
export class GraphQueryService {
  private readonly logger = new Logger(GraphQueryService.name);
  private readonly cache = new Map<string, CacheEntry>();
  private readonly CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
  private readonly MAX_RETRIES = 3;
  private readonly BASE_DELAY_MS = 1000;

  constructor(private readonly neo4j: Neo4jService) {}

  /**
   * Retrieves the relationship graph for a perfume with retry logic and caching.
   * Traverses up to maxDepth hops and returns at most maxNodes nodes.
   */
  async getRelationshipGraph(
    perfumeId: string,
    maxDepth = 5,
    maxNodes = 50,
  ): Promise<GraphResult> {
    // Clamp values to allowed maximums
    const depth = Math.min(Math.max(1, maxDepth), 5);
    const limit = Math.min(Math.max(1, maxNodes), 50);

    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
      try {
        const result = await this.queryGraph(perfumeId, depth, limit);
        this.setCacheEntry(perfumeId, result);
        return result;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        this.logger.warn(
          `Graph query attempt ${attempt}/${this.MAX_RETRIES} failed for perfume ${perfumeId}: ${lastError.message}`,
        );

        if (attempt < this.MAX_RETRIES) {
          const delay = this.BASE_DELAY_MS * Math.pow(2, attempt - 1);
          await this.sleep(delay);
        }
      }
    }

    // All retries failed — serve cached data if available
    const cached = this.getCacheEntry(perfumeId);
    if (cached) {
      this.logger.warn(
        `All retries failed for perfume ${perfumeId}. Serving cached data.`,
      );
      return cached;
    }

    this.logger.error(
      `All retries failed for perfume ${perfumeId} and no cached data available.`,
    );
    throw lastError ?? new Error('Graph query failed');
  }

  private async queryGraph(
    perfumeId: string,
    depth: number,
    limit: number,
  ): Promise<GraphResult> {
    // Use a variable-length path pattern to traverse relationships up to `depth` hops.
    // We collect distinct nodes and relationships from the traversal.
    const cypher = `
      MATCH path = (start:Perfume {id: $perfumeId})-[*1..${depth}]-(connected)
      WHERE connected:Perfume OR connected:Note OR connected:Accord OR connected:Brand OR connected:PerfumeLine OR connected:Season
      WITH DISTINCT connected, relationships(path) AS rels
      LIMIT $limit
      RETURN connected, rels
    `;

    const result = await this.neo4j.runQuery(cypher, {
      perfumeId,
      limit: Number(limit),
    });

    const nodesMap = new Map<string, PerfumeNode>();
    const relationshipsSet = new Map<string, Relationship>();

    // Add the starting perfume node
    const startResult = await this.neo4j.runQuery(
      `MATCH (p:Perfume {id: $perfumeId}) RETURN p`,
      { perfumeId },
    );

    if (startResult.records.length > 0) {
      const startNode = startResult.records[0].get('p');
      nodesMap.set(startNode.properties.id, {
        id: startNode.properties.id,
        name: startNode.properties.name,
        brand: startNode.properties.brand || '',
        type: 'Perfume',
      });
    }

    for (const record of result.records) {
      const connectedNode = record.get('connected');
      const rels = record.get('rels');

      // Determine node type from labels
      const labels: string[] = connectedNode.labels || [];
      const nodeType = labels[0] || 'Unknown';
      const props = connectedNode.properties;

      const nodeId = props.id || props.name || String(connectedNode.identity);
      nodesMap.set(nodeId, {
        id: nodeId,
        name: props.name || '',
        brand: props.brand || '',
        type: nodeType,
      });

      // Process relationships from the path
      if (Array.isArray(rels)) {
        for (const rel of rels) {
          const relType = rel.type;
          const relProps = rel.properties || {};
          const startId = rel.start?.toString() || '';
          const endId = rel.end?.toString() || '';
          const relKey = `${startId}-${relType}-${endId}`;

          if (!relationshipsSet.has(relKey)) {
            relationshipsSet.set(relKey, {
              from: startId,
              to: endId,
              type: relType,
              score: relProps.score != null ? Number(relProps.score) : undefined,
              confidence:
                relProps.confidence != null
                  ? Number(relProps.confidence)
                  : undefined,
              explanation: relProps.explanation || undefined,
            });
          }
        }
      }
    }

    // Resolve internal Neo4j node IDs to our application IDs for relationships
    // Build a mapping from Neo4j internal identity to application ID
    const identityToIdMap = new Map<string, string>();

    if (startResult.records.length > 0) {
      const startNode = startResult.records[0].get('p');
      identityToIdMap.set(
        startNode.identity.toString(),
        startNode.properties.id,
      );
    }

    for (const record of result.records) {
      const connectedNode = record.get('connected');
      const props = connectedNode.properties;
      const nodeId = props.id || props.name || String(connectedNode.identity);
      identityToIdMap.set(connectedNode.identity.toString(), nodeId);
    }

    // Remap relationship from/to using identity map
    const relationships: Relationship[] = [];
    for (const rel of relationshipsSet.values()) {
      relationships.push({
        ...rel,
        from: identityToIdMap.get(rel.from) || rel.from,
        to: identityToIdMap.get(rel.to) || rel.to,
      });
    }

    const nodes = Array.from(nodesMap.values()).slice(0, limit);

    return { nodes, relationships };
  }

  private setCacheEntry(perfumeId: string, data: GraphResult): void {
    this.cache.set(perfumeId, { data, timestamp: Date.now() });
  }

  private getCacheEntry(perfumeId: string): GraphResult | null {
    const entry = this.cache.get(perfumeId);
    if (!entry) return null;

    // Return cached data even if expired when used as fallback
    return entry.data;
  }

  /**
   * Cleans up expired cache entries. Can be called periodically.
   */
  cleanExpiredCache(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > this.CACHE_TTL_MS) {
        this.cache.delete(key);
      }
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
