import { SearchFilters } from './search-request.dto';

/**
 * DTO for the semantic search endpoint.
 * Validates: Requirements 8.4, 5.7, 12.4
 */
export interface SemanticSearchRequestDto {
  /** Natural language query (e.g., "fresh summer scent", "عطر خشبي فاخر") */
  query: string;
  /** Optional filters to narrow results */
  filters?: SearchFilters;
  /** Number of results to return (default 10, max 20) */
  limit?: number;
}
