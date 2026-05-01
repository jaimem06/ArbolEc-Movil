import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';

type HttpMethod = 'GET' | 'POST';

interface MeasureInput {
  label: string;
  path: string;
  method?: HttpMethod;
  token?: string;
  body?: Record<string, unknown>;
  query?: Record<string, string | number | undefined>;
  note?: string;
}

interface MeasureResult {
  label: string;
  method: HttpMethod;
  path: string;
  status: number | 'ERR';
  ok: boolean;
  ms: number;
  rawBytes: number;
  gzipBytes: number;
  count: number | null;
  note: string;
  json: unknown;
}

const env = process.env;
const baseUrl = normalizeBaseUrl(env.ARBOLEC_BASE_URL || env.BASE_URL || '');
const tenantSlug = (env.TENANT_SLUG || 'loja').trim().toLowerCase();
const timeoutMs = Number(env.MEASURE_TIMEOUT_MS || 30000);
const syncSince = env.SYNC_SINCE?.trim();
const skipActivate = env.SKIP_ACTIVATE === 'true';

function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

function requireBaseUrl(): void {
  if (baseUrl) return;
  console.error('Missing BASE_URL or ARBOLEC_BASE_URL.');
  printUsage();
  process.exitCode = 1;
}

function printUsage(): void {
  console.log(`
Usage:
  BASE_URL=http://localhost:4000 TOKEN="<jwt>" npm run measure:tenant

Optional:
  TENANT_SLUG=loja              Tenant slug for /feature/locations and tenant lookup.
  TENANT_ID=1                   Tenant id. If omitted, it is inferred from /user-tenants/me.
  LOGIN_EMAIL=a@b.com           Optional: measure /auth/login and use its returned token.
  LOGIN_PASSWORD=secret         Optional: used only with LOGIN_EMAIL.
  SYNC_SINCE=2026-01-01T00:00:00.000Z
  SKIP_ACTIVATE=true            Do not call /auth/activate-tenant.
  MEASURE_TIMEOUT_MS=30000

Safety:
  This script prints aggregate metrics only. It does not print tokens or response bodies.
`);
}

