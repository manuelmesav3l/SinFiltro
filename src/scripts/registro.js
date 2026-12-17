/**
 * registro.js — Formulario de ingreso a eventos (2 pasos).
 * Envía los datos como JSON a POST /api/registro (Vercel Serverless → Google Sheets).
 */
const SUBMIT_TIMEOUT_MS = 15000;
const API_ENDPOINT = '/api/registro';
const DEFAULT_COUNTRY = { code: '+57', flag: '🇨🇴', name: 'Colombia' };
const INSTAGRAM_HANDLE_RE = /^(?!.*\.\.)(?!\.)[a-zA-Z0-9._]{1,30}(?<!\.)$/;

// Principales países en el selector rápido
const FEATURED_COUNTRIES = [
  { code: '+57', flag: '🇨🇴', name: 'Colombia' },
  { code: '+52', flag: '🇲🇽', name: 'México' },
  { code: '+1', flag: '🇺🇸', name: 'Estados Unidos / Canadá' },
  { code: '+34', flag: '🇪🇸', name: 'España' },
  { code: '+54', flag: '🇦🇷', name: 'Argentina' },
  { code: '+56', flag: '🇨🇱', name: 'Chile' },
  { code: '+51', flag: '🇵🇪', name: 'Perú' },
  { code: '+593', flag: '🇪🇨', name: 'Ecuador' },
  { code: '+507', flag: '🇵🇦', name: 'Panamá' },
  { code: '+58', flag: '🇻🇪', name: 'Venezuela' },
  { code: '+506', flag: '🇨🇷', name: 'Costa Rica' },
  { code: '+55', flag: '🇧🇷', name: 'Brasil' },
  { code: '+598', flag: '🇺🇾', name: 'Uruguay' },
  { code: '+44', flag: '🇬🇧', name: 'Reino Unido' },
  { code: '+33', flag: '🇫🇷', name: 'Francia' },
  { code: '+49', flag: '🇩🇪', name: 'Alemania' },
  { code: '+39', flag: '🇮🇹', name: 'Italia' },
  { code: '+351', flag: '🇵🇹', name: 'Portugal' },
];

// Catálogo extendido ITU-T E.164 para detección automática cuando se elige "Otro país" o se pega un +código
const DIAL_CODE_DIRECTORY = [
  ...FEATURED_COUNTRIES,
  { code: '+591', flag: '🇧🇴', name: 'Bolivia' },
  { code: '+595', flag: '🇵🇾', name: 'Paraguay' },
  { code: '+502', flag: '🇬🇹', name: 'Guatemala' },
  { code: '+503', flag: '🇸🇻', name: 'El Salvador' },
  { code: '+504', flag: '🇭🇳', name: 'Honduras' },
  { code: '+505', flag: '🇳🇮', name: 'Nicaragua' },
  { code: '+53', flag: '🇨🇺', name: 'Cuba' },
  { code: '+1809', flag: '🇩🇴', name: 'República Dominicana' },
  { code: '+1829', flag: '🇩🇴', name: 'República Dominicana' },
  { code: '+1849', flag: '🇩🇴', name: 'República Dominicana' },
  { code: '+1787', flag: '🇵🇷', name: 'Puerto Rico' },
  { code: '+41', flag: '🇨🇭', name: 'Suiza' },
  { code: '+31', flag: '🇳🇱', name: 'Países Bajos' },
  { code: '+32', flag: '🇧🇪', name: 'Bélgica' },
  { code: '+43', flag: '🇦🇹', name: 'Austria' },
  { code: '+353', flag: '🇮🇪', name: 'Irlanda' },
  { code: '+46', flag: '🇸🇪', name: 'Suecia' },
  { code: '+47', flag: '🇳🇴', name: 'Noruega' },
  { code: '+45', flag: '🇩🇰', name: 'Dinamarca' },
  { code: '+358', flag: '🇫🇮', name: 'Finlandia' },
  { code: '+48', flag: '🇵🇱', name: 'Polonia' },
  { code: '+420', flag: '🇨🇿', name: 'República Checa' },
  { code: '+30', flag: '🇬🇷', name: 'Grecia' },
  { code: '+90', flag: '🇹🇷', name: 'Turquía' },
  { code: '+61', flag: '🇦🇺', name: 'Australia' },
  { code: '+64', flag: '🇳🇿', name: 'Nueva Zelanda' },
  { code: '+81', flag: '🇯🇵', name: 'Japón' },
  { code: '+82', flag: '🇰🇷', name: 'Corea del Sur' },
  { code: '+86', flag: '🇨🇳', name: 'China' },
  { code: '+91', flag: '🇮🇳', name: 'India' },
  { code: '+971', flag: '🇦🇪', name: 'Emiratos Árabes Unidos' },
  { code: '+972', flag: '🇮🇱', name: 'Israel' },
  { code: '+27', flag: '🇿🇦', name: 'Sudáfrica' },
  { code: '+65', flag: '🇸🇬', name: 'Singapur' },
  { code: '+66', flag: '🇹🇭', name: 'Tailandia' },
].sort((a, b) => b.code.length - a.code.length);

