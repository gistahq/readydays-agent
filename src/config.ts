import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type {
  AuthStatusResult,
  BrandId,
  OAuthScope,
  StoredCredentials,
} from './types';
import { OAUTH_SCOPES } from './types';

export const BRAND_ORIGINS: Record<BrandId, string> = {
  readydays: 'https://www.readydays.com',
  calendario: 'https://www.calendariovirtual.com',
};

export const DEFAULT_ORIGIN = BRAND_ORIGINS.readydays;

export function getConfigDir(): string {
  return process.env.READYDAYS_CONFIG_DIR || join(homedir(), '.readydays');
}

export function getCredentialsPath(): string {
  return join(getConfigDir(), 'credentials.json');
}

export function normalizeOrigin(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  const parsed = new URL(trimmed);
  return `${parsed.protocol}//${parsed.host}`;
}

export function normalizeMcpUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  const parsed = new URL(trimmed);
  return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
}

export function mcpUrlForOrigin(origin: string): string {
  return `${normalizeOrigin(origin)}/api/mcp`;
}

export function resolveOriginAndMcpUrl(overrides?: {
  brand?: BrandId;
  origin?: string;
  mcpUrl?: string;
}): { origin: string; mcpUrl: string } {
  if (overrides?.mcpUrl?.trim()) {
    const mcpUrl = normalizeMcpUrl(overrides.mcpUrl);
    return { origin: normalizeOrigin(mcpUrl), mcpUrl };
  }
  if (overrides?.origin?.trim()) {
    const origin = normalizeOrigin(overrides.origin);
    return { origin, mcpUrl: mcpUrlForOrigin(origin) };
  }
  if (overrides?.brand) {
    const origin = BRAND_ORIGINS[overrides.brand];
    return { origin, mcpUrl: mcpUrlForOrigin(origin) };
  }

  const envMcpUrl = process.env.READYDAYS_MCP_URL?.trim();
  if (envMcpUrl) {
    const mcpUrl = normalizeMcpUrl(envMcpUrl);
    return { origin: normalizeOrigin(mcpUrl), mcpUrl };
  }

  const envOrigin = process.env.READYDAYS_ORIGIN?.trim();
  if (envOrigin) {
    const origin = normalizeOrigin(envOrigin);
    return { origin, mcpUrl: mcpUrlForOrigin(origin) };
  }

  const stored = loadCredentials();
  if (stored?.origin) {
    const origin = normalizeOrigin(stored.origin);
    return { origin, mcpUrl: stored.resource || mcpUrlForOrigin(origin) };
  }

  return { origin: DEFAULT_ORIGIN, mcpUrl: mcpUrlForOrigin(DEFAULT_ORIGIN) };
}

export function parseScopes(raw?: string | readonly string[]): OAuthScope[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.trim().split(/\s+/).filter(Boolean)
      : [];
  const valid: OAuthScope[] = [];
  for (const item of list) {
    if ((OAUTH_SCOPES as readonly string[]).includes(item) && !valid.includes(item as OAuthScope)) {
      valid.push(item as OAuthScope);
    }
  }
  return valid;
}

export function maskToken(token: string): string {
  if (token.length <= 10) {
    return `${token.slice(0, 2)}***`;
  }
  return `${token.slice(0, 6)}...${token.slice(-4)}`;
}

export function loadCredentials(): StoredCredentials | null {
  const credentialsFile = getCredentialsPath();
  try {
    if (!existsSync(credentialsFile)) {
      return null;
    }
    const raw = readFileSync(credentialsFile, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredCredentials>;
    if (!parsed.accessToken || typeof parsed.accessToken !== 'string') {
      return null;
    }
    const origin = normalizeOrigin(parsed.origin || DEFAULT_ORIGIN);
    return {
      origin,
      resource: parsed.resource ? normalizeMcpUrl(parsed.resource) : mcpUrlForOrigin(origin),
      clientId: typeof parsed.clientId === 'string' ? parsed.clientId : undefined,
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : undefined,
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : undefined,
      scopes: parseScopes(parsed.scopes),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveCredentials(input: Omit<StoredCredentials, 'updatedAt'>): StoredCredentials {
  const configDir = getConfigDir();
  const credentialsFile = getCredentialsPath();

  if (!existsSync(configDir)) {
    mkdirSync(configDir, { recursive: true, mode: 0o700 });
  }

  const origin = normalizeOrigin(input.origin);
  const record: StoredCredentials = {
    origin,
    resource: normalizeMcpUrl(input.resource || mcpUrlForOrigin(origin)),
    ...(input.clientId ? { clientId: input.clientId } : {}),
    accessToken: input.accessToken.trim(),
    ...(input.refreshToken ? { refreshToken: input.refreshToken.trim() } : {}),
    ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
    scopes: parseScopes(input.scopes),
    updatedAt: new Date().toISOString(),
  };

  writeFileSync(credentialsFile, `${JSON.stringify(record, null, 2)}\n`, {
    encoding: 'utf-8',
    mode: 0o600,
  });
  chmodSync(credentialsFile, 0o600);

  return record;
}

export function deleteCredentials(): boolean {
  const credentialsFile = getCredentialsPath();
  if (!existsSync(credentialsFile)) {
    return false;
  }
  unlinkSync(credentialsFile);
  return true;
}

export function getAuthStatus(now = Date.now()): AuthStatusResult {
  const envToken = process.env.READYDAYS_ACCESS_TOKEN?.trim();
  const stored = loadCredentials();
  const { origin, mcpUrl } = resolveOriginAndMcpUrl();

  if (envToken) {
    return {
      authenticated: true,
      source: 'env',
      origin,
      mcpUrl,
      scopes: stored?.scopes ?? [],
      tokenPreview: maskToken(envToken),
    };
  }

  if (stored) {
    const expired = stored.expiresAt !== undefined ? stored.expiresAt <= now : false;
    return {
      authenticated: true,
      source: 'credentials',
      origin,
      mcpUrl,
      scopes: stored.scopes,
      tokenPreview: maskToken(stored.accessToken),
      ...(stored.expiresAt !== undefined
        ? { expiresAt: new Date(stored.expiresAt).toISOString(), expired }
        : {}),
      hasRefreshToken: Boolean(stored.refreshToken),
      ...(stored.clientId ? { clientId: stored.clientId } : {}),
      credentialsFile: getCredentialsPath(),
    };
  }

  return {
    authenticated: false,
    source: 'none',
    origin,
    mcpUrl,
    scopes: [],
    credentialsFile: getCredentialsPath(),
  };
}
