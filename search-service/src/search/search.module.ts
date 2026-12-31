import { Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';
import { SemanticSearchService } from './semantic-search.service';
import { AutocompleteService } from './autocomplete.service';

@Module({
  controllers: [SearchController],
  providers: [SearchService, SemanticSearchService, AutocompleteService],
  exports: [SearchService, SemanticSearchService, AutocompleteService],
})
export class SearchModule {}
