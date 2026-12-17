/**
 * registro.js — Formulario de ingreso a eventos (2 pasos).
 * Las respuestas se envían al Google Form original a través de un iframe oculto.
 * Google no permite leer la respuesta: la carga del iframe se toma como envío hecho.
 */
const SUBMIT_TIMEOUT_MS = 15000;

const form = document.getElementById('regForm');
const steps = form?.querySelectorAll('.reg-step');
const progress = document.getElementById('regProgress');
const done = document.getElementById('regDone');
const declined = document.getElementById('regDeclined');
const target = document.getElementById('regTarget');
const submitBtn = document.getElementById('regSubmit');
const consentError = document.getElementById('consent-error');
const submitError = document.getElementById('submit-error');
let sending = false;
let submitTimer = null;

function resetSubmitting() {
  sending = false;
  if (submitTimer) {
    clearTimeout(submitTimer);
    submitTimer = null;
  }
  submitBtn.disabled = false;
  submitBtn.textContent = 'Enviar registro';
}

function showStep(n) {
  steps.forEach((s) => { s.hidden = s.dataset.step !== String(n); });
  progress.textContent = `Paso ${n} de 2`;
  if (submitError) submitError.textContent = '';
  form.querySelector(`[data-step="${n}"] legend`).focus();
}

function showPanel(panel) {
  form.hidden = panel !== form;
  done.hidden = panel !== done;
  declined.hidden = panel !== declined;
  panel.querySelector('h2')?.focus();
}

function message(input) {
  const v = input.validity;
  if (v.valueMissing) return 'Este campo es obligatorio.';
  if (input.id === 'edad' && !v.valid) return 'Debes ser mayor de 18 años.';
  if (v.typeMismatch) return 'Revisa el formato del correo.';
  return '';
}

function validate(input) {
  input.value = input.value.trim();
  const text = message(input);
  input.setAttribute('aria-invalid', String(Boolean(text)));
  input.setAttribute('aria-describedby', `${input.id}-error`);
  document.getElementById(`${input.id}-error`).textContent = text;
  return !text;
}

const fields = [...form.querySelectorAll('.reg-field input[id]')];
fields.forEach((input) => input.addEventListener('input', () => {
  if (input.getAttribute('aria-invalid') === 'true') validate(input);
}));

function goNext() {
  const choice = form.querySelector('[name="entry.1570476943"]:checked');
  consentError.textContent = choice ? '' : 'Elige una opción para continuar.';
  if (!choice) return;
  if (choice.value === 'No') showPanel(declined);
  else showStep(2);
}

document.getElementById('regNext').addEventListener('click', goNext);
document.getElementById('regBack').addEventListener('click', () => showStep(1));
document.getElementById('regRestart').addEventListener('click', () => {
  form.reset();
  showPanel(form);
  showStep(1);
});

form.addEventListener('submit', (e) => {
  // Enter en el paso 1 avanza en vez de enviar
  if (!steps[0].hidden) { e.preventDefault(); goNext(); return; }
  const invalid = fields.filter((input) => !validate(input));
  if (invalid.length || sending) {
    e.preventDefault();
    invalid[0]?.focus();
    return;
  }
  if (submitError) submitError.textContent = '';
  if (!navigator.onLine) {
    e.preventDefault();
    if (submitError) submitError.textContent = 'Sin conexión. Revisa tu internet e intenta de nuevo.';
    return;
  }
  sending = true;
  submitBtn.disabled = true;
  submitBtn.textContent = 'Enviando…';
  submitTimer = setTimeout(() => {
    if (!sending) return;
    resetSubmitting();
    if (submitError) {
      submitError.textContent = 'No pudimos confirmar el envío. Revisa tu conexión e intenta de nuevo.';
    }
  }, SUBMIT_TIMEOUT_MS);
});

target.addEventListener('load', () => {
  if (!sending) return;
  resetSubmitting();
  form.reset();
  showPanel(done);
});
