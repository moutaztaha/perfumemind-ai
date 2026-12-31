import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { RawPerfumeData } from '../interfaces/crawler-adapter.interface';

/**
 * Represents an existing perfume record retrieved from the API server.
 */
export interface ExistingPerfume {
  id: string;
  name: string;
  brand: { id: string; name: string };
  concentration: string;
  description?: string | null;
  notes?: Array<{ note: { name: string }; layer: string }>;
  accords?: Array<{ accord: { name: string } }>;
  ratings?: {
    longevity?: number | null;
    projection?: number | null;
    sillage?: number | null;
  };
  longevity?: number | null;
  projection?: number | null;
  sillage?: number | null;
  perfumer?: string | null;
  releaseYear?: number | null;
  gender?: string | null;
}

/**
 * Represents a detected change between existing and new perfume data.
 */
export interface FieldChange {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

/**
 * Result of processing a discovered perfume through deduplication logic.
 */
export interface ProcessResult {
  action: 'created' | 'updated' | 'skipped';
  perfumeId?: string;
}

/**
 * DeduplicationService handles duplicate detection and change detection
 * for discovered perfumes. It communicates with the API server via HTTP
 * to check for existing records and store new ones.
 *
 * Validates: Requirements 1.3, 1.4
 */
@Injectable()
export class DeduplicationService {
  private readonly logger = new Logger(DeduplicationService.name);
  private readonly apiBaseUrl: string;

  constructor(
    private readonly configService: ConfigService,
    @InjectQueue('image-download') private readonly imageDownloadQueue: Queue,
    @InjectQueue('ai-extraction') private readonly aiExtractionQueue: Queue,
    @InjectQueue('crawl-detail') private readonly crawlDetailQueue: Queue,
  ) {
    this.apiBaseUrl =
      this.configService.get<string>('API_SERVER_URL') ||
      'http://api-server:3000';
  }

