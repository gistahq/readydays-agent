import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ReadyDaysMcpError } from './mcp-client';

export function getCliVersion(): string {
  try {
    const pkgPath = join(__dirname, '..', 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as { version?: string };
    return pkg.version || '0.1.0';
  } catch {
    return '0.1.0';
  }
}

export function printJson(data: unknown): void {
  process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
}

export function readJsonFile<T = Record<string, unknown>>(filePath: string): T {
  let content: string;
  try {
    content = readFileSync(filePath, 'utf-8');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to read JSON file "${filePath}": ${message}`);
  }

  try {
    return JSON.parse(content) as T;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid JSON in "${filePath}": ${message}`);
  }
}

export function parseJsonString<T = Record<string, unknown>>(
  raw: string,
  label: string
): T {
  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid JSON for ${label}: ${message}`);
  }
}

export function parseCsv(raw?: string | string[]): string[] | undefined {
  if (raw === undefined) return undefined;
  const items = (Array.isArray(raw) ? raw : [raw])
    .flatMap((part) => part.split(','))
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length ? items : undefined;
}

/**
 * Parses either wall-clock minutes from midnight ("540") or HH:MM ("09:00",
 * supporting overnight shifts like "25:30" -> 1530 up to maxMinutes).
 */
export function parseMinutes(
  raw: string | number | undefined,
  label: string,
  minMinutes: number,
  maxMinutes: number
): number | undefined {
  if (raw === undefined) return undefined;
  let value: number;
  if (typeof raw === 'number') {
    value = raw;
  } else {
    const trimmed = raw.trim();
    const hhmm = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
    if (hhmm) {
      const hours = Number(hhmm[1]);
      const mins = Number(hhmm[2]);
      if (mins >= 60) {
        throw new Error(`Invalid time "${raw}" for ${label}: minutes must be 00–59.`);
      }
      value = hours * 60 + mins;
    } else if (/^\d+$/.test(trimmed)) {
      value = Number(trimmed);
    } else {
      throw new Error(
        `Invalid time "${raw}" for ${label}: pass HH:MM (e.g. 09:00) or minutes from midnight (e.g. 540).`
      );
    }
  }

  if (!Number.isInteger(value) || value < minMinutes || value > maxMinutes) {
    throw new Error(
      `${label} must be between ${minMinutes} and ${maxMinutes} minutes from midnight (got ${raw}).`
    );
  }
  return value;
}

export function handleCommandError(action: string, error: unknown): never {
  if (error instanceof ReadyDaysMcpError) {
    process.stderr.write(`Error (${action}): ${error.message}\n`);
    if (error.details !== undefined) {
      process.stderr.write(`${JSON.stringify(error.details, null, 2)}\n`);
    }
    process.exit(1);
  }

  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Error (${action}): ${message}\n`);
  process.exit(1);
}
