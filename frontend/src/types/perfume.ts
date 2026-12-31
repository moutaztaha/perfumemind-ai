export interface PerfumeImage {
  id: string;
  originalPath: string;
  mediumPath: string;
  thumbnailPath: string;
  isPrimary: boolean;
}

export interface Note {
  id: string;
  name: string;
  nameAr?: string;
  category?: string;
}

export interface PerfumeNote {
  id: string;
  note: Note;
  layer: 'TOP' | 'MIDDLE' | 'BASE';
  prominence?: number;
}

export interface Accord {
  id: string;
  name: string;
  nameAr?: string;
  color?: string;
}

export interface PerfumeAccord {
  id: string;
  accord: Accord;
  strength?: number;
}

export interface PerfumeSeason {
  id: string;
  season: 'SPRING' | 'SUMMER' | 'FALL' | 'WINTER';
  score: number;
}

export interface PerfumeOccasion {
  id: string;
  occasion: string;
}

export interface PerfumeDNA {
  freshness: number;
  aquatic: number;
  citrus: number;
  woody: number;
  sweetness: number;
  masculinity: number;
  summer: number;
  office: number;
  luxuryFeel: number;
}

export interface PerfumeScentTag {
  id: string;
  tag: string;
  tagAr?: string;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  country?: string;
  isArabic: boolean;
}

export interface PerfumeLine {
  id: string;
  name: string;
  slug: string;
}

export interface Review {
  id: string;
  content: string;
  language: 'EN' | 'AR';
  rating?: number;
  author?: string;
  sourceUrl?: string;
  publishedAt?: string;
  source: {
    id: string;
    name: string;
    type: string;
  };
}

export interface SimilarPerfume {
  id: string;
  perfume: {
    id: string;
    name: string;
    brand: Brand;
    images: PerfumeImage[];
    concentration: string;
    gender: string;
  };
  score: number;
  explanation?: string;
  method: string;
}

export interface ClonePerfume {
  id: string;
  clone: {
    id: string;
    name: string;
    brand: Brand;
    images: PerfumeImage[];
    priceMin?: number;
    priceMax?: number;
  };
  confidence: number;
  sourceRef?: string;
}

export interface PerfumeDetail {
  id: string;
  name: string;
  brand: Brand;
  perfumeLine?: PerfumeLine;
  releaseYear?: number;
  perfumer?: string;
  gender: 'MASCULINE' | 'FEMININE' | 'UNISEX';
  concentration: 'EDT' | 'EDP' | 'PARFUM' | 'COLOGNE' | 'OTHER';
  description?: string;
  aiSummary?: string;
  personality?: string;
  longevity?: number;
  projection?: number;
  sillage?: number;
  priceMin?: number;
  priceMax?: number;
  sourceRefs: string[];
  images: PerfumeImage[];
  notes: PerfumeNote[];
  accords: PerfumeAccord[];
  seasons: PerfumeSeason[];
  occasions: PerfumeOccasion[];
  dna?: PerfumeDNA;
  scentTags: PerfumeScentTag[];
  reviews: Review[];
  similarFrom: SimilarPerfume[];
  cloneOf: ClonePerfume[];
}
