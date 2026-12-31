import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ImageDiscoveryService } from './image-discovery.service';

describe('ImageDiscoveryService', () => {
  let service: ImageDiscoveryService;
  let configService: { get: jest.Mock };
  let originalFetch: typeof fetch;

  beforeEach(async () => {
    configService = { get: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ImageDiscoveryService,
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<ImageDiscoveryService>(ImageDiscoveryService);
    originalFetch = global.fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  // ─── Hardcoded map ────────────────────────────────────────────────────

  describe('known image map', () => {
    it('returns the known Fragrantica URL for an exact-match perfume when the URL is reachable', async () => {
      configService.get.mockReturnValue(undefined); // no Bing key

      // Mock HEAD as image/jpeg success for the known URL
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'image/jpeg' },
      } as any);

      const url = await service.findImage('Sauvage', 'Dior');
      expect(url).toBe('https://fimgs.net/mdimg/perfume/375x500.33519.jpg');
    });

    it('falls through when the known URL is not an image', async () => {
      configService.get.mockReturnValue(undefined);

      // First call (HEAD on known URL) returns text/html — not a valid image
      // Subsequent DDG calls also fail
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'text/html' },
        text: async () => '',
        json: async () => ({}),
      } as any);

      const url = await service.findImage('Sauvage', 'Dior');
      expect(url).toBeNull();
    });

    it('returns null for a perfume that is not in the known map and has no API fallback', async () => {
      configService.get.mockReturnValue(undefined);

      // Both DDG steps fail to produce anything
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => '',
        json: async () => ({}),
        headers: { get: () => '' },
      } as any);

      const url = await service.findImage('Imaginary Perfume XYZ', 'Imaginary Brand');
      expect(url).toBeNull();
    });
  });

  // ─── Bing search ──────────────────────────────────────────────────────

  describe('Bing image search', () => {
    it('uses Bing when API key is configured and known map misses', async () => {
      configService.get.mockImplementation((key: string) =>
        key === 'BING_IMAGE_SEARCH_KEY' ? 'fake-bing-key' : undefined,
      );

      const fetchMock = jest.fn();
      // 1st call: HEAD on the (non-existent in map) name, falls through
      // Actually the first network call is the Bing search itself
      fetchMock
        .mockResolvedValueOnce({
          ok: true,
          headers: { get: () => 'application/json' },
          json: async () => ({
            value: [{ contentUrl: 'https://example.com/perfume.jpg' }],
          }),
        } as any)
        // HEAD validation of the candidate
        .mockResolvedValueOnce({
          ok: true,
          headers: { get: () => 'image/jpeg' },
        } as any);

      global.fetch = fetchMock;

      const url = await service.findImage('Mystery Bottle', 'Unknown Brand');
      expect(url).toBe('https://example.com/perfume.jpg');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0][0]).toContain('bing.microsoft.com');
    });

    it('falls back when Bing returns non-OK status', async () => {
      configService.get.mockImplementation((key: string) =>
        key === 'BING_IMAGE_SEARCH_KEY' ? 'fake-bing-key' : undefined,
      );

      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 401,
        headers: { get: () => '' },
        text: async () => 'unauthorized',
        json: async () => ({}),
      } as any);

      const url = await service.findImage('Mystery Bottle', 'Unknown Brand');
      expect(url).toBeNull();
    });

    it('skips Bing candidates whose HEAD returns non-image content type', async () => {
      configService.get.mockImplementation((key: string) =>
        key === 'BING_IMAGE_SEARCH_KEY' ? 'fake-bing-key' : undefined,
      );

      global.fetch = jest.fn()
        // Bing returns one candidate
        .mockResolvedValueOnce({
          ok: true,
          headers: { get: () => 'application/json' },
          json: async () => ({ value: [{ contentUrl: 'https://example.com/redirect' }] }),
        } as any)
        // HEAD on candidate returns html
        .mockResolvedValueOnce({
          ok: true,
          headers: { get: () => 'text/html' },
        } as any)
        // DDG fallback fails
        .mockResolvedValue({
          ok: false,
          status: 500,
          headers: { get: () => '' },
          text: async () => '',
          json: async () => ({}),
        } as any);

      const url = await service.findImage('Mystery Bottle', 'Unknown Brand');
      expect(url).toBeNull();
    });
  });

  // ─── Reachability helper behavior ─────────────────────────────────────

  describe('URL validation', () => {
    it('treats a network error during HEAD as not reachable', async () => {
      configService.get.mockReturnValue(undefined);

      // Throw on any fetch (network error)
      global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));

      const url = await service.findImage('Sauvage', 'Dior');
      expect(url).toBeNull();
    });
  });
});
