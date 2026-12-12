const limit = 24 * 1024;
const services = new Set([
  'Free Web Audit', 'Website', 'DobieCore', 'DobieCore Learn',
  'AI Setup Review', 'Bifrost', 'Logo Design', 'Business Cards',
]);
const lengths = {
  'first-name': 100, 'last-name': 100, email: 254, website: 2048,
  'request-type': 60, summary: 300, message: 10000,
};

function reply(status, code) {
  return new Response(JSON.stringify({ status: code }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function readPayload(request) {
  const length = Number(request.headers.get('Content-Length') ?? 0);
  if (!Number.isSafeInteger(length) || length < 0 || length > limit) return [null, 413];
  if (!request.body) return [null, 400];
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return [null, 413];
      }
      text += decoder.decode(value, { stream: true });
    }
    return [JSON.parse(text + decoder.decode()), 200];
  } catch {
    return [null, 400];
  } finally {
    reader.releaseLock();
  }
}

function checkedPayload(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (value.action !== 'submit' || (value.company_website ?? '') !== '') return null;
  const payload = {};
  for (const [field, max] of Object.entries(lengths)) {
    const raw = value[field] ?? '';
    if (typeof raw !== 'string' || raw.length > max) return null;
    payload[field] = raw.trim();
    if (field !== 'website' && !payload[field]) return null;
  }
  if (!services.has(payload['request-type']) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) return null;
  if (payload['request-type'] === 'Free Web Audit' && !payload.website) return null;
  if (payload.website) {
    try {
      const site = new URL(payload.website);
      if (!['http:', 'https:'].includes(site.protocol) || site.username || site.password) return null;
    } catch {
      return null;
    }
  }
  return { ...payload, company_website: '', action: 'submit' };
}

export async function onRequest({ request, env }) {
  // This deployment is deliberately disabled regardless of environment bindings.
  const activationApproved = false;
  if (!activationApproved || env.FORM_PROXY_ENABLED !== 'true') return reply(503, 'unavailable');
  if (request.method !== 'POST') return reply(405, 'method_not_allowed');
  // The browser must be on the configured site. This is not a bot defense;
  // apply the Cloudflare rate-limit rule before enabling production traffic.
  const origin = new URL(request.url).origin;
  if (env.FORM_ALLOWED_ORIGIN !== origin || request.headers.get('Origin') !== origin) {
    return reply(403, 'origin_not_allowed');
  }
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply(415, 'unsupported_type');
  }
  let upstream;
  try {
    upstream = new URL(env.MAKE_WEBHOOK_URL);
    if (upstream.protocol !== 'https:' || !/^hook\.[a-z0-9-]+\.make\.com$/i.test(upstream.hostname)
        || upstream.username || upstream.password || upstream.port || !env.MAKE_WEBHOOK_KEY) {
      return reply(503, 'unavailable');
    }
  } catch {
    return reply(503, 'unavailable');
  }
  const [raw, status] = await readPayload(request);
  if (status !== 200) return reply(status, 'invalid_request');
  const payload = checkedPayload(raw);
  if (!payload) return reply(400, 'invalid_request');

  try {
    const accepted = await fetch(upstream, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-make-apikey': env.MAKE_WEBHOOK_KEY },
      body: JSON.stringify(payload),
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
    });
    try { await accepted.body?.cancel(); } catch { /* Never relay upstream response details. */ }
    return accepted.ok ? reply(202, 'accepted') : reply(502, 'not_confirmed');
  } catch {
    // One attempt only. A timeout does not prove that Make never received it.
    return reply(502, 'not_confirmed');
  }
}
