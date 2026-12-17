/**
 * Adaptador de infraestructura: Google Apps Script Web App conectado al Google Sheet.
 * Alternativa sin llaves privadas de GCP cuando `iam.disableServiceAccountKeyCreation` está activa.
 */

import { UpstreamError } from './google-sheets-repository.mjs';

/**
 * Crea un repositorio que envía la fila al Web App de Google Apps Script.
 * @param {{ webhookUrl: string, webhookSecret: string, timeoutMs: number, tabName: string }} config
 * @param {{ fetchImpl?: typeof fetch }} [deps]
 */
export function createAppsScriptRepository(config, { fetchImpl = fetch } = {}) {
  /**
   * @param {(string | number)[]} row
   */
  async function appendRow(row) {
    let res;
    try {
      res = await fetchImpl(config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'follow',
        body: JSON.stringify({
          secret: config.webhookSecret,
          tabName: config.tabName,
          row,
        }),
        signal: AbortSignal.timeout(config.timeoutMs),
      });
    } catch (err) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      throw new UpstreamError('Error de red al escribir en Google Apps Script', {
        statusCode: isTimeout ? 504 : 502,
        isTimeout,
      });
    }

    if (!res.ok) {
      throw new UpstreamError(`Google Apps Script respondió HTTP ${res.status}`, { statusCode: 502 });
    }

    const data = await res.json().catch(() => null);
    if (!data || data.ok !== true) {
      throw new UpstreamError(data?.error || 'Google Apps Script no confirmó el guardado', { statusCode: 502 });
    }
  }

  return { appendRow };
}
