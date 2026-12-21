import { exec } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  mcpUrlForOrigin,
  normalizeOrigin,
  parseScopes,
  saveCredentials,
} from './config';
import type { OAuthScope, OAuthServerMetadata, StoredCredentials, TokenResponse } from './types';

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(48).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function openBrowser(url: string): void {
  const platform = process.platform;
  if (platform === 'darwin') {
    exec(`open "${url}"`);
  } else if (platform === 'win32') {
    exec(`start "" "${url}"`);
  } else {
    exec(`xdg-open "${url}"`);
  }
}

export async function discoverOAuthMetadata(origin: string): Promise<OAuthServerMetadata> {
  const normalized = normalizeOrigin(origin);
  const fallback: OAuthServerMetadata = {
    issuer: normalized,
    authorization_endpoint: `${normalized}/oauth/authorize`,
    token_endpoint: `${normalized}/api/oauth/token`,
    registration_endpoint: `${normalized}/api/oauth/register`,
    revocation_endpoint: `${normalized}/api/oauth/revoke`,
    scopes_supported: ['mcp:read', 'mcp:write'],
    code_challenge_methods_supported: ['S256'],
  };

  try {
    const res = await fetch(`${normalized}/.well-known/oauth-authorization-server`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as Partial<OAuthServerMetadata>;
    if (!data.authorization_endpoint || !data.token_endpoint) return fallback;
    return {
      issuer: data.issuer || normalized,
      authorization_endpoint: data.authorization_endpoint,
      token_endpoint: data.token_endpoint,
      registration_endpoint: data.registration_endpoint || fallback.registration_endpoint,
      revocation_endpoint: data.revocation_endpoint || fallback.revocation_endpoint,
      scopes_supported: data.scopes_supported || fallback.scopes_supported,
      code_challenge_methods_supported:
        data.code_challenge_methods_supported || fallback.code_challenge_methods_supported,
    };
  } catch {
    return fallback;
  }
}

export async function registerDcrClient(
  registrationEndpoint: string,
  redirectUri: string,
  clientName = 'ReadyDays CLI'
): Promise<{ clientId: string }> {
  const res = await fetch(registrationEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      client_name: clientName,
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    }),
  });

  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    body = {};
  }

  if (!res.ok || typeof body.client_id !== 'string') {
    const desc =
      typeof body.error_description === 'string'
        ? body.error_description
        : typeof body.error === 'string'
          ? body.error
          : text || res.statusText;
    throw new Error(`OAuth client registration failed (${res.status}): ${desc}`);
  }

  return { clientId: body.client_id };
}

export async function exchangeAuthorizationCode(params: {
  tokenEndpoint: string;
  code: string;
  redirectUri: string;
  clientId: string;
  codeVerifier: string;
  resource: string;
}): Promise<TokenResponse> {
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: params.clientId,
    code_verifier: params.codeVerifier,
    resource: params.resource,
  });

  const res = await fetch(params.tokenEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: form.toString(),
  });

  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    body = {};
  }

  if (!res.ok || typeof body.access_token !== 'string') {
    const desc =
      typeof body.error_description === 'string'
        ? body.error_description
        : typeof body.error === 'string'
          ? body.error
          : text || res.statusText;
    throw new Error(`OAuth token exchange failed (${res.status}): ${desc}`);
  }

  return body as unknown as TokenResponse;
}

export async function refreshAccessToken(
  credentials: StoredCredentials
): Promise<StoredCredentials> {
  if (!credentials.refreshToken) {
    throw new Error(
      'Access token expired and no refresh token is stored. Run `readydays auth:login` to sign in again.'
    );
  }

  const metadata = await discoverOAuthMetadata(credentials.origin);
  const form = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: credentials.refreshToken,
    resource: credentials.resource || mcpUrlForOrigin(credentials.origin),
  });
  if (credentials.clientId) {
    form.set('client_id', credentials.clientId);
  }

  const res = await fetch(metadata.token_endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: form.toString(),
  });

  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    body = {};
  }

  if (!res.ok || typeof body.access_token !== 'string') {
    const desc =
      typeof body.error_description === 'string'
        ? body.error_description
        : typeof body.error === 'string'
          ? body.error
          : text || res.statusText;
    throw new Error(
      `Failed to refresh OAuth token (${res.status}): ${desc}. Run \`readydays auth:login\` to sign in again.`
    );
  }

  const tok = body as unknown as TokenResponse;
  const expiresAt =
    typeof tok.expires_in === 'number'
      ? Date.now() + tok.expires_in * 1000
      : credentials.expiresAt;

  return saveCredentials({
    origin: credentials.origin,
    resource: credentials.resource,
    clientId: credentials.clientId,
    accessToken: tok.access_token,
    refreshToken: tok.refresh_token || credentials.refreshToken,
    expiresAt,
    scopes: tok.scope ? parseScopes(tok.scope) : credentials.scopes,
  });
}

export async function revokeOAuthToken(origin: string, token: string): Promise<void> {
  const metadata = await discoverOAuthMetadata(origin);
  const endpoint = metadata.revocation_endpoint || `${normalizeOrigin(origin)}/api/oauth/revoke`;
  const form = new URLSearchParams({ token });

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: form.toString(),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Token revocation failed (${res.status}): ${text || res.statusText}`);
  }
}

function callbackHtml(title: string, message: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${title}</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, -apple-system, sans-serif; background: #f6f6f8; color: #18181b; padding: 20px; }
  main { max-width: 440px; width: 100%; background: #fff; border: 1px solid #e4e4e7; border-radius: 14px; padding: 24px; box-shadow: 0 4px 20px rgba(0,0,0,.05); }
  h1 { margin: 0 0 8px; font-size: 1.2rem; }
  p { margin: 0; font-size: .95rem; line-height: 1.45; color: #52525b; }
</style>
</head>
<body><main><h1>${title}</h1><p>${message}</p></main></body>
</html>`;
}

