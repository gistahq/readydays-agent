import {
  deleteCredentials,
  getAuthStatus,
  getCredentialsPath,
  loadCredentials,
  maskToken,
  resolveOriginAndMcpUrl,
} from '../config';
import { ReadyDaysMcpClient } from '../mcp-client';
import { loginWithOAuthLoopback, revokeOAuthToken } from '../oauth';
import type { BrandId, OAuthScope } from '../types';
import { getCliVersion, handleCommandError, printJson } from '../utils';

export async function authLogin(args: {
  brand?: BrandId;
  origin?: string;
  readOnly?: boolean;
  noOpen?: boolean;
  timeout?: number;
}) {
  try {
    const { origin } = resolveOriginAndMcpUrl({
      brand: args.brand,
      origin: args.origin,
    });
    const scopes: OAuthScope[] = args.readOnly
      ? ['mcp:read']
      : ['mcp:read', 'mcp:write'];

    const saved = await loginWithOAuthLoopback({
      origin,
      scopes,
      noOpen: args.noOpen,
      timeoutSeconds: args.timeout,
    });

    // Fetch business context immediately so the caller sees which business/role/scopes connected.
    let context: unknown = undefined;
    try {
      const client = new ReadyDaysMcpClient(getCliVersion());
      context = await client.callTool('get_context', {});
    } catch {
      // Non-fatal: tokens were already issued and saved
    }

    printJson({
      ok: true,
      authenticated: true,
      origin: saved.origin,
      mcpUrl: saved.resource,
      scopes: saved.scopes,
      tokenPreview: maskToken(saved.accessToken),
      ...(saved.expiresAt !== undefined
        ? { expiresAt: new Date(saved.expiresAt).toISOString() }
        : {}),
      credentialsFile: getCredentialsPath(),
      ...(context !== undefined ? { context } : {}),
    });
  } catch (error) {
    handleCommandError('auth:login', error);
  }
}

export async function authStatus(args: { verify?: boolean }) {
  try {
    const status = getAuthStatus();

    if (!status.authenticated) {
      printJson(status);
      process.stderr.write(
        'Not authenticated. Run `readydays auth:login` (OAuth 2.1) or set READYDAYS_ACCESS_TOKEN.\n'
      );
      process.exit(1);
    }

    if (args.verify) {
      const client = new ReadyDaysMcpClient(getCliVersion());
      const context = await client.callTool('get_context', {});
      printJson({
        ...getAuthStatus(),
        verified: true,
        context,
      });
      return;
    }

    printJson(status);
  } catch (error) {
    handleCommandError('auth:status', error);
  }
}

export async function authLogout(args: { revoke?: boolean }) {
  try {
    const stored = loadCredentials();
    let revoked = false;
    let revokeWarning: string | undefined;

    if (args.revoke !== false && stored) {
      const tokenToRevoke = stored.refreshToken || stored.accessToken;
      try {
        await revokeOAuthToken(stored.origin, tokenToRevoke);
        revoked = true;
      } catch (error) {
        revokeWarning = error instanceof Error ? error.message : String(error);
      }
    }

    const removed = deleteCredentials();
    printJson({
      ok: true,
      removed,
      revoked,
      ...(revokeWarning ? { revokeWarning } : {}),
      credentialsFile: getCredentialsPath(),
      envTokenPresent: Boolean(process.env.READYDAYS_ACCESS_TOKEN?.trim()),
    });
  } catch (error) {
    handleCommandError('auth:logout', error);
  }
}