function normalizeText(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function detectCountryByCode(rawCode) {
  const digits = String(rawCode || '').replace(/[^\d]/g, '');
  if (!digits) return null;
  const prefixed = `+${digits}`;
  return DIAL_CODE_DIRECTORY.find((c) => prefixed.startsWith(c.code)) || null;
}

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

function formatPhoneWithCode(code, rawLocal) {
  const cleanCode = String(code || DEFAULT_COUNTRY.code).trim();
  let local = String(rawLocal || '').trim();
  const codeDigits = cleanCode.replace(/[^\d]/g, '');
  if (codeDigits) {
    const dupRe = new RegExp(`^\\+?${codeDigits}[\\s-]*`);
    local = local.replace(dupRe, '').trim();
  }
  if (!local) return '';
  return `${cleanCode.startsWith('+') ? cleanCode : `+${cleanCode}`} ${local}`;
}

const form = document.getElementById('regForm');

if (form) {
  const steps = form.querySelectorAll('.reg-step');
  const progress = document.getElementById('regProgress');
  const done = document.getElementById('regDone');
  const declined = document.getElementById('regDeclined');
  const codeBox = document.getElementById('regCodeBox');
  const confirmCode = document.getElementById('regConfirmCode');
  const copyCodeBtn = document.getElementById('regCopyCode');
  const submitBtn = document.getElementById('regSubmit');
  const consentError = document.getElementById('consent-error');
  const submitError = document.getElementById('submit-error');

  // Ciudad dropdown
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

  // Country code dropdown
  const countryInput = document.getElementById('telefonoCodigo');
  const countrySelectWrap = document.getElementById('countrySelect');
  const countryTrigger = document.getElementById('countryTrigger');
  const countryValueEl = document.getElementById('countryValue');
  const countryPanel = document.getElementById('countryPanel');
  const countrySearch = document.getElementById('countrySearch');
  const countryListbox = document.getElementById('countryListbox');
  const countryEmpty = document.getElementById('countryEmpty');
  const countryOtherWrap = document.getElementById('countryOtherWrap');
  const countryOtherCode = document.getElementById('countryOtherCode');
  const countryDetected = document.getElementById('countryDetected');
  const phoneInput = document.getElementById('telefono');

  // Instagram preview
  const instagramInput = document.getElementById('instagram');
  const instagramPreview = document.getElementById('instagram-preview');
  const instagramPreviewLink = document.getElementById('instagram-preview-link');

  const fields = [
    document.getElementById('nombre'),
    document.getElementById('edad'),
    phoneInput,
    document.getElementById('correo'),
    instagramInput,
  ].filter(Boolean);

  let sending = false;
  let activeCityIdx = -1;
  let activeCountryIdx = -1;
  let countryOptions = [];

  // Poblar opciones del selector de país
  if (countryListbox) {
    FEATURED_COUNTRIES.forEach((c) => {
      const li = document.createElement('li');
      li.className = 'reg-select__option';
      li.setAttribute('role', 'option');
      li.dataset.value = c.code;
      li.dataset.flag = c.flag;
      li.dataset.name = c.name;
      li.setAttribute('aria-selected', String(c.code === DEFAULT_COUNTRY.code));

      const nameSpan = document.createElement('span');
      nameSpan.textContent = `${c.flag} ${c.name}`;
      const codeSpan = document.createElement('span');
      codeSpan.className = 'reg-select__option-meta';
      codeSpan.textContent = c.code;
      const checkSpan = document.createElement('span');
      checkSpan.className = 'reg-select__check';
      checkSpan.setAttribute('aria-hidden', 'true');
      checkSpan.textContent = '✓';

      li.append(nameSpan, codeSpan, checkSpan);
      countryListbox.appendChild(li);
    });

    const otherLi = document.createElement('li');
    otherLi.className = 'reg-select__option reg-select__option--other';
    otherLi.setAttribute('role', 'option');
    otherLi.dataset.value = '__otro__';
    otherLi.dataset.flag = '🌐';
    otherLi.dataset.name = 'Otro país';
    otherLi.setAttribute('aria-selected', 'false');

    const otherLabel = document.createElement('span');
    otherLabel.textContent = '🌐 Otro país (ingresar código)';
    const otherCheck = document.createElement('span');
    otherCheck.className = 'reg-select__check';
    otherCheck.setAttribute('aria-hidden', 'true');
    otherCheck.textContent = '✓';

    otherLi.append(otherLabel, otherCheck);
    countryListbox.appendChild(otherLi);

    countryOptions = [...countryListbox.querySelectorAll('.reg-select__option')];
  }

  function setSubmitting(active) {
    sending = active;
    submitBtn.disabled = active;
    submitBtn.textContent = active ? 'Enviando…' : 'Enviar registro';
  }

  // ── Selector de Ciudad ──
  function getVisibleCityOptions() {
    return ciudadOptions.filter((opt) => !opt.hidden);
  }

  function setActiveCity(idx) {
    const visible = getVisibleCityOptions();
    ciudadOptions.forEach((opt) => opt.classList.remove('is-active'));
    if (!visible.length) {
      activeCityIdx = -1;
      return;
    }
    activeCityIdx = Math.max(0, Math.min(idx, visible.length - 1));
    const current = visible[activeCityIdx];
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
    closeCountryMenu();
    if (!ciudadSelectWrap || !ciudadPanel || !ciudadTrigger) return;
    ciudadSelectWrap.classList.add('is-open');
    ciudadPanel.hidden = false;
    ciudadTrigger.setAttribute('aria-expanded', 'true');
    if (ciudadSearch) {
      ciudadSearch.value = '';
      filterCiudadOptions('');
      ciudadSearch.focus();
    }
    const selectedIdx = getVisibleCityOptions().findIndex((opt) => opt.getAttribute('aria-selected') === 'true');
    setActiveCity(selectedIdx >= 0 ? selectedIdx : 0);
  }

  function updateCiudadOtra() {
    if (!ciudadInput || !ciudadOtra) return;
    const isOther = ciudadInput.value === '__otra__';
    ciudadOtra.hidden = !isOther;
    if (!isOther) ciudadOtra.value = '';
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
      const visible = !q || isOther || normalizeText(opt.textContent).includes(q);
      opt.hidden = !visible;
      if (visible && !isOther) matches += 1;
    });
    if (ciudadEmpty) ciudadEmpty.hidden = matches > 0 || !q;
    setActiveCity(0);
  }

  // ── Selector de Código de País ──
  function getVisibleCountryOptions() {
    return countryOptions.filter((opt) => !opt.hidden);
  }

  function setActiveCountry(idx) {
    const visible = getVisibleCountryOptions();
    countryOptions.forEach((opt) => opt.classList.remove('is-active'));
    if (!visible.length) {
      activeCountryIdx = -1;
      return;
    }
    activeCountryIdx = Math.max(0, Math.min(idx, visible.length - 1));
    const current = visible[activeCountryIdx];
    current.classList.add('is-active');
    current.scrollIntoView({ block: 'nearest' });
  }

  function closeCountryMenu({ returnFocus = false } = {}) {
    if (!countrySelectWrap || !countryPanel || !countryTrigger) return;
    countrySelectWrap.classList.remove('is-open');
    countryPanel.hidden = true;
    countryTrigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) countryTrigger.focus();
  }

  function openCountryMenu() {
    closeCiudadMenu();
    if (!countrySelectWrap || !countryPanel || !countryTrigger) return;
    countrySelectWrap.classList.add('is-open');
    countryPanel.hidden = false;
    countryTrigger.setAttribute('aria-expanded', 'true');
    if (countrySearch) {
      countrySearch.value = '';
      filterCountryOptions('');
      countrySearch.focus();
    }
    const selectedIdx = getVisibleCountryOptions().findIndex((opt) => opt.getAttribute('aria-selected') === 'true');
    setActiveCountry(selectedIdx >= 0 ? selectedIdx : 0);
  }

  function filterCountryOptions(query) {
    const q = normalizeText(query.trim());
    let matches = 0;
    countryOptions.forEach((opt) => {
      const isOther = opt.dataset.value === '__otro__';
      const searchable = normalizeText(`${opt.dataset.name || ''} ${opt.dataset.value || ''}`);
      const visible = !q || isOther || searchable.includes(q);
      opt.hidden = !visible;
      if (visible && !isOther) matches += 1;
    });
    if (countryEmpty) countryEmpty.hidden = matches > 0 || !q;
    setActiveCountry(0);
  }

  function updateCountryDisplay(flag, code, name) {
    if (countryValueEl) countryValueEl.textContent = `${flag} ${code}`;
    if (countryTrigger) countryTrigger.setAttribute('aria-label', `Código de país: ${name} ${code}`);
    if (countryInput) countryInput.value = code;
  }

  function selectCountryOption(opt) {
    const val = opt.dataset.value;
    countryOptions.forEach((o) => o.setAttribute('aria-selected', String(o.dataset.value === val)));

    if (val === '__otro__') {
      if (countryOtherWrap) countryOtherWrap.hidden = false;
      updateCountryDisplay('🌐', '+', 'Otro país');
      if (countryDetected) countryDetected.textContent = 'Escribe el código (ej. +41) para detectar el país';
      closeCountryMenu();
      if (countryOtherCode) {
        countryOtherCode.value = '+';
        countryOtherCode.focus();
      }
      return;
    }

    if (countryOtherWrap) countryOtherWrap.hidden = true;
    if (countryOtherCode) countryOtherCode.value = '';
    updateCountryDisplay(opt.dataset.flag || '🌐', val, opt.dataset.name || val);
    closeCountryMenu({ returnFocus: true });
  }

  function handleOtherCodeInput() {
    if (!countryOtherCode) return;
    const digits = countryOtherCode.value.replace(/[^\d]/g, '').slice(0, 4);
    const formatted = digits ? `+${digits}` : '+';
    countryOtherCode.value = formatted;

    const detected = detectCountryByCode(digits);
    if (detected) {
      updateCountryDisplay(detected.flag, formatted, detected.name);
      if (countryDetected) countryDetected.textContent = `Detectado: ${detected.flag} ${detected.name}`;
    } else if (digits) {
      updateCountryDisplay('🌐', formatted, `Código ${formatted}`);
      if (countryDetected) countryDetected.textContent = `Código internacional ${formatted}`;
    } else {
      updateCountryDisplay('🌐', '+', 'Otro país');
      if (countryDetected) countryDetected.textContent = 'Escribe el código (ej. +41) para detectar el país';
    }
  }

  function resetCountry() {
    if (countryOtherWrap) countryOtherWrap.hidden = true;
    if (countryOtherCode) countryOtherCode.value = '';
    countryOptions.forEach((o) => o.setAttribute('aria-selected', String(o.dataset.value === DEFAULT_COUNTRY.code)));
    updateCountryDisplay(DEFAULT_COUNTRY.flag, DEFAULT_COUNTRY.code, DEFAULT_COUNTRY.name);
    closeCountryMenu();
  }

  // Si el usuario pega un número con +código directamente en el campo teléfono, detectar país
  phoneInput?.addEventListener('input', () => {
    const val = phoneInput.value.trim();
    if (!val.startsWith('+')) return;
    const detected = detectCountryByCode(val);
    if (!detected) return;
    const matchOption = countryOptions.find((o) => o.dataset.value === detected.code);
    if (matchOption) {
      countryOptions.forEach((o) => o.setAttribute('aria-selected', String(o.dataset.value === detected.code)));
      if (countryOtherWrap) countryOtherWrap.hidden = true;
    } else {
      countryOptions.forEach((o) => o.setAttribute('aria-selected', String(o.dataset.value === '__otro__')));
      if (countryOtherWrap) countryOtherWrap.hidden = false;
      if (countryOtherCode) countryOtherCode.value = detected.code;
      if (countryDetected) countryDetected.textContent = `Detectado: ${detected.flag} ${detected.name}`;
    }
    updateCountryDisplay(detected.flag, detected.code, detected.name);
    const stripped = val.slice(detected.code.length).trim();
    if (stripped) phoneInput.value = stripped;
  });

  // Listeners ciudad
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
    const visible = getVisibleCityOptions();
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveCity(activeCityIdx + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveCity(activeCityIdx - 1); }
    else if (e.key === 'Home') { e.preventDefault(); setActiveCity(0); }
    else if (e.key === 'End') { e.preventDefault(); setActiveCity(visible.length - 1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const target = visible[activeCityIdx];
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

  // Listeners país
  countryTrigger?.addEventListener('click', () => {
    if (countryPanel?.hidden) openCountryMenu();
    else closeCountryMenu();
  });
  countryTrigger?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openCountryMenu();
    }
  });
  countrySearch?.addEventListener('input', (e) => filterCountryOptions(e.target.value));
  countrySearch?.addEventListener('keydown', (e) => {
    const visible = getVisibleCountryOptions();
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveCountry(activeCountryIdx + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveCountry(activeCountryIdx - 1); }
    else if (e.key === 'Home') { e.preventDefault(); setActiveCountry(0); }
    else if (e.key === 'End') { e.preventDefault(); setActiveCountry(visible.length - 1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const target = visible[activeCountryIdx];
      if (target) selectCountryOption(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeCountryMenu({ returnFocus: true });
    }
  });
  countryOptions.forEach((opt) => {
    opt.addEventListener('click', () => selectCountryOption(opt));
  });
  countryOtherCode?.addEventListener('input', handleOtherCodeInput);

  document.addEventListener('click', (e) => {
    if (ciudadPanel && !ciudadPanel.hidden && ciudadSelectWrap && !ciudadSelectWrap.contains(e.target)) {
      closeCiudadMenu();
    }
    if (countryPanel && !countryPanel.hidden && countrySelectWrap && !countrySelectWrap.contains(e.target)) {
      closeCountryMenu();
    }
  });

  // ── Instagram preview ──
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
  instagramInput?.addEventListener('input', updateInstagramPreview);

  // ── Navegación de pasos y validación ──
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
    if (input.id === 'telefono') {
      const codeDigits = (countryInput?.value || '').replace(/[^\d]/g, '');
      if (!codeDigits) return 'Ingresa un código de país válido (ej. +57).';
    }
    if (input.id === 'instagram' && input.value.trim() && normalizeInstagramUrl(input.value) === null) {
      return 'Ingresa un usuario de Instagram válido (ej. @tuusuario).';
    }
    return '';
  }

  function setFieldError(input, text) {
    input.setAttribute('aria-invalid', String(Boolean(text)));
    input.setAttribute('aria-describedby', `${input.id}-error`);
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
  copyCodeBtn?.addEventListener('click', async () => {
    const code = confirmCode?.textContent?.trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      copyCodeBtn.textContent = '¡Código copiado! ✓';
      setTimeout(() => { copyCodeBtn.textContent = 'Copiar código'; }, 2500);
    } catch {
      copyCodeBtn.textContent = 'Toma un pantallazo del código';
    }
  });
  document.getElementById('regRestart')?.addEventListener('click', () => {
    form.reset();
    fields.forEach((input) => setFieldError(input, ''));
    resetCiudad();
    resetCountry();
    updateInstagramPreview();
    if (confirmCode) confirmCode.textContent = '';
    if (codeBox) codeBox.hidden = true;
    if (copyCodeBtn) copyCodeBtn.textContent = 'Copiar código';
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
    const dialCode = String(formData.get('telefonoCodigo') || DEFAULT_COUNTRY.code).trim();

    return {
      autorizacion: String(formData.get('autorizacion') || '').trim(),
      nombre: String(formData.get('nombre') || '').trim(),
      sexo: String(formData.get('sexo') || '').trim(),
      edad: Number(formData.get('edad')),
      ciudad,
      telefono: formatPhoneWithCode(dialCode, formData.get('telefono')),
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
        resetCiudad();
        resetCountry();
        updateInstagramPreview();
        if (confirmCode && data.id) {
          confirmCode.textContent = data.id;
          if (codeBox) codeBox.hidden = false;
          if (copyCodeBtn) copyCodeBtn.textContent = 'Copiar código';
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
