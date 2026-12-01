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
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function watchSections() {
  if (reducedMotion.matches || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries, currentObserver) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      currentObserver.unobserve(entry.target);
      if (reducedMotion.matches || entry.boundingClientRect.top < window.innerHeight * .42) continue;
      entry.target.animate([
        { opacity: .15, transform: 'translateY(17px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 540, easing: 'cubic-bezier(.22,.65,.3,1)' });
    }
  }, { rootMargin: '0px 0px -7% 0px' });

  for (const element of invitation.querySelectorAll('.section-heading, .timeline li, .detail-grid article')) {
    observer.observe(element);
  }
}

async function openInvitation() {
  if (cover.classList.contains('opening')) return;
  openButton.setAttribute('aria-expanded', 'true');
  cover.classList.add('opening');

  if (!reducedMotion.matches) {
    const exitAnimation = cover.getAnimations().find(animation => animation.animationName === 'cover-exit');
    await exitAnimation?.finished.catch(() => {});
    invitation.classList.add('invitation-entering');
  }

  cover.hidden = true;
  invitation.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
  caption.focus({ preventScroll: true });
  watchSections();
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
  watchSections();
}

openButton.addEventListener('click', openInvitation);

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
