# SPEC-001: Integrar página registro.html en el botón "Quiero que me inviten" de fiestas

| Campo | Valor |
|-------|-------|
| **ID** | SPEC-001 |
| **Rama** | `feature/SPEC-001-registro-fiestas` (desde `develop`) |
| **Versión** | 1.0 |
| **Fecha** | 17/12/2026 |
| **Autor** | Antigravity (agente frontend) |
| **Estado** | Implementada |
| **Aprobado por** | Manuel Mesa Velásquez — 17/12/2026 |
| **Nivel de autonomía** | A1 (por defecto; push/merge requieren OK) |
| **Epic / HU relacionadas** | N/A — solicitud directa en chat |
| **ADR relacionados** | N/A — usa stack existente (Vite 8 multipágina HTML/CSS/JS) |
| **PR** | [PENDIENTE: link al PR] |

---

## 1. Contexto y problema

- **Usuario objetivo:** Personas interesadas en asistir a la "Segunda fiesta Sin Filtro" que hacen clic en **"Quiero que me inviten ✦"** desde la sección de Encuentros.
- **Problema actual:** El botón **"Quiero que me inviten ✦"** en `index.html:421-424` y `home.html:421-424` (y en el modal `modalFiesta`, líneas `1229-1232`) envía a los usuarios a un enlace externo de Google Forms en una pestaña nueva, rompiendo la continuidad visual y de marca.
- **Outcome esperado:** Al hacer clic en **"Quiero que me inviten ✦"**, el usuario navega directamente a `/registro.html` dentro del mismo sitio de Sin Filtro y completa el registro de 2 pasos (autorización de datos + formulario) manteniendo el envío al Google Form original.

## 2. Alcance

**Incluido:**
- Integrar la página `registro.html` en el proyecto Vite multipágina (`vite.config.js`, `src/styles/styles.css`, `src/styles/components/registro.css`, `src/scripts/registro.js`), manteniendo la arquitectura modular del repo en lugar de CSS/SVG inline duplicado.
- Actualizar el botón **"Quiero que me inviten ✦"** de la tarjeta "Segunda fiesta Sin Filtro" y del modal `modalFiesta` en `index.html` y `home.html` para que apunten a `/registro.html` en la misma pestaña (sin `target="_blank"` ni texto `sr-only` de pestaña nueva).
- Mejorar robustez y accesibilidad de `registro.html` / `registro.css` / `registro.js`:
  - Quitar `!important` innecesario en `src/styles/components/registro.css:30` usando especificidad limpia.
  - Añadir manejo de timeout/error en `src/scripts/registro.js` por si el envío al iframe oculto no completa (evitar botón bloqueado indefinidamente en "Enviando…").
  - Verificar coherencia de enlaces de navegación y accesibilidad por teclado (foco visible, `aria-invalid`, `aria-live`, navegación móvil).

**No incluido (fuera de alcance):**
- Modificar el modal `modalInvitacion` (usado para otros encuentros como talleres/conversatorios/fiestas curadas) ni los formularios de otros eventos.
- Crear backend propio o cambiar el destino de almacenamiento (sigue enviando al Google Form configurado).
- Corregir los commits automáticos de YouTube en `origin/main` (queda como tarea separada si se requiere).
- Incluir la carpeta `Claude outputs/` en commits.

## 3. Historias de usuario

| ID | Como... | Quiero... | Para... | Prioridad |
|----|---------|-----------|---------|-----------|
| HU-01 | Visitante interesado en la fiesta | Hacer clic en "Quiero que me inviten ✦" y abrir `/registro.html` | Registrarme sin salir del sitio ni perder el contexto de Sin Filtro | Alta |
| HU-02 | Visitante en `/registro.html` | Completar los 2 pasos del registro (autorización Ley 1581 + datos) con validación clara y confirmación | Solicitar mi cupo de forma accesible desde móvil o escritorio | Alta |

## 4. Criterios de aceptación

**HU-01**
- **Dado** que el usuario está en la sección Encuentros (`index.html` o `home.html`) en la pestaña "Segunda fiesta Sin Filtro"
- **Cuando** hace clic en **"Quiero que me inviten ✦"**
- **Entonces** navega a `/registro.html`
- **Y** el botón no tiene texto oculto contradictorio (si abre en misma pestaña, no anuncia "pestaña nueva").

