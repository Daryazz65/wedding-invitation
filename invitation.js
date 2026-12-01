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
const countdown = document.querySelector('#countdown');
const music = document.querySelector('#background-music');
const musicToggle = document.querySelector('#music-toggle');
const musicLevel = .18;
let musicContext;
let musicEnabled = true;

function setupGallery() {
  const viewer = document.querySelector('#photo-viewer');
  if (typeof viewer.showModal !== 'function') return;

  const links = [...document.querySelectorAll('.gallery-link')];
  const stage = viewer.querySelector('.gallery-stage');
  const image = viewer.querySelector('img');
  const count = viewer.querySelector('.gallery-count');
  let current = 0;
  let touchStart;
  let transition;

  function showPhoto(index, direction = 0) {
    current = (index + links.length) % links.length;
    const link = links[current];
    image.alt = link.querySelector('img').alt;
    image.src = link.href;
    count.textContent = `Фото ${current + 1} из ${links.length}`;
    transition?.cancel();
    if (!reducedMotion.matches) {
      transition = image.animate([
        { opacity: .25, transform: `translateX(${direction * 18}px) scale(.99)` },
        { opacity: 1, transform: 'none' },
      ], { duration: 300, easing: 'ease-out' });
    }
  }

  function move(direction) {
    showPhoto(current + direction, direction);
  }

  links.forEach((link, index) => {
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      viewer.showModal();
      showPhoto(index);
    });
  });

  viewer.querySelector('.gallery-close').addEventListener('click', () => viewer.close());
  viewer.querySelector('.gallery-previous').addEventListener('click', () => move(-1));
  viewer.querySelector('.gallery-next').addEventListener('click', () => move(1));
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });
  stage.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    touchStart = { x: event.clientX, y: event.clientY };
  });
  stage.addEventListener('pointercancel', () => { touchStart = undefined; });
  stage.addEventListener('pointerup', event => {
    if (!touchStart || event.pointerType !== 'touch' || !event.isPrimary) return;
    const offsetX = event.clientX - touchStart.x;
    const offsetY = event.clientY - touchStart.y;
    touchStart = undefined;
    if (Math.abs(offsetX) > 40 && Math.abs(offsetX) > Math.abs(offsetY)) {
      move(offsetX < 0 ? 1 : -1);
    }
  });
}

function isMusicPlaying() {
  return !music.paused && (!musicContext || musicContext.state === 'running');
}

function syncMusicButton() {
  const playing = isMusicPlaying();
  musicToggle.setAttribute('aria-pressed', String(playing));
  musicToggle.title = playing ? 'Выключить музыку' : 'Включить музыку';
}

function playMusic() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!musicContext && AudioContext) {
    try {
      const context = new AudioContext();
      const gain = context.createGain();
      gain.gain.value = musicLevel;
      context.createMediaElementSource(music).connect(gain).connect(context.destination);
      context.addEventListener('statechange', syncMusicButton);
      musicContext = context;
    } catch {
      music.volume = musicLevel;
    }
  } else if (!musicContext) {
    music.volume = musicLevel;
  }
  musicContext?.resume().catch(() => {});
  music.play().catch(syncMusicButton);
}

function startCountdown() {
  const weddingStart = Date.parse(document.querySelector('.wedding-date time').dateTime);
  const heading = countdown.querySelector('h3');
  const digits = countdown.querySelector('.countdown-digits');
  const complete = countdown.querySelector('.countdown-complete');
  const units = ['days', 'hours', 'minutes', 'seconds'].map(unit => countdown.querySelector(`#countdown-${unit}`));
  let tick;

  function update() {
    window.clearTimeout(tick);
    const remaining = weddingStart - Date.now();
    if (remaining <= 0) {
      heading.hidden = true;
      digits.hidden = true;
      complete.hidden = false;
      document.removeEventListener('visibilitychange', update);
      return;
    }

    const seconds = Math.ceil(remaining / 1000);
    const values = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
    units.forEach((unit, index) => {
      const value = String(values[index]).padStart(2, '0');
      if (unit.textContent !== value) unit.textContent = value;
    });

    if (!document.hidden) tick = window.setTimeout(update, remaining % 1000 || 1000);
  }

  countdown.hidden = false;
  document.addEventListener('visibilitychange', update);
  update();
}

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
  startCountdown();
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
  startCountdown();
}

openButton.addEventListener('click', openInvitation);
musicToggle.hidden = false;
musicToggle.addEventListener('click', () => {
  musicEnabled = !isMusicPlaying();
  if (musicEnabled) playMusic();
  else music.pause();
});
document.addEventListener('click', event => {
  if (!event.isTrusted || !musicEnabled || music.error || isMusicPlaying() || musicToggle.contains(event.target)) return;
  playMusic();
});
music.addEventListener('play', syncMusicButton);
music.addEventListener('pause', syncMusicButton);
music.addEventListener('error', () => {
  musicToggle.hidden = true;
});
playMusic();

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
setupGallery();
