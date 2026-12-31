export interface AIExtractionResult {
  scentProfile: {
    notes: string[];
    accords: string[];
    family: string;
  } | null;
  similarityMentions: {
    perfumeName: string;
    brand?: string;
    strength: 'high' | 'medium' | 'low';
  }[];
  cloneRelations: {
    originalName: string;
    originalBrand?: string;
    difference?: string;
  }[];
  sentiment: {
    overall: 'positive' | 'negative' | 'neutral';
    score: number;
  };
  performance: {
    longevity?: string;
    projection?: string;
    sillage?: string;
  };
  seasonalRecommendations: string[];
  occasions: string[];
  ratingSentiment: number | null; // 0-10
  confidence: Record<string, number>;
  flaggedForReview: boolean;
}
