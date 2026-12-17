/**
 * registro.js — Formulario de ingreso a eventos (2 pasos).
 * Envía los datos como JSON a POST /api/registro (Vercel Serverless → Google Sheets).
 */
const SUBMIT_TIMEOUT_MS = 15000;
const API_ENDPOINT = '/api/registro';
const PHONE_COUNTRY_CODE = '+57';
const INSTAGRAM_HANDLE_RE = /^(?!.*\.\.)(?!\.)[a-zA-Z0-9._]{1,30}(?<!\.)$/;

function normalizeInstagramUrl(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';

  let candidate = cleaned;
  const urlMatch = cleaned.match(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com|instagr\.am)\/([^/?#]+)/i);
  if (urlMatch) {
    candidate = urlMatch[1];
  } else {
    candidate = candidate.replace(/^@+/, '');
  }

  candidate = candidate.trim();
  if (!INSTAGRAM_HANDLE_RE.test(candidate)) return null;
  return `https://instagram.com/${candidate}`;
}

function formatColombiaPhone(raw) {
  let local = String(raw || '').trim();
  local = local.replace(/^\+?57[\s-]*/, '').trim();
  if (!local) return '';
  return `${PHONE_COUNTRY_CODE} ${local}`;
}

const form = document.getElementById('regForm');

if (form) {
  const steps = form.querySelectorAll('.reg-step');
  const progress = document.getElementById('regProgress');
  const done = document.getElementById('regDone');
  const declined = document.getElementById('regDeclined');
  const confirmCode = document.getElementById('regConfirmCode');
  const submitBtn = document.getElementById('regSubmit');
  const consentError = document.getElementById('consent-error');
  const submitError = document.getElementById('submit-error');
  const ciudadInput = document.getElementById('ciudad');
  const ciudadSelectWrap = document.getElementById('ciudadSelect');
  const ciudadTrigger = document.getElementById('ciudadTrigger');
  const ciudadValueEl = document.getElementById('ciudadValue');
  const ciudadPanel = document.getElementById('ciudadPanel');
  const ciudadSearch = document.getElementById('ciudadSearch');
  const ciudadListbox = document.getElementById('ciudadListbox');
  const ciudadEmpty = document.getElementById('ciudadEmpty');
  const ciudadOptions = ciudadListbox ? [...ciudadListbox.querySelectorAll('.reg-select__option')] : [];
  const ciudadOtra = document.getElementById('ciudadOtra');
  const instagramInput = document.getElementById('instagram');
  const instagramPreview = document.getElementById('instagram-preview');
  const instagramPreviewLink = document.getElementById('instagram-preview-link');
  const fields = [...form.querySelectorAll('.reg-field input[id]:not(#ciudad):not(#ciudadOtra):not(#ciudadSearch)')];
  let sending = false;
  let activeOptionIndex = -1;

  function setSubmitting(active) {
    sending = active;
    submitBtn.disabled = active;
    submitBtn.textContent = active ? 'Enviando…' : 'Enviar registro';
  }

  function updateInstagramPreview() {
    if (!instagramInput || !instagramPreview || !instagramPreviewLink) return;
    const url = normalizeInstagramUrl(instagramInput.value);
    if (url) {
      instagramPreviewLink.href = url;
      instagramPreviewLink.textContent = url;
      instagramPreview.hidden = false;
    } else {
      instagramPreview.hidden = true;
      instagramPreviewLink.textContent = '';
    }
  }

  function normalizeText(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function getVisibleOptions() {
    return ciudadOptions.filter((opt) => !opt.hidden);
  }

  function setActiveOption(idx) {
    const visible = getVisibleOptions();
    ciudadOptions.forEach((opt) => opt.classList.remove('is-active'));
    if (!visible.length) {
      activeOptionIndex = -1;
      return;
    }
    activeOptionIndex = Math.max(0, Math.min(idx, visible.length - 1));
    const current = visible[activeOptionIndex];
    current.classList.add('is-active');
    current.scrollIntoView({ block: 'nearest' });
  }

  function closeCiudadMenu({ returnFocus = false } = {}) {
    if (!ciudadSelectWrap || !ciudadPanel || !ciudadTrigger) return;
    ciudadSelectWrap.classList.remove('is-open');
    ciudadPanel.hidden = true;
    ciudadTrigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) ciudadTrigger.focus();
  }

  function openCiudadMenu() {
    if (!ciudadSelectWrap || !ciudadPanel || !ciudadTrigger) return;
    ciudadSelectWrap.classList.add('is-open');
    ciudadPanel.hidden = false;
    ciudadTrigger.setAttribute('aria-expanded', 'true');
    if (ciudadSearch) {
      ciudadSearch.value = '';
      filterCiudadOptions('');
      ciudadSearch.focus();
    }
    const selectedIdx = getVisibleOptions().findIndex((opt) => opt.getAttribute('aria-selected') === 'true');
    setActiveOption(selectedIdx >= 0 ? selectedIdx : 0);
  }

  function selectCiudad(value, label) {
    if (!ciudadInput || !ciudadValueEl) return;
    ciudadInput.value = value;
    ciudadValueEl.textContent = label || 'Selecciona tu ciudad';
    ciudadValueEl.classList.toggle('is-placeholder', !value);
    ciudadOptions.forEach((opt) => {
      opt.setAttribute('aria-selected', String(opt.dataset.value === value));
    });
    updateCiudadOtra();
    closeCiudadMenu({ returnFocus: true });
    if (value === '__otra__') ciudadOtra?.focus();
  }

  function resetCiudad() {
    if (!ciudadInput || !ciudadValueEl) return;
    ciudadInput.value = '';
    ciudadValueEl.textContent = 'Selecciona tu ciudad';
    ciudadValueEl.classList.add('is-placeholder');
    ciudadOptions.forEach((opt) => opt.setAttribute('aria-selected', 'false'));
    closeCiudadMenu();
    updateCiudadOtra();
  }

  function filterCiudadOptions(query) {
    const q = normalizeText(query.trim());
    let matches = 0;
    ciudadOptions.forEach((opt) => {
      const isOther = opt.dataset.value === '__otra__';
      const label = normalizeText(opt.textContent);
      const visible = !q || isOther || label.includes(q);
      opt.hidden = !visible;
      if (visible && !isOther) matches += 1;
    });
    if (ciudadEmpty) ciudadEmpty.hidden = matches > 0 || !q;
    setActiveOption(0);
  }

  function updateCiudadOtra() {
    if (!ciudadInput || !ciudadOtra) return;
    const isOther = ciudadInput.value === '__otra__';
    ciudadOtra.hidden = !isOther;
    if (!isOther) ciudadOtra.value = '';
  }

  ciudadTrigger?.addEventListener('click', () => {
    if (ciudadPanel?.hidden) openCiudadMenu();
    else closeCiudadMenu();
  });

  ciudadTrigger?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openCiudadMenu();
    }
  });

  ciudadSearch?.addEventListener('input', (e) => filterCiudadOptions(e.target.value));

  ciudadSearch?.addEventListener('keydown', (e) => {
    const visible = getVisibleOptions();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveOption(activeOptionIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveOption(activeOptionIndex - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveOption(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveOption(visible.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = visible[activeOptionIndex];
      if (target) selectCiudad(target.dataset.value, target.firstElementChild?.textContent || target.textContent);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeCiudadMenu({ returnFocus: true });
    }
  });

  ciudadOptions.forEach((opt) => {
    opt.addEventListener('click', () => {
      selectCiudad(opt.dataset.value, opt.firstElementChild?.textContent || opt.textContent);
    });
  });

  document.addEventListener('click', (e) => {
    if (ciudadPanel && !ciudadPanel.hidden && ciudadSelectWrap && !ciudadSelectWrap.contains(e.target)) {
      closeCiudadMenu();
    }
  });

  instagramInput?.addEventListener('input', updateInstagramPreview);

  function showStep(n) {
    steps.forEach((s) => { s.hidden = s.dataset.step !== String(n); });
    progress.textContent = `Paso ${n} de 2`;
    if (submitError) submitError.textContent = '';
    form.querySelector(`[data-step="${n}"] legend`)?.focus();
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
    if (input.id === 'instagram' && input.value.trim() && normalizeInstagramUrl(input.value) === null) {
      return 'Ingresa un usuario de Instagram válido (ej. @tuusuario).';
    }
    return '';
  }

  function setFieldError(input, text) {
    input.setAttribute('aria-invalid', String(Boolean(text)));
    const describedBy = input.id === 'telefono' ? 'telefono-prefix telefono-error' : `${input.id}-error`;
    input.setAttribute('aria-describedby', describedBy);
    const errEl = document.getElementById(`${input.id}-error`);
    if (errEl) errEl.textContent = text;
  }

  function validate(input) {
    input.value = input.value.trim();
    const text = message(input);
    setFieldError(input, text);
    return !text;
  }

  fields.forEach((input) => input.addEventListener('input', () => {
    if (input.getAttribute('aria-invalid') === 'true') validate(input);
  }));

  function goNext() {
    const choice = form.querySelector('[name="autorizacion"]:checked');
    consentError.textContent = choice ? '' : 'Elige una opción para continuar.';
    if (!choice) return;
    if (choice.value === 'No') showPanel(declined);
    else showStep(2);
  }

  document.getElementById('regNext')?.addEventListener('click', goNext);
  document.getElementById('regBack')?.addEventListener('click', () => showStep(1));
  document.getElementById('regRestart')?.addEventListener('click', () => {
    form.reset();
    fields.forEach((input) => setFieldError(input, ''));
    resetCiudad();
    updateInstagramPreview();
    if (confirmCode) {
      confirmCode.textContent = '';
      confirmCode.hidden = true;
    }
    showPanel(form);
    showStep(1);
  });

  function collectPayload() {
    const formData = new FormData(form);
    const selectedCity = String(formData.get('ciudad') || '').trim();
    const ciudad = selectedCity === '__otra__'
      ? String(formData.get('ciudadOtra') || '').trim()
      : selectedCity;
    const rawInstagram = String(formData.get('instagram') || '').trim();
    const instagram = normalizeInstagramUrl(rawInstagram) || rawInstagram;

    return {
      autorizacion: String(formData.get('autorizacion') || '').trim(),
      nombre: String(formData.get('nombre') || '').trim(),
      sexo: String(formData.get('sexo') || '').trim(),
      edad: Number(formData.get('edad')),
      ciudad,
      telefono: formatColombiaPhone(formData.get('telefono')),
      correo: String(formData.get('correo') || '').trim(),
      instagram,
      evento: String(formData.get('evento') || '').trim(),
      website: String(formData.get('website') || '').trim(),
    };
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Enter en el paso 1 avanza en vez de enviar
    if (!steps[0].hidden) {
      goNext();
      return;
    }

    const invalid = fields.filter((input) => !validate(input));
    if (invalid.length || sending) {
      invalid[0]?.focus();
      return;
    }

    if (submitError) submitError.textContent = '';
    if (!navigator.onLine) {
      if (submitError) submitError.textContent = 'Sin conexión. Revisa tu internet e intenta de nuevo.';
      return;
    }

    setSubmitting(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS);

    try {
      const response = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(collectPayload()),
        signal: controller.signal,
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok && data.ok) {
        form.reset();
        fields.forEach((input) => setFieldError(input, ''));
        updateCiudadOtra();
        updateInstagramPreview();
        if (confirmCode && data.id) {
          confirmCode.textContent = `Código de solicitud: ${data.id}`;
          confirmCode.hidden = false;
        }
        showPanel(done);
        return;
      }

      if (response.status === 400 && data.fields && typeof data.fields === 'object') {
        let firstInvalid = null;
        for (const [key, errMsg] of Object.entries(data.fields)) {
          const input = document.getElementById(key);
          if (input) {
            setFieldError(input, String(errMsg));
            if (!firstInvalid) firstInvalid = input;
          } else if (submitError) {
            submitError.textContent = String(errMsg);
          }
        }
        firstInvalid?.focus();
        return;
      }

      if (submitError) {
        submitError.textContent = data.message || 'No pudimos guardar tu registro. Intenta de nuevo en unos segundos.';
      }
    } catch (err) {
      if (submitError) {
        submitError.textContent = err?.name === 'AbortError'
          ? 'La solicitud tardó demasiado. Revisa tu conexión e intenta de nuevo.'
          : 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.';
      }
    } finally {
      clearTimeout(timer);
      setSubmitting(false);
    }
  });
}