**HU-02**
- **Dado** que el usuario abre `/registro.html`
- **Cuando** avanza en el paso 1 sin elegir opción
- **Entonces** ve el error "Elige una opción para continuar." anunciado con `aria-live="polite"`.
- **Cuando** elige "No autorizo" y pulsa "Siguiente"
- **Entonces** ve el panel "No enviamos tus datos" con botón para reiniciar el formulario.
- **Cuando** elige "Sí, autorizo", completa los campos obligatorios válidos (edad ≥ 18, correo válido, nombre y teléfono) y pulsa "Enviar registro"
- **Entonces** el botón muestra estado "Enviando…" deshabilitado, envía al Google Form vía iframe oculto y, al completar, muestra el panel de confirmación con enlace de regreso al inicio.
- **Y** si el usuario está offline o el envío excede el timeout de seguridad, se muestra un mensaje de error claro y se rehabilita el botón para reintentar.

## 5. Diseño y experiencia (Frontend)

- **Link a Figma:** N/A — referencia visual provista por pantallazo y HTML `registro.html` del usuario.
- **Pantallas / componentes afectados:**
  - `index.html` y `home.html` (botón CTA en `#panel-fiesta` y opcionalmente `#modalFiesta`).
  - `registro.html` (página de registro de 2 pasos).
  - `src/styles/components/registro.css` y `src/styles/styles.css`.
  - `src/scripts/registro.js`.
  - `vite.config.js` (entrada `registro` en `rollupOptions.input`).
- **Componentes del design system usados:** Header píldora (`.header.scrolled`), botones `.btn`, `.btn-primary`, `.btn-outline`, tokens CSS (`--bg-dark-*`, `--gradient-card`, `--color-red-glow`, `--color-purple-glow`, `--radius-*`, `--space-*`).
- **Estados de la interfaz:**
  - Carga / envío: botón `#regSubmit` deshabilitado con texto "Enviando…".
  - Vacío / inicial: Paso 1 visible (`Autorización de datos`), Paso 2 y paneles de resultado ocultos (`hidden`).
  - Error: mensajes inline por campo (`aria-invalid="true"`, `aria-describedby`, `aria-live="polite"`), estado offline y timeout de envío.
  - Éxito: panel `#regDone` con foco movido al `<h2>` y CTA para volver al inicio; panel `#regDeclined` si rechaza autorización.
- **Responsive:** Mobile-first; inputs mínimo 48px de alto, `font-size: 16px` en móvil (evita zoom en iOS), botones al 100% de ancho en `<= 479px`, menú móvil accesible en `<= 899px`.
- **Accesibilidad:** `skip-link`, `fieldset`/`legend` con manejo de foco al cambiar de paso, `role="radiogroup"`, `aria-invalid`, `aria-describedby`, `aria-live="polite"`, navegación completa por teclado.
- **Navegadores soportados:** Chrome, Edge, Firefox, Safari (desktop e iOS).

### 5.1 Arquitectura frontend
- **Framework y versión:** Vite `^8.1.3` multipágina (HTML + CSS modular + ES Modules vanilla JS), respetando el stack existente del repo.
- **Estructura:** Página `registro.html` en raíz (igual que `acuerdos.html` y `nosotros.html`), estilos en `src/styles/components/registro.css`, lógica en `src/scripts/registro.js`. (Landing/formulario sin lógica de dominio compleja; no se añade ceremonia innecesaria).
- **Gestión de estado:** Estado local encapsulado en `src/scripts/registro.js` (paso activo, bandera `sending`, timer de fallback).
- **Llamadas a API:** Envío POST nativo del `<form>` hacia el endpoint público de Google Forms (`action`) con `target="regTarget"` (iframe oculto).
- **Validación de formularios:** Constraint Validation API + validación custom por campo con `trim()` y mensajes en español.
- **Variables de entorno expuestas al cliente:** Ninguna; no hay secretos en el cliente.

### 5.2 Rendimiento y seguridad (cliente)
- **Objetivos Core Web Vitals:** LCP < 2.5 s, INP < 200 ms, CLS < 0.1.
- **Lazy loading / code splitting:** `registro.js` se carga solo en `registro.html` vía `<script type="module">`; CSS servido desde el bundle principal de Vite (sin duplicar 60 KB de CSS inline ni SVGs base64).
- **Prevención de XSS:** No se usa `innerHTML`; todos los mensajes se asignan vía `textContent`.

