import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateRegistroInput,
  normalizeInstagramProfile,
  sanitizeCell,
  toSheetRow,
  RegistroValidationError,
} from '../server/registro/domain/registro.mjs';
import { createRegistro, formatBogotaTimestamp } from '../server/registro/application/create-registro.mjs';
import { loadSheetsConfig, ConfigError } from '../server/registro/infrastructure/config.mjs';
import { createAppsScriptRepository } from '../server/registro/infrastructure/apps-script-repository.mjs';
import { UpstreamError } from '../server/registro/infrastructure/google-sheets-repository.mjs';

const VALID_INPUT = {
  autorizacion: 'Si',
  nombre: 'Ana Pérez',
  sexo: 'Mujer',
  edad: 28,
  ciudad: 'Medellín',
  telefono: '+57 300 123 4567',
  correo: 'Ana@Ejemplo.COM',
  instagram: '@anaperez',
  evento: 'Segunda fiesta Sin Filtro · 27 nov 2026',
  website: '',
};

test('validateRegistroInput normaliza campos válidos y correo en minúsculas', () => {
  const result = validateRegistroInput(VALID_INPUT);
  assert.equal(result.autorizacion, 'Si');
  assert.equal(result.nombre, 'Ana Pérez');
  assert.equal(result.edad, 28);
  assert.equal(result.correo, 'ana@ejemplo.com');
});

test('validateRegistroInput rechaza sin autorización, menor de edad o correo inválido', () => {
  assert.throws(
    () => validateRegistroInput({
      autorizacion: 'No',
      nombre: '',
      edad: 17,
      telefono: '123',
      correo: 'invalido',
    }),
    (err) => {
      assert.ok(err instanceof RegistroValidationError);
      assert.ok(err.fields.autorizacion);
      assert.ok(err.fields.nombre);
      assert.ok(err.fields.edad);
      assert.ok(err.fields.telefono);
      assert.ok(err.fields.correo);
      return true;
    },
  );
});

test('sanitizeCell previene Excel/Sheets Formula Injection', () => {
  assert.equal(sanitizeCell('=HYPERLINK("http://evil")'), `'=HYPERLINK("http://evil")`);
  assert.equal(sanitizeCell('+57 300 123 4567'), `'+57 300 123 4567`);
  assert.equal(sanitizeCell('@anaperez'), `'@anaperez`);
  assert.equal(sanitizeCell('Medellín'), 'Medellín');
  assert.equal(sanitizeCell(''), '');
});

test('normalizeInstagramProfile convierte handle, @handle y URL al enlace directo', () => {
  assert.equal(normalizeInstagramProfile('manuelmesav'), 'https://instagram.com/manuelmesav');
  assert.equal(normalizeInstagramProfile('@manuelmesav'), 'https://instagram.com/manuelmesav');
  assert.equal(normalizeInstagramProfile('https://www.instagram.com/manuelmesav/?hl=es'), 'https://instagram.com/manuelmesav');
  assert.equal(normalizeInstagramProfile(''), '');
  assert.equal(normalizeInstagramProfile('usuario con espacios'), null);
  assert.equal(normalizeInstagramProfile('doble..punto'), null);
});

test('toSheetRow produce exactamente 14 columnas en el orden A..N del Sheet', () => {
  const validated = validateRegistroInput(VALID_INPUT);
  const row = toSheetRow({
    ...validated,
    id: 'SF-20261217-ABCDEF',
    fechaCol: '2026-12-17 16:00:00',
  });
  assert.equal(row.length, 14);
  assert.deepEqual(row, [
    'SF-20261217-ABCDEF',
    '2026-12-17 16:00:00',
    'Segunda fiesta Sin Filtro · 27 nov 2026',
    'Si',
    'Ana Pérez',
    'Mujer',
    28,
    'Medellín',
    `'+57 300 123 4567`,
    'ana@ejemplo.com',
    'https://instagram.com/anaperez',
    'Pendiente',
    'No',
    '',
  ]);
});

