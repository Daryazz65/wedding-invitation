'use strict';

const root = document.documentElement;
const cover = document.querySelector('#cover');
const invitation = document.querySelector('#invitation');
const openButton = document.querySelector('#open-invitation');
const caption = document.querySelector('#photo-caption');
const sceneCut = document.querySelector('.scene-cut');
const scenePanel = sceneCut.querySelector('.scene-panel');
const form = document.querySelector('#guest-form');
const nameField = document.querySelector('#guest-name');
const preferences = document.querySelector('#guest-preferences');
const drink = document.querySelector('#drink');
const softDrink = document.querySelector('#soft-drink');
const drinkDetails = [...preferences.querySelectorAll('[data-drinks]')].map(label => ({
  label,
  control: label.querySelector('input, select'),
  choices: label.dataset.drinks.split(' '),
}));
const status = document.querySelector('#form-status');
const submitButton = form.querySelector('button[type="submit"]');
const retryRsvp = document.querySelector('#rsvp-retry');
const rsvpSettings = globalThis.weddingRsvp;
const rsvpApi = createWeddingApi(rsvpSettings);
const inviteCode = readInvitationCode();
const rsvpMessages = {
  ready: '',
  accepted: 'Спасибо! Ваш ответ сохранён.',
  already_answered: 'Ответ по этой ссылке уже получен.',
  invalid_link: 'Эта ссылка не действует. Попросите организатора прислать персональную ссылку.',
  closed: 'Приём ответов завершён.',
  invalid_answer: 'Проверьте заполнение анкеты и попробуйте ещё раз.',
};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const countdown = document.querySelector('#countdown');
const music = document.querySelector('#background-music');
const musicToggle = document.querySelector('#music-toggle');
const musicLevel = .30;
let musicContext;
let musicEnabled = true;

function setupGallery() {
  const viewer = document.querySelector('#photo-viewer');
  if (typeof viewer.showModal !== 'function') return;

  const link = document.querySelector('.gallery-link');
  const thumbnail = link.querySelector('img');
  const image = viewer.querySelector('img');
  let pendingPhoto;
  image.alt = thumbnail.alt;
  link.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const source = link.getBoundingClientRect();
    image.classList.remove('photo-ready');
    image.src = link.href;
    viewer.showModal();
    const decoded = image.decode().catch(() => {});
    pendingPhoto = decoded;
    decoded.then(() => {
      if (!viewer.open || pendingPhoto !== decoded) return;
      image.classList.add('photo-ready');
      if (!reducedMotion.matches && image.naturalWidth && typeof image.animate === 'function') {
        revealGalleryPhoto(image, source, thumbnail);
      }
    });
  });
  viewer.querySelector('.gallery-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
}