function buildUrl(path: string, query?: MeasureInput['query']): string {
  const relativePath = path.replace(/^\/+/, '');
  const url = new URL(relativePath, `${baseUrl}/`);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const [, payload] = token.split('.');
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(normalized, 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function getTokenFromResponse(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null;
  const token = (json as { token?: unknown }).token;
  return typeof token === 'string' && token.length > 0 ? token : null;
}

function getTenantIdFromResponse(json: unknown, slug: string): number | null {
  if (!json || typeof json !== 'object') return null;
  const tenants = (json as { tenants?: unknown }).tenants;
  if (!Array.isArray(tenants)) return null;

  const match = tenants.find((tenant: any) =>
    String(tenant?.tenantSlug || '').trim().toLowerCase() === slug
  );
  const tenantId = Number(match?.tenantId);
  return Number.isFinite(tenantId) && tenantId > 0 ? tenantId : null;
}

function extractCount(json: unknown): number | null {
  if (!json || typeof json !== 'object') return null;
  const value = json as any;

  if (Array.isArray(value)) return value.length;
  if (Array.isArray(value.res)) return value.res.length;
  if (Array.isArray(value.pseudonym)) return value.pseudonym.length;
  if (Array.isArray(value.tenants)) return value.tenants.length;
  if (Array.isArray(value?.locations?.features)) return value.locations.features.length;
  if (value.resources && typeof value.resources === 'object') {
    return Object.keys(value.resources).length;
  }
  if (typeof value.total === 'number') return value.total;
  if (typeof value.count === 'number') return value.count;

  return null;
}

async function measure(input: MeasureInput): Promise<MeasureResult> {
  const method = input.method || 'GET';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (input.token) headers.Authorization = `Bearer ${input.token}`;
    if (input.body) headers['Content-Type'] = 'application/json';

    const response = await fetch(buildUrl(input.path, input.query), {
      method,
      headers,
      body: input.body ? JSON.stringify(input.body) : undefined,
      signal: controller.signal,
    });

    const buffer = Buffer.from(await response.arrayBuffer());
    const rawText = buffer.toString('utf8');
    let json: unknown = null;
    try {
      json = rawText ? JSON.parse(rawText) : null;
    } catch {
      json = null;
    }

    return {
      label: input.label,
      method,
      path: input.path,
      status: response.status,
      ok: response.ok,
      ms: performance.now() - started,
      rawBytes: buffer.length,
      gzipBytes: gzipSync(buffer).length,
      count: extractCount(json),
      note: input.note || '',
      json,
    };
  } catch (error: any) {
    return {
      label: input.label,
      method,
      path: input.path,
      status: 'ERR',
      ok: false,
      ms: performance.now() - started,
      rawBytes: 0,
      gzipBytes: 0,
      count: null,
      note: error?.name === 'AbortError' ? 'timeout' : String(error?.message || error),
      json: null,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function printResults(results: MeasureResult[]): void {
  const rows = results.map((result) => ({
    endpoint: result.label,
    method: result.method,
    status: result.status,
    ok: result.ok ? 'yes' : 'no',
    ms: Math.round(result.ms),
    raw: formatBytes(result.rawBytes),
    gzip: formatBytes(result.gzipBytes),
    count: result.count ?? '',
    note: result.note,
  }));

  console.table(rows);

  const totalRaw = results.reduce((sum, result) => sum + result.rawBytes, 0);
  const totalGzip = results.reduce((sum, result) => sum + result.gzipBytes, 0);
  console.log(`Total raw: ${formatBytes(totalRaw)} | gzip estimate: ${formatBytes(totalGzip)}`);
}

async function main(): Promise<void> {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    printUsage();
    return;
  }

  requireBaseUrl();

  const results: MeasureResult[] = [];
  let token = env.ARBOLEC_TOKEN || env.TOKEN || '';

  if (env.LOGIN_EMAIL && env.LOGIN_PASSWORD) {
    const loginResult = await measure({
      label: 'auth.login',
      path: '/auth/login',
      method: 'POST',
      body: {
        email: env.LOGIN_EMAIL,
        contrasena: env.LOGIN_PASSWORD,
      },
    });
    results.push(loginResult);
    token = getTokenFromResponse(loginResult.json) || token;
  }

  if (!token) {
    console.error('Missing TOKEN/ARBOLEC_TOKEN. Provide a JWT or LOGIN_EMAIL + LOGIN_PASSWORD.');
    printUsage();
    process.exitCode = 1;
    return;
  }

  results.push(await measure({
    label: 'auth.verify',
    path: '/auth/is-verify',
    token,
  }));

  const userId = decodeJwtPayload(token)?.user?.id;
  if (userId) {
    results.push(await measure({
      label: 'auth.user',
      path: `/app-user/${encodeURIComponent(String(userId))}`,
      token,
    }));
  }

  const tenantsResult = await measure({
    label: 'tenants.me',
    path: '/user-tenants/me',
    token,
  });
  results.push(tenantsResult);

  const envTenantId = Number(env.TENANT_ID);
  const inferredTenantId = getTenantIdFromResponse(tenantsResult.json, tenantSlug);
  const tenantId = Number.isFinite(envTenantId) && envTenantId > 0
    ? envTenantId
    : inferredTenantId;

  let tenantToken = token;
  if (!skipActivate && tenantId) {
    const activateResult = await measure({
      label: 'auth.activateTenant',
      path: '/auth/activate-tenant',
      method: 'POST',
      token,
      body: { tenantId },
    });
    results.push(activateResult);
    tenantToken = getTokenFromResponse(activateResult.json) || tenantToken;
  }

  const sinceQuery = syncSince ? { since: syncSince } : undefined;
  const catalogEndpoints: MeasureInput[] = [
    { label: 'sync.manifest', path: '/sync/manifest', token: tenantToken },
    { label: 'catalog.families', path: '/family', token: tenantToken, query: sinceQuery },
    { label: 'catalog.species', path: '/specie', token: tenantToken, query: sinceQuery },
    { label: 'catalog.pseudonyms', path: '/pseudonym', token: tenantToken, query: sinceQuery },
    { label: 'catalog.sites', path: '/site', token: tenantToken, query: sinceQuery },
    { label: 'catalog.categories', path: '/category', token: tenantToken, query: sinceQuery },
    { label: 'catalog.categoryTypes', path: '/category-type', token: tenantToken, query: sinceQuery },
    { label: 'trees.tenantLocations', path: '/tree/tenant-locations', token: tenantToken, query: sinceQuery },
    {
      label: 'map.featureLocations',
      path: '/feature/locations',
      token: tenantToken,
      query: { tenant: tenantSlug },
      note: `tenant=${tenantSlug}`,
    },
  ];

  for (const endpoint of catalogEndpoints) {
    results.push(await measure(endpoint));
  }

  printResults(results);

  const failed = results.filter((result) => !result.ok);
  if (failed.length > 0) {
    console.warn(`${failed.length} endpoint(s) failed. Check status/note above.`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
