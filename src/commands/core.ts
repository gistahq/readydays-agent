import { ReadyDaysMcpClient } from '../mcp-client';
import {
  getCliVersion,
  handleCommandError,
  parseJsonString,
  printJson,
  readJsonFile,
} from '../utils';

function client(): ReadyDaysMcpClient {
  return new ReadyDaysMcpClient(getCliVersion());
}

export async function getContext() {
  try {
    printJson(await client().callTool('get_context', {}));
  } catch (error) {
    handleCommandError('context', error);
  }
}

export async function listLocations() {
  try {
    printJson(await client().callTool('locations_list', {}));
  } catch (error) {
    handleCommandError('locations:list', error);
  }
}

export async function listProfessionals() {
  try {
    printJson(await client().callTool('professionals_list', {}));
  } catch (error) {
    handleCommandError('professionals:list', error);
  }
}

export async function getReportsSummary(args: { month?: string }) {
  try {
    printJson(await client().callTool('reports_summary', { month: args.month }));
  } catch (error) {
    handleCommandError('reports:summary', error);
  }
}

export async function listTools() {
  try {
    const tools = await client().listTools();
    printJson({ count: tools.length, tools });
  } catch (error) {
    handleCommandError('tools:list', error);
  }
}

export async function callTool(args: {
  name: string;
  args?: string;
  json?: string;
}) {
  try {
    let payload: Record<string, unknown> = {};
    if (args.json) {
      payload = readJsonFile<Record<string, unknown>>(args.json);
    } else if (args.args) {
      payload = parseJsonString<Record<string, unknown>>(args.args, '--args');
    }
    printJson(await client().callTool(args.name, payload));
  } catch (error) {
    handleCommandError(`tools:call ${args.name}`, error);
  }
}
