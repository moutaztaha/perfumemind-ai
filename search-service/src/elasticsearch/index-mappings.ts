/**
 * Elasticsearch index settings and mappings for the `perfumes` index.
 * Includes custom analyzers for Arabic text, autocomplete, and standard search.
 *
 * Validates: Requirements 8.1, 8.2, 8.4
 */

export const PERFUMES_INDEX_NAME = 'perfumes';

export const PERFUMES_INDEX_SETTINGS = {
  settings: {
    number_of_shards: 1,
    number_of_replicas: 0,
    analysis: {
      analyzer: {
        arabic_analyzer: {
          type: 'custom',
          tokenizer: 'standard',
          filter: ['lowercase', 'arabic_normalization', 'arabic_stemmer'],
        },
        autocomplete_analyzer: {
          type: 'custom',
          tokenizer: 'autocomplete_tokenizer',
          filter: ['lowercase'],
        },
        search_analyzer: {
          type: 'custom',
          tokenizer: 'standard',
          filter: ['lowercase'],
        },
      },
      tokenizer: {
        autocomplete_tokenizer: {
          type: 'edge_ngram',
          min_gram: 2,
          max_gram: 20,
          token_chars: ['letter', 'digit'],
        },
      },
      filter: {
        arabic_stemmer: {
          type: 'stemmer',
          language: 'arabic',
        },
      },
    },
  },
  mappings: {
    properties: {
      id: { type: 'keyword' },
      name: {
        type: 'text',
        analyzer: 'standard',
        fields: {
          autocomplete: {
            type: 'text',
            analyzer: 'autocomplete_analyzer',
            search_analyzer: 'search_analyzer',
          },
          keyword: { type: 'keyword' },
        },
      },
      nameAr: {
        type: 'text',
        analyzer: 'arabic_analyzer',
      },
      brand: {
        type: 'text',
        fields: {
          keyword: { type: 'keyword' },
          autocomplete: {
            type: 'text',
            analyzer: 'autocomplete_analyzer',
            search_analyzer: 'search_analyzer',
          },
        },
      },
      perfumer: { type: 'text' },
      gender: { type: 'keyword' },
      concentration: { type: 'keyword' },
      description: { type: 'text' },
      aiSummary: { type: 'text' },
      personality: { type: 'text' },
      notes: {
        type: 'nested',
        properties: {
          name: {
            type: 'text',
            fields: { keyword: { type: 'keyword' } },
          },
          layer: { type: 'keyword' },
        },
      },
      accords: {
        type: 'text',
        fields: { keyword: { type: 'keyword' } },
      },
      categories: { type: 'keyword' },
      scentFamily: { type: 'keyword' },
      style: { type: 'keyword' },
      mood: { type: 'keyword' },
      seasons: { type: 'keyword' },
      scentTags: {
        type: 'text',
        fields: { keyword: { type: 'keyword' } },
      },
      longevity: { type: 'float' },
      projection: { type: 'float' },
      sillage: { type: 'float' },
      priceMin: { type: 'float' },
      priceMax: { type: 'float' },
      releaseYear: { type: 'integer' },
      dna: {
        type: 'object',
        properties: {
          freshness: { type: 'float' },
          aquatic: { type: 'float' },
          citrus: { type: 'float' },
          woody: { type: 'float' },
          sweetness: { type: 'float' },
          masculinity: { type: 'float' },
          summer: { type: 'float' },
          office: { type: 'float' },
          luxuryFeel: { type: 'float' },
        },
      },
      embedding: {
        type: 'dense_vector',
        dims: 768,
        index: true,
        similarity: 'cosine',
      },
      thumbnailPath: { type: 'keyword' },
      createdAt: { type: 'date' },
      updatedAt: { type: 'date' },
    },
  },
};