function revealGalleryPhoto(image, source, thumbnail) {
  const finalFrame = image.getBoundingClientRect();
  const scale = Math.max(source.width / finalFrame.width, source.height / finalFrame.height);
  const width = finalFrame.width * scale;
  const height = finalFrame.height * scale;
  const [, verticalPosition] = getComputedStyle(thumbnail).objectPosition.split(' ');
  const cropAlign = Number.parseFloat(verticalPosition) / 100 || 0;
  const cropSide = (width - source.width) / 2;
  const cropTop = (height - source.height) * cropAlign;
  const cropBottom = height - source.height - cropTop;
  const x = source.left + source.width / 2 - finalFrame.left - finalFrame.width / 2;
  const y = source.top - cropTop - finalFrame.top + (height - finalFrame.height) / 2;

  image.animate([
    {
      transform: `translate(${x}px, ${y}px) scale(${scale})`,
      clipPath: `inset(${cropTop / height * 100}% ${cropSide / width * 100}% ${cropBottom / height * 100}% round .5rem)`,
      opacity: .8,
    },
    { transform: 'none', clipPath: 'inset(0 round 0)', opacity: 1 },
  ], { duration: 620, easing: 'cubic-bezier(.21,.7,.25,1)' });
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

async function cutTo(changeScene) {
  if (reducedMotion.matches || typeof scenePanel.animate !== 'function') {
    changeScene();
    return;
  }

  sceneCut.hidden = false;
  const incoming = scenePanel.animate(
    [{ transform: 'translateX(-104%)' }, { transform: 'translateX(0)' }],
    { duration: 230, easing: 'cubic-bezier(.44,.03,.35,1)', fill: 'both' },
  );
  let outgoing;
  try {
    await incoming.finished.catch(() => {});
    changeScene();
    outgoing = scenePanel.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(104%)' }],
      { duration: 300, easing: 'cubic-bezier(.57,.03,.25,1)', fill: 'both' },
    );
    await outgoing.finished.catch(() => {});
  } finally {
    sceneCut.hidden = true;
    incoming.cancel();
    outgoing?.cancel();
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

  await cutTo(() => {
    cover.hidden = true;
    invitation.hidden = false;
    window.scrollTo({ top: 0, behavior: 'instant' });
    caption.focus({ preventScroll: true });
    startCountdown();
  });
}

function navigateToSection(event) {
  const link = event.currentTarget;
  const section = document.getElementById(link.hash.slice(1));
  if (!section || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

  event.preventDefault();
  if (!sceneCut.hidden) return;

  cutTo(() => {
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    section.scrollIntoView({ block: 'start', behavior: 'instant' });
    const heading = section.querySelector('h2') || caption;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  });
}

function updatePreferences() {
  const attends = form.querySelector('input[name="attendance"]:checked')?.value === 'yes';
  preferences.hidden = !attends;
  preferences.disabled = !attends;
  for (const { label, control, choices } of drinkDetails) {
    const show = attends && choices.includes(drink.value);
    label.hidden = !show;
    control.disabled = !show;
    control.required = show;
  }
}

function clearStatus() {
  status.hidden = true;
}

function readInvitationCode() {
  const storageKey = `wedding-invitation:${location.pathname}`;
  if (!location.hash.startsWith('#invite=')) {
    try { return sessionStorage.getItem(storageKey); } catch { return null; }
  }
  const code = location.hash.slice('#invite='.length);
  const valid = /^[0-9a-f]{64}$/.test(code);
  try {
    if (valid) sessionStorage.setItem(storageKey, code);
    else sessionStorage.removeItem(storageKey);
  } catch {
    // The current page can use the code even if storage is unavailable.
  }
  history.replaceState(null, '', location.pathname + location.search);
  return valid ? code : '';
}

function showRsvpMessage(message) {
  status.textContent = message;
  status.hidden = !message;
}

async function checkRsvp() {
  retryRsvp.hidden = true;
  if (!rsvpApi) return;
  form.hidden = true;
  if (!inviteCode) {
    showRsvpMessage(inviteCode === ''
      ? rsvpMessages.invalid_link
      : 'Откройте персональную ссылку из приглашения, чтобы отправить ответ.');
    return;
  }
  showRsvpMessage('Проверяем приглашение…');
  try {
    const result = await rsvpApi.rpc('wedding_invitation_status', { p_code: inviteCode });
    if (!Object.hasOwn(rsvpMessages, result)) throw new Error('Unexpected invitation status');
    form.hidden = result !== 'ready';
    showRsvpMessage(rsvpMessages[result]);
  } catch {
    showRsvpMessage('Сервис пока недоступен. Попробуйте проверить ссылку ещё раз.');
    retryRsvp.hidden = false;
  }
}

root.classList.remove('no-js');
if (!location.hash || location.hash === '#cover') {
  invitation.hidden = true;
} else {
  cover.hidden = true;
  startCountdown();
}

openButton.addEventListener('click', openInvitation);
for (const link of invitation.querySelectorAll('a[href^="#"]')) {
  link.addEventListener('click', navigateToSection);
}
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
  softDrink.setCustomValidity('');
  clearStatus();
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitButton.disabled) return;
  if (!nameField.value.trim()) {
    nameField.setCustomValidity('Пожалуйста, напишите имя.');
    nameField.reportValidity();
    return;
  }
  if (!softDrink.disabled && !softDrink.value.trim()) {
    softDrink.setCustomValidity('Пожалуйста, напишите, какой напиток предпочитаете.');
    softDrink.reportValidity();
    return;
  }
  if (!rsvpApi) {
    showRsvpMessage('Анкета заполнена. Это тестовый просмотр, ответ не сохранён.');
    return;
  }
  if (!inviteCode || form.hidden) return;

  const attending = form.querySelector('input[name="attendance"]:checked').value === 'yes';
  const detail = drinkDetails.find(({control}) => !control.disabled)?.control.value.trim();
  submitButton.disabled = true;
  showRsvpMessage('Отправляем ответ…');
  try {
    const result = await rsvpApi.rpc('wedding_submit_response', {
      p_code: inviteCode,
      p_guest_name: nameField.value.trim(),
      p_attending: attending,
      p_drink: attending ? drink.value : null,
      p_drink_detail: attending ? detail || null : null,
    });
    if (!Object.hasOwn(rsvpMessages,result) || result === 'ready') throw new Error('Unexpected response');
    if (result !== 'invalid_answer') form.hidden = true;
    showRsvpMessage(rsvpMessages[result]);
  } catch {
    showRsvpMessage('Получить подтверждение не удалось. Попробуйте отправить ответ ещё раз.');
  } finally {
    submitButton.disabled = false;
  }
});

const organizerLink = document.querySelector('#organizer-link');
if (rsvpSettings?.organizerUrl && /^https:\/\/[a-z0-9.-]+\/?$/.test(rsvpSettings.organizerUrl)
    && new URL(rsvpSettings.organizerUrl).origin !== location.origin) {
  organizerLink.href = rsvpSettings.organizerUrl;
  organizerLink.hidden = false;
}
retryRsvp.addEventListener('click', checkRsvp);
updatePreferences();
checkRsvp();
setupGallery();