test('createRegistro guarda fila en el repositorio con timestamp en hora Colombia', async () => {
  const rows = [];
  const repository = {
    async appendRow(row) {
      rows.push(row);
    },
  };

  const fixedDate = new Date('2026-12-17T21:00:00.000Z'); // 16:00:00 en America/Bogota
  const res = await createRegistro(VALID_INPUT, {
    repository,
    now: () => fixedDate,
    idGenerator: () => 'SF-20261217-123456',
  });

  assert.deepEqual(res, { id: 'SF-20261217-123456', skipped: false });
  assert.equal(rows.length, 1);
  assert.equal(rows[0][0], 'SF-20261217-123456');
  assert.equal(rows[0][1], formatBogotaTimestamp(fixedDate));
  assert.equal(rows[0][1], '2026-12-17 16:00:00');
});

test('createRegistro ignora silenciosamente bots que llenan el honeypot website', async () => {
  let called = false;
  const repository = {
    async appendRow() {
      called = true;
    },
  };

  const res = await createRegistro({ ...VALID_INPUT, website: 'https://spam.example' }, {
    repository,
    idGenerator: () => 'SF-20261217-BOT001',
  });

  assert.equal(called, false);
  assert.equal(res.skipped, true);
});

test('loadSheetsConfig falla explícito si faltan variables y normaliza saltos de línea en PEM', () => {
  assert.throws(() => loadSheetsConfig({}), ConfigError);

  const cfg = loadSheetsConfig({
    GOOGLE_SHEET_ID: 'sheet-123',
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'bot@project.iam.gserviceaccount.com',
    GOOGLE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n',
    ALLOWED_ORIGINS: 'https://universosinfiltro.com, https://www.universosinfiltro.com',
  });

  assert.equal(cfg.mode, 'service-account');
  assert.equal(cfg.sheetId, 'sheet-123');
  assert.equal(cfg.tabName, 'Registros');
  assert.ok(cfg.privateKey.includes('\nABC\n'));
  assert.deepEqual(cfg.allowedOrigins, ['https://universosinfiltro.com', 'https://www.universosinfiltro.com']);
});

test('loadSheetsConfig soporta modo apps-script y valida URL https://script.google.com/', () => {
  assert.throws(
    () => loadSheetsConfig({
      GOOGLE_APPS_SCRIPT_URL: 'https://evil.example/exec',
      GOOGLE_APPS_SCRIPT_SECRET: 'sec-123',
    }),
    ConfigError,
  );

  const cfg = loadSheetsConfig({
    GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycb/exec',
    GOOGLE_APPS_SCRIPT_SECRET: 'sec-123',
  });
  assert.equal(cfg.mode, 'apps-script');
  assert.equal(cfg.webhookUrl, 'https://script.google.com/macros/s/AKfycb/exec');
  assert.equal(cfg.webhookSecret, 'sec-123');
});

test('createAppsScriptRepository envia payload con secreto y valida respuesta ok:true', async () => {
  const calls = [];
  const repo = createAppsScriptRepository(
    {
      webhookUrl: 'https://script.google.com/macros/s/AKfycb/exec',
      webhookSecret: 'sec-123',
      timeoutMs: 5000,
      tabName: 'Registros',
    },
    {
      async fetchImpl(url, opts) {
        calls.push({ url, body: JSON.parse(opts.body) });
        return { ok: true, async json() { return { ok: true }; } };
      },
    },
  );

  await repo.appendRow(['SF-1', '2026-12-17 16:00:00']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.secret, 'sec-123');
  assert.equal(calls[0].body.tabName, 'Registros');
  assert.deepEqual(calls[0].body.row, ['SF-1', '2026-12-17 16:00:00']);

  const failingRepo = createAppsScriptRepository(
    {
      webhookUrl: 'https://script.google.com/macros/s/AKfycb/exec',
      webhookSecret: 'bad',
      timeoutMs: 5000,
      tabName: 'Registros',
    },
    {
      async fetchImpl() {
        return { ok: true, async json() { return { ok: false, error: 'Unauthorized' }; } };
      },
    },
  );
  await assert.rejects(() => failingRepo.appendRow(['SF-1']), UpstreamError);
});
