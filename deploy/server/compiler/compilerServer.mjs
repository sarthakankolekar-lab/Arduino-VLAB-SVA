import http from 'node:http';
import {
  checkCompilerHealth,
  compileArduinoSketch,
  getCompilerQueueMetrics,
  MAX_SKETCH_SOURCE_BYTES,
} from './arduinoCliCompiler.mjs';

const HOST = process.env.HOST || process.env.COMPILER_HOST || '127.0.0.1';
const PORT = Number.parseInt(process.env.PORT || process.env.COMPILER_PORT || '4199', 10);
const MAX_BODY_BYTES = MAX_SKETCH_SOURCE_BYTES + 32 * 1024;
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

function parseAllowedOrigins(raw) {
  if (Array.isArray(raw)) {
    return raw.map((s) => String(s).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function resolveCorsDecision(originHeader, allowedOrigins, requireOrigin) {
  if (!originHeader) {
    return {
      allowed: !requireOrigin,
      allowOriginHeader: null,
    };
  }

  if (allowedOrigins.length > 0) {
    if (allowedOrigins.includes('*')) {
      return { allowed: true, allowOriginHeader: '*' };
    }
    const matched = allowedOrigins.includes(originHeader);
    return {
      allowed: matched,
      allowOriginHeader: matched ? originHeader : null,
    };
  }

  // Safe local development default when ALLOWED_ORIGINS is not configured
  const isLocal = LOCAL_ORIGIN_RE.test(originHeader);
  return {
    allowed: isLocal,
    allowOriginHeader: isLocal ? originHeader : null,
  };
}

function buildSecurityHeaders(corsOrigin, extraHeaders = {}) {
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    Vary: 'Origin',
    ...extraHeaders,
  };
  if (corsOrigin) {
    headers['Access-Control-Allow-Origin'] = corsOrigin;
  }
  return headers;
}

function sendJson(res, statusCode, payload, corsOrigin, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(
    statusCode,
    buildSecurityHeaders(corsOrigin, {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    }),
  );
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request payload too large.'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed = raw ? JSON.parse(raw) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(Object.assign(new Error('JSON body must be an object.'), { statusCode: 400 }));
          return;
        }
        resolve(parsed);
      } catch {
        reject(Object.assign(new Error('Invalid JSON request body.'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

export function createCompilerServer(options = {}) {
  const allowedOrigins = parseAllowedOrigins(
    options.allowedOrigins !== undefined
      ? options.allowedOrigins
      : process.env.ALLOWED_ORIGINS,
  );
  const requireOrigin =
    options.requireOrigin ?? process.env.REQUIRE_ORIGIN === 'true';

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    const originHeader =
      typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const cors = resolveCorsDecision(originHeader, allowedOrigins, requireOrigin);

    if (!cors.allowed) {
      sendJson(
        res,
        403,
        {
          ok: false,
          errorCode: 'FORBIDDEN_ORIGIN',
          message: 'Origin is not permitted by this compiler service.',
          diagnostics: [],
          stdout: '',
          stderr: '',
        },
        null,
      );
      return;
    }

    if (urlPath === '/api/compiler/health') {
      if (req.method === 'OPTIONS') {
        res.writeHead(
          204,
          buildSecurityHeaders(cors.allowOriginHeader, {
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '600',
          }),
        );
        res.end();
        return;
      }

      if (req.method !== 'GET') {
        sendJson(
          res,
          405,
          {
            ok: false,
            errorCode: 'METHOD_NOT_ALLOWED',
            message: 'Use GET for /api/compiler/health.',
          },
          cors.allowOriginHeader,
          { Allow: 'GET, OPTIONS' },
        );
        return;
      }

      const health = await checkCompilerHealth({
        cliPathOverride: options.cliPathOverride,
      });
      sendJson(
        res,
        health.ok ? 200 : 503,
        {
          ...health,
          queue: getCompilerQueueMetrics(),
        },
        cors.allowOriginHeader,
      );
      return;
    }

    if (urlPath === '/api/compiler/compile') {
      if (req.method === 'OPTIONS') {
        res.writeHead(
          204,
          buildSecurityHeaders(cors.allowOriginHeader, {
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '600',
          }),
        );
        res.end();
        return;
      }

      if (req.method !== 'POST') {
        sendJson(
          res,
          405,
          {
            ok: false,
            errorCode: 'METHOD_NOT_ALLOWED',
            message: 'Use POST for /api/compiler/compile.',
            diagnostics: [],
            stdout: '',
            stderr: '',
          },
          cors.allowOriginHeader,
          { Allow: 'POST, OPTIONS' },
        );
        return;
      }

      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        sendJson(
          res,
          415,
          {
            ok: false,
            errorCode: 'UNSUPPORTED_MEDIA_TYPE',
            message: 'Content-Type must be application/json.',
            diagnostics: [],
            stdout: '',
            stderr: '',
          },
          cors.allowOriginHeader,
        );
        return;
      }

      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        const code = err?.statusCode === 413 ? 'PAYLOAD_TOO_LARGE' : 'INVALID_REQUEST';
        sendJson(
          res,
          err?.statusCode || 400,
          {
            ok: false,
            errorCode: code,
            message: err instanceof Error ? err.message : 'Invalid request',
            diagnostics: [],
            stdout: '',
            stderr: '',
          },
          cors.allowOriginHeader,
        );
        return;
      }

      const ac = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) ac.abort();
      });

      const result = await compileArduinoSketch(
        {
          fileName: body.fileName,
          code: body.code,
          fqbn: body.fqbn,
        },
        {
          cliPathOverride: options.cliPathOverride,
          timeoutMs: options.timeoutMs,
          maxConcurrent: options.maxConcurrent,
          maxQueueDepth: options.maxQueueDepth,
          signal: ac.signal,
        },
      );

      const statusCode =
        result.ok || result.errorCode === 'COMPILE_ERROR'
          ? 200
          : result.errorCode === 'CLI_NOT_FOUND' ||
              result.errorCode === 'AVR_CORE_MISSING' ||
              result.errorCode === 'SERVER_BUSY'
            ? 503
            : result.errorCode === 'COMPILE_TIMEOUT'
              ? 408
              : result.errorCode === 'PAYLOAD_TOO_LARGE'
                ? 413
                : 400;

      const extraHeaders =
        result.errorCode === 'SERVER_BUSY' ? { 'Retry-After': '2' } : {};

      sendJson(res, statusCode, result, cors.allowOriginHeader, extraHeaders);
      return;
    }

    sendJson(
      res,
      404,
      { ok: false, errorCode: 'NOT_FOUND', message: 'Not found' },
      cors.allowOriginHeader,
    );
  });

  server.requestTimeout = 120_000;
  server.headersTimeout = 15_000;
  return server;
}

// Start standalone when invoked directly
const isMain =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isMain) {
  const server = createCompilerServer();
  server.listen(PORT, HOST, () => {
    console.log(`Arduino CLI compiler service listening on http://${HOST}:${PORT}`);
  });

  const shutdown = (signal) => {
    console.log(`Received ${signal}, shutting down compiler service...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
