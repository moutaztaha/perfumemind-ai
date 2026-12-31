import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

/**
 * Error thrown when encryption or decryption operations fail.
 */
export class EncryptionError extends Error {
  constructor(message: string, public readonly cause?: Error) {
    super(message);
    this.name = 'EncryptionError';
  }
}

/**
 * Service for encrypting and decrypting sensitive data using AES-256-GCM.
 * 
 * The encryption key is sourced from the ENCRYPTION_KEY environment variable,
 * which must be a 32-byte key encoded as base64.
 * 
 * Storage format: iv:authTag:ciphertext (all base64 encoded)
 */
@Injectable()
export class EncryptionService {
  private readonly logger = new Logger(EncryptionService.name);
  private readonly algorithm = 'aes-256-gcm';
  private readonly ivLength = 16;
  private readonly authTagLength = 16;
  private readonly key: Buffer;

  constructor(private readonly configService: ConfigService) {
    const encryptionKey = this.configService.get<string>('ENCRYPTION_KEY');
    
    if (!encryptionKey) {
      throw new EncryptionError(
        'ENCRYPTION_KEY environment variable is not set. ' +
        'Generate a key using: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))"'
      );
    }

    // Check if valid base64 string
    const base64Regex = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
    if (!base64Regex.test(encryptionKey)) {
      throw new EncryptionError('ENCRYPTION_KEY must be a valid base64-encoded string');
    }

    try {
      this.key = Buffer.from(encryptionKey, 'base64');
    } catch (error) {
      throw new EncryptionError(
        'ENCRYPTION_KEY must be a valid base64-encoded string',
        error instanceof Error ? error : undefined
      );
    }

    if (this.key.length !== 32) {
      throw new EncryptionError(
        `ENCRYPTION_KEY must be 32 bytes when decoded, got ${this.key.length} bytes. ` +
        'Generate a key using: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))"'
      );
    }
  }

  /**
   * Encrypts a plaintext string using AES-256-GCM.
   * 
   * @param plaintext - The string to encrypt
   * @returns The encrypted string in format: iv:authTag:ciphertext (all base64 encoded)
   * @throws EncryptionError if encryption fails
   */
  encrypt(plaintext: string): string {
    if (typeof plaintext !== 'string') {
      throw new EncryptionError('Plaintext must be a string');
    }

    try {
      const iv = crypto.randomBytes(this.ivLength);
      const cipher = crypto.createCipheriv(this.algorithm, this.key, iv);
      
      let encrypted = cipher.update(plaintext, 'utf8', 'base64');
      encrypted += cipher.final('base64');
      
      const authTag = cipher.getAuthTag();
      
      // Format: iv:authTag:ciphertext (all base64 encoded)
      return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted}`;
    } catch (error) {
      this.logger.error('Encryption failed', error instanceof Error ? error.stack : String(error));
      throw new EncryptionError(
        'Failed to encrypt data',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Decrypts an encrypted string using AES-256-GCM.
   * 
   * @param encrypted - The encrypted string in format: iv:authTag:ciphertext (all base64 encoded)
   * @returns The decrypted plaintext string
   * @throws EncryptionError if decryption fails or authentication tag is invalid
   */
  decrypt(encrypted: string): string {
    if (typeof encrypted !== 'string') {
      throw new EncryptionError('Encrypted data must be a string');
    }

    const parts = encrypted.split(':');
    if (parts.length !== 3) {
      throw new EncryptionError(
        'Invalid encrypted data format. Expected format: iv:authTag:ciphertext'
      );
    }

    const [ivBase64, authTagBase64, ciphertext] = parts;

    try {
      const iv = Buffer.from(ivBase64, 'base64');
      const authTag = Buffer.from(authTagBase64, 'base64');

      if (iv.length !== this.ivLength) {
        throw new EncryptionError(
          `Invalid IV length: expected ${this.ivLength} bytes, got ${iv.length}`
        );
      }

      if (authTag.length !== this.authTagLength) {
        throw new EncryptionError(
          `Invalid auth tag length: expected ${this.authTagLength} bytes, got ${authTag.length}`
        );
      }

      const decipher = crypto.createDecipheriv(this.algorithm, this.key, iv);
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      if (error instanceof EncryptionError) {
        throw error;
      }
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.error('Decryption failed', error instanceof Error ? error.stack : errMsg);
      
      // Provide more specific error message for authentication failures
      if (errMsg.includes('Unsupported state') || errMsg.includes('unable to authenticate')) {
        throw new EncryptionError(
          'Decryption failed: authentication tag verification failed. The data may have been tampered with or the encryption key is incorrect.'
        );
      }
      
      throw new EncryptionError(
        'Failed to decrypt data',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Generates a new 32-byte encryption key encoded as base64.
   * This can be used to generate a key for the ENCRYPTION_KEY environment variable.
   * 
   * @returns A base64-encoded 32-byte encryption key
   */
  static generateKey(): string {
    return crypto.randomBytes(32).toString('base64');
  }
}
