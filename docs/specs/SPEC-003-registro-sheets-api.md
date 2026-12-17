# SPEC-003: Base de datos de respuestas en Google Sheets (exportable a Excel) + API `POST /api/registro`

| Campo | Valor |
|-------|-------|
| **ID** | SPEC-003 |
| **Rama** | `feature/SPEC-003-registro-sheets-api` (desde `develop`) |
| **Versión** | 1.0 |
| **Fecha** | 17/12/2026 |
| **Autor** | Antigravity (agente backend) |
| **Estado** | Implementada |
| **Aprobado por** | Manuel Mesa Velásquez — 17/12/2026 |
| **Nivel de autonomía** | A1 (push, merge y configuración de secretos en Vercel requieren OK) |
| **Epic / HU relacionadas** | Complementa SPEC-001 (`registro.html`) |
| **ADR relacionados** | N/A — añade Serverless Function nativa de Vercel sin dependencias externas |
| **PR** | [PENDIENTE: link al PR] |

---

## 1. Contexto y problema

- **Usuario objetivo:** Equipo de Sin Filtro (Vale y JuanPa) que gestiona invitaciones, curaduría y cupos de eventos, y visitantes que completan `/registro.html`.
- **Problema actual:** `/registro.html` envía respuestas a un Google Form externo mediante un iframe oculto (`no-cors` implícito), sin confirmación HTTP real, sin validación en servidor, sin control sobre la hoja de respuestas ni columnas operativas de curaduría/pago.
- **Outcome esperado:** Cada envío válido en `/registro.html` se valida en servidor (`POST /api/registro`), se guarda en una hoja de cálculo estructurada en Google Sheets (`Sin Filtro — Registro de Eventos`, cuenta `mesamanuel1993@gmail.com`, exportable a `.xlsx` en 1 clic) con columnas operativas (`estado_cupo`, `pago_confirmado`, `notas`), y el frontend recibe confirmación real (`201 Created`) o errores de validación por campo (`400 Bad Request`).

## 2. Alcance

**Incluido:**
- Crear y formatear el Google Sheet **"Sin Filtro — Registro de Eventos"** en `mesamanuel1993@gmail.com` (pestaña `Registros`, fila de encabezados congelada y estilizada, zona horaria `America/Bogota`, listas desplegables para `estado_cupo` y `pago_confirmado`).
- Implementar backend serverless en Vercel (`api/registro.js`) con Clean Architecture proporcional (`server/registro/{domain,application,infrastructure}`), **cero dependencias npm nuevas** (usa `node:crypto` + `fetch` nativo de Node 20):
  - `domain/registro.js`: entidad, validación de reglas de negocio y sanitización contra Formula Injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
  - `application/create-registro.js`: caso de uso `createRegistro(input, repo)` con generación de `id_registro` (`SF-YYYYMMDD-XXXXXX`) y timestamp en hora Colombia (`America/Bogota`).
  - `infrastructure/google-sheets-repository.js`: cliente Google Sheets API v4 con JWT RSA-SHA256 de Service Account, caché de token en memoria del lambda y `AbortSignal.timeout`.
  - `api/registro.js`: adaptador HTTP de Vercel (`POST /api/registro`), validación de entorno al arrancar, CORS por origen permitido, honeypot anti-spam y logs estructurados con `requestId` (sin PII en logs).
- Actualizar `src/scripts/registro.js` y `registro.html` para enviar JSON a `/api/registro` vía `fetch` (con manejo de `201`, `400`, `429`, `500` y timeout), eliminando el iframe oculto de Google Forms.
- Documentar variables de entorno en `.env.example` (sin valores reales) y asegurar `.env` en `.gitignore`.
- Añadir pruebas unitarias con `node:test` (`tests/registro.test.mjs`) y script `test` en `package.json`.

**No incluido (fuera de alcance):**
- Panel administrativo web (la gestión se hace directamente en Google Sheets / Excel exportado).
- Pasarela de pagos o envío automático de correos/WhatsApp.
- Autenticación de usuarios finales (es un formulario público de solicitud de cupo).

## 3. Historias de usuario

| ID | Como... | Quiero... | Para... | Prioridad |
|----|---------|-----------|---------|-----------|
| HU-01 | Equipo Sin Filtro | Tener una hoja de cálculo estructurada (Google Sheets / exportable a Excel `.xlsx`) con cada registro y columnas de gestión (`estado_cupo`, `pago_confirmado`, `notas`) | Revisar solicitudes, aprobar cupos y llevar control en un solo lugar | Alta |
| HU-02 | Visitante en `/registro.html` | Que mis datos se validen y guarden con confirmación real del servidor | Tener certeza de que mi solicitud quedó registrada o ver exactamente qué corregir | Alta |

## 4. Criterios de aceptación

