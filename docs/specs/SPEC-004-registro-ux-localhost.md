# SPEC-004: Mejoras UX del formulario de registro (Instagram link, teléfono +57, dropdown ciudades) y soporte en localhost

| Campo | Valor |
|-------|-------|
| **ID** | SPEC-004 |
| **Rama** | `feature/SPEC-004-registro-ux-localhost` (desde `develop`) |
| **Versión** | 1.0 |
| **Fecha** | 17/12/2026 |
| **Autor** | Antigravity (agente frontend) |
| **Estado** | Implementada |
| **Aprobado por** | Manuel Mesa Velásquez — 17/12/2026 |
| **Nivel de autonomía** | A1 (push/merge requieren OK) |
| **Epic / HU relacionadas** | Complementa SPEC-001 y SPEC-003 |
| **ADR relacionados** | N/A |
| **PR** | [PENDIENTE: link al PR] |

---

## 1. Contexto y problema

- **Usuario objetivo:** Visitantes que se registran en `/registro.html` y desarrolladores probando el formulario en `localhost`.
- **Problema actual:**
  1. En el campo Instagram el usuario escribe su handle (ej. `manuelmesav`), pero no se genera ni valida el enlace `https://instagram.com/manuelmesav` para curaduría en 1 clic.
  2. El campo Teléfono no trae el indicativo `+57` preestablecido.
  3. El campo Ciudad es texto libre (genera inconsistencias como "Medellin", "medellín", "Med").
  4. Al correr `npm run dev` en `localhost`, `POST /api/registro` devuelve 404 porque Vite no ejecuta Serverless Functions de Vercel por defecto.
- **Outcome esperado:** Formulario más rápido y consistente (dropdown de ciudades de Colombia, prefijo `+57` automático, enlace directo a Instagram validado y visible en vivo) y envío funcional tanto en producción como en `localhost`.

## 2. Alcance

**Incluido:**
- **Instagram (`registro.html`, `registro.js`, `server/registro/domain/registro.mjs`):**
  - Normalizar `@usuario`, `usuario` o URL pegada (`https://instagram.com/usuario?...`) a handle válido (`1–30` caracteres `[a-zA-Z0-9._]`, sin `..`, sin punto inicial/final).
  - Mostrar vista previa en vivo debajo del campo con el enlace clickeable `https://instagram.com/<usuario>` (abre en pestaña nueva con `rel="noopener noreferrer"`).
  - Guardar directamente `https://instagram.com/<usuario>` en el Google Sheet (en vez de solo texto).
- **Teléfono (`registro.html`, `registro.css`, `registro.js`):**
  - Mostrar grupo visual con prefijo `+57` por defecto junto al input del número (`placeholder="300 123 4567"`).
  - Si el usuario pega un número que ya incluye `+57`, limpiar el duplicado automáticamente y enviar `+57 <numero>`.
- **Ciudad (`registro.html`, `registro.css`, `registro.js`):**
  - Convertir Ciudad de residencia en `<select>` con las principales ciudades de Colombia (Medellín primero, Área Metropolitana y principales capitales) + opción **"Otra ciudad"** que revela un campo de texto opcional si se elige.
- **Soporte en `localhost` (`vite.config.js`):**
  - Configurar proxy en Vite dev/preview para `/api` → `https://www.universosinfiltro.com` (o ejecución local del handler `api/registro.js` si existe `.env.local` con `GOOGLE_APPS_SCRIPT_URL`), de modo que `npm run dev` y `npm run preview` envíen registros sin 404 y sin duplicar secretos en local.
- **Pruebas unitarias (`tests/registro.test.mjs`):**
  - Cubrir normalización y validación de Instagram (handle, `@handle`, URL completa, handle inválido).

**No incluido (fuera de alcance):**
- Scraping o API de terceros para contar seguidores de Instagram.
- Cambiar la obligatoriedad actual de los campos (Ciudad e Instagram siguen siendo opcionales).

## 3. Historias de usuario

| ID | Como... | Quiero... | Para... | Prioridad |
|----|---------|-----------|---------|-----------|
| HU-01 | Visitante | Escribir mi usuario de Instagram y ver generado el enlace a mi perfil | Confirmar que quedó bien escrito y que el equipo pueda abrirlo en 1 clic | Alta |
| HU-02 | Visitante | Que el teléfono ya incluya `+57` y elegir mi ciudad de un desplegable | Completar el formulario más rápido y sin errores | Alta |
| HU-03 | Desarrollador | Probar el envío del formulario desde `localhost` (`npm run dev`) | Validar cambios localmente sin tener que desplegar primero | Alta |

## 4. Criterios de aceptación

**HU-01**
- **Dado** que el usuario escribe `manuelmesav`, `@manuelmesav` o `https://www.instagram.com/manuelmesav/?hl=es`
- **Cuando** escribe o envía el formulario
- **Entonces** ve el enlace `https://instagram.com/manuelmesav` debajo del input y en el Google Sheet se guarda `https://instagram.com/manuelmesav`.
- **Cuando** escribe un usuario inválido (ej. con espacios o `..`)
- **Entonces** ve un mensaje de error claro y no se envía hasta corregirlo.

**HU-02**
- **Dado** que el usuario llega al Paso 2
- **Cuando** mira Ciudad y Teléfono
- **Entonces** ve un `<select>` estilizado con las principales ciudades de Colombia (más "Otra ciudad") y el campo Teléfono con prefijo `+57` visible.
- **Cuando** ingresa `3175212009`
- **Entonces** se envía `+57 3175212009` al endpoint y se guarda limpio en el Sheet.

**HU-03**
- **Dado** que se corre `npm run dev` en `localhost:5173`
- **Cuando** se envía un registro desde `http://localhost:5173/registro.html`
- **Entonces** `POST /api/registro` responde `201` (o `400` si inválido) sin error 404 ni CORS.

## 5. Diseño y experiencia (Frontend)

- **Pantallas / componentes afectados:** `registro.html`, `src/styles/components/registro.css`, `src/scripts/registro.js`, `server/registro/domain/registro.mjs`, `vite.config.js`, `tests/registro.test.mjs`.
- **Accesibilidad:** `<select>` nativo accesible por teclado con flecha custom, prefijo `+57` asociado con `aria-describedby`, vista previa de Instagram en `<p class="reg-hint">` con `rel="noopener noreferrer"`.
- **Responsive:** Todos los controles mantienen `min-height: 48px` y `font-size: 16px` en móvil.

## 6–11. Backend / Seguridad / Integraciones
- Normalización y validación de Instagram replicada en servidor (`server/registro/domain/registro.mjs`) — nunca confiar solo en el cliente.
- En `vite.config.js`, el proxy aplica solo a `server` y `preview` locales; no altera el bundle de producción ni expone secretos.

## 12. Pruebas
- `npm test` (tests unitarios de dominio + nueva suite de normalización de Instagram).
- `npx vite build` limpio (exit 0).
- Prueba de `POST /api/registro` contra `vite dev` en `localhost`.

## 13. Despliegue y rollback
- Merge `--no-ff` a `develop` y `main` con OK previo (🟡). Rollback vía `git revert`.

## 14. Historial de cambios

| Versión | Fecha | Autor | Cambio |
|---------|-------|-------|--------|
| 1.0 | 17/12/2026 | Antigravity | Versión inicial en Borrador |
