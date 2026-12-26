// Supabase: редактор игры, публикация и поиск по коду
const db = supabase.createClient('https://trhsifwvwsokeujohaqv.supabase.co', 'sb_publishable_J-lav8viVHPu-tu8YUlM8g_frVnzzet');
const el = id => document.getElementById(id);
let rows = [];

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
function addRow(blob) {
  if (rows.length >= 20) return say('Можно не больше 20 карточек.');
  const box = make('div', { className: 'row' });
  box.style.flexDirection = 'column';
  const word = make('input', { placeholder: blob ? 'Подпись (слово)' : 'Текст' });
  const good = make('input', { type: 'checkbox', checked: true });
  const show = make('input', { type: 'checkbox', checked: true });
  const count = make('input', { type: 'number', min: 1, max: 20, value: 1 });
  const countLabel = labeled('Сколько раз падает', count);
  countLabel.className = 'count';
  countLabel.hidden = !finite();
  const row = { blob, word, good, show, count };
  if (blob) box.append(make('img', { src: URL.createObjectURL(blob), height: 70 }));
  box.append(word, labeled('ловить', good));
  if (blob) box.append(labeled('показывать подпись', show));
  box.append(countLabel, make('button', { textContent: '✕', onclick: () => { box.remove(); rows = rows.filter(r => r !== row); } }));
  el('rows').append(box);
  rows.push(row);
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
el('add-result').addEventListener('click', () => {
  if (endings.length >= 5) return;
  const box = make('div', { className: 'row' });
  const min = make('input', { type: 'number', value: 0 });
  const text = make('input', { placeholder: 'Текст итога', maxLength: 100 });
  const file = make('input', { type: 'file', accept: 'image/*' });
  const ending = { min, text, file };
  box.append(labeled('От скольких очков', min), text, file,
    make('button', { textContent: '✕', onclick: () => { box.remove(); endings = endings.filter(x => x !== ending); } }));
  el('results').append(box);
  endings.push(ending);
});

const pick = s => s[Math.floor(Math.random() * s.length)];
const newCode = () => [0, 1, 2].map(() => pick('ABCDEFGHKLMNPRSTUXYZ')).join('') + '-' + (100 + Math.floor(Math.random() * 900));

el('publish').addEventListener('click', async () => {
  const title = el('title').value.trim();
  const words = rows.map(r => r.word.value.trim().toLowerCase());
  if (!title) return say('Напишите название игры.');
  if (!rows.length) return say('Добавьте картинки или текст.');
  if (rows.some((r, i) => !r.blob && !words[i])) return say('Заполните все текстовые карточки.');
  if (!rows.some(r => r.good.checked)) return say('Отметьте хотя бы одну картинку «ловить».');
  const voice = el('mode').value === 'voice';
  if (voice && rows.some((r, i) => r.good.checked && !/^[а-яё]+$/.test(words[i]))) {
    return say('Для голоса под каждой картинкой «ловить» нужно одно русское слово.');
  }
  el('play-now').hidden = true;
  el('publish').disabled = true;
  say('Публикую…');
  try {
    const settings = {
      mode: el('mode').value,
      exact: el('exact').value === '1',
      speed: Number(el('speed').value),
      picsize: Number(el('picsize').value),
      textsize: Number(el('textsize').value),
      finite: finite(),
      listenText: el('listen').value.trim()
    };
    if (el('bg').files[0]) settings.bg = await upload(await shrink(el('bg').files[0], 1280));
    for (const key of ['hero1', 'hero2']) {
      if (el(key).files[0]) settings[key] = await upload(await shrink(el(key).files[0], 300, 'image/png'));
    }
    settings.results = [];
    for (const r of finite() ? endings : []) {
      const file = r.file.files[0];
      settings.results.push({ min: Number(r.min.value), text: r.text.value.trim(),
        url: file ? await upload(await openImage(file, 800, 'image/png')) : null });
    }
    const items = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      items.push({ text: words[i], good: r.good.checked, show: r.show.checked,
        count: Math.min(20, Math.max(1, Number(r.count.value) || 1)),
        url: r.blob ? await upload(r.blob) : null });
    }
    items[0].settings = settings;
    const code = newCode();
    const key = crypto.randomUUID();
    let { error } = await db.rpc('publish_game', { p_code: code, p_title: title, p_items: items, p_key: key });
    const noSql = error && error.code === 'PGRST202'; // setup.sql ещё не выполнен
    if (noSql) ({ error } = await db.from('games').insert({ code, title, items }));
    if (error) throw error;
    if (!noSql) saveKey(code, key);
    say('Игра «' + title + '» опубликована!' + (noSql ? '. Удаление не настроено: выполните setup.sql.' : ''));
    endings = [];
    el('results').replaceChildren();
    // очищаем редактор, чтобы случайно не опубликовать дважды
    rows = [];
    el('rows').replaceChildren();
    for (const id of ['title', 'bg', 'hero1', 'hero2']) el(id).value = '';
    el('play-now').hidden = false;
    el('play-now').onclick = () => playGame(items);
  } catch (e) {
    console.error(e);
    say('Ошибка: ' + e.message);
  }
  el('publish').disabled = false;
});

// Ключи удаления хранятся только в браузере автора игры
function getKeys() {
  try { return JSON.parse(localStorage.getItem('gameKeys')) || {}; } catch (e) { return {}; }
}
function saveKey(code, key) {
  try { localStorage.setItem('gameKeys', JSON.stringify({ ...getKeys(), [code]: key })); } catch (e) {}
}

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
    button('Удалить', () => deleteGame(g)));
  return row;
}

// Создатель удаляет сразу (ключ в его браузере), остальным нужен пароль администратора
async function deleteGame(g) {
  const key = getKeys()[g.code] || prompt('Удалить может только создатель или администратор. Пароль:');
  if (!key || !confirm('Удалить игру «' + g.title + '» навсегда?')) return;
  const { data, error } = await db.rpc('delete_game', { p_code: g.code, p_key: key });
  if (error) return alert(error.code === 'PGRST202' ? 'Сначала выполните setup.sql в Supabase.' : 'Ошибка: ' + error.message);
  if (!data) return alert('Не удалено: неверный пароль.');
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
