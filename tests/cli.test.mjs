import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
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

describe('ReadyDays CLI end-to-end', () => {
  let server;
  let baseUrl;
  let configDir;
  let requests = [];

  before(async () => {
    configDir = mkdtempSync(join(tmpdir(), 'readydays-cli-test-'));

    server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        const rawBody = Buffer.concat(chunks).toString('utf-8');
        let parsedBody = undefined;
        if (rawBody) {
          try {
            parsedBody = JSON.parse(rawBody);
          } catch {
            parsedBody = rawBody;
          }
        }

        const url = new URL(req.url, baseUrl);
        requests.push({
          method: req.method,
          pathname: url.pathname,
          search: Object.fromEntries(url.searchParams.entries()),
          authorization: req.headers.authorization,
          body: parsedBody,
        });

        if (req.headers.authorization !== 'Bearer rd_test_secret_12345') {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: 'Invalid API key' }));
          return;
        }

        if (url.pathname === '/v1/me') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ businessId: 'biz_atelier_bela', name: 'Atelier Bela' }));
          return;
        }

        if (url.pathname === '/v1/bookings/bkg_missing') {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: 'Booking not found' }));
          return;
        }

        if (req.method === 'DELETE') {
          res.writeHead(204);
          res.end();
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            method: req.method,
            path: url.pathname,
            query: Object.fromEntries(url.searchParams.entries()),
            body: parsedBody ?? null,
          })
        );
      });
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(configDir, { recursive: true, force: true });
  });

  it('prints CLI help and version cleanly', async () => {
    const help = await runCli(['--help']);
    assert.equal(help.exitCode, 0);
    assert.match(help.stdout, /bookings:create/);
    assert.match(help.stdout, /availability:slots/);

    const version = await runCli(['--version']);
    assert.equal(version.exitCode, 0);
    assert.equal(version.stdout.trim(), '0.1.0');
  });

  it('handles auth:status, auth:login --verify, and auth:logout', async () => {
    const cleanEnv = {
      READYDAYS_API_KEY: undefined,
      READYDAYS_API_URL: undefined,
      READYDAYS_CONFIG_DIR: configDir,
    };

    const unauth = await runCli(['auth:status'], cleanEnv);
    assert.equal(unauth.exitCode, 1);
    const unauthJson = JSON.parse(unauth.stdout);
    assert.equal(unauthJson.authenticated, false);
    assert.equal(unauthJson.source, 'none');

    const login = await runCli(
      [
        'auth:login',
        '--api-key',
        'rd_test_secret_12345',
        '--api-url',
        baseUrl,
        '--verify',
      ],
      cleanEnv
    );
    assert.equal(login.exitCode, 0, login.stderr);
    const loginJson = JSON.parse(login.stdout);
    assert.equal(loginJson.authenticated, true);
    assert.equal(loginJson.verified, true);
    assert.equal(loginJson.account.businessId, 'biz_atelier_bela');

    const credStats = statSync(join(configDir, 'credentials.json'));
    assert.equal(credStats.mode & 0o777, 0o600);

    const status = await runCli(['auth:status', '--verify'], cleanEnv);
    assert.equal(status.exitCode, 0, status.stderr);
    const statusJson = JSON.parse(status.stdout);
    assert.equal(statusJson.authenticated, true);
    assert.equal(statusJson.source, 'credentials');
    assert.equal(statusJson.apiUrl, baseUrl);

    const logout = await runCli(['auth:logout'], cleanEnv);
    assert.equal(logout.exitCode, 0, logout.stderr);
    assert.equal(JSON.parse(logout.stdout).removed, true);
  });

  it('routes availability, bookings, services, customers, team, hours, and timeoff commands', async () => {
    requests = [];
    const env = {
      READYDAYS_API_KEY: 'rd_test_secret_12345',
      READYDAYS_API_URL: baseUrl,
      READYDAYS_CONFIG_DIR: configDir,
    };

    // Availability
    const slots = await runCli(
      [
        'availability:slots',
        '--service-id',
        'srv_haircut',
        '--date',
        '2026-12-22',
        '--timezone',
        'Europe/Lisbon',
      ],
      env
    );
    assert.equal(slots.exitCode, 0, slots.stderr);
    const slotsJson = JSON.parse(slots.stdout);
    assert.equal(slotsJson.path, '/v1/availability/slots');
    assert.equal(slotsJson.query.service_id, 'srv_haircut');
    assert.equal(slotsJson.query.date, '2026-12-22');
    assert.equal(slotsJson.query.timezone, 'Europe/Lisbon');

    // Create booking via flags
    const created = await runCli(
      [
        'bookings:create',
        '--service-id',
        'srv_haircut',
        '--start',
        '2026-12-22T10:30:00Z',
        '--customer-name',
        'Ana Silva',
        '--customer-email',
        'ana@example.com',
      ],
      env
    );
    assert.equal(created.exitCode, 0, created.stderr);
    const createdJson = JSON.parse(created.stdout);
    assert.equal(createdJson.method, 'POST');
    assert.equal(createdJson.path, '/v1/bookings');
    assert.equal(createdJson.body.customer.name, 'Ana Silva');
    assert.equal(createdJson.body.notify, true);

    // Create booking via --json example
    const createdFromFile = await runCli(
      ['bookings:create', '--json', 'examples/create-booking.json'],
      env
    );
    assert.equal(createdFromFile.exitCode, 0, createdFromFile.stderr);
    assert.equal(JSON.parse(createdFromFile.stdout).body.serviceId, 'srv_haircut_30m');

    // Reschedule & Cancel
    const rescheduled = await runCli(
      [
        'bookings:reschedule',
        'bkg_123',
        '--start',
        '2026-12-23T14:00:00Z',
        '--no-notify',
      ],
      env
    );
    assert.equal(rescheduled.exitCode, 0, rescheduled.stderr);
    const rescheduledJson = JSON.parse(rescheduled.stdout);
    assert.equal(rescheduledJson.method, 'PATCH');
    assert.equal(rescheduledJson.path, '/v1/bookings/bkg_123/reschedule');
    assert.equal(rescheduledJson.body.notify, false);

    const cancelled = await runCli(
      ['bookings:cancel', 'bkg_123', '--reason', 'Client rescheduled'],
      env
    );
    assert.equal(cancelled.exitCode, 0, cancelled.stderr);
    assert.equal(JSON.parse(cancelled.stdout).path, '/v1/bookings/bkg_123/cancel');

    // Services & Customers
    const svc = await runCli(
      ['services:create', '--name', 'Haircut', '--duration', '30', '--price', '15', '--currency', 'EUR'],
      env
    );
    assert.equal(svc.exitCode, 0, svc.stderr);
    assert.equal(JSON.parse(svc.stdout).body.durationMinutes, 30);

    const cust = await runCli(['customers:list', '--search', 'Tiago', '--limit', '10'], env);
    assert.equal(cust.exitCode, 0, cust.stderr);
    assert.equal(JSON.parse(cust.stdout).query.search, 'Tiago');

    // Hours & Time Off
    const hours = await runCli(['hours:set', '--json', 'examples/working-hours.json', '--staff-id', 'staff_1'], env);
    assert.equal(hours.exitCode, 0, hours.stderr);
    const hoursJson = JSON.parse(hours.stdout);
    assert.equal(hoursJson.method, 'PUT');
    assert.equal(hoursJson.query.staff_id, 'staff_1');
    assert.equal(hoursJson.body.timezone, 'Europe/Lisbon');

    const delTimeOff = await runCli(['timeoff:delete', 'off_1'], env);
    assert.equal(delTimeOff.exitCode, 0, delTimeOff.stderr);
    assert.equal(JSON.parse(delTimeOff.stdout).ok, true);
  });

  it('surfaces HTTP API errors with non-zero exit code', async () => {
    const env = {
      READYDAYS_API_KEY: 'rd_test_secret_12345',
      READYDAYS_API_URL: baseUrl,
      READYDAYS_CONFIG_DIR: configDir,
    };

    const notFound = await runCli(['bookings:get', 'bkg_missing'], env);
    assert.equal(notFound.exitCode, 1);
    assert.match(notFound.stderr, /API Error \(404\): Booking not found/);
  });

  it('ships valid plugin manifests and a synced skills/readydays/SKILL.md', () => {
    const manifestFiles = [
      'package.json',
      'gemini-extension.json',
      '.claude-plugin/plugin.json',
      '.claude-plugin/marketplace.json',
      '.cursor-plugin/plugin.json',
      '.cursor-plugin/marketplace.json',
      '.grok-plugin/plugin.json',
      '.grok-plugin/marketplace.json',
      'examples/create-booking.json',
      'examples/working-hours.json',
    ];

    for (const file of manifestFiles) {
      const content = readFileSync(join(REPO_ROOT, file), 'utf-8');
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

    const rootSkill = readFileSync(join(REPO_ROOT, 'SKILL.md'), 'utf-8');
    const pluginSkill = readFileSync(join(REPO_ROOT, 'skills', 'readydays', 'SKILL.md'), 'utf-8');
    assert.equal(pluginSkill, rootSkill, 'skills/readydays/SKILL.md must match root SKILL.md');
  });
});
