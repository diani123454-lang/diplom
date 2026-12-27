// Supabase: редактор игры, публикация и поиск по коду
const db = supabase.createClient('https://trhsifwvwsokeujohaqv.supabase.co', 'sb_publishable_J-lav8viVHPu-tu8YUlM8g_frVnzzet');
const el = id => document.getElementById(id);
let rows = [];
let editing = null; // {code, key, settings}, когда меняем готовую игру

// Уменьшаем картинку. JPEG на белом фоне, PNG сохраняет прозрачность.
async function shrink(file, max = 300, type = 'image/jpeg') {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext('2d');
  if (type === 'image/jpeg') {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
  }
  g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise(done => c.toBlob(done, type, 0.85));
}

async function upload(blob) {
  const name = crypto.randomUUID() + (blob.type === 'image/png' ? '.png' : '.jpg');
  const { error } = await db.storage.from('pictures').upload(name, blob, { contentType: blob.type });
  if (error) throw error;
  return db.storage.from('pictures').getPublicUrl(name).data.publicUrl;
}

function make(tag, props = {}) { return Object.assign(document.createElement(tag), props); }
function labeled(text, input) { const l = make('label'); l.append(text + ' ', input); return l; }
const say = t => el('result').textContent = t;
let endings = [];
const finite = () => el('finite').value === '1';

// Одна карточка: с картинкой или только с текстом
function addRow(blob, url) {
  if (rows.length >= 20) return say('Можно не больше 20 карточек.');
  const box = make('div', { className: 'row' });
  box.style.flexDirection = 'column';
  const word = make('input', { placeholder: blob || url ? 'Подпись (слово)' : 'Текст' });
  const good = make('input', { type: 'checkbox', checked: true });
  const show = make('input', { type: 'checkbox', checked: true });
  const count = make('input', { type: 'number', min: 1, max: 20, value: 1 });
  const countLabel = labeled('Сколько раз падает', count);
  countLabel.className = 'count';
  countLabel.hidden = !finite();
  const row = { blob, url, word, good, show, count };
  if (blob || url) box.append(make('img', { src: url || URL.createObjectURL(blob), height: 70 }));
  box.append(word, labeled('ловить', good));
  if (blob || url) box.append(labeled('показывать подпись', show));
  box.append(countLabel, make('button', { textContent: '✕', onclick: () => { box.remove(); rows = rows.filter(r => r !== row); } }));
  el('rows').append(box);
  rows.push(row);
  return row;
}

async function openImage(file, max, type) {
  if (file.size > 8 * 1024 * 1024) throw new Error('Файл больше 8 МБ: ' + file.name);
  return shrink(file, max, type);
}

el('files').addEventListener('change', async () => {
  for (const file of [...el('files').files]) {
    try { addRow(await openImage(file, 300, 'image/png')); }
    catch (e) { say('Не получилось открыть ' + file.name + ' (не картинка или больше 8 МБ).'); }
  }
  el('files').value = '';
});
el('add-text').addEventListener('click', () => addRow(null));
el('finite').addEventListener('change', () => {
  el('endings').hidden = !finite();
  document.querySelectorAll('.count').forEach(c => c.hidden = !finite());
});
function addResult(saved = {}) {
  if (endings.length >= 5) return;
  const box = make('div', { className: 'row' });
  const min = make('input', { type: 'number', value: saved.min || 0 });
  const text = make('input', { placeholder: 'Текст итога', maxLength: 100, value: saved.text || '' });
  const file = make('input', { type: 'file', accept: 'image/*' });
  const ending = { min, text, file, url: saved.url || null };
  if (saved.url) box.append(make('img', { src: saved.url, height: 70 }));
  box.append(labeled('От скольких очков', min), text, file,
    make('button', { textContent: '✕', onclick: () => { box.remove(); endings = endings.filter(x => x !== ending); } }));
  el('results').append(box);
  endings.push(ending);
}
el('add-result').addEventListener('click', () => addResult());

// «Распознавание голоса» нужно только при управлении голосом
const showExact = () => el('exact-row').hidden = el('mode').value !== 'voice';
el('mode').addEventListener('change', showExact);

