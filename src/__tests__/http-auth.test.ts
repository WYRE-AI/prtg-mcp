import { createHmac } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startHttpServer } from '../http.js';

const secret = 'test-key-for-http-request-signing';
let server: Server | undefined;

async function listen() {
  server = await startHttpServer();
  const { address, port } = server.address() as AddressInfo;
  expect(address).toBe('127.0.0.1');
  return `http://127.0.0.1:${port}`;
}

function sign(key: string) {
  const message = `t=${Math.floor(Date.now() / 1000)}`;
  return `${message},v1=${createHmac('sha256', key).update(message).digest('hex')}`;
}

function ping(url: string, signature?: string) {
  return fetch(`${url}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...(signature && { 'X-Gateway-S2S': signature }),
    },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'ping', id: 1 }),
  });
}

describe('HTTP authentication', () => {
  beforeEach(() => {
    vi.stubEnv('MCP_HTTP_PORT', '0');
    vi.stubEnv('MCP_HTTP_HOST', '127.0.0.1');
    vi.stubEnv('MCP_ALLOW_INSECURE_DEV', undefined);
    vi.stubEnv('CONDUIT_S2S_SECRET', secret);
    vi.stubEnv('AUTH_MODE', undefined);
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = undefined;
    }
  });

  it.each([undefined, '', '   '])('refuses an empty secret (%j)', async (value) => {
    vi.stubEnv('CONDUIT_S2S_SECRET', value);
    await expect(startHttpServer()).rejects.toThrow(/CONDUIT_S2S_SECRET is empty/);
  });

  it.each([undefined, '1'])('rejects placeholders with dev flag %j', async (flag) => {
    vi.stubEnv('MCP_ALLOW_INSECURE_DEV', flag);
    vi.stubEnv('CONDUIT_S2S_SECRET', ' ChangeMe ');
    await expect(startHttpServer()).rejects.toThrow(/known placeholder/);
  });

  it.each([undefined, '1'])('rejects 31 characters after trimming with dev flag %j', async (flag) => {
    vi.stubEnv('MCP_ALLOW_INSECURE_DEV', flag);
    vi.stubEnv('CONDUIT_S2S_SECRET', ` ${'x'.repeat(31)} `);
    await expect(startHttpServer()).rejects.toThrow(
      /^CONDUIT_S2S_SECRET must be at least 32 characters after trimming\.$/,
    );
  });

  it('starts and verifies signatures with a 32-character secret', async () => {
    const key = 'x'.repeat(32);
    vi.stubEnv('CONDUIT_S2S_SECRET', key);
    expect((await ping(await listen(), sign(key))).status).toBe(200);
  });

  it('rejects an unknown AUTH_MODE', async () => {
    vi.stubEnv('AUTH_MODE', 'gatway');
    await expect(startHttpServer()).rejects.toThrow(/Invalid AUTH_MODE.*env.*gateway/);
  });

  it('allows unsigned local development only on loopback', async () => {
    vi.stubEnv('MCP_HTTP_HOST', '0.0.0.0');
    vi.stubEnv('MCP_ALLOW_INSECURE_DEV', '1');
    vi.stubEnv('CONDUIT_S2S_SECRET', '');
    const response = await ping(await listen());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: 1, result: {} });
  });

  it.each([undefined, '', 'env', 'gateway'])('checks signatures and keeps health open in mode %j', async (mode) => {
    vi.stubEnv('AUTH_MODE', mode);
    vi.stubEnv('MCP_ALLOW_INSECURE_DEV', '1');
    const url = await listen();
    const health = await fetch(`${url}/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ mode: mode === 'gateway' ? 'gateway' : 'standalone' });
    expect((await ping(url)).status).toBe(401);
    expect((await ping(url, sign('w'.repeat(32)))).status).toBe(401);
    const response = await ping(url, sign(secret));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: 1, result: {} });
  });
});