**HU-01**
- **Dado** que se crea la hoja **"Sin Filtro — Registro de Eventos"** en `mesamanuel1993@gmail.com`
- **Cuando** se abre la pestaña `Registros`
- **Entonces** contiene los 14 encabezados congelados en fila 1, validación de lista en `estado_cupo` (`Pendiente`, `Aprobado`, `Lista de espera`, `Rechazado`) y `pago_confirmado` (`No`, `Si`), zona horaria `America/Bogota`, y se puede exportar a `.xlsx`.

**HU-02**
- **Dado** un `POST /api/registro` con JSON válido y `autorizacion === "Si"`
- **Cuando** el servidor procesa la solicitud
- **Entonces** valida todos los campos, sanitiza valores peligrosos para Excel/Sheets, agrega la fila en Google Sheets y responde `201 Created` con `{ "ok": true, "id": "SF-...", "requestId": "..." }`.
- **Cuando** falta un campo obligatorio, `autorizacion !== "Si"`, edad < 18 o > 99, o correo inválido
- **Entonces** responde `400 Bad Request` con `{ "ok": false, "error": "VALIDATION_ERROR", "fields": { ... }, "requestId": "..." }` sin escribir en la hoja.
- **Cuando** Google Sheets falla o excede el timeout configurado
- **Entonces** responde `502`/`504` con mensaje seguro (sin filtrar credenciales ni stack traces) y el frontend muestra el error permitiendo reintentar.

## 5. Diseño y experiencia (Frontend)

- `registro.html`: añade campo honeypot invisible (`website`, `tabindex="-1"`, `autocomplete="off"`) y remueve `action`/`target` de Google Forms y el `<iframe>`.
- `src/scripts/registro.js`: envía `POST /api/registro` con `Content-Type: application/json`, muestra errores de servidor por campo si llega `400`, o mensaje claro en `#submit-error` si hay error de red/servidor.

## 6. Contrato de API (Backend)

**Base URL:** `/api` (Vercel Serverless Functions)
**Autenticación:** Endpoint público (protegido por validación estricta, límite de tamaño de payload, verificación de `Origin` y campo honeypot).
**Formato:** `application/json`, UTF-8.

### 6.1 Endpoints

| Método | Ruta | Descripción | Auth | Rol |
|--------|------|-------------|------|-----|
| POST | `/api/registro` | Valida y registra una solicitud de ingreso en Google Sheets | Pública | Visitante |

### 6.2 Request y Response

**Request (`POST /api/registro`)**
```json
{
  "autorizacion": "Si",
  "nombre": "Ana Pérez",
  "sexo": "Mujer",
  "edad": 28,
  "ciudad": "Medellín",
  "telefono": "+57 300 123 4567",
  "correo": "ana@ejemplo.com",
  "instagram": "@anaperez",
  "evento": "Segunda fiesta Sin Filtro · 27 nov 2026",
  "website": ""
}
```

**Response `201 Created`**
```json
{
  "ok": true,
  "id": "SF-20261217-A1B2C3",
  "requestId": "req_..."
}
```

### 6.3 Códigos de error

| Código | Situación | Payload |
|--------|-----------|---------|
| 400 | JSON inválido o validación fallida | `{ "ok": false, "error": "VALIDATION_ERROR", "fields": { "edad": "Debes ser mayor de 18 años." }, "requestId": "..." }` |
| 405 | Método distinto a POST | `{ "ok": false, "error": "METHOD_NOT_ALLOWED", "requestId": "..." }` |
| 413 | Payload > 8 KB | `{ "ok": false, "error": "PAYLOAD_TOO_LARGE", "requestId": "..." }` |
| 500 | Configuración faltante en servidor | `{ "ok": false, "error": "SERVER_CONFIG_ERROR", "requestId": "..." }` |
| 502 / 504 | Error o timeout al escribir en Google Sheets | `{ "ok": false, "error": "UPSTREAM_ERROR", "requestId": "..." }` |

## 7. Modelo de datos (Google Sheets — pestaña `Registros`)

- **Spreadsheet ID:** `1GzUyj03LMD0syvJ7r11CkX1vvUiSK4NFko2Qsdl9Ni4` (`mesamanuel1993@gmail.com`)
- **Enlace:** `https://docs.google.com/spreadsheets/d/1GzUyj03LMD0syvJ7r11CkX1vvUiSK4NFko2Qsdl9Ni4/edit`