const SELECTS = { gametype: 'game', mode: 'mode', speed: 'speed', picsize: 'picsize', textsize: 'textsize', textcolor: 'textColor', stroke: 'stroke' };

function resetEditor() {
  editing = null;
  rows = [];
  endings = [];
  el('rows').replaceChildren();
  el('results').replaceChildren();
  for (const id of ['title', 'bg', 'hero1', 'hero2']) el(id).value = '';
  for (const id of [...Object.keys(SELECTS), 'finite', 'exact']) {
    const options = [...el(id).options];
    el(id).value = (options.find(o => o.defaultSelected) || options[0]).value;
  }
  el('listen').value = el('listen').defaultValue;
  el('publish').textContent = 'Опубликовать';
  el('result').textContent = '';
  el('play-now').hidden = true;
  el('endings').hidden = true;
  showExact();
}
el('btn-create').addEventListener('click', () => { if (editing) resetEditor(); });

// Открываем редактор с тем, что уже есть в игре
function editGame(g, key) {
  resetEditor();
  const set = g.items[0].settings || {};
  editing = { code: g.code, key, settings: set };
  el('title').value = g.title;
  for (const [id, name] of Object.entries(SELECTS)) if (set[name] !== undefined) el(id).value = set[name];
  el('finite').value = set.finite ? '1' : '';
  el('exact').value = set.exact ? '1' : '';
  if (set.listenText) el('listen').value = set.listenText;
  el('endings').hidden = !set.finite;
  for (const item of g.items) {
    const row = addRow(null, item.url);
    row.word.value = item.text || '';
    row.good.checked = item.good;
    row.show.checked = item.show !== false;
    row.count.value = item.count || 1;
  }
  (set.results || []).forEach(addResult);
  showExact();
  el('publish').textContent = 'Сохранить изменения';
  el('rules').hidden = true;
  el('editor').hidden = false;
  showScreen('create');
}

// Секретный код игры: 8 случайных букв и цифр без похожих (0/O, 1/I)
const newKey = () => Array.from(crypto.getRandomValues(new Uint32Array(8)), n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('');
const pick = s => s[Math.floor(Math.random() * s.length)];
const newCode = () => [0, 1, 2].map(() => pick('ABCDEFGHKLMNPRSTUXYZ')).join('') + '-' + (100 + Math.floor(Math.random() * 900));

el('publish').addEventListener('click', async () => {
  const title = el('title').value.trim();
  const words = rows.map(r => r.word.value.trim().toLowerCase());
  if (!title) return say('Напишите название игры.');
  if (!rows.length) return say('Добавьте картинки или текст.');
  if (rows.some((r, i) => !r.blob && !r.url && !words[i])) return say('Заполните все текстовые карточки.');
  if (!rows.some(r => r.good.checked)) return say('Отметьте хотя бы одну картинку «ловить».');
  const voice = el('mode').value === 'voice';
  if (voice && rows.some((r, i) => r.good.checked && !/^[а-яё]+$/.test(words[i]))) {
    return say('Для голоса под каждой картинкой «ловить» нужно одно русское слово.');
  }
  const runner = el('gametype').value === 'runner';
  if (runner && !rows.some(r => !r.good.checked)) return say('Для бегуна нужна хотя бы одна неправильная карточка (без галочки «ловить»).');
  if (runner && voice && words.some(w => !/^[а-яё]+$/.test(w))) return say('Для голоса в бегуне нужно одно русское слово у каждой карточки.');
  el('play-now').hidden = true;
  el('publish').disabled = true;
  say('Публикую…');
  try {
    const settings = {
      game: el('gametype').value,
      mode: el('mode').value,
      exact: el('exact').value === '1',
      speed: Number(el('speed').value),
      picsize: Number(el('picsize').value),
      textsize: Number(el('textsize').value),
      finite: finite(),
      listenText: el('listen').value.trim(),
      textColor: el('textcolor').value,
      stroke: el('stroke').value
    };
    for (const key of ['bg', 'hero1', 'hero2']) {
      if (editing && editing.settings[key]) settings[key] = editing.settings[key];
    }
    if (el('bg').files[0]) settings.bg = await upload(await shrink(el('bg').files[0], 1280));
    for (const key of ['hero1', 'hero2']) {
      if (el(key).files[0]) settings[key] = await upload(await shrink(el(key).files[0], 300, 'image/png'));
    }
    settings.results = [];
    for (const r of finite() ? endings : []) {
      const file = r.file.files[0];
      settings.results.push({ min: Number(r.min.value), text: r.text.value.trim(),
        url: file ? await upload(await openImage(file, 800, 'image/png')) : r.url });
    }
    const items = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      items.push({ text: words[i], good: r.good.checked, show: r.show.checked,
        count: Math.min(20, Math.max(1, Number(r.count.value) || 1)),
        url: r.blob ? await upload(r.blob) : r.url || null });
    }
    items[0].settings = settings;
    let message;
    if (editing) {
      const { data, error } = await db.rpc('update_game', { p_code: editing.code, p_key: editing.key, p_title: title, p_items: items });
      if (error) throw error;
      if (!data) throw new Error('не удалось сохранить, проверьте код');
      message = 'Изменения в игре «' + title + '» сохранены.';
    } else {
      const code = newCode();
      const key = newKey();
      const { error } = await db.rpc('publish_game', { p_code: code, p_title: title, p_items: items, p_key: key });
      if (error) throw error;
      message = 'Игра «' + title + '» опубликована! Код: ' + key + ' (запишите и никому не показывайте)';
    }
    resetEditor(); // очищаем, чтобы случайно не опубликовать дважды
    say(message);
    el('play-now').hidden = false;
    el('play-now').onclick = () => playGame(items);
  } catch (e) {
    console.error(e);
    say('Ошибка: ' + e.message);
  }
  el('publish').disabled = false;
});