export async function loginWithOAuthLoopback(opts: {
  origin: string;
  scopes: OAuthScope[];
  noOpen?: boolean;
  timeoutSeconds?: number;
  clientName?: string;
}): Promise<StoredCredentials> {
  const origin = normalizeOrigin(opts.origin);
  const resource = mcpUrlForOrigin(origin);
  const metadata = await discoverOAuthMetadata(origin);
  const registrationEndpoint = metadata.registration_endpoint || `${origin}/api/oauth/register`;

  // Register loopback redirect URI (ReadyDays enforces RFC 8252 §7.3: matches any loopback port)
  const { clientId } = await registerDcrClient(
    registrationEndpoint,
    'http://127.0.0.1/callback',
    opts.clientName || 'ReadyDays CLI'
  );

  const { codeVerifier, codeChallenge } = createPkcePair();
  const state = randomBytes(24).toString('base64url');
  const timeoutMs = (opts.timeoutSeconds ?? 300) * 1000;

  const callbackPromise = new Promise<{ code: string; redirectUri: string; server: http.Server }>(
    (resolve, reject) => {
      let settled = false;
      let timer: NodeJS.Timeout | undefined;

      const server = http.createServer((req, res) => {
        if (settled) {
          res.writeHead(200, { 'Content-Type': 'text/plain' });
          res.end('Authorization already completed.');
          return;
        }

        const port = (server.address() as AddressInfo).port;
        const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
        if (reqUrl.pathname !== '/callback') {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not found');
          return;
        }

        const returnedState = reqUrl.searchParams.get('state');
        const returnedIss = reqUrl.searchParams.get('iss');
        const oauthError = reqUrl.searchParams.get('error');
        const oauthErrorDesc = reqUrl.searchParams.get('error_description');
        const code = reqUrl.searchParams.get('code');

        const finish = (err: Error | null, result?: { code: string; redirectUri: string; server: http.Server }) => {
          settled = true;
          if (timer) clearTimeout(timer);
          if (err) reject(err);
          else if (result) resolve(result);
        };

        if (returnedIss && normalizeOrigin(returnedIss) !== normalizeOrigin(metadata.issuer)) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            callbackHtml('Authorization failed', 'Issuer mismatch (RFC 9207). You can close this window.')
          );
          finish(new Error(`OAuth issuer mismatch: expected ${metadata.issuer}, got ${returnedIss}`));
          return;
        }

        if (returnedState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            callbackHtml('Authorization failed', 'Invalid OAuth state parameter. You can close this window.')
          );
          finish(new Error('OAuth state mismatch.'));
          return;
        }

        if (oauthError) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            callbackHtml(
              'Authorization denied',
              oauthErrorDesc || oauthError || 'Access was not granted.'
            )
          );
          finish(new Error(`OAuth authorization failed (${oauthError}): ${oauthErrorDesc || oauthError}`));
          return;
        }

        if (!code) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(callbackHtml('Authorization failed', 'Missing authorization code.'));
          finish(new Error('Missing authorization code in OAuth callback.'));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          callbackHtml(
            'ReadyDays CLI connected',
            'Authorization succeeded. You can close this browser tab and return to your terminal.'
          )
        );
        finish(null, {
          code,
          redirectUri: `http://127.0.0.1:${port}/callback`,
          server,
        });
      });

      server.on('error', (err) => {
        if (!settled) {
          settled = true;
          if (timer) clearTimeout(timer);
          reject(err);
        }
      });

      server.listen(0, '127.0.0.1', () => {
        const port = (server.address() as AddressInfo).port;
        const redirectUri = `http://127.0.0.1:${port}/callback`;
        const authUrl = new URL(metadata.authorization_endpoint);
        authUrl.searchParams.set('client_id', clientId);
        authUrl.searchParams.set('redirect_uri', redirectUri);
        authUrl.searchParams.set('response_type', 'code');
        authUrl.searchParams.set('code_challenge', codeChallenge);
        authUrl.searchParams.set('code_challenge_method', 'S256');
        authUrl.searchParams.set('resource', resource);
        authUrl.searchParams.set('scope', opts.scopes.join(' '));
        authUrl.searchParams.set('state', state);

        process.stderr.write(`Authorize ReadyDays CLI in your browser:\n${authUrl.toString()}\n`);
        process.stderr.write(
          `(Requires MCP to be enabled in ReadyDays Settings -> Privacy.)\n`
        );

        if (!opts.noOpen) {
          openBrowser(authUrl.toString());
        }

        timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            server.close();
            reject(new Error(`OAuth login timed out after ${opts.timeoutSeconds ?? 300}s.`));
          }
        }, timeoutMs);
      });
    }
  );

  let serverToClose: http.Server | null = null;
  try {
    const { code, redirectUri, server } = await callbackPromise;
    serverToClose = server;
    const token = await exchangeAuthorizationCode({
      tokenEndpoint: metadata.token_endpoint,
      code,
      redirectUri,
      clientId,
      codeVerifier,
      resource,
    });

    const expiresAt =
      typeof token.expires_in === 'number'
        ? Date.now() + token.expires_in * 1000
        : undefined;

    return saveCredentials({
      origin,
      resource,
      clientId,
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresAt,
      scopes: token.scope ? parseScopes(token.scope) : opts.scopes,
    });
  } finally {
    if (serverToClose) {
      await new Promise<void>((resolve) => serverToClose!.close(() => resolve()));
    }
  }
}
