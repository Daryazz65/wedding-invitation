'use strict';

const settings = globalThis.weddingRsvp;
const api = createWeddingApi(settings);
const login = document.querySelector('#login');
const dashboard = document.querySelector('#dashboard');
const statusLine = document.querySelector('#organizer-status');
const creator = document.querySelector('#create-invitations');
const readyLinks = document.querySelector('#new-links');
const linkText = document.querySelector('#new-links-text');
const table = document.querySelector('#guest-table');
const categories = {
  white: 'Белое вино', red: 'Красное вино', rose: 'Розовое вино',
  sparkling: 'Игристое', soft: 'Безалкогольный напиток', 'no-preference': 'Без предпочтений',
};
const details = {
  dry: 'сухое', 'semi-dry': 'полусухое', 'semi-sweet': 'полусладкое', sweet: 'сладкое',
  'extra-brut': 'экстра-брют', brut: 'брют', 'no-preference': 'без предпочтений',
};
const guestSite = 'https://daryazz65.github.io/wedding-invitation/';
let session = '';
let busy = false;

function message(text) {
  statusLine.textContent = text;
  statusLine.hidden = !text;
}

function invitationLink(code) {
  return `${guestSite}#invite=${code}`;
}

function describeDrink(row) {
  if (!row.drink || !Object.hasOwn(categories,row.drink)) return '';
  const detail = row.drink === 'soft' ? row.drink_detail
    : Object.hasOwn(details,row.drink_detail) ? details[row.drink_detail] : '';
  return [categories[row.drink],detail].filter(Boolean).join(' · ');
}

function renderRows(rows) {
  const totals = { yes:0, no:0, pending:0 };
  const drinks = new Map();
  const body = table.tBodies[0];
  body.replaceChildren();

  for (const row of rows) {
    const key = row.attending === true ? 'yes' : row.attending === false ? 'no' : 'pending';
    totals[key] += 1;
    const beverage = describeDrink(row);
    if (beverage) drinks.set(beverage,(drinks.get(beverage) || 0) + 1);
    const record = body.insertRow();
    const captions = { yes:'Будет', no:'Не сможет', pending:'Ждём ответ' };
    const guest = row.guest_name && row.guest_name !== row.label ? `${row.label} · ${row.guest_name}` : row.label;
    for (const value of [guest,captions[key],beverage || '—']) record.insertCell().textContent = value;
    const action = record.insertCell();
    if (key === 'pending') {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Новая ссылка';
      button.setAttribute('aria-label',`Новая ссылка для ${row.label}`);
      button.addEventListener('click', () => renew(row, button));
      action.append(button);
    }
  }
  for (const [key,count] of Object.entries(totals)) document.querySelector(`#total-${key}`).textContent = count;
  const list = document.querySelector('#drink-totals');
  list.replaceChildren();
  for (const [drink,count] of drinks) {
    const entry = document.createElement('li');
    entry.textContent = `${drink} — ${count}`;
    list.append(entry);
  }
  document.querySelector('#no-drinks').hidden = drinks.size > 0;
  document.querySelector('#no-guests').hidden = rows.length > 0;
  table.hidden = rows.length === 0;
}

function showLinks(links) {
  linkText.value = links.map(item => `${item.label} — ${invitationLink(item.code)}`).join('\n');
  readyLinks.hidden = false;
  linkText.focus();
}

function endSession() {
  session = '';
  renderRows([]);
  linkText.value = '';
  readyLinks.hidden = true;
  creator.reset();
  dashboard.hidden = true;
  login.hidden = false;
}

async function loadRows() {
  const rows = await api.rpc('wedding_list_invitations', {}, session);
  if (!Array.isArray(rows)) throw new Error('Invalid organizer response');
  renderRows(rows);
}

async function dashboardAction(button, action) {
  if (busy) return;
  busy = true;
  button.disabled = true;
  message('');
  try {
    await action();
  } catch (error) {
    if ([401,403].includes(error.status)) {
      endSession();
      message('Сеанс завершён. Войдите снова.');
    } else {
      message(error.code === '23505'
        ? 'Одно из этих имён уже есть в списке. Проверьте имена и повторите.'
        : 'Не удалось выполнить действие. Обновите список перед повтором.');
    }
  } finally {
    button.disabled = false;
    busy = false;
  }
}

function renew(row, button) {
  if (!window.confirm('Выпустить новую ссылку? Старая ссылка перестанет действовать.')) return;
  dashboardAction(button, async () => {
    const code = await api.rpc('wedding_renew_invitation', { p_id:row.id }, session);
    if (code) {
      showLinks([{ label:row.label, code }]);
      message('Новая ссылка готова. Предыдущая больше не действует.');
    } else {
      await loadRows();
      message('Новую ссылку можно выпустить только для гостя без ответа.');
    }
  });
}

if (api && settings.organizerUrl && /^https:\/\/[a-z0-9.-]+\/?$/.test(settings.organizerUrl)
    && new URL(settings.organizerUrl).origin === location.origin && !location.hostname.endsWith('.github.io')) {
  login.hidden = false;
  message('');
}

login.addEventListener('submit',async event => {
  event.preventDefault();
  if (login.hidden || busy) return;
  const button = event.submitter || login.querySelector('button');
  busy = true;
  button.disabled = true;
  message('Проверяем доступ…');
  try {
    const result = await api.signIn(login.elements.email.value.trim(),login.elements.password.value);
    if (!result?.access_token) throw new Error('No session');
    session = result.access_token;
    await loadRows();
    login.hidden = true;
    dashboard.hidden = false;
    message('');
  } catch (error) {
    endSession();
    message(error.status === 403 ? 'У этого аккаунта нет доступа к кабинету.'
      : 'Не удалось войти. Проверьте почту и пароль или попробуйте ещё раз.');
  } finally {
    login.elements.password.value = '';
    button.disabled = false;
    busy = false;
  }
});

creator.addEventListener('submit',event => {
  event.preventDefault();
  const labels = creator.elements.guests.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (labels.length < 1 || labels.length > 100 || labels.some(label => label.length > 100)) {
    message('Добавьте от 1 до 100 имён. Имя может содержать до 100 символов.');
    return;
  }
  dashboardAction(event.submitter || creator.querySelector('button'),async () => {
    const created = await api.rpc('wedding_create_invitations', { p_labels:labels }, session);
    showLinks(created);
    creator.reset();
    await loadRows();
    message('Приглашения созданы.');
  });
});

document.querySelector('#copy-links').addEventListener('click',async () => {
  try {
    await navigator.clipboard.writeText(linkText.value);
    message('Ссылки скопированы.');
  } catch {
    linkText.focus();
    linkText.select();
  }
});
document.querySelector('#refresh').addEventListener('click',event => dashboardAction(event.currentTarget,loadRows));
document.querySelector('#logout').addEventListener('click',() => {
  if (busy) return;
  const token = session;
  endSession();
  message('Вы вышли из кабинета.');
  api.signOut(token).catch(() => {});
});
