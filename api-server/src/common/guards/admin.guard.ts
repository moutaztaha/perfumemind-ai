import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

/**
 * Simple shared-secret guard for admin endpoints.
 *
 * The admin client must send `Authorization: Bearer <ADMIN_API_TOKEN>`
 * where the token matches the ADMIN_API_TOKEN env variable.
 *
 * Behavior:
 *   - If ADMIN_API_TOKEN is not set in the environment, the guard logs a
 *     warning and allows all requests (dev-friendly default).
 *   - If ADMIN_API_TOKEN is set, all requests must present the bearer token
 *     or they get 401.
 *
 * Token can also be supplied via the `x-admin-token` header for non-browser
 * tooling that can't easily set Authorization (e.g. curl one-liners).
 */
@Injectable()
export class AdminGuard implements CanActivate {
  private readonly logger = new Logger(AdminGuard.name);
  private warnedNoToken = false;

  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.configService.get<string>('ADMIN_API_TOKEN');

    if (!expected || expected.trim() === '') {
      if (!this.warnedNoToken) {
        this.logger.warn(
          'ADMIN_API_TOKEN is not set. Admin endpoints are UNPROTECTED. ' +
          'Set ADMIN_API_TOKEN in api-server/.env to enable bearer-token auth.',
        );
        this.warnedNoToken = true;
      }
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const provided = this.extractToken(request);

    if (!provided || provided !== expected) {
      throw new UnauthorizedException(
        'Admin endpoint requires a valid bearer token. ' +
        'Set Authorization: Bearer <token> or x-admin-token header.',
      );
    }

    return true;
  }

  private extractToken(request: Request): string | null {
    const authHeader = request.headers['authorization'];
    if (typeof authHeader === 'string') {
      const match = authHeader.match(/^Bearer\s+(.+)$/i);
      if (match) return match[1].trim();
    }
    const xHeader = request.headers['x-admin-token'];
    if (typeof xHeader === 'string' && xHeader.trim()) return xHeader.trim();
    return null;
  }
}
