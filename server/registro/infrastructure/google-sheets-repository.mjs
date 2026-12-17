/**
 * Adaptador de infraestructura: Google Sheets API v4 usando JWT RSA-SHA256 nativo (`node:crypto`).
 * Sin dependencias externas; timeout explícito y caché en memoria del token OAuth2.
 */

import { createSign } from 'node:crypto';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const TOKEN_REFRESH_BUFFER_MS = 60_000;

export class UpstreamError extends Error {
  /**
   * @param {string} message
   * @param {{ statusCode?: number, isTimeout?: boolean }} [options]
   */
  constructor(message, { statusCode = 502, isTimeout = false } = {}) {
    super(message);
    this.name = 'UpstreamError';
    this.statusCode = statusCode;
    this.isTimeout = isTimeout;
  }
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function signServiceAccountJwt(clientEmail, privateKey, nowSec) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(JSON.stringify({
    iss: clientEmail,
    scope: SHEETS_SCOPE,
    aud: GOOGLE_TOKEN_URL,
    iat: nowSec,
    exp: nowSec + 3600,
  }));

  const unsigned = `${header}.${payload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = signer
    .sign(privateKey, 'base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  return `${unsigned}.${signature}`;
}

/**
 * Crea un repositorio que agrega filas a Google Sheets.
 * @param {{ sheetId: string, clientEmail: string, privateKey: string, timeoutMs: number, tabName: string }} config
 * @param {{ fetchImpl?: typeof fetch }} [deps]
 */
export function createGoogleSheetsRepository(config, { fetchImpl = fetch } = {}) {
  let cachedToken = null;
  let tokenExpiresAt = 0;

  async function getAccessToken() {
    if (cachedToken && Date.now() < tokenExpiresAt - TOKEN_REFRESH_BUFFER_MS) {
      return cachedToken;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const assertion = signServiceAccountJwt(config.clientEmail, config.privateKey, nowSec);
    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    });

    let res;
    try {
      res = await fetchImpl(GOOGLE_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(config.timeoutMs),
      });
    } catch (err) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      throw new UpstreamError('No se pudo obtener token de Google OAuth2', {
        statusCode: isTimeout ? 504 : 502,
        isTimeout,
      });
    }

    if (!res.ok) {
      throw new UpstreamError(`Google OAuth2 respondió HTTP ${res.status}`, { statusCode: 502 });
    }

    const data = await res.json();
    if (!data?.access_token) {
      throw new UpstreamError('Respuesta de Google OAuth2 sin access_token', { statusCode: 502 });
    }

    cachedToken = data.access_token;
    tokenExpiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    return cachedToken;
  }

  /**
   * @param {(string | number)[]} row
   */
  async function appendRow(row) {
    const token = await getAccessToken();
    const range = encodeURIComponent(`${config.tabName}!A:N`);
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(config.sheetId)}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;

    let res;
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [row] }),
        signal: AbortSignal.timeout(config.timeoutMs),
      });
    } catch (err) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      throw new UpstreamError('Error de red al escribir en Google Sheets', {
        statusCode: isTimeout ? 504 : 502,
        isTimeout,
      });
    }

    if (!res.ok) {
      throw new UpstreamError(`Google Sheets API respondió HTTP ${res.status}`, { statusCode: 502 });
    }
  }

  return { appendRow };
}
