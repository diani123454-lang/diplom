// Распознавание речи (Vosk). Услышанные слова уходят в игру через window.heardWord.
const DECOYS = ['кит','ком','дым','мок','лак','сом','сын','луг','сыр','шар','мяч','стол','мама','да','нет','котик','котята','котлета','кошачий','котячий','домик','маки','раки','сонный'];
const MIN_CONF = 0.85; // строгость распознавания

let FAST = true; // выбирается в настройках

let modelPromise = null;
let audio = null;
let voiceRun = 0;

function voiceStatus(text) {
  document.getElementById('voice-status').textContent = text;
}

// «быстрое» = распознавание самого браузера, «Vosk» = запасное и по выбору учителя
let browserRec = null;

function startVoice(words) {
  const run = ++voiceRun;
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Speech && !window.voiceExact) startBrowser(Speech, words, run);
  else startVosk(words, run);
}

function startBrowser(Speech, words, run) {
  const clean = w => w.toLowerCase().replace(/ё/g, 'е').replace(/[^а-я]/g, '');
  const known = new Map(words.map(w => [clean(w), w]));
  const counted = {}; // сколько раз слово уже засчитано в каждой фразе
  const rec = new Speech();
  rec.lang = 'ru-RU';
  rec.continuous = true;
  rec.interimResults = true; // не ждём паузы после слова
  rec.maxAlternatives = 3;
  let failed = false;

  rec.onresult = e => {
    if (run !== voiceRun) return;
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const done = counted[i] || (counted[i] = {});
      for (const alt of Array.from(e.results[i])) {
        const now = {};
        for (const part of alt.transcript.split(/\s+/)) {
          const w = clean(part);
          if (!known.has(w)) continue;
          now[w] = (now[w] || 0) + 1;
          if (now[w] > (done[w] || 0)) {
            done[w] = now[w];
            if (window.heardWord) window.heardWord(known.get(w));
          }
        }
      }
    }
  };
  rec.onerror = e => {
    // тишина не ошибка; при остальных переходим на Vosk
    if (run !== voiceRun || e.error === 'no-speech' || e.error === 'aborted') return;
    failed = true;
    console.warn('Распознавание браузера:', e.error);
    startVosk(words, run);
  };
  rec.onend = () => { // браузер сам останавливается после тишины
    if (run !== voiceRun || failed) return;
    for (const i in counted) delete counted[i];
    rec.start();
  };
  browserRec = rec;
  rec.start();
  voiceStatus(window.listenText || 'Слушаю!');
}

async function startVosk(words, run) {
  try { FAST = localStorage.getItem('voiceExact') !== '1'; } catch (e) {}
  if (window.voiceExact !== undefined) FAST = !window.voiceExact;
  voiceStatus('Загружаю модель, подождите…');
  try {
    modelPromise = modelPromise || Vosk.createModel('model.tar.gz');
    const model = await modelPromise;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (run !== voiceRun) { // пока грузились, игрок вышел из игры
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    const ctx = new AudioContext();
    const grammar = [...new Set([...words, ...DECOYS, '[unk]'])];
    const rec = new model.KaldiRecognizer(ctx.sampleRate, JSON.stringify(grammar));
    rec.setWords(true);
    let counted = 0; // сколько слов текущей фразы уже засчитано
    rec.on('partialresult', msg => {
      if (!FAST || run !== voiceRun) return;
      const said = (msg.result.partial || '').split(' ').filter(Boolean);
      for (const w of said.slice(counted)) {
        if (window.heardWord) window.heardWord(w);
      }
      counted = Math.max(counted, said.length);
    });
    rec.on('result', msg => {
      if (run !== voiceRun) return;
      const found = msg.result.result || [];
      if (FAST) {
        // засчитываем только то, что не успели засчитать по ходу фразы
        for (const w of found.slice(counted)) if (window.heardWord) window.heardWord(w.word);
      } else {
        // точный режим: засчитываем все уверенно распознанные слова фразы
        for (const w of found) if (w.conf >= MIN_CONF && window.heardWord) window.heardWord(w.word);
      }
      counted = 0;
    });
    const node = ctx.createScriptProcessor(2048, 1, 1);
    node.onaudioprocess = e => rec.acceptWaveform(e.inputBuffer);
    ctx.createMediaStreamSource(stream).connect(node);
    node.connect(ctx.destination);
    audio = { ctx, stream, rec };
    voiceStatus(window.listenText || 'Слушаю!');
  } catch (e) {
    modelPromise = null;
    voiceStatus('Голос не включился. Можно ввести слово вручную.');
    console.error(e);
  }
}

function stopVoice() {
  voiceRun++;
  if (browserRec) { browserRec.abort(); browserRec = null; }
  if (!audio) return;
  audio.stream.getTracks().forEach(t => t.stop());
  audio.ctx.close();
  audio.rec.remove();
  audio = null;
}