// Список всех игр, новые сверху

function button(text, action) {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = action;
  return b;
}

function gameRow(g) {
  const row = document.createElement('div');
  row.className = 'row';
  row.append(button('▶ ' + g.title, () => playGame(g.items)),
    button('Пожаловаться', () => report(g)),
    button('Удалить', () => deleteGame(g)),
    button('Изменить', () => askEdit(g)));
  return row;
}

// Для изменения и удаления нужен код игры или пароль администратора
function askKey() {
  return (prompt('Введите код игры (или пароль администратора):') || '').trim();
}
function dbError(error) {
  alert(error.code === 'PGRST202' ? 'Сначала выполните setup.sql и update.sql в Supabase.' : 'Ошибка: ' + error.message);
}

async function askEdit(g) {
  const key = askKey();
  if (!key) return;
  const { data, error } = await db.rpc('check_key', { p_code: g.code, p_key: key });
  if (error) return dbError(error);
  if (!data) return alert('Неверный код.');
  editGame(g, key);
}

async function deleteGame(g) {
  const key = askKey();
  if (!key || !confirm('Удалить игру «' + g.title + '» навсегда?')) return;
  const { data, error } = await db.rpc('delete_game', { p_code: g.code, p_key: key });
  if (error) return dbError(error);
  if (!data) return alert('Не удалено: неверный код.');
  el('feed').replaceChildren();
  loadFeed();
}

async function report(g) {
  const reason = prompt('Что не так с игрой?');
  if (!reason) return;
  const { error } = await db.from('reports').insert({ code: g.code, reason: reason.slice(0, 500) });
  alert(error ? 'Не получилось отправить жалобу: ' + error.message : 'Жалоба отправлена, спасибо.');
}

async function loadFeed() {
  el('status').textContent = 'Загружаю игры…';
  const { data, error } = await db.from('games').select('code, title, items')
    .order('created_at', { ascending: false }).limit(200);
  if (error) return el('status').textContent = 'Ошибка базы: ' + error.message;
  el('feed').replaceChildren(...data.map(gameRow));
  el('status').textContent = data.length ? '' : 'Игр пока нет.';
}

// Тёмный режим, выбор запоминается
function setDark(on) {
  document.body.classList.toggle('dark', on);
  el('theme').textContent = on ? 'Светлый режим' : 'Тёмный режим';
  try { localStorage.setItem('dark', on ? '1' : ''); } catch (e) {}
}
el('theme').addEventListener('click', () => setDark(!document.body.classList.contains('dark')));
try { setDark(localStorage.getItem('dark') === '1'); } catch (e) {}
