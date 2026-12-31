import { ConfigService } from '@nestjs/config';
import { EncryptionService, EncryptionError } from './encryption.service';
import * as crypto from 'crypto';

// Mock the entire crypto module
jest.mock('crypto', () => ({
  ...jest.requireActual('crypto'),
}));

describe('EncryptionService', () => {
  let service: EncryptionService;
  let configService: ConfigService;
  const validKey = crypto.randomBytes(32).toString('base64');

  beforeEach(() => {
    configService = {
      get: jest.fn().mockReturnValue(validKey),
    } as unknown as ConfigService;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('initialization', () => {
    it('should initialize successfully with a valid 32-byte base64-encoded key', () => {
      service = new EncryptionService(configService);
      expect(service).toBeDefined();
    });

    it('should throw EncryptionError when ENCRYPTION_KEY is not set', () => {
      (configService.get as jest.Mock).mockReturnValue(undefined);

      expect(() => new EncryptionService(configService)).toThrow(EncryptionError);
      expect(() => new EncryptionService(configService)).toThrow(
        'ENCRYPTION_KEY environment variable is not set',
      );
    });

    it('should throw EncryptionError when ENCRYPTION_KEY is not valid base64', () => {
      (configService.get as jest.Mock).mockReturnValue('not-valid-base64!!!');

      expect(() => new EncryptionService(configService)).toThrow(EncryptionError);
      expect(() => new EncryptionService(configService)).toThrow(
        'ENCRYPTION_KEY must be a valid base64-encoded string',
      );
    });

    it('should throw EncryptionError when ENCRYPTION_KEY is not 32 bytes', () => {
      const shortKey = crypto.randomBytes(16).toString('base64');
      (configService.get as jest.Mock).mockReturnValue(shortKey);

      expect(() => new EncryptionService(configService)).toThrow(EncryptionError);
      expect(() => new EncryptionService(configService)).toThrow(
        'ENCRYPTION_KEY must be 32 bytes when decoded, got 16 bytes',
      );
    });
  });

  describe('encrypt', () => {
    beforeEach(() => {
      service = new EncryptionService(configService);
    });

    it('should encrypt a plaintext string and return formatted output', () => {
      const plaintext = 'my-secret-api-key';
      const encrypted = service.encrypt(plaintext);

      expect(encrypted).toBeDefined();
      expect(typeof encrypted).toBe('string');
      
      // Verify format: iv:authTag:ciphertext
      const parts = encrypted.split(':');
      expect(parts).toHaveLength(3);
    });

    it('should produce different ciphertext for same plaintext (random IV)', () => {
      const plaintext = 'my-secret-api-key';
      const encrypted1 = service.encrypt(plaintext);
      const encrypted2 = service.encrypt(plaintext);

      // Different IVs should produce different ciphertext
      expect(encrypted1).not.toBe(encrypted2);
    });

    it('should throw EncryptionError when plaintext is not a string', () => {
      expect(() => service.encrypt(null as unknown as string)).toThrow(EncryptionError);
      expect(() => service.encrypt(null as unknown as string)).toThrow(
        'Plaintext must be a string',
      );
    });

    it('should throw EncryptionError when plaintext is undefined', () => {
      expect(() => service.encrypt(undefined as unknown as string)).toThrow(EncryptionError);
      expect(() => service.encrypt(undefined as unknown as string)).toThrow(
        'Plaintext must be a string',
      );
    });

    it('should encrypt an empty string', () => {
      const plaintext = '';
      const encrypted = service.encrypt(plaintext);

      expect(encrypted).toBeDefined();
      const parts = encrypted.split(':');
      expect(parts).toHaveLength(3);
    });

    it('should encrypt unicode characters correctly', () => {
      const plaintext = '日本語キー-emoji-🔐';
      const encrypted = service.encrypt(plaintext);

      expect(encrypted).toBeDefined();
      const parts = encrypted.split(':');
      expect(parts).toHaveLength(3);
    });
  });

  describe('decrypt', () => {
    beforeEach(() => {
      service = new EncryptionService(configService);
    });

    it('should decrypt an encrypted string back to original plaintext', () => {
      const plaintext = 'my-secret-api-key';
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should decrypt empty string correctly', () => {
      const plaintext = '';
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should decrypt unicode characters correctly', () => {
      const plaintext = '日本語キー-emoji-🔐';
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should throw EncryptionError when encrypted data is not a string', () => {
      expect(() => service.decrypt(null as unknown as string)).toThrow(EncryptionError);
      expect(() => service.decrypt(null as unknown as string)).toThrow(
        'Encrypted data must be a string',
      );
    });

    it('should throw EncryptionError for invalid format (missing parts)', () => {
      expect(() => service.decrypt('invalid-format')).toThrow(EncryptionError);
      expect(() => service.decrypt('invalid-format')).toThrow(
        'Invalid encrypted data format. Expected format: iv:authTag:ciphertext',
      );
    });

    it('should throw EncryptionError for format with too few parts', () => {
      expect(() => service.decrypt('only:two')).toThrow(EncryptionError);
      expect(() => service.decrypt('only:two')).toThrow(
        'Invalid encrypted data format. Expected format: iv:authTag:ciphertext',
      );
    });

    it('should throw EncryptionError for format with too many parts', () => {
      expect(() => service.decrypt('one:two:three:four')).toThrow(EncryptionError);
      expect(() => service.decrypt('one:two:three:four')).toThrow(
        'Invalid encrypted data format. Expected format: iv:authTag:ciphertext',
      );
    });

    it('should throw EncryptionError for invalid IV length', () => {
      const validKey = crypto.randomBytes(32).toString('base64');
      (configService.get as jest.Mock).mockReturnValue(validKey);
      service = new EncryptionService(configService);

      // Create a malformed encrypted string with short IV
      const shortIv = Buffer.from('short').toString('base64');
      const authTag = crypto.randomBytes(16).toString('base64');
      const ciphertext = 'some-ciphertext';
      const malformed = `${shortIv}:${authTag}:${ciphertext}`;

      expect(() => service.decrypt(malformed)).toThrow(EncryptionError);
      expect(() => service.decrypt(malformed)).toThrow('Invalid IV length');
    });

    it('should throw EncryptionError for invalid auth tag length', () => {
      // Create a malformed encrypted string with short auth tag
      const iv = crypto.randomBytes(16).toString('base64');
      const shortAuthTag = Buffer.from('short').toString('base64');
      const ciphertext = 'some-ciphertext';
      const malformed = `${iv}:${shortAuthTag}:${ciphertext}`;

      expect(() => service.decrypt(malformed)).toThrow(EncryptionError);
      expect(() => service.decrypt(malformed)).toThrow('Invalid auth tag length');
    });

    it('should throw EncryptionError when authentication fails (wrong key)', () => {
      // Encrypt with one key
      const encrypted = service.encrypt('secret-data');

      // Create new service with different key
      const differentKey = crypto.randomBytes(32).toString('base64');
      (configService.get as jest.Mock).mockReturnValue(differentKey);
      const serviceWithDifferentKey = new EncryptionService(configService);

      // Try to decrypt with different key - should fail authentication
      expect(() => serviceWithDifferentKey.decrypt(encrypted)).toThrow(EncryptionError);
      expect(() => serviceWithDifferentKey.decrypt(encrypted)).toThrow(
        'Decryption failed: authentication tag verification failed',
      );
    });

    it('should throw EncryptionError when ciphertext is corrupted', () => {
      const encrypted = service.encrypt('secret-data');
      const parts = encrypted.split(':');
      
      // Corrupt the ciphertext
      const corruptedCiphertext = parts[2].slice(0, -2) + 'XX';
      const corrupted = `${parts[0]}:${parts[1]}:${corruptedCiphertext}`;

      expect(() => service.decrypt(corrupted)).toThrow(EncryptionError);
    });

    it('should throw EncryptionError when auth tag is corrupted', () => {
      const encrypted = service.encrypt('secret-data');
      const parts = encrypted.split(':');
      
      // Corrupt the auth tag
      const corruptedAuthTag = parts[1].slice(0, -2) + 'XX';
      const corrupted = `${parts[0]}:${corruptedAuthTag}:${parts[2]}`;

      expect(() => service.decrypt(corrupted)).toThrow(EncryptionError);
    });
  });

  describe('encryption/decryption roundtrip', () => {
    beforeEach(() => {
      service = new EncryptionService(configService);
    });

    it('should successfully roundtrip a typical API key', () => {
      const plaintext = 'nvapi-1234567890abcdefghijklmnopqrstuvwxyz';
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should successfully roundtrip a long string', () => {
      const plaintext = 'a'.repeat(1000);
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should successfully roundtrip special characters', () => {
      const plaintext = '!@#$%^&*()_+-=[]{}|;\':",./<>?~`';
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should successfully roundtrip whitespace', () => {
      const plaintext = '  spaces	and	tabs\nand newlines  ';
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });
  });

  describe('generateKey', () => {
    it('should generate a valid 32-byte base64-encoded key', () => {
      const key = EncryptionService.generateKey();

      expect(key).toBeDefined();
      expect(typeof key).toBe('string');
      
      const keyBuffer = Buffer.from(key, 'base64');
      expect(keyBuffer.length).toBe(32);
    });

    it('should generate different keys on each call', () => {
      const key1 = EncryptionService.generateKey();
      const key2 = EncryptionService.generateKey();

      expect(key1).not.toBe(key2);
    });

    it('should generate a key that can be used for encryption', () => {
      const key = EncryptionService.generateKey();
      
      (configService.get as jest.Mock).mockReturnValue(key);
      const testService = new EncryptionService(configService);

      const plaintext = 'test-data';
      const encrypted = testService.encrypt(plaintext);
      const decrypted = testService.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });
  });
});