## 6. Contrato de API (Backend)

N/A — No hay backend propio. El formulario envía vía `POST application/x-www-form-urlencoded` al Google Form público (`1FAIpQLSf7phB9RIleqxp9R6BzjWIAmgA0GCNSUWhmcGU5J8bbCD__bA/formResponse`) usando los `entry.*` existentes en el HTML provisto.

## 7. Modelo de datos

N/A — Almacenado en Google Forms / Google Sheets externo del cliente.

## 8. Lógica de negocio y reglas

- Paso 1 obligatorio: si el usuario elige `No`, no se envía ningún dato y se muestra el panel de rechazo.
- Edad obligatoria entre 18 y 99 años.
- Campos obligatorios en Paso 2: `nombre`, `edad`, `telefono`, `correo`. Opcionales: `sexo`, `ciudad`, `instagram`.
- Enter en Paso 1 avanza al Paso 2 (no dispara submit prematuro).

## 9. Seguridad y permisos

- Página pública con `<meta name="robots" content="noindex, nofollow">`.
- Sin secretos ni credenciales en el cliente.
- Autorización explícita de tratamiento de datos personales (Ley 1581 de 2012, Colombia) antes de mostrar campos personales.

## 10. Cache e integraciones

- **Servicios externos:** Google Forms (`docs.google.com`). Al enviarse por iframe cross-origin no es posible leer el código HTTP; se usa evento `load` del iframe más un timeout de seguridad para evitar bloqueo indefinido si el navegador bloquea la carga o falla la red.
- **Cache:** Assets compilados con hash por Vite; HTML servido con `cleanUrls: true` en Vercel (`vercel.json`).

### 10.1 Componentes de IA
N/A — Esta funcionalidad no usa componentes de IA.

## 11. Observabilidad

N/A — Sitio estático sin telemetría custom en cliente.

## 12. Pruebas

| Tipo | Alcance | Herramienta | Criterio de salida |
|------|---------|-------------|--------------------|
| Build | Compilación multipágina Vite | `npm run build` | Exit code 0 y `dist/registro.html` generado |
| Verificación manual / navegador | Navegación desde `index.html` y `home.html` → `/registro.html`, paso 1 (vacío, No, Sí), paso 2 (validaciones y responsive) | `vite dev` / `vite preview` | 0 errores en consola, flujo completo funcional |
| Accesibilidad | Teclado (Tab/Enter/Escape en menú), foco entre pasos, `aria-invalid` | Inspección manual | Todos los controles alcanzables y anunciados |

**Casos borde a cubrir:** Enter en paso 1, espacios en blanco en campos obligatorios, edad < 18, correo inválido, rechazo de autorización + reinicio, estado offline (`!navigator.onLine`), timeout si el iframe no dispara `load`.

## 13. Despliegue y rollback

- **Feature flag:** N/A — despliegue directo vía rama/PR.
- **Estrategia:** Merge `--no-ff` a `develop` y luego a `main` (Vercel despliega desde `main`).
- **Plan de rollback:** `git revert` del commit de merge y restaurar el `href` de Google Forms en `index.html` y `home.html`.
- **Migraciones reversibles:** N/A.

## 14. Dependencias y riesgos

| Riesgo / Dependencia | Impacto | Probabilidad | Mitigación |
|----------------------|---------|--------------|------------|
| Google Forms cambia IDs de `entry.*` o bloquea envío por iframe | Alto | Baja | Timeout con mensaje de error y enlace alternativo / reintento |
| Diferencias entre `index.html` y `home.html` | Medio | Media | Actualizar y verificar ambos archivos en el mismo commit |

## 15. Preguntas abiertas

- [x] ¿Actualizar también el botón **"Quiero que me inviten ✦"** dentro del modal `modalFiesta` en `index.html` y `home.html`? — Sí (aprobado 17/12/2026)
- [x] ¿Abrir `/registro.html` en la misma pestaña (sin `target="_blank"`)? — Sí (aprobado 17/12/2026)
- [x] ¿Confirmas usar la versión modular del repo (`registro.html` + `registro.css` + `registro.js`) en vez del HTML autocontenido con CSS/SVG inline? — Sí (aprobado 17/12/2026)

## 16. Historial de cambios

| Versión | Fecha | Autor | Cambio |
|---------|-------|-------|--------|
| 1.0 | 17/12/2026 | Antigravity | Versión inicial en Borrador |