  /**
   * Check if a perfume already exists in the database by name + brand + concentration (case-insensitive).
   *
   * Queries the API server's perfume listing endpoint with filters to find a match.
   *
   * @param name - Perfume name to check
   * @param brand - Brand name to check
   * @param concentration - Concentration type (optional, defaults to matching any)
   * @returns The existing perfume record if found, null if new
   */
  async checkDuplicate(
    name: string,
    brand: string,
    concentration?: string,
  ): Promise<ExistingPerfume | null> {
    try {
      const params = new URLSearchParams({
        name: name.trim(),
        brand: brand.trim(),
      });

      if (concentration) {
        params.append('concentration', concentration.toUpperCase());
      }

      const response = await fetch(
        `${this.apiBaseUrl}/api/perfumes/check-duplicate?${params.toString()}`,
      );

      if (response.status === 404) {
        return null;
      }

      if (!response.ok) {
        this.logger.warn(
          `Duplicate check API returned status ${response.status} for "${name}" by "${brand}"`,
        );
        return null;
      }

      const data = await response.json();
      return data || null;
    } catch (error) {
      this.logger.error(
        `Failed to check duplicate for "${name}" by "${brand}": ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  /**
   * Compare all extracted fields between an existing record and new data.
   * Returns an array of changed fields with old and new values.
   *
   * Fields compared: description, notes, accords, ratings (longevity, projection, sillage),
   * perfumer, releaseYear, gender.
   *
   * @param existing - The currently stored perfume record
   * @param newData - The newly extracted raw perfume data
   * @returns Array of field changes detected
   */
  detectChanges(
    existing: ExistingPerfume,
    newData: RawPerfumeData,
  ): FieldChange[] {
    const changes: FieldChange[] = [];

    // Compare description
    if (
      newData.description !== undefined &&
      this.normalizeString(newData.description) !==
        this.normalizeString(existing.description)
    ) {
      changes.push({
        field: 'description',
        oldValue: existing.description,
        newValue: newData.description,
      });
    }

    // Compare notes (flatten to sorted arrays for comparison)
    if (newData.notes) {
      const existingNotes = this.flattenExistingNotes(existing.notes);
      const newNotes = this.flattenRawNotes(newData.notes);

      if (!this.arraysEqual(existingNotes, newNotes)) {
        changes.push({
          field: 'notes',
          oldValue: existingNotes,
          newValue: newNotes,
        });
      }
    }

    // Compare accords
    if (newData.accords) {
      const existingAccords = (existing.accords || [])
        .map((a) => a.accord.name.toLowerCase())
        .sort();
      const newAccords = [...newData.accords].map((a) => a.toLowerCase()).sort();

      if (!this.arraysEqual(existingAccords, newAccords)) {
        changes.push({
          field: 'accords',
          oldValue: existingAccords,
          newValue: newAccords,
        });
      }
    }

    // Compare ratings (longevity, projection, sillage)
    if (newData.ratings) {
      const existingLongevity = existing.longevity ?? null;
      const existingProjection = existing.projection ?? null;
      const existingSillage = existing.sillage ?? null;

      if (
        newData.ratings.longevity !== undefined &&
        newData.ratings.longevity !== existingLongevity
      ) {
        changes.push({
          field: 'ratings.longevity',
          oldValue: existingLongevity,
          newValue: newData.ratings.longevity,
        });
      }

      if (
        newData.ratings.projection !== undefined &&
        newData.ratings.projection !== existingProjection
      ) {
        changes.push({
          field: 'ratings.projection',
          oldValue: existingProjection,
          newValue: newData.ratings.projection,
        });
      }

      if (
        newData.ratings.sillage !== undefined &&
        newData.ratings.sillage !== existingSillage
      ) {
        changes.push({
          field: 'ratings.sillage',
          oldValue: existingSillage,
          newValue: newData.ratings.sillage,
        });
      }
    }

    // Compare perfumer
    if (
      newData.perfumer !== undefined &&
      this.normalizeString(newData.perfumer) !==
        this.normalizeString(existing.perfumer)
    ) {
      changes.push({
        field: 'perfumer',
        oldValue: existing.perfumer,
        newValue: newData.perfumer,
      });
    }

    // Compare releaseYear
    if (
      newData.releaseYear !== undefined &&
      newData.releaseYear !== existing.releaseYear
    ) {
      changes.push({
        field: 'releaseYear',
        oldValue: existing.releaseYear,
        newValue: newData.releaseYear,
      });
    }

    // Compare gender
    if (newData.gender !== undefined) {
      const normalizedNewGender = newData.gender.toUpperCase();
      const normalizedExistingGender = existing.gender?.toUpperCase() ?? null;

      if (normalizedNewGender !== normalizedExistingGender) {
        changes.push({
          field: 'gender',
          oldValue: existing.gender,
          newValue: newData.gender,
        });
      }
    }

    return changes;
  }

  /**
   * Process a discovered perfume through the deduplication pipeline.
   *
   * - If new: store via API, queue image-download and ai-extraction jobs
   * - If duplicate with changes: queue update job
   * - If duplicate without changes: skip (return 'skipped')
   *
   * @param rawData - The raw perfume data extracted by a crawler adapter
   * @returns ProcessResult indicating the action taken
   */
  async processDiscoveredPerfume(
    rawData: RawPerfumeData,
  ): Promise<ProcessResult> {
    const { name, brand, concentration } = rawData;

    this.logger.debug(
      `Processing discovered perfume: "${name}" by "${brand}" (${concentration || 'unknown'})`,
    );

    // Step 1: Check for duplicates
    const existing = await this.checkDuplicate(name, brand, concentration);

    if (existing) {
      // Step 2a: Duplicate found - check for changes
      const changes = this.detectChanges(existing, rawData);

      if (changes.length > 0) {
        // Changes detected - queue update job
        this.logger.log(
          `Changes detected for "${name}" by "${brand}": ${changes.map((c) => c.field).join(', ')}`,
        );

        await this.crawlDetailQueue.add('update-perfume', {
          perfumeId: existing.id,
          changes,
          rawData,
        });

        return { action: 'updated', perfumeId: existing.id };
      }

      // No changes - skip
      this.logger.debug(
        `No changes for "${name}" by "${brand}" - skipping`,
      );
      return { action: 'skipped', perfumeId: existing.id };
    }

    // Step 2b: New perfume - store via API
    const perfumeId = await this.storeNewPerfume(rawData);

    if (!perfumeId) {
      this.logger.error(
        `Failed to store new perfume: "${name}" by "${brand}"`,
      );
      return { action: 'skipped' };
    }

    // Step 3: Queue downstream jobs for new perfume
    await this.queueDownstreamJobs(perfumeId, rawData);

    return { action: 'created', perfumeId };
  }

  /**
   * Store a new perfume via the API server.
   * @returns The created perfume ID, or null if storage failed
   */
  private async storeNewPerfume(
    rawData: RawPerfumeData,
  ): Promise<string | null> {
    try {
      // First, resolve the brand to get its ID
      const brandId = await this.resolveBrandId(rawData.brand);

      if (!brandId) {
        this.logger.error(
          `Could not resolve brand "${rawData.brand}" - cannot store perfume`,
        );
        return null;
      }

      const body = {
        name: rawData.name,
        brandId,
        releaseYear: rawData.releaseYear,
        perfumer: rawData.perfumer,
        gender: rawData.gender?.toUpperCase() || 'UNISEX',
        concentration: rawData.concentration?.toUpperCase() || 'OTHER',
        description: rawData.description,
        longevity: rawData.ratings?.longevity,
        projection: rawData.ratings?.projection,
        sillage: rawData.ratings?.sillage,
        sourceRefs: rawData.sourceUrl ? [rawData.sourceUrl] : [],
      };

      const response = await fetch(`${this.apiBaseUrl}/api/perfumes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.error(
          `Failed to store perfume "${rawData.name}": ${response.status} - ${errorText}`,
        );
        return null;
      }

      const created = await response.json();
      this.logger.log(
        `Stored new perfume: "${rawData.name}" by "${rawData.brand}" (ID: ${created.id})`,
      );
      return created.id;
    } catch (error) {
      this.logger.error(
        `Error storing perfume "${rawData.name}": ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  /**
   * Resolve a brand name to its ID via the API server.
   * Creates the brand if it doesn't exist.
   */
  private async resolveBrandId(brandName: string): Promise<string | null> {
    try {
      // Try to find existing brand
      const searchResponse = await fetch(
        `${this.apiBaseUrl}/api/brands?name=${encodeURIComponent(brandName.trim())}`,
      );

      if (searchResponse.ok) {
        const brands = await searchResponse.json();
        const items = Array.isArray(brands) ? brands : brands.items || [];
        const match = items.find(
          (b: { name: string }) =>
            b.name.toLowerCase() === brandName.trim().toLowerCase(),
        );
        if (match) {
          return match.id;
        }
      }

      // Brand not found - create it
      const slug = brandName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

      const createResponse = await fetch(`${this.apiBaseUrl}/api/brands`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: brandName.trim(), slug }),
      });

      if (createResponse.ok) {
        const created = await createResponse.json();
        return created.id;
      }

      this.logger.warn(
        `Failed to create brand "${brandName}": ${createResponse.status}`,
      );
      return null;
    } catch (error) {
      this.logger.error(
        `Error resolving brand "${brandName}": ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  /**
   * Queue downstream jobs for a newly created perfume.
   * Queues image-download and ai-extraction jobs.
   */
  private async queueDownstreamJobs(
    perfumeId: string,
    rawData: RawPerfumeData,
  ): Promise<void> {
    try {
      // Queue image download if image URLs are available
      if (rawData.imageUrls && rawData.imageUrls.length > 0) {
        await this.imageDownloadQueue.add('download-image', {
          perfumeId,
          imageUrls: rawData.imageUrls,
          brand: rawData.brand,
          name: rawData.name,
        });
        this.logger.debug(
          `Queued image-download job for perfume ${perfumeId}`,
        );
      }

      // Queue AI extraction job
      await this.aiExtractionQueue.add('extract-perfume-data', {
        perfumeId,
        rawData,
      });
      this.logger.debug(
        `Queued ai-extraction job for perfume ${perfumeId}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to queue downstream jobs for perfume ${perfumeId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  // ─── Helper Methods ────────────────────────────────────────────

  /**
   * Normalize a string for comparison (trim, lowercase, collapse whitespace).
   */
  private normalizeString(value: string | null | undefined): string {
    if (!value) return '';
    return value.trim().toLowerCase().replace(/\s+/g, ' ');
  }

  /**
   * Flatten existing notes from the API response into a sorted string array.
   */
  private flattenExistingNotes(
    notes: ExistingPerfume['notes'],
  ): string[] {
    if (!notes || notes.length === 0) return [];
    return notes
      .map((n) => `${n.layer.toLowerCase()}:${n.note.name.toLowerCase()}`)
      .sort();
  }

  /**
   * Flatten raw notes from crawler data into a sorted string array.
   */
  private flattenRawNotes(notes: RawPerfumeData['notes']): string[] {
    if (!notes) return [];
    const result: string[] = [];

    if (notes.top) {
      notes.top.forEach((n) => result.push(`top:${n.toLowerCase()}`));
    }
    if (notes.middle) {
      notes.middle.forEach((n) => result.push(`middle:${n.toLowerCase()}`));
    }
    if (notes.base) {
      notes.base.forEach((n) => result.push(`base:${n.toLowerCase()}`));
    }

    return result.sort();
  }

  /**
   * Compare two sorted string arrays for equality.
   */
  private arraysEqual(a: string[], b: string[]): boolean {
    if (a.length !== b.length) return false;
    return a.every((val, idx) => val === b[idx]);
  }
}
