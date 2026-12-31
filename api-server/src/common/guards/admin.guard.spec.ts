import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminGuard } from './admin.guard';

function makeContext(headers: Record<string, string | undefined>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers }),
      getResponse: () => ({}),
      getNext: () => ({}),
    }),
  } as unknown as ExecutionContext;
}

describe('AdminGuard', () => {
  let configService: { get: jest.Mock };
  let guard: AdminGuard;

  beforeEach(() => {
    configService = { get: jest.fn() };
    guard = new AdminGuard(configService as unknown as ConfigService);
  });

  it('allows all requests when ADMIN_API_TOKEN is not configured (dev mode)', () => {
    configService.get.mockReturnValue(undefined);
    expect(guard.canActivate(makeContext({}))).toBe(true);
  });

  it('allows all requests when ADMIN_API_TOKEN is empty string (dev mode)', () => {
    configService.get.mockReturnValue('   ');
    expect(guard.canActivate(makeContext({}))).toBe(true);
  });

  it('rejects requests with no token when ADMIN_API_TOKEN is set', () => {
    configService.get.mockReturnValue('secret');
    expect(() => guard.canActivate(makeContext({}))).toThrow(UnauthorizedException);
  });

  it('rejects requests with the wrong bearer token', () => {
    configService.get.mockReturnValue('secret');
    const ctx = makeContext({ authorization: 'Bearer wrong' });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('accepts a valid bearer token (case-insensitive prefix)', () => {
    configService.get.mockReturnValue('secret');
    expect(guard.canActivate(makeContext({ authorization: 'Bearer secret' }))).toBe(true);
    expect(guard.canActivate(makeContext({ authorization: 'bearer secret' }))).toBe(true);
    expect(guard.canActivate(makeContext({ authorization: 'BEARER secret' }))).toBe(true);
  });

  it('accepts the x-admin-token fallback header', () => {
    configService.get.mockReturnValue('secret');
    expect(guard.canActivate(makeContext({ 'x-admin-token': 'secret' }))).toBe(true);
  });

  it('rejects when both headers are wrong', () => {
    configService.get.mockReturnValue('secret');
    const ctx = makeContext({
      authorization: 'Bearer wrong',
      'x-admin-token': 'also-wrong',
    });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('handles whitespace around the token correctly', () => {
    configService.get.mockReturnValue('secret');
    expect(guard.canActivate(makeContext({ authorization: 'Bearer   secret' }))).toBe(true);
  });
});
