import { readFileSync } from 'fs';
import { ReadyDaysApiError } from './api';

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

export function handleCommandError(action: string, error: unknown): never {
  if (error instanceof ReadyDaysApiError) {
    process.stderr.write(
      `Error (${action}): ${error.message}\n`
    );
    if (error.details !== undefined) {
      process.stderr.write(`${JSON.stringify(error.details, null, 2)}\n`);
    }
    process.exit(1);
  }

  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Error (${action}): ${message}\n`);
  process.exit(1);
}
