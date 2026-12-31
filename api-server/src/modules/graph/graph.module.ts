import { Global, Module } from '@nestjs/common';
import { Neo4jService } from './neo4j.service';
import { GraphSyncService } from './graph-sync.service';
import { GraphSyncWorker } from './graph-sync.worker';
import { GraphQueryService } from './graph-query.service';
import { GraphController } from './graph.controller';

@Global()
@Module({
  controllers: [GraphController],
  providers: [Neo4jService, GraphSyncService, GraphSyncWorker, GraphQueryService],
  exports: [Neo4jService, GraphSyncService, GraphQueryService],
})
export class GraphModule {}
