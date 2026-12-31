/**
 * Image Service Constants
 * Centralized configuration values for image processing.
 */

/** Default placeholder image path when no image is found or download fails */
export const DEFAULT_PLACEHOLDER_PATH = '/storage/perfumes/placeholder.webp';

/** Supported image formats for source images */
export const SUPPORTED_FORMATS = ['jpeg', 'png', 'webp'];

/** Maximum file size for source images (10MB) */
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Download timeout in milliseconds (30 seconds) */
export const DOWNLOAD_TIMEOUT = 30000;

/** Maximum file size per optimized variant (500KB) */
export const MAX_VARIANT_SIZE = 500 * 1024;
