# SPEC-002: Alinear header de registro.html con el home y agregar botón "Volver al inicio"

| Campo | Valor |
|-------|-------|
| **ID** | SPEC-002 |
| **Rama** | `feature/SPEC-002-registro-header-volver-home` (desde `develop`) |
| **Versión** | 1.0 |
| **Fecha** | 17/12/2026 |
| **Autor** | Antigravity (agente frontend) |
| **Estado** | Implementada |
| **Aprobado por** | Manuel Mesa Velásquez — 17/12/2026 |
| **Nivel de autonomía** | A1 (por defecto; push/merge requieren OK) |
| **Epic / HU relacionadas** | N/A — solicitud directa en chat |
| **ADR relacionados** | N/A — reutiliza componentes existentes del repo |
| **PR** | [PENDIENTE: link al PR] |

---

## 1. Contexto y problema

- **Usuario objetivo:** Visitantes que llegan a `/registro.html` desde la sección de fiestas.
- **Problema actual:** El header de `registro.html` no coincide con el de `home.html`/`nosotros.html` (le falta el botón **Playlist** con su reproductor desplegable `#spotifyFloatingWidget`, la barra superior `.scroll-progress`, y el botón **Agenda tu cita →** navega a `/acuerdos.html` en vez de abrir `#modalAgenda`). Además, no hay un botón visible al inicio de la página para volver al home sin terminar el formulario.
- **Outcome esperado:** El header de `/registro.html` es idéntico en aspecto y comportamiento al del home (desktop y móvil), y la página cuenta con un botón visible y accesible **← Volver al inicio** en la parte superior del contenido.

## 2. Alcance

**Incluido:**
- Alinear el header de `registro.html` con el patrón de `home.html` y `nosotros.html`:
  - Añadir `.scroll-progress` (`#scrollProgress`).
  - Añadir el botón **Playlist** (`#spotifyFloatingBtn`) en `.header-actions` y el widget `<aside class="spotify-floating-widget" id="spotifyFloatingWidget">` para que funcione el reproductor.
  - Alinear **Agenda tu cita →** (`.nav-cta--desktop` y `.nav-cta--menu`) como `<button type="button" data-modal="modalAgenda">` e incluir `#modalAgenda` en `registro.html`.
- Agregar un botón/enlace visible **← Volver al inicio** en la parte superior de `.reg-wrap` (apuntando a `/home.html`) con estilos coherentes con los tokens del sistema de diseño en `src/styles/components/registro.css`.

**No incluido (fuera de alcance):**
- Cambios en el formulario de 2 pasos ni en el envío a Google Forms (`src/scripts/registro.js`).
- Cambios en el header de `index.html`, `home.html`, `nosotros.html` o `acuerdos.html`.
- Tocar tus ediciones locales pendientes en `src/scripts/modules/spotify-player.js`.

## 3. Historias de usuario

| ID | Como... | Quiero... | Para... | Prioridad |
|----|---------|-----------|---------|-----------|
| HU-01 | Visitante en `/registro.html` | Ver y usar el mismo header del home (Playlist + Agenda tu cita + menú móvil) | Mantener la misma experiencia y controles en todo el sitio | Alta |
| HU-02 | Visitante en `/registro.html` | Tener un botón visible para volver al home desde la parte superior | Regresar fácilmente a la página principal si aún no quiero registrarme | Alta |

## 4. Criterios de aceptación

**HU-01**
- **Dado** que el usuario abre `/registro.html` en desktop o móvil
- **Cuando** mira el header
- **Entonces** ve el logo, enlaces de navegación, botón **Playlist** (con ecualizador), botón **Agenda tu cita →** (en desktop; dentro del menú en móvil) y botón hamburguesa en móvil.
- **Cuando** hace clic en **Playlist**
- **Entonces** se despliega `#spotifyCard` con el reproductor de Spotify sin errores en consola.
- **Cuando** hace clic en **Agenda tu cita →**
- **Entonces** se abre el modal `#modalAgenda`.

**HU-02**
- **Dado** que el usuario abre `/registro.html`
- **Cuando** mira la parte superior del contenido principal (antes del título "Sin Filtro")
- **Entonces** ve un botón/enlace **← Volver al inicio** accesible por teclado (área táctil ≥ 44 px, foco visible) que navega a `/home.html`.

## 5. Diseño y experiencia (Frontend)

- **Pantallas / componentes afectados:** `registro.html`, `src/styles/components/registro.css`.
- **Componentes del design system usados:** `.header.scrolled`, `.spotify-floating-btn`, `.spotify-floating-widget`, `.nav-cta`, `.modal` (`#modalAgenda`), tokens `--bg-dark-*`, `--color-white`, `--color-gray`, `--color-red-glow`, `--border-card`, `--transition-base`.
- **Estados de la interfaz:**
  - Default / hover / focus-visible en `.reg-back-home` (transición suave de flecha y borde, respetando `prefers-reduced-motion`).
  - Estado abierto/cerrado del reproductor Spotify y del modal `#modalAgenda`.
- **Responsive:** Desktop (`>= 900px`) y móvil (`<= 899px`): botón Playlist siempre visible fuera del menú; **Agenda tu cita →** dentro del menú desplegable; botón **← Volver al inicio** alineado y tocable (mín. 44 px de alto).
- **Accesibilidad:** `type="button"` en botones de acción, `<a>` para navegación de regreso al home, `aria-expanded`/`aria-controls` en Playlist y menú móvil, `role="dialog" aria-modal="true"` en `#modalAgenda`.

### 5.1 Arquitectura frontend
- Mantiene Vite 8 multipágina (`registro.html` + `src/styles/components/registro.css`). `main.js` ya inicializa `initHeader()`, `initSpotifyPlayer()`, `initModal()` y `initUX()` automáticamente en `registro.html`.

### 5.2 Rendimiento y seguridad (cliente)
- Iframe de Spotify con `loading="lazy"`; cero dependencias nuevas; cero `innerHTML`.

## 6–11. Backend / Modelo de datos / Negocio / Seguridad / Cache / IA / Observabilidad
N/A — Cambio puramente de UI y navegación en página estática existente.

## 12. Pruebas

| Tipo | Alcance | Herramienta | Criterio de salida |
|------|---------|-------------|--------------------|
| Build | Compilación Vite multipágina | `npx vite build` | Exit 0 y `dist/registro.html` actualizado |
| Verificación estructural | IDs requeridos por `main.js` (`#spotifyFloatingBtn`, `#spotifyFloatingWidget`, `#modalAgenda`, `#scrollProgress`, `.reg-back-home`) | Revisión de `dist/registro.html` | Todos presentes y bien cerrados |

## 13. Despliegue y rollback
- Merge `--no-ff` a `develop` y opcionalmente `main` con OK previo (🟡). Rollback vía `git revert`.

## 14. Dependencias y riesgos
- Sin riesgo de ruptura: `main.js` ya está cargado en `registro.html` y soporta `#spotifyFloatingWidget`, `#modalAgenda` y `#scrollProgress`.

## 15. Preguntas abiertas
- Ninguna (el objetivo es claro: header idéntico al home + botón visible para volver al home).

## 16. Historial de cambios

| Versión | Fecha | Autor | Cambio |
|---------|-------|-------|--------|
| 1.0 | 17/12/2026 | Antigravity | Versión inicial en Borrador |
