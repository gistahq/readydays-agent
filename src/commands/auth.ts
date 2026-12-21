import { createInterface } from 'node:readline/promises';
import { ReadyDaysAPI } from '../api';
import {
  DEFAULT_API_URL,
  deleteCredentials,
  getAuthStatus,
  getConfig,
  getCredentialsPath,
  maskApiKey,
  normalizeApiUrl,
  saveCredentials,
} from '../config';
import { handleCommandError, printJson } from '../utils';

async function promptForApiKey(): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error(
      'No API key provided. Pass --api-key <key> or set READYDAYS_API_KEY in the environment.'
    );
  }

  const rl = createInterface({
    input: process.stdin,
    output: process.stderr,
  });

  try {
    const answer = await rl.question('Enter your ReadyDays API key: ');
    return answer.trim();
  } finally {
    rl.close();
  }
}

export async function authLogin(args: {
  apiKey?: string;
  apiUrl?: string;
  businessId?: string;
  verify?: boolean;
}) {
  try {
    const apiKey = (args.apiKey || process.env.READYDAYS_API_KEY || (await promptForApiKey())).trim();
    if (!apiKey) {
      throw new Error('API key cannot be empty.');
    }

    const apiUrl = normalizeApiUrl(
      args.apiUrl || process.env.READYDAYS_API_URL || DEFAULT_API_URL
    );

    let verifiedAccount: unknown = undefined;
    if (args.verify) {
      const api = new ReadyDaysAPI({ apiKey, apiUrl });
      verifiedAccount = await api.getMe();
    }

    const saved = saveCredentials({
      apiKey,
      apiUrl,
      businessId: args.businessId,
    });

    printJson({
      ok: true,
      authenticated: true,
      apiUrl: saved.apiUrl,
      apiKeyPreview: maskApiKey(saved.apiKey),
      credentialsFile: getCredentialsPath(),
      verified: Boolean(args.verify),
      ...(verifiedAccount !== undefined ? { account: verifiedAccount } : {}),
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
        'Not authenticated. Run `readydays auth:login --api-key <key>` or export READYDAYS_API_KEY.\n'
      );
      process.exit(1);
    }

    if (args.verify) {
      const config = getConfig();
      const api = new ReadyDaysAPI(config);
      const account = await api.getMe();
      printJson({
        ...status,
        verified: true,
        account,
      });
      return;
    }

    printJson(status);
  } catch (error) {
    handleCommandError('auth:status', error);
  }
}

export async function authLogout() {
  try {
    const removed = deleteCredentials();
    printJson({
      ok: true,
      removed,
      credentialsFile: getCredentialsPath(),
      envKeyPresent: Boolean(process.env.READYDAYS_API_KEY?.trim()),
    });
  } catch (error) {
    handleCommandError('auth:logout', error);
  }
}
