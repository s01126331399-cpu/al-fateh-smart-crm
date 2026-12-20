(() => {
  'use strict';

  // Egypt is the default country for this family tree. International numbers
  // remain untouched when the user enters them with a leading "+".
  function normalizePhoneCountryCode(value) {
    const source = String(value ?? '').trim();
    if (!source) return '';

    let digits = source.replace(/\D/g, '');
    if (!digits) return '';

    const explicitlyInternational = source.startsWith('+');
    if (!explicitlyInternational && digits.startsWith('00')) {
      digits = digits.slice(2);
    }

    // Avoid the common double-zero form "+20 010..." / "0020 010...".
    if (digits.startsWith('20') && digits.charAt(2) === '0' && digits.length >= 13) {
      digits = '20' + digits.slice(3);
    }

    if (explicitlyInternational || source.startsWith('00') || digits.startsWith('20')) {
      return '+' + digits;
    }

    // Local Egyptian format: 010..., 011..., 012..., 015..., landlines, etc.
    // Strip the domestic trunk zero, then apply Egypt's +20 country calling code.
    if (digits.startsWith('0')) digits = digits.slice(1);
    return '+20' + digits;
  }

  function normalizeInput(input) {
    if (!input || input.tagName !== 'INPUT' || input.type !== 'tel') return;
    const normalized = normalizePhoneCountryCode(input.value);
    if (normalized) input.value = normalized;
    input.dataset.countryCode = 'EG';
  }

  // Normalize when leaving a telephone field, including fields created dynamically.
  document.addEventListener('focusout', event => {
    normalizeInput(event.target);
  }, true);

  // Normalize before any save handler runs, including modal forms and inline-add forms.
  document.addEventListener('submit', event => {
    event.target.querySelectorAll?.('input[type="tel"]').forEach(normalizeInput);
  }, true);

  // The onboarding flow saves from a button rather than a form.
  document.addEventListener('click', event => {
    if (event.target.closest?.('#obEnterBtn')) {
      normalizeInput(document.getElementById('obPhone'));
    }
  }, true);

  // Also normalize immediately on change for mobile keyboards and autofill.
  document.addEventListener('change', event => {
    normalizeInput(event.target);
  }, true);

  window.normalizePhoneCountryCode = normalizePhoneCountryCode;
})();
