import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as path from 'path';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly baseStoragePath: string;

  constructor(private readonly configService: ConfigService) {
    this.baseStoragePath = this.configService.get<string>(
      'IMAGE_STORAGE_PATH',
      '/storage/perfumes',
    );
  }

  /**
   * Ensure the storage directory exists for a given brand and perfume name.
   * Directory structure: /storage/perfumes/{brand}/{perfume-name}/
   */
  async ensureDirectory(brand: string, perfumeName: string): Promise<string> {
    const sanitizedBrand = this.sanitizePath(brand);
    const sanitizedPerfumeName = this.sanitizePath(perfumeName);

    const dirPath = path.join(
      this.baseStoragePath,
      sanitizedBrand,
      sanitizedPerfumeName,
    );

    await fs.mkdir(dirPath, { recursive: true });

    this.logger.debug(`Ensured storage directory: ${dirPath}`);
    return dirPath;
  }

  /**
   * Get the full path for a stored image.
   */
  getImagePath(brand: string, perfumeName: string, filename: string): string {
    const sanitizedBrand = this.sanitizePath(brand);
    const sanitizedPerfumeName = this.sanitizePath(perfumeName);

    return path.join(
      this.baseStoragePath,
      sanitizedBrand,
      sanitizedPerfumeName,
      filename,
    );
  }

  /**
   * Check if a file exists at the given path.
   */
  async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Delete a file at the given path.
   */
  async deleteFile(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
      this.logger.debug(`Deleted file: ${filePath}`);
    } catch (error) {
      this.logger.warn(`Failed to delete file ${filePath}: ${error.message}`);
    }
  }

  /**
   * Get the base storage path.
   */
  getBaseStoragePath(): string {
    return this.baseStoragePath;
  }

  /**
   * Sanitize a string for use as a directory name.
   * Converts to lowercase, replaces spaces and special chars with hyphens,
   * and removes consecutive hyphens.
   */
  private sanitizePath(input: string): string {
    return input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
  }
}
