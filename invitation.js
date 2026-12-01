'use strict';

const root = document.documentElement;
const cover = document.querySelector('#cover');
const invitation = document.querySelector('#invitation');
const openButton = document.querySelector('#open-invitation');
const caption = document.querySelector('#photo-caption');
const form = document.querySelector('#guest-form');
const nameField = document.querySelector('#guest-name');
const preferences = document.querySelector('#guest-preferences');
const drink = document.querySelector('#drink');
const wineField = document.querySelector('#wine-field');
const wineStyle = document.querySelector('#wine-style');
const status = document.querySelector('#form-status');
const wineOptions = new Set(['white', 'red', 'rose', 'sparkling']);

function openInvitation() {
  openButton.setAttribute('aria-expanded', 'true');
  cover.hidden = true;
  invitation.hidden = false;
  window.scrollTo(0, 0);
  caption.focus({ preventScroll: true });
}

function updatePreferences() {
  const attends = form.querySelector('input[name="attendance"]:checked')?.value === 'yes';
  const choseWine = attends && wineOptions.has(drink.value);
  preferences.hidden = !attends;
  preferences.disabled = !attends;
  wineField.hidden = !choseWine;
  wineStyle.disabled = !choseWine;
  wineStyle.required = choseWine;
}

function clearStatus() {
  status.hidden = true;
}

root.classList.remove('no-js');
if (!location.hash || location.hash === '#cover') {
  invitation.hidden = true;
} else {
  cover.hidden = true;
}

openButton.addEventListener('click', () => {
  if (cover.classList.contains('opening')) return;
  cover.classList.add('opening');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    openInvitation();
  } else {
    window.setTimeout(openInvitation, 660);
  }
});

form.addEventListener('change', updatePreferences);
form.addEventListener('input', () => {
  nameField.setCustomValidity('');
  clearStatus();
});
form.addEventListener('submit', event => {
  event.preventDefault();
  if (!nameField.value.trim()) {
    nameField.setCustomValidity('Пожалуйста, напишите имя.');
    nameField.reportValidity();
    return;
  }
  status.textContent = 'Анкета заполнена. Это тестовый просмотр, ответ не сохранён.';
  status.hidden = false;
});

updatePreferences();
