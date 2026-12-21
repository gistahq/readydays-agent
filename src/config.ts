import { chmodSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import type { AuthStatusResult, ReadyDaysConfig, StoredCredentials } from './types';

export const DEFAULT_API_URL = 'https://api.readydays.com';

export function getConfigDir(): string {
  return process.env.READYDAYS_CONFIG_DIR || join(homedir(), '.readydays');
}

export function getCredentialsPath(): string {
  return join(getConfigDir(), 'credentials.json');
}

export function normalizeApiUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function maskApiKey(apiKey: string): string {
  if (apiKey.length <= 8) {
    return `${apiKey.slice(0, 2)}***`;
  }
  return `${apiKey.slice(0, 4)}...${apiKey.slice(-4)}`;
}

export function loadCredentials(): StoredCredentials | null {
  const credentialsFile = getCredentialsPath();
  try {
    if (!existsSync(credentialsFile)) {
      return null;
    }
    const raw = readFileSync(credentialsFile, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredCredentials>;
    if (!parsed.apiKey || typeof parsed.apiKey !== 'string') {
      return null;
    }
    return {
      apiKey: parsed.apiKey,
      apiUrl: normalizeApiUrl(parsed.apiUrl || DEFAULT_API_URL),
      businessId: parsed.businessId,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveCredentials(input: {
  apiKey: string;
  apiUrl?: string;
  businessId?: string;
}): StoredCredentials {
  const configDir = getConfigDir();
  const credentialsFile = getCredentialsPath();

  if (!existsSync(configDir)) {
    mkdirSync(configDir, { recursive: true, mode: 0o700 });
  }

  const record: StoredCredentials = {
    apiKey: input.apiKey.trim(),
    apiUrl: normalizeApiUrl(input.apiUrl || DEFAULT_API_URL),
    ...(input.businessId ? { businessId: input.businessId } : {}),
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

export function getAuthStatus(): AuthStatusResult {
  const envApiKey = process.env.READYDAYS_API_KEY?.trim();
  const envApiUrl = process.env.READYDAYS_API_URL?.trim();
  const stored = loadCredentials();

  if (envApiKey) {
    return {
      authenticated: true,
      source: 'env',
      apiUrl: normalizeApiUrl(envApiUrl || stored?.apiUrl || DEFAULT_API_URL),
      apiKeyPreview: maskApiKey(envApiKey),
      ...(stored?.businessId ? { businessId: stored.businessId } : {}),
    };
  }

  if (stored) {
    return {
      authenticated: true,
      source: 'credentials',
      apiUrl: normalizeApiUrl(envApiUrl || stored.apiUrl || DEFAULT_API_URL),
      apiKeyPreview: maskApiKey(stored.apiKey),
      credentialsFile: getCredentialsPath(),
      ...(stored.businessId ? { businessId: stored.businessId } : {}),
    };
  }

  return {
    authenticated: false,
    source: 'none',
    apiUrl: normalizeApiUrl(envApiUrl || DEFAULT_API_URL),
    credentialsFile: getCredentialsPath(),
  };
}

export function getConfig(overrides?: { apiKey?: string; apiUrl?: string }): ReadyDaysConfig {
  const envApiKey = process.env.READYDAYS_API_KEY?.trim();
  const envApiUrl = process.env.READYDAYS_API_URL?.trim();
  const stored = loadCredentials();

  const apiKey = overrides?.apiKey?.trim() || envApiKey || stored?.apiKey;
  const apiUrl = normalizeApiUrl(
    overrides?.apiUrl || envApiUrl || stored?.apiUrl || DEFAULT_API_URL
  );

  if (!apiKey) {
    throw new Error(
      'Not authenticated. Set READYDAYS_API_KEY or run `readydays auth:login --api-key <your_key>`.'
    );
  }

  return {
    apiKey,
    apiUrl,
  };
}
