/**
 * DTOs for the search endpoint.
 * Validates: Requirements 8.1, 8.2, 8.5, 8.6
 */

export interface SearchFilters {
  brand?: string;
  gender?: string;
  concentration?: string;
  season?: string;
  priceMin?: number;
  priceMax?: number;
  similarityScore?: number;
}

export interface SearchRequestDto {
  query: string;
  filters?: SearchFilters;
  page?: number;
  limit?: number;
}

export interface SearchResultItem {
  id: string;
  name: string;
  brand: string;
  gender: string;
  concentration: string;
  seasons: string[];
  thumbnailPath: string | null;
  topNotes: string[];
  relevanceScore: number;
}

export interface SearchResponseDto {
  results: SearchResultItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  suggestions?: string[];
}
