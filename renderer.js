// Переключение экранов и настройка режима управления.

const screens = {
  menu: document.getElementById('screen-menu'),
  list: document.getElementById('screen-list'),
  game: document.getElementById('screen-game'),
  create: document.getElementById('screen-create')
};

// Переход между экранами с учётом кнопки «Назад» в браузере
function showScreen(name) {
  if (name === 'menu') {
    if (history.state && history.state.screen !== 'menu') { history.back(); return; }
  } else {
    history.pushState({ screen: name }, '');
  }
  renderScreen(name);
}

history.replaceState({ screen: 'menu' }, '');
window.addEventListener('popstate', () => {
  stopGame();
  history.replaceState({ screen: 'menu' }, '');
  renderScreen('menu');
});

function renderScreen(name) {
  document.body.classList.toggle('playing', name === 'game');
  for (const key in screens) {
    screens[key].classList.toggle('active', key === name);
  }
}

const byId = id => document.getElementById(id);

// Режим управления и остальные настройки берутся из самой игры
function playGame(words) {
  const set = words[0].settings || {};
  showScreen('game');
  byId('voice-test').style.display = set.mode === 'voice' ? 'block' : 'none';
  startGame(words);
}

byId('btn-create').addEventListener('click', () => {
  byId('rules').hidden = false;
  byId('editor').hidden = true;
  byId('agree').checked = false;
  byId('agree-ok').disabled = true;
  showScreen('create');
});
byId('agree').addEventListener('change', () => byId('agree-ok').disabled = !byId('agree').checked);
byId('agree-ok').addEventListener('click', () => { byId('rules').hidden = true; byId('editor').hidden = false; });
byId('btn-choose').addEventListener('click', () => { showScreen('list'); loadFeed(); });
for (const id of ['rules-back', 'btn-create-back', 'btn-list-back', 'back-btn']) {
  byId(id).addEventListener('click', () => { stopGame(); showScreen('menu'); });
}

// Имитация голоса: вводим слово вручную (пока не подключён Vosk)
function sendTestWord() {
  const input = document.getElementById('voice-input');
  if (window.heardWord) window.heardWord(input.value);
  input.value = '';
  input.focus();
}
document.getElementById('voice-send').addEventListener('click', sendTestWord);
document.getElementById('voice-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendTestWord();
});

