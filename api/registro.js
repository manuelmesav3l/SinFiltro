/**
 * Vercel Serverless Function: POST /api/registro
 * Valida el formulario de ingreso y guarda la fila en Google Sheets.
 */

const { randomUUID } = require('node:crypto');

const MAX_BODY_BYTES = 8 * 1024;

let cachedModulesPromise = null;
function loadModules() {
  if (!cachedModulesPromise) {
    cachedModulesPromise = Promise.all([
      import('../server/registro/domain/registro.mjs'),
      import('../server/registro/application/create-registro.mjs'),
      import('../server/registro/infrastructure/config.mjs'),
      import('../server/registro/infrastructure/google-sheets-repository.mjs'),
      import('../server/registro/infrastructure/apps-script-repository.mjs'),
    ]);
  }
  return cachedModulesPromise;
}

function logEvent(level, payload) {
  const line = JSON.stringify({ level, ts: new Date().toISOString(), ...payload });
  if (level === 'error') console.error(line);
  else console.log(line);
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    const approxSize = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
    if (approxSize > MAX_BODY_BYTES) {
      const err = new Error('Payload too large');
      err.code = 'PAYLOAD_TOO_LARGE';
      throw err;
    }
    return Promise.resolve(req.body);
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.code = 'PAYLOAD_TOO_LARGE';
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON');
        err.code = 'INVALID_JSON';
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

module.exports = async function handler(req, res) {
  const requestId = `req_${randomUUID().slice(0, 8)}`;
  const startedAt = Date.now();

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Request-Id', requestId);

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({
      ok: false,
      error: 'METHOD_NOT_ALLOWED',
      message: 'Solo se permite el método POST.',
      requestId,
    });
  }

  try {
    const [
      { RegistroValidationError },
      { createRegistro },
      { loadSheetsConfig, ConfigError },
      { createGoogleSheetsRepository, UpstreamError },
      { createAppsScriptRepository },
    ] = await loadModules();

    let config;
    try {
      config = loadSheetsConfig(process.env);
    } catch (err) {
      if (err instanceof ConfigError) {
        logEvent('error', { requestId, event: 'config_error', detail: err.message });
        return res.status(500).json({
          ok: false,
          error: 'SERVER_CONFIG_ERROR',
          message: 'El servicio de registro no está configurado todavía.',
          requestId,
        });
      }
      throw err;
    }

    const origin = req.headers.origin;
    if (origin && config.allowedOrigins.length > 0 && !config.allowedOrigins.includes(origin)) {
      logEvent('warn', { requestId, event: 'origin_rejected', origin });
      return res.status(403).json({
        ok: false,
        error: 'FORBIDDEN_ORIGIN',
        message: 'Origen no permitido.',
        requestId,
      });
    }

    let payload;
    try {
      payload = await readJsonBody(req);
    } catch (err) {
      if (err?.code === 'PAYLOAD_TOO_LARGE') {
        return res.status(413).json({
          ok: false,
          error: 'PAYLOAD_TOO_LARGE',
          message: 'La solicitud excede el tamaño permitido.',
          requestId,
        });
      }
      return res.status(400).json({
        ok: false,
        error: 'INVALID_JSON',
        message: 'El formato de los datos enviados no es válido.',
        requestId,
      });
    }

    const repository = config.mode === 'apps-script'
      ? createAppsScriptRepository(config)
      : createGoogleSheetsRepository(config);

    try {
      const result = await createRegistro(payload, { repository });
      logEvent('info', {
        requestId,
        event: 'registro_created',
        id: result.id,
        skipped: result.skipped,
        durationMs: Date.now() - startedAt,
      });
      return res.status(201).json({
        ok: true,
        id: result.id,
        requestId,
      });
    } catch (err) {
      if (err instanceof RegistroValidationError) {
        logEvent('info', {
          requestId,
          event: 'registro_validation_failed',
          invalidFields: Object.keys(err.fields),
          durationMs: Date.now() - startedAt,
        });
        return res.status(400).json({
          ok: false,
          error: 'VALIDATION_ERROR',
          fields: err.fields,
          requestId,
        });
      }

      if (err instanceof UpstreamError) {
        logEvent('error', {
          requestId,
          event: 'sheets_upstream_error',
          detail: err.message,
          statusCode: err.statusCode,
          durationMs: Date.now() - startedAt,
        });
        return res.status(err.statusCode).json({
          ok: false,
          error: 'UPSTREAM_ERROR',
          message: 'No pudimos guardar tu registro en este momento. Intenta de nuevo en unos segundos.',
          requestId,
        });
      }

      throw err;
    }
  } catch (err) {
    logEvent('error', {
      requestId,
      event: 'unexpected_error',
      detail: err instanceof Error ? err.message : 'Unknown error',
      durationMs: Date.now() - startedAt,
    });
    return res.status(500).json({
      ok: false,
      error: 'INTERNAL_ERROR',
      message: 'Ocurrió un error inesperado. Intenta de nuevo.',
      requestId,
    });
  }
};
