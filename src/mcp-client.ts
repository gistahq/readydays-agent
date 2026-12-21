import {
  loadCredentials,
  resolveOriginAndMcpUrl,
} from './config';
import { refreshAccessToken } from './oauth';
import type { McpToolInfo, StoredCredentials } from './types';

export const MCP_PROTOCOL_VERSION = '2026-07-28';
const REFRESH_BUFFER_MS = 60_000;

export class ReadyDaysMcpError extends Error {
  public readonly status?: number;
  public readonly code?: string;
  public readonly details?: unknown;

  constructor(message: string, opts?: { status?: number; code?: string; details?: unknown }) {
    super(message);
    this.name = 'ReadyDaysMcpError';
    this.status = opts?.status;
    this.code = opts?.code;
    this.details = opts?.details;
  }
}

interface JsonRpcResponse {
  jsonrpc?: string;
  id?: number | string | null;
  result?: {
    tools?: McpToolInfo[];
    content?: Array<{ type?: string; text?: string }>;
    isError?: boolean;
    [key: string]: unknown;
  };
  error?: {
    code?: number;
    message?: string;
    data?: unknown;
  };
}

function parseMcpResponseText(contentType: string, rawText: string): JsonRpcResponse {
  if (contentType.includes('text/event-stream')) {
    const dataLines = rawText
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter(Boolean);

    for (let i = dataLines.length - 1; i >= 0; i--) {
      try {
        return JSON.parse(dataLines[i]) as JsonRpcResponse;
      } catch {
        // continue scanning SSE events
      }
    }
    throw new ReadyDaysMcpError('Failed to parse SSE response from ReadyDays MCP server.');
  }

  try {
    return JSON.parse(rawText) as JsonRpcResponse;
  } catch {
    throw new ReadyDaysMcpError(`Unexpected non-JSON response from ReadyDays MCP server: ${rawText.slice(0, 200)}`);
  }
}

export class ReadyDaysMcpClient {
  private readonly cliVersion: string;
  private requestCounter = 0;

  constructor(cliVersion = '0.1.0') {
    this.cliVersion = cliVersion;
  }

  private async resolveAuth(): Promise<{
    mcpUrl: string;
    accessToken: string;
    stored: StoredCredentials | null;
  }> {
    const envToken = process.env.READYDAYS_ACCESS_TOKEN?.trim();
    const { mcpUrl } = resolveOriginAndMcpUrl();

    if (envToken) {
      return { mcpUrl, accessToken: envToken, stored: null };
    }

    let stored = loadCredentials();
    if (!stored) {
      throw new ReadyDaysMcpError(
        'Not authenticated. Run `readydays auth:login` (OAuth 2.1) or set READYDAYS_ACCESS_TOKEN.'
      );
    }

    if (
      stored.expiresAt !== undefined &&
      stored.expiresAt - Date.now() <= REFRESH_BUFFER_MS &&
      stored.refreshToken
    ) {
      stored = await refreshAccessToken(stored);
    }

    return {
      mcpUrl: process.env.READYDAYS_MCP_URL?.trim() || stored.resource || mcpUrl,
      accessToken: stored.accessToken,
      stored,
    };
  }

  private async sendRpc(
    method: 'tools/list' | 'tools/call',
    params: Record<string, unknown>,
    toolName?: string
  ): Promise<JsonRpcResponse> {
    const auth = await this.resolveAuth();
    const doPost = async (accessToken: string): Promise<Response> => {
      const id = ++this.requestCounter;
      const headers: Record<string, string> = {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': MCP_PROTOCOL_VERSION,
        'Mcp-Method': method,
      };
      if (toolName) {
        headers['Mcp-Name'] = toolName;
      }

      const body = {
        jsonrpc: '2.0',
        id,
        method,
        params: {
          ...params,
          _meta: {
            'io.modelcontextprotocol/protocolVersion': MCP_PROTOCOL_VERSION,
            'io.modelcontextprotocol/clientInfo': {
              name: 'readydays-cli',
              version: this.cliVersion,
            },
            'io.modelcontextprotocol/clientCapabilities': {},
          },
        },
      };

      try {
        return await fetch(auth.mcpUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new ReadyDaysMcpError(`Network request failed for ${auth.mcpUrl}: ${message}`);
      }
    };

    let response = await doPost(auth.accessToken);

    // Retry once after automatic refresh-token rotation when access token expires or is rejected.
    if (response.status === 401 && auth.stored?.refreshToken) {
      const refreshed = await refreshAccessToken(auth.stored);
      response = await doPost(refreshed.accessToken);
    }

    const contentType = response.headers.get('content-type') || '';
    const rawText = await response.text();

    if (response.status === 401) {
      throw new ReadyDaysMcpError(
        'Unauthorized (401). Your ReadyDays session may have expired, been revoked, or MCP may be disabled in Settings -> Privacy. Run `readydays auth:login` to reconnect.',
        { status: 401, code: 'unauthorized' }
      );
    }

    if (response.status === 403) {
      const wwwAuth = response.headers.get('www-authenticate') || '';
      if (wwwAuth.includes('insufficient_scope') || rawText.includes('insufficient_scope')) {
        throw new ReadyDaysMcpError(
          'Insufficient OAuth scope (403): write access (`mcp:write`) is required. Ensure writes are enabled in ReadyDays Settings -> Privacy and run `readydays auth:login` approving write access.',
          { status: 403, code: 'insufficient_scope' }
        );
      }
      throw new ReadyDaysMcpError(`Forbidden (403): ${rawText || response.statusText}`, {
        status: 403,
        code: 'forbidden',
      });
    }

    if (response.status === 429) {
      throw new ReadyDaysMcpError('Rate limited (429). Please wait a moment before retrying.', {
        status: 429,
        code: 'rate_limited',
      });
    }

    if (!response.ok) {
      throw new ReadyDaysMcpError(
        `MCP HTTP error (${response.status}): ${rawText || response.statusText}`,
        { status: response.status }
      );
    }

    const rpc = parseMcpResponseText(contentType, rawText);
    if (rpc.error) {
      throw new ReadyDaysMcpError(
        `MCP JSON-RPC error (${rpc.error.code ?? 'unknown'}): ${rpc.error.message || 'Request failed'}`,
        { details: rpc.error.data }
      );
    }

    return rpc;
  }

  async listTools(): Promise<McpToolInfo[]> {
    const rpc = await this.sendRpc('tools/list', {});
    return rpc.result?.tools ?? [];
  }

  async callTool<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    // Strip undefined fields so strict server Zod schemas receive clean payloads
    const cleanArgs: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(args)) {
      if (value !== undefined) {
        cleanArgs[key] = value;
      }
    }

    const rpc = await this.sendRpc(
      'tools/call',
      { name, arguments: cleanArgs },
      name
    );

    const result = rpc.result;
    const textPart = result?.content?.find((c) => typeof c.text === 'string')?.text;

    if (result?.isError) {
      throw new ReadyDaysMcpError(
        textPart || `Tool "${name}" returned an error.`,
        { code: 'tool_error' }
      );
    }

    if (textPart === undefined) {
      return (result ?? { ok: true }) as T;
    }

    try {
      return JSON.parse(textPart) as T;
    } catch {
      return { text: textPart } as T;
    }
  }
}