| Col | Nombre | Tipo | Regla / Validación |
|-----|--------|------|--------------------|
| A | `id_registro` | Texto | Generado en servidor (`SF-YYYYMMDD-XXXXXX`) |
| B | `fecha_registro_col` | Fecha/Hora | ISO/legible en `America/Bogota` |
| C | `evento` | Texto | Por defecto `"Segunda fiesta Sin Filtro · 27 nov 2026"` |
| D | `autorizacion_datos` | Texto | Siempre `"Si"` (Ley 1581 de 2012) |
| E | `nombre_completo` | Texto | Obligatorio, 2–120 caracteres |
| F | `sexo_biologico` | Texto | Opcional (`""`, `"Mujer"`, `"Hombre"`) |
| G | `edad` | Entero | Obligatorio, `18` a `99` |
| H | `ciudad` | Texto | Opcional, máx. 80 caracteres |
| I | `telefono` | Texto | Obligatorio, 7–25 caracteres (guardado como texto seguro) |
| J | `correo` | Texto | Obligatorio, formato email válido, normalizado en minúsculas |
| K | `instagram` | Texto | Opcional, máx. 60 caracteres |
| L | `estado_cupo` | Lista | Por defecto `"Pendiente"` (`Pendiente`, `Aprobado`, `Lista de espera`, `Rechazado`) |
| M | `pago_confirmado` | Lista | Por defecto `"No"` (`No`, `Si`) |
| N | `notas` | Texto | Vacío inicial; uso interno del equipo |

## 8. Lógica de negocio y reglas

- Sin `autorizacion === "Si"` el servidor rechaza con `400`.
- Todo campo de texto que empiece por `=`, `+`, `-`, `@`, `\t` o `\r` se prefija con `'` (excepto teléfonos manejados con `valueInputOption=RAW`) para prevenir **CSV / Excel Formula Injection** al exportar a `.xlsx`.
- Al usar `valueInputOption=RAW` en Google Sheets API v4, ningún valor del usuario se interpreta como fórmula.
- Si el campo honeypot `website` viene con contenido (bot), se responde `201` silencioso sin escribir en la hoja.

## 9. Seguridad y permisos

- **Variables de entorno (solo servidor en Vercel, nunca `VITE_`):**
  - `GOOGLE_SHEET_ID`
  - `GOOGLE_SERVICE_ACCOUNT_EMAIL`
  - `GOOGLE_PRIVATE_KEY`
  - `GOOGLE_SHEETS_TIMEOUT_MS` (opcional, default `10000`)
  - `GOOGLE_SHEET_TAB` (opcional, default `Registros`)
  - `ALLOWED_ORIGINS` (opcional, orígenes permitidos para CORS)
- **Menor privilegio:** la Service Account se comparte únicamente con este Spreadsheet con rol **Editor** (sin permisos globales en Drive).
- **Sin PII en logs:** los logs estructurados registran `requestId`, `status`, `durationMs` y `id_registro`, nunca nombre, teléfono ni correo.
- `.env` en `.gitignore`; `.env.example` documenta las variables sin secretos.

## 10. Cache e integraciones

- **Google OAuth2 Token:** cacheado en memoria del runtime serverless hasta 60 s antes de su expiración (1 h) para reducir latencia.
- **Timeouts:** `AbortSignal.timeout(GOOGLE_SHEETS_TIMEOUT_MS)` en obtención de token y en `values:append`.

## 11. Observabilidad

- Logs JSON a `stdout`/`stderr` de Vercel Functions con `{ level, requestId, event, durationMs, status }`.

## 12. Pruebas

| Tipo | Alcance | Herramienta | Criterio de salida |
|------|---------|-------------|--------------------|
| Unitarias (backend) | Validación, sanitización anti-fórmulas, caso de uso `createRegistro` con mock | `node --test` | 100% pasan, 0 errores |
| Build (frontend) | `npx vite build` | Vite 8 | Exit 0 |

## 13. Despliegue y rollback

- **Despliegue:** 1) Crear el Google Sheet en `mesamanuel1993@gmail.com`; 2) Configurar variables de entorno en Vercel (modo guiado si el usuario lo necesita); 3) Merge `--no-ff` a `develop` y `main`.
- **Rollback:** `git revert` del merge en `main` restaura el envío anterior sin pérdida de datos ya guardados en la hoja.

## 14. Dependencias y riesgos

| Riesgo | Impacto | Probabilidad | Mitigación |
|--------|---------|--------------|------------|
| Variables de entorno aún no cargadas en Vercel al desplegar | Alto | Media | Error claro `SERVER_CONFIG_ERROR` en logs + guía paso a paso antes de pasar a `main` |
| Clave privada con `\n` escapados en Vercel | Medio | Alta | Normalizar `rawKey.replace(/\\n/g, '\n')` en la configuración |

## 15. Preguntas abiertas

- Ninguna bloqueante para empezar; al terminar el código te guío paso a paso (1–3 acciones por pantallazo) para cargar las 3 variables en Vercel y compartir la hoja con la Service Account.

## 16. Historial de cambios

| Versión | Fecha | Autor | Cambio |
|---------|-------|-------|--------|
| 1.0 | 17/12/2026 | Antigravity | Versión inicial en Borrador |
| 1.1 | 17/12/2026 | Antigravity | Añadido adaptador `apps-script` (`GOOGLE_APPS_SCRIPT_URL` + `GOOGLE_APPS_SCRIPT_SECRET`) para evitar llaves GCP bloqueadas por `iam.disableServiceAccountKeyCreation` |
