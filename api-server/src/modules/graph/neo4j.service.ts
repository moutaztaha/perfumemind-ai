import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import neo4j, { Driver, Session, QueryResult } from 'neo4j-driver';

@Injectable()
export class Neo4jService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Neo4jService.name);
  private driver!: Driver;
  private isConnected = false;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const uri = this.configService.get<string>('neo4j.uri', 'bolt://localhost:7687');
    const username = this.configService.get<string>('neo4j.username', 'neo4j');
    const password = this.configService.get<string>('neo4j.password', 'perfumemind');

    this.driver = neo4j.driver(uri, neo4j.auth.basic(username, password));

    try {
      await this.driver.verifyConnectivity();
      this.isConnected = true;
      this.logger.log('Connected to Neo4j');
      await this.createIndexes();
    } catch (error) {
      this.logger.warn(`Failed to connect to Neo4j at ${uri}. Graph features will be disabled: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.driver) {
      await this.driver.close();
      this.logger.log('Neo4j connection closed');
    }
  }

  getSession(): Session {
    if (!this.isConnected) {
      throw new Error('Neo4j connection is not established.');
    }
    return this.driver.session();
  }

  async runQuery(cypher: string, params: Record<string, unknown> = {}): Promise<QueryResult> {
    if (!this.isConnected) {
      throw new Error('Neo4j connection is not established.');
    }
    const session = this.getSession();
    try {
      return await session.run(cypher, params);
    } finally {
      await session.close();
    }
  }

  private async createIndexes(): Promise<void> {
    const indexes = [
      'CREATE INDEX perfume_id IF NOT EXISTS FOR (p:Perfume) ON (p.id)',
      'CREATE INDEX perfume_name IF NOT EXISTS FOR (p:Perfume) ON (p.name)',
      'CREATE INDEX note_name IF NOT EXISTS FOR (n:Note) ON (n.name)',
      'CREATE INDEX brand_name IF NOT EXISTS FOR (b:Brand) ON (b.name)',
      'CREATE INDEX accord_name IF NOT EXISTS FOR (a:Accord) ON (a.name)',
      'CREATE FULLTEXT INDEX perfume_search IF NOT EXISTS FOR (p:Perfume) ON EACH [p.name, p.brand]',
    ];

    for (const indexQuery of indexes) {
      try {
        await this.runQuery(indexQuery);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Failed to create index: ${indexQuery}`, message);
      }
    }

    this.logger.log('Neo4j indexes initialized');
  }
}
