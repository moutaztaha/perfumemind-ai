/**
 * DTOs for the autocomplete endpoint.
 * Validates: Requirements 8.3, 8.5
 */

export interface AutocompleteSuggestion {
  id: string;
  name: string;
  brand: string;
  type: 'perfume' | 'brand';
}

export interface AutocompleteResponseDto {
  suggestions: AutocompleteSuggestion[];
}
