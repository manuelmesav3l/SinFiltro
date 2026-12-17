/**
 * Dominio de Registro de Eventos — reglas puras de validación y sanitización.
 * Sin dependencias de frameworks, HTTP ni Google Sheets.
 */

export const ALLOWED_SEXO = new Set(['', 'Mujer', 'Hombre']);
export const DEFAULT_EVENTO = 'Segunda fiesta Sin Filtro · 27 nov 2026';
export const DEFAULT_ESTADO_CUPO = 'Pendiente';
export const DEFAULT_PAGO_CONFIRMADO = 'No';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[0-9+\-()\s]{7,25}$/;
const INSTAGRAM_HANDLE_RE = /^(?!.*\.\.)(?!\.)[a-zA-Z0-9._]{1,30}(?<!\.)$/;
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export class RegistroValidationError extends Error {
  /**
   * @param {Record<string, string>} fields
   */
  constructor(fields) {
    super('Validation failed');
    this.name = 'RegistroValidationError';
    this.fields = fields;
  }
}

/**
 * Normaliza un texto opcional/requerido a string limpio sin caracteres de control.
 * @param {unknown} value
 * @returns {string}
 */
function cleanString(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
}

/**
 * Previene CSV / Excel / Sheets Formula Injection al exportar a .xlsx.
 * @param {string} value
 * @returns {string}
 */
export function sanitizeCell(value) {
  if (!value) return '';
  return FORMULA_PREFIX_RE.test(value) ? `'${value}` : value;
}

/**
 * Normaliza un handle o URL de Instagram al enlace directo https://instagram.com/<usuario>.
 * Retorna '' si viene vacío, o null si el formato no es válido.
 * @param {string} raw
 * @returns {string | null}
 */
export function normalizeInstagramProfile(raw) {
  const cleaned = cleanString(raw);
  if (!cleaned) return '';

  let candidate = cleaned;
  const urlMatch = cleaned.match(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com|instagr\.am)\/([^/?#]+)/i);
  if (urlMatch) {
    candidate = urlMatch[1];
  } else {
    candidate = candidate.replace(/^@+/, '');
  }

  candidate = candidate.trim();
  if (!INSTAGRAM_HANDLE_RE.test(candidate)) {
    return null;
  }

  return `https://instagram.com/${candidate}`;
}

/**
 * Valida y construye una solicitud de registro de dominio.
 * @param {Record<string, unknown>} raw
 */
export function validateRegistroInput(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new RegistroValidationError({ _form: 'Cuerpo de solicitud inválido.' });
  }

  const fields = {};

  const autorizacion = cleanString(raw.autorizacion);
  if (autorizacion !== 'Si') {
    fields.autorizacion = 'Debes autorizar el tratamiento de datos para continuar.';
  }

  const nombre = cleanString(raw.nombre);
  if (!nombre) {
    fields.nombre = 'Este campo es obligatorio.';
  } else if (nombre.length < 2 || nombre.length > 120) {
    fields.nombre = 'Ingresa un nombre válido (entre 2 y 120 caracteres).';
  }

  const sexo = cleanString(raw.sexo);
  if (!ALLOWED_SEXO.has(sexo)) {
    fields.sexo = 'Opción de sexo biológico no válida.';
  }

  const edadRaw = typeof raw.edad === 'number' ? raw.edad : Number(cleanString(String(raw.edad ?? '')));
  if (!Number.isInteger(edadRaw) || edadRaw < 18 || edadRaw > 99) {
    fields.edad = 'Debes ser mayor de 18 años.';
  }

  const ciudad = cleanString(raw.ciudad);
  if (ciudad.length > 80) {
    fields.ciudad = 'La ciudad no puede superar 80 caracteres.';
  }

  const telefono = cleanString(raw.telefono);
  if (!telefono) {
    fields.telefono = 'Este campo es obligatorio.';
  } else if (!PHONE_RE.test(telefono)) {
    fields.telefono = 'Ingresa un teléfono de contacto válido.';
  }

  const correo = cleanString(raw.correo).toLowerCase();
  if (!correo) {
    fields.correo = 'Este campo es obligatorio.';
  } else if (correo.length > 160 || !EMAIL_RE.test(correo)) {
    fields.correo = 'Revisa el formato del correo.';
  }

  const instagramNormalized = normalizeInstagramProfile(raw.instagram);
  if (instagramNormalized === null) {
    fields.instagram = 'Ingresa un usuario de Instagram válido (ej. @tuusuario).';
  }
  const instagram = instagramNormalized || '';

  const evento = cleanString(raw.evento) || DEFAULT_EVENTO;
  if (evento.length > 120) {
    fields.evento = 'Nombre de evento demasiado largo.';
  }

  if (Object.keys(fields).length > 0) {
    throw new RegistroValidationError(fields);
  }

  return {
    autorizacion: 'Si',
    nombre,
    sexo,
    edad: edadRaw,
    ciudad,
    telefono,
    correo,
    instagram,
    evento,
  };
}

/**
 * Convierte un registro completo en una fila ordenada A..N lista para Google Sheets / Excel.
 * @param {ReturnType<typeof validateRegistroInput> & { id: string, fechaCol: string }} record
 * @returns {(string | number)[]}
 */
export function toSheetRow(record) {
  return [
    record.id,
    record.fechaCol,
    sanitizeCell(record.evento),
    record.autorizacion,
    sanitizeCell(record.nombre),
    record.sexo,
    record.edad,
    sanitizeCell(record.ciudad),
    sanitizeCell(record.telefono),
    sanitizeCell(record.correo),
    sanitizeCell(record.instagram),
    DEFAULT_ESTADO_CUPO,
    DEFAULT_PAGO_CONFIRMADO,
    '',
  ];
}
