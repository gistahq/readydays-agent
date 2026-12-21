import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..');
const CLI_PATH = join(REPO_ROOT, 'dist', 'index.js');

async function runCli(args, envOverrides = {}) {
  const env = {
    ...process.env,
    ...envOverrides,
  };
  for (const [key, value] of Object.entries(envOverrides)) {
    if (value === undefined) {
      delete env[key];
    }
  }

  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [CLI_PATH, ...args], {
      cwd: REPO_ROOT,
      env,
      encoding: 'utf-8',
    });
    return { exitCode: 0, stdout, stderr };
  } catch (error) {
    return {
      exitCode: error.code ?? 1,
      stdout: error.stdout?.toString?.() ?? '',
      stderr: error.stderr?.toString?.() ?? '',
    };
  }
}

describe('ReadyDays CLI OAuth 2.1 + MCP end-to-end', () => {
  let server;
  let origin;
  let mcpUrl;
  let configDir;

  const registeredClients = new Map();
  const authCodes = new Map();
  const revokedTokens = new Set();
  const activeTokens = new Map(); // token -> { scopes, expired }
  const refreshTokens = new Map(); // refresh -> { clientId, scopes }
  let mcpCalls = [];

  before(async () => {
    configDir = mkdtempSync(join(tmpdir(), 'readydays-cli-test-'));

    server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        const rawBody = Buffer.concat(chunks).toString('utf-8');
        const url = new URL(req.url, origin);

        // 1. OAuth 2.1 Discovery
        if (req.method === 'GET' && url.pathname === '/.well-known/oauth-authorization-server') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              issuer: origin,
              authorization_endpoint: `${origin}/oauth/authorize`,
              token_endpoint: `${origin}/api/oauth/token`,
              registration_endpoint: `${origin}/api/oauth/register`,
              revocation_endpoint: `${origin}/api/oauth/revoke`,
              response_types_supported: ['code'],
              grant_types_supported: ['authorization_code', 'refresh_token'],
              token_endpoint_auth_methods_supported: ['none'],
              code_challenge_methods_supported: ['S256'],
              scopes_supported: ['mcp:read', 'mcp:write'],
            })
          );
          return;
        }

        // 2. Dynamic Client Registration (RFC 7591)
        if (req.method === 'POST' && url.pathname === '/api/oauth/register') {
          const body = JSON.parse(rawBody);
          const clientId = `dcr_test_${registeredClients.size + 1}`;
          registeredClients.set(clientId, body);
          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              client_id: clientId,
              client_name: body.client_name,
              redirect_uris: body.redirect_uris,
              token_endpoint_auth_method: 'none',
            })
          );
          return;
        }

        // 3. OAuth Consent / Authorize (auto-approves for tests, verifies PKCE + resource)
        if (req.method === 'GET' && url.pathname === '/oauth/authorize') {
          const clientId = url.searchParams.get('client_id');
          const redirectUri = url.searchParams.get('redirect_uri');
          const state = url.searchParams.get('state');
          const challenge = url.searchParams.get('code_challenge');
          const method = url.searchParams.get('code_challenge_method');
          const resource = url.searchParams.get('resource');
          const scope = url.searchParams.get('scope') || 'mcp:read';

          if (!registeredClients.has(clientId) || method !== 'S256' || resource !== mcpUrl) {
            res.writeHead(400, { 'Content-Type': 'text/plain' });
            res.end('invalid oauth params');
            return;
          }

          const code = `code_${authCodes.size + 1}`;
          authCodes.set(code, {
            clientId,
            redirectUri,
            challenge,
            resource,
            scopes: scope.split(/\s+/).filter(Boolean),
          });

          const cb = new URL(redirectUri);
          cb.searchParams.set('code', code);
          cb.searchParams.set('state', state);
          cb.searchParams.set('iss', origin);
          res.writeHead(302, { Location: cb.toString() });
          res.end();
          return;
        }

        // 4. Token Exchange & Rotating Refresh
        if (req.method === 'POST' && url.pathname === '/api/oauth/token') {
          const form = new URLSearchParams(rawBody);
          const grantType = form.get('grant_type');

          if (grantType === 'authorization_code') {
            const code = form.get('code');
            const verifier = form.get('code_verifier') || '';
            const entry = authCodes.get(code);
            if (!entry) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'invalid_grant' }));
              return;
            }
            const computed = createHash('sha256').update(verifier).digest('base64url');
            if (
              computed !== entry.challenge ||
              form.get('client_id') !== entry.clientId ||
              form.get('redirect_uri') !== entry.redirectUri ||
              form.get('resource') !== mcpUrl
            ) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'invalid_grant', error_description: 'PKCE/binding mismatch' }));
              return;
            }
            authCodes.delete(code);

            const access = 'at_oauth_initial_1234567890';
            const refresh = 'rt_oauth_initial_1234567890';
            activeTokens.set(access, { scopes: entry.scopes, expired: false });
            refreshTokens.set(refresh, { clientId: entry.clientId, scopes: entry.scopes });

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                access_token: access,
                token_type: 'Bearer',
                expires_in: 3600,
                refresh_token: refresh,
                scope: entry.scopes.join(' '),
              })
            );
            return;
          }

          if (grantType === 'refresh_token') {
            const rt = form.get('refresh_token');
            const entry = refreshTokens.get(rt);
            if (!entry || form.get('resource') !== mcpUrl) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'invalid_grant' }));
              return;
            }
            refreshTokens.delete(rt);
            const nextAccess = 'at_oauth_rotated_9876543210';
            const nextRefresh = 'rt_oauth_rotated_9876543210';
            activeTokens.set(nextAccess, { scopes: entry.scopes, expired: false });
            refreshTokens.set(nextRefresh, { clientId: entry.clientId, scopes: entry.scopes });

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                access_token: nextAccess,
                token_type: 'Bearer',
                expires_in: 3600,
                refresh_token: nextRefresh,
                scope: entry.scopes.join(' '),
              })
            );
            return;
          }
        }

        // 5. Revocation (RFC 7009)
        if (req.method === 'POST' && url.pathname === '/api/oauth/revoke') {
          const form = new URLSearchParams(rawBody);
          const tok = form.get('token');
          if (tok) revokedTokens.add(tok);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
          return;
        }

        // 6. Stateless MCP HTTP Endpoint (/api/mcp)
        if (req.method === 'POST' && url.pathname === '/api/mcp') {
          const authHeader = req.headers.authorization || '';
          const match = /^Bearer\s+(\S+)$/.exec(authHeader);
          const tok = match ? match[1] : '';
          const info = activeTokens.get(tok);

          if (!info || info.expired) {
            res.writeHead(401, {
              'Content-Type': 'application/json',
              'WWW-Authenticate': `Bearer error="invalid_token", resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp"`,
            });
            res.end(JSON.stringify({ error: 'invalid_token' }));
            return;
          }

          const rpc = JSON.parse(rawBody);
          const protocolVersion = req.headers['mcp-protocol-version'];
          assert.equal(protocolVersion, '2026-07-28');

          if (rpc.method === 'tools/list') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                jsonrpc: '2.0',
                id: rpc.id,
                result: {
                  tools: [
                    { name: 'get_context', title: 'Get business context' },
                    { name: 'appointments_list', title: 'List appointments' },
                  ],
                },
              })
            );
            return;
          }

          if (rpc.method === 'tools/call') {
            const toolName = rpc.params.name;
            const toolArgs = rpc.params.arguments || {};
            mcpCalls.push({ toolName, toolArgs, headers: req.headers });

            if (toolName === 'appointments_create' && !info.scopes.includes('mcp:write')) {
              res.writeHead(403, {
                'Content-Type': 'application/json',
                'WWW-Authenticate': `Bearer error="insufficient_scope", scope="mcp:write", resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp"`,
              });
              res.end(JSON.stringify({ error: 'insufficient_scope', scope: 'mcp:write' }));
              return;
            }

            if (toolName === 'appointments_cancel' && toolArgs.id === 'apt_missing') {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(
                JSON.stringify({
                  jsonrpc: '2.0',
                  id: rpc.id,
                  result: {
                    isError: true,
                    content: [{ type: 'text', text: 'Record not found in this business (or outside your location scope).' }],
                  },
                })
              );
              return;
            }

            if (toolName === 'get_context') {
              // Return SSE format for get_context to test text/event-stream parsing!
              const payload = {
                jsonrpc: '2.0',
                id: rpc.id,
                result: {
                  content: [
                    {
                      type: 'text',
                      text: JSON.stringify({
                        business: { id: 'b1', name: 'Atelier Bela', timezone: 'Europe/Lisbon', currency: 'EUR', locale: 'en' },
                        todayLocal: '2026-12-21',
                        role: 'admin',
                        scopes: info.scopes,
                      }),
                    },
                  ],
                },
              };
              res.writeHead(200, { 'Content-Type': 'text/event-stream' });
              res.end(`event: message\ndata: ${JSON.stringify(payload)}\n\n`);
              return;
            }

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                jsonrpc: '2.0',
                id: rpc.id,
                result: {
                  content: [
                    {
                      type: 'text',
                      text: JSON.stringify({ ok: true, tool: toolName, args: toolArgs }),
                    },
                  ],
                },
              })
            );
            return;
          }
        }

        res.writeHead(404);
        res.end('not found');
      });
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    origin = `http://127.0.0.1:${address.port}`;
    mcpUrl = `${origin}/api/mcp`;

    activeTokens.set('at_readwrite_env_token', { scopes: ['mcp:read', 'mcp:write'], expired: false });
    activeTokens.set('at_readonly_env_token', { scopes: ['mcp:read'], expired: false });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(configDir, { recursive: true, force: true });
  });

  it('prints CLI help and version cleanly', async () => {
    const help = await runCli(['--help']);
    assert.equal(help.exitCode, 0);
    assert.match(help.stdout, /appointments:slots/);
    assert.match(help.stdout, /reservations:quote-change/);
    assert.match(help.stdout, /shifts:publish/);

    const version = await runCli(['--version']);
    assert.equal(version.exitCode, 0);
    assert.equal(version.stdout.trim(), '0.1.0');
  });

  it('completes real OAuth 2.1 + PKCE S256 loopback login, auto-refresh rotation, and revoke logout', async () => {
    const cleanEnv = {
      ...process.env,
      READYDAYS_CONFIG_DIR: configDir,
    };
    delete cleanEnv.READYDAYS_ACCESS_TOKEN;
    delete cleanEnv.READYDAYS_ORIGIN;
    delete cleanEnv.READYDAYS_MCP_URL;

    // 1. Unauthenticated status exits 1
    const unauth = await runCli(['auth:status'], {
      READYDAYS_ACCESS_TOKEN: undefined,
      READYDAYS_ORIGIN: undefined,
      READYDAYS_MCP_URL: undefined,
      READYDAYS_CONFIG_DIR: configDir,
    });
    assert.equal(unauth.exitCode, 1);
    assert.equal(JSON.parse(unauth.stdout).authenticated, false);

    // 2. Full interactive OAuth 2.1 loopback flow
    const loginResult = await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [CLI_PATH, 'auth:login', '--origin', origin, '--no-open', '--timeout', '15'],
        { cwd: REPO_ROOT, env: cleanEnv }
      );
      let stdout = '';
      let stderr = '';
      let triggeredAuth = false;

      child.stdout.on('data', (d) => {
        stdout += d.toString('utf-8');
      });
      child.stderr.on('data', (d) => {
        stderr += d.toString('utf-8');
        if (!triggeredAuth) {
          const urlMatch = stderr.match(/http:\/\/127\.0\.0\.1:\d+\/oauth\/authorize\?[^\s]+/);
          if (urlMatch) {
            triggeredAuth = true;
            // Simulate browser following /oauth/authorize -> 302 loopback callback
            fetch(urlMatch[0], { redirect: 'follow' }).catch(reject);
          }
        }
      });
      child.on('error', reject);
      child.on('close', (code) => resolve({ exitCode: code ?? 1, stdout, stderr }));
    });

    assert.equal(loginResult.exitCode, 0, loginResult.stderr);
    const loginJson = JSON.parse(loginResult.stdout);
    assert.equal(loginJson.authenticated, true);
    assert.equal(loginJson.mcpUrl, mcpUrl);
    assert.deepEqual(loginJson.scopes, ['mcp:read', 'mcp:write']);
    assert.equal(loginJson.context.business.name, 'Atelier Bela');

    const credStats = statSync(join(configDir, 'credentials.json'));
    assert.equal(credStats.mode & 0o777, 0o600);

    // 3. Expire initial access token on server -> verify automatic rotating refresh retry succeeds!
    activeTokens.get('at_oauth_initial_1234567890').expired = true;
    const verified = await runCli(['auth:status', '--verify'], {
      READYDAYS_ACCESS_TOKEN: undefined,
      READYDAYS_ORIGIN: undefined,
      READYDAYS_MCP_URL: undefined,
      READYDAYS_CONFIG_DIR: configDir,
    });
    assert.equal(verified.exitCode, 0, verified.stderr);
    const verifiedJson = JSON.parse(verified.stdout);
    assert.equal(verifiedJson.verified, true);
    assert.equal(verifiedJson.context.business.timezone, 'Europe/Lisbon');

    const storedAfterRefresh = JSON.parse(readFileSync(join(configDir, 'credentials.json'), 'utf-8'));
    assert.equal(storedAfterRefresh.accessToken, 'at_oauth_rotated_9876543210');
    assert.equal(storedAfterRefresh.refreshToken, 'rt_oauth_rotated_9876543210');

    // 4. Logout revokes rotated refresh token and removes credentials file
    const logout = await runCli(['auth:logout'], {
      READYDAYS_ACCESS_TOKEN: undefined,
      READYDAYS_ORIGIN: undefined,
      READYDAYS_MCP_URL: undefined,
      READYDAYS_CONFIG_DIR: configDir,
    });
    assert.equal(logout.exitCode, 0, logout.stderr);
    const logoutJson = JSON.parse(logout.stdout);
    assert.equal(logoutJson.removed, true);
    assert.equal(logoutJson.revoked, true);
    assert.ok(revokedTokens.has('rt_oauth_rotated_9876543210'));
  });

  it('routes appointments, customers, services, workforce, stays, and reports commands via MCP', async () => {
    mcpCalls = [];
    const env = {
      READYDAYS_ACCESS_TOKEN: 'at_readwrite_env_token',
      READYDAYS_ORIGIN: origin,
      READYDAYS_CONFIG_DIR: configDir,
    };

    // Context (SSE response) & generic tools
    const ctxRes = await runCli(['context'], env);
    assert.equal(ctxRes.exitCode, 0, ctxRes.stderr);
    assert.equal(JSON.parse(ctxRes.stdout).business.name, 'Atelier Bela');

    const toolsRes = await runCli(['tools:list'], env);
    assert.equal(toolsRes.exitCode, 0, toolsRes.stderr);
    assert.equal(JSON.parse(toolsRes.stdout).count, 2);

    // Appointments
    const slots = await runCli(
      ['appointments:slots', '--service-id', 'srv_1', '--professional-id', 'any', '--date', '2026-12-22'],
      env
    );
    assert.equal(slots.exitCode, 0, slots.stderr);
    assert.equal(JSON.parse(slots.stdout).tool, 'appointments_slots');

    const createdApt = await runCli(
      ['appointments:create', '--json', 'examples/create-appointment.json'],
      env
    );
    assert.equal(createdApt.exitCode, 0, createdApt.stderr);
    assert.equal(JSON.parse(createdApt.stdout).args.location, 'in_person');

    const noShow = await runCli(['appointments:no-show', 'apt_1', '--no-no-show'], env);
    assert.equal(noShow.exitCode, 0, noShow.stderr);
    assert.equal(JSON.parse(noShow.stdout).args.noShow, false);

    // Services (minor units)
    const createdSvc = await runCli(
      ['services:create', '--name', 'Haircut', '--duration', '30', '--price-cents', '2500', '--locations', 'in_person,online'],
      env
    );
    assert.equal(createdSvc.exitCode, 0, createdSvc.stderr);
    const svcOut = JSON.parse(createdSvc.stdout);
    assert.equal(svcOut.args.priceCents, 2500);
    assert.deepEqual(svcOut.args.locations, ['in_person', 'online']);

    // Customers
    const custList = await runCli(['customers:list', '--q', 'Silva', '--limit', '10'], env);
    assert.equal(custList.exitCode, 0, custList.stderr);
    assert.equal(JSON.parse(custList.stdout).args.q, 'Silva');

    // Shifts (HH:MM -> minutes from midnight, including overnight)
    const shift = await runCli(
      ['shifts:create', '--date', '2026-12-22', '--start', '09:00', '--end', '25:30', '--professional-id', 'pro_1'],
      env
    );
    assert.equal(shift.exitCode, 0, shift.stderr);
    const shiftOut = JSON.parse(shift.stdout);
    assert.equal(shiftOut.args.start, 540);
    assert.equal(shiftOut.args.end, 1530);

    // Time off (business-wide -> professionalId: null)
    const closure = await runCli(
      ['time-off:add', '--business-wide', '--from', '2026-12-25', '--to', '2026-12-25', '--reason', 'Christmas Day'],
      env
    );
    assert.equal(closure.exitCode, 0, closure.stderr);
    assert.equal(JSON.parse(closure.stdout).args.professionalId, null);

    // Leave
    const leaveReq = await runCli(
      ['leave:request', '--professional-id', 'pro_1', '--category-id', 'cat_vac', '--from', '2026-12-28', '--to', '2026-12-30'],
      env
    );
    assert.equal(leaveReq.exitCode, 0, leaveReq.stderr);
    assert.equal(JSON.parse(leaveReq.stdout).args.allDay, true);

    // Holiday Stays (Reservations)
    const createdStay = await runCli(
      ['reservations:create', '--json', 'examples/create-reservation.json'],
      env
    );
    assert.equal(createdStay.exitCode, 0, createdStay.stderr);
    assert.equal(JSON.parse(createdStay.stdout).args.unitId, 'unit_suite_1');

    const updStay = await runCli(
      [
        'reservations:update',
        'res_1',
        '--check-in',
        '2026-12-24',
        '--check-out',
        '2026-12-28',
        '--guests',
        '2',
        '--expected-total-cents',
        '48000',
      ],
      env
    );
    assert.equal(updStay.exitCode, 0, updStay.stderr);
    assert.equal(JSON.parse(updStay.stdout).args.expectedTotalCents, 48000);
  });

  it('surfaces 403 insufficient_scope and MCP isError cleanly', async () => {
    const readOnlyEnv = {
      READYDAYS_ACCESS_TOKEN: 'at_readonly_env_token',
      READYDAYS_ORIGIN: origin,
      READYDAYS_CONFIG_DIR: configDir,
    };

    const denied = await runCli(
      ['appointments:create', '--json', 'examples/create-appointment.json'],
      readOnlyEnv
    );
    assert.equal(denied.exitCode, 1);
    assert.match(denied.stderr, /Insufficient OAuth scope \(403\)/);
    assert.match(denied.stderr, /Settings -> Privacy/);

    const rwEnv = {
      READYDAYS_ACCESS_TOKEN: 'at_readwrite_env_token',
      READYDAYS_ORIGIN: origin,
      READYDAYS_CONFIG_DIR: configDir,
    };
    const missing = await runCli(['appointments:cancel', 'apt_missing'], rwEnv);
    assert.equal(missing.exitCode, 1);
    assert.match(missing.stderr, /Record not found/);
  });

  it('ships valid manifests pointing to https://www.readydays.com/api/mcp and a synced SKILL.md', () => {
    const manifestFiles = [
      'package.json',
      'mcp.json',
      'gemini-extension.json',
      '.claude-plugin/plugin.json',
      '.claude-plugin/marketplace.json',
      '.cursor-plugin/plugin.json',
      '.cursor-plugin/marketplace.json',
      '.cursor-plugin/mcp.json',
      '.grok-plugin/plugin.json',
      '.grok-plugin/marketplace.json',
      '.grok-plugin/mcp.json',
      'examples/create-appointment.json',
      'examples/create-reservation.json',
      'examples/create-service.json',
    ];

    for (const file of manifestFiles) {
      const content = readFileSync(join(REPO_ROOT, file), 'utf-8');
      assert.doesNotMatch(content, /api\.readydays\.com/, `${file} must not reference non-existent api.readydays.com`);
      assert.doesNotMatch(content, /READYDAYS_API_KEY/, `${file} must not reference non-existent READYDAYS_API_KEY`);
      const parsed = JSON.parse(content);
      if (typeof parsed.logo === 'string') {
        assert.ok(statSync(join(REPO_ROOT, parsed.logo)).isFile(), `${file} logo must exist`);
      }
      if (Array.isArray(parsed.plugins)) {
        for (const plugin of parsed.plugins) {
          if (typeof plugin.logo === 'string') {
            assert.ok(statSync(join(REPO_ROOT, plugin.logo)).isFile(), `${file} plugin logo must exist`);
          }
        }
      }
    }

    assert.equal(JSON.parse(readFileSync(join(REPO_ROOT, 'mcp.json'), 'utf-8')).readydays.url, 'https://www.readydays.com/api/mcp');
    assert.equal(
      JSON.parse(readFileSync(join(REPO_ROOT, 'gemini-extension.json'), 'utf-8')).mcpServers.readydays.httpUrl,
      'https://www.readydays.com/api/mcp'
    );

    const rootSkill = readFileSync(join(REPO_ROOT, 'SKILL.md'), 'utf-8');
    const pluginSkill = readFileSync(join(REPO_ROOT, 'skills', 'readydays', 'SKILL.md'), 'utf-8');
    assert.equal(pluginSkill, rootSkill, 'skills/readydays/SKILL.md must match root SKILL.md');
  });
});
