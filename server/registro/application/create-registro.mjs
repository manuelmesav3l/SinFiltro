/**
 * Caso de uso: crear un registro de ingreso a eventos.
 * Depende únicamente del dominio y de un port `repository.appendRow(row)`.
 */

import { randomBytes } from 'node:crypto';
import { validateRegistroInput, toSheetRow } from '../domain/registro.mjs';

const BOGOTA_FORMATTER = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/**
 * Formatea fecha en hora Colombia (YYYY-MM-DD HH:mm:ss).
 * @param {Date} date
 * @returns {string}
 */
export function formatBogotaTimestamp(date) {
  return BOGOTA_FORMATTER.format(date).replace(',', '');
}

/**
 * Genera un identificador legible único `SF-YYYYMMDD-XXXXXX`.
 * @param {Date} date
 * @returns {string}
 */
export function generateRegistroId(date) {
  const ymd = formatBogotaTimestamp(date).slice(0, 10).replace(/-/g, '');
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `SF-${ymd}-${suffix}`;
}

/**
 * @param {Record<string, unknown>} rawInput
 * @param {{
 *   repository: { appendRow: (row: (string | number)[]) => Promise<void> },
 *   now?: () => Date,
 *   idGenerator?: (date: Date) => string,
 * }} deps
 */
export async function createRegistro(rawInput, {
  repository,
  now = () => new Date(),
  idGenerator = generateRegistroId,
}) {
  // Honeypot anti-spam: si un bot llena el campo oculto `website`, respondemos éxito sin persistir.
  if (rawInput && typeof rawInput === 'object' && typeof rawInput.website === 'string' && rawInput.website.trim() !== '') {
    return { id: idGenerator(now()), skipped: true };
  }

  const validated = validateRegistroInput(rawInput);
  const timestamp = now();
  const id = idGenerator(timestamp);
  const fechaCol = formatBogotaTimestamp(timestamp);

  const row = toSheetRow({ ...validated, id, fechaCol });
  await repository.appendRow(row);

  return { id, skipped: false };
}
