import { ReadyDaysMcpClient } from '../mcp-client';
import {
  getCliVersion,
  handleCommandError,
  parseCsv,
  printJson,
  readJsonFile,
} from '../utils';

function client(): ReadyDaysMcpClient {
  return new ReadyDaysMcpClient(getCliVersion());
}

export async function listCustomers(args: {
  q?: string;
  tag?: string;
  limit?: number;
  cursor?: string;
}) {
  try {
    printJson(
      await client().callTool('customers_list', {
        q: args.q,
        tag: args.tag,
        limit: args.limit,
        cursor: args.cursor,
      })
    );
  } catch (error) {
    handleCommandError('customers:list', error);
  }
}

export async function getCustomerHistory(args: { id: string }) {
  try {
    printJson(await client().callTool('customers_history', { id: args.id }));
  } catch (error) {
    handleCommandError('customers:history', error);
  }
}

export async function createCustomer(args: {
  json?: string;
  name?: string;
  email?: string;
  phone?: string;
  tags?: string | string[];
  birthday?: string;
}) {
  try {
    let payload: Record<string, unknown>;
    if (args.json) {
      payload = readJsonFile<Record<string, unknown>>(args.json);
    } else {
      if (!args.name) throw new Error('--name is required unless --json is provided.');
      const tags = parseCsv(args.tags);
      payload = {
        name: args.name,
        ...(args.email !== undefined ? { email: args.email } : {}),
        ...(args.phone !== undefined ? { phone: args.phone } : {}),
        ...(tags !== undefined ? { tags } : {}),
        ...(args.birthday !== undefined ? { birthday: args.birthday } : {}),
      };
    }

    printJson(await client().callTool('customers_create', payload));
  } catch (error) {
    handleCommandError('customers:create', error);
  }
}

export async function updateCustomer(args: {
  id: string;
  json?: string;
  name?: string;
  email?: string;
  phone?: string;
  tags?: string | string[];
  birthday?: string;
}) {
  try {
    let payload: Record<string, unknown>;
    if (args.json) {
      payload = { id: args.id, ...readJsonFile<Record<string, unknown>>(args.json) };
    } else {
      const tags = parseCsv(args.tags);
      payload = {
        id: args.id,
        ...(args.name !== undefined ? { name: args.name } : {}),
        ...(args.email !== undefined ? { email: args.email } : {}),
        ...(args.phone !== undefined ? { phone: args.phone } : {}),
        ...(tags !== undefined ? { tags } : {}),
        ...(args.birthday !== undefined ? { birthday: args.birthday } : {}),
      };
      if (Object.keys(payload).length <= 1) {
        throw new Error('Provide at least one field to update (--name, --email, --phone, --tags, --birthday) or --json.');
      }
    }

    printJson(await client().callTool('customers_update', payload));
  } catch (error) {
    handleCommandError('customers:update', error);
  }
}
