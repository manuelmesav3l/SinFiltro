/**
 * Configuración validada al arrancar para la integración con Google Sheets.
 * Soporta dos modos:
 *  - `apps-script` (sin llaves GCP): GOOGLE_APPS_SCRIPT_URL + GOOGLE_APPS_SCRIPT_SECRET
 *  - `service-account`: GOOGLE_SHEET_ID + GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_PRIVATE_KEY
 */

const DEFAULT_TIMEOUT_MS = 10000;
const DEFAULT_TAB = 'Registros';

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

/**
 * Lee y valida las variables de entorno del servidor.
 * @param {NodeJS.ProcessEnv} env
 */
export function loadSheetsConfig(env = process.env) {
  const timeoutRaw = Number(env.GOOGLE_SHEETS_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(timeoutRaw) && timeoutRaw >= 1000 && timeoutRaw <= 30000
    ? timeoutRaw
    : DEFAULT_TIMEOUT_MS;

  const tabName = (env.GOOGLE_SHEET_TAB || DEFAULT_TAB).trim() || DEFAULT_TAB;

  const allowedOrigins = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const webhookUrl = (env.GOOGLE_APPS_SCRIPT_URL || '').trim();
  const webhookSecret = (env.GOOGLE_APPS_SCRIPT_SECRET || '').trim();

  if (webhookUrl || webhookSecret) {
    const missing = [];
    if (!webhookUrl) missing.push('GOOGLE_APPS_SCRIPT_URL');
    if (!webhookSecret) missing.push('GOOGLE_APPS_SCRIPT_SECRET');
    if (missing.length > 0) {
      throw new ConfigError(`Faltan variables de entorno requeridas: ${missing.join(', ')}`);
    }
    if (!webhookUrl.startsWith('https://script.google.com/')) {
      throw new ConfigError('GOOGLE_APPS_SCRIPT_URL debe comenzar con https://script.google.com/');
    }
    return {
      mode: 'apps-script',
      webhookUrl,
      webhookSecret,
      timeoutMs,
      tabName,
      allowedOrigins,
    };
  }

  const sheetId = (env.GOOGLE_SHEET_ID || '').trim();
  const clientEmail = (env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '').trim();
  const privateKeyRaw = (env.GOOGLE_PRIVATE_KEY || '').trim();

  const missing = [];
  if (!sheetId) missing.push('GOOGLE_SHEET_ID');
  if (!clientEmail) missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  if (!privateKeyRaw) missing.push('GOOGLE_PRIVATE_KEY');

  if (missing.length > 0) {
    throw new ConfigError(
      `Faltan variables de entorno requeridas (GOOGLE_APPS_SCRIPT_URL + GOOGLE_APPS_SCRIPT_SECRET, o ${missing.join(', ')})`,
    );
  }

  const privateKey = privateKeyRaw.replace(/\\n/g, '\n');
  if (!privateKey.includes('BEGIN PRIVATE KEY')) {
    throw new ConfigError('GOOGLE_PRIVATE_KEY no tiene formato PEM válido.');
  }

  return {
    mode: 'service-account',
    sheetId,
    clientEmail,
    privateKey,
    timeoutMs,
    tabName,
    allowedOrigins,
  };
}
