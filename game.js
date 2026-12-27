// Игра «Лови слова» на Phaser 3. Настройки лежат в words[0].settings
let phaserGame = null;

function startGame(words) {
  stopGame();
  const set = words[0].settings || { speed: words[0].speed };
  const mode = set.mode || 'mouse';
  const ps = set.picsize || 1, ts = set.textsize || 1;
  window.voiceExact = !!set.exact;
  window.listenText = set.listenText;
  // РАЗМЕР ПЕРСОНАЖА в пикселях: меняйте эти два числа
  const HERO_SIZE = set.game === 'runner' ? 300 : 160;
  const textColor = set.textColor || '#ffffff';
  const stroke = set.stroke === undefined ? '#000000' : set.stroke;
  const outline = label => stroke ? label.setStroke(stroke, 7) : label;

  class CatchScene extends Phaser.Scene {
    preload() {
      words.forEach(w => { if (w.url) this.load.image(w.url, w.url); });
      (set.results || []).forEach(r => { if (r.url) this.load.image(r.url, r.url); });
      this.load.image('bg', set.bg || 'fon.jpg');
      this.load.image('hero1', set.hero1 || 'hero1.png');
      this.load.image('hero2', set.hero2 || 'hero2.png');
    }

    create() {
      this.score = 0;
      this.items = [];
      this.over = false;
      this.speed = set.speed || words[0].speed || 120;
      // конечная игра: заранее собираем очередь из всех карточек
      this.queue = set.finite ? Phaser.Utils.Array.Shuffle(words.flatMap(w => Array(w.count || 1).fill(w))) : null;
      if (this.textures.exists('bg')) this.add.image(640, 360, 'bg').setDisplaySize(1280, 720);
      this.scoreText = this.add.text(20, 20, 'Очки: 0', { fontSize: '32px', color: '#000000' });

      const x = 640, y = 640;
      this.hero = this.textures.exists('hero1') ? this.add.image(x, y, 'hero1')
        : this.add.text(x, y, '🧺', { fontSize: '80px', padding: { y: 8 } }).setOrigin(0.5);
      this.fitHero('hero1');
      this.hero.setDepth(1);

      const speedButton = (x, label, change) => this.button(x, 40, label,
        () => { this.speed = Phaser.Math.Clamp(this.speed + change, 40, 300); });
      speedButton(960, 'Медленнее', -30);
      speedButton(1160, 'Быстрее', 30);

      this.timer = this.time.addEvent({ delay: 1500, loop: true, callback: () => this.spawn() });
      window.heardWord = word => this.catchByWord(word);
    }

    button(x, y, label, action) {
      return this.add.text(x, y, label, { fontSize: '28px', color: '#ffffff', backgroundColor: '#6f7f26', padding: { x: 14, y: 10 } })
        .setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', action);
    }

    fitHero(key) {
      if (!this.textures.exists('hero1')) return;
      if (this.textures.exists(key)) this.hero.setTexture(key);
      this.hero.setScale(Math.min(HERO_SIZE / this.hero.width, HERO_SIZE / this.hero.height));
    }

    spawn() {
      if (this.queue && !this.queue.length) return;
      const info = this.queue ? this.queue.pop() : Phaser.Utils.Array.GetRandom(words);
      const text = !info.url || info.show !== false ? info.text : '';
      const label = this.add.text(0, 0, text, { fontSize: Math.round(30 * ts) + 'px', color: textColor,
        align: 'center', wordWrap: { width: 360 * ts } }).setOrigin(0.5);
      const picH = info.url ? 95 * ps : 0;
      const textH = text ? label.height : 0;
      const w = Math.max(info.url ? 170 * ps : 150, label.width + 30);
      const h = picH + textH + 24;
      outline(label);
      const parts = [label];
      if (info.url) {
        const pic = this.add.image(0, -textH / 2, info.url);
        pic.setScale(Math.min((170 * ps - 20) / pic.width, picH / pic.height));
        parts.push(pic);
        label.setY(h / 2 - textH / 2 - 6);
      }
      const item = this.add.container(Phaser.Math.Between(w / 2 + 10, 1270 - w / 2), -h / 2, parts);
      item.setSize(w, h);
      item.info = info;
      if (mode === 'mouse') item.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.catchItem(item));
      this.items.push(item);
    }

    catchItem(item) {
      if (this.scene.isPaused() || !this.items.includes(item)) return;
      this.score += item.info.good ? 1 : -1;
      this.scoreText.setText('Очки: ' + this.score);
      this.items = this.items.filter(i => i !== item);
      item.disableInteractive();
      this.fitHero('hero2');
      if (this.heroTimer) this.heroTimer.remove();
      this.heroTimer = this.time.delayedCall(600, () => this.fitHero('hero1'));
      this.tweens.add({ targets: this.hero, x: item.x, duration: 150 });
      this.tweens.add({ targets: item, y: 660, scale: 0.2, duration: 300, onComplete: () => item.destroy() });
    }

    catchByWord(word) {
      const w = String(word).trim().toLowerCase();
      const matches = this.items.filter(i => i.info.text === w).sort((a, b) => b.y - a.y);
      if (matches.length) this.catchItem(matches[0]);
    }

    finish() {
      this.over = true;
      this.timer.remove();
      stopVoice();
      this.add.rectangle(640, 360, 1280, 720, 0x151a0c, 0.85).setDepth(2);
      const show = o => o.setDepth(3);
      const style = { fontSize: '40px', color: '#ffffff', align: 'center', wordWrap: { width: 1000 } };
      show(this.add.text(640, 80, 'Игра окончена! Очки: ' + this.score, style).setOrigin(0.5));
      // берём итог с самым большим порогом, до которого дотянули
      const result = (set.results || []).filter(r => this.score >= r.min).sort((a, b) => b.min - a.min)[0];
      if (result && result.url) {
        const pic = show(this.add.image(640, 310, result.url));
        pic.setScale(Math.min(600 / pic.width, 340 / pic.height));
      }
      if (result && result.text) show(this.add.text(640, 535, result.text, style).setOrigin(0.5));
      show(this.button(640, 660, 'Играть ещё раз', () => setTimeout(() => startGame(words))));
    }

    update(time, delta) {
      if (this.over) return;
      for (const item of this.items) item.y += this.speed * delta / 1000;
      this.items = this.items.filter(item => {
        if (item.y <= 720 + item.height / 2) return true;
        item.destroy();
        return false;
      });
      if (this.queue && !this.queue.length && !this.items.length) this.finish();
    }
  }

  // Вторая игра: персонаж бежит и выбирает одни из двух ворот.
  // Всё остальное (настройки, фон, персонаж, итоги) берётся из первой игры.
  class RunScene extends CatchScene {
    create() {
      super.create();
      const good = words.filter(w => w.good);
      if (this.queue) this.queue = Phaser.Utils.Array.Shuffle(good.flatMap(w => Array(w.count || 1).fill(w)));
      if (!this.textures.exists('bg')) this.add.polygon(0, 0, [540, 0, 740, 0, 1180, 720, 100, 720], 0xb9c0c8).setOrigin(0).setDepth(-1);
      this.hero.setY(560);
      if (!this.textures.exists('hero1')) this.hero.setText('🏃').setFontSize(HERO_SIZE * 0.7);
      // покачивание, будто бежит
      this.tweens.add({ targets: this.hero, y: 545, angle: { from: -5, to: 5 }, duration: 220, yoyo: true, repeat: -1 });
      this.spawn();
    }

    spawn() {
      if (this.over || this.items.length || (this.queue && !this.queue.length)) return;
      const pick = Phaser.Utils.Array.GetRandom;
      const right = this.queue ? this.queue.pop() : pick(words.filter(w => w.good));
      const wrong = pick(words.filter(w => !w.good));
      const pair = Phaser.Utils.Array.Shuffle([right, wrong]);
      this.tweens.add({ targets: this.hero, x: 640, duration: 250 });
      this.items = pair.map((info, i) => this.gate(info, i ? 900 : 380));
    }

    gate(info, x) {
      const text = !info.url || info.show !== false ? info.text : '';
      const label = this.add.text(0, 0, text, { fontSize: Math.round(34 * ts) + 'px', color: textColor,
        align: 'center', wordWrap: { width: 420 } }).setOrigin(0.5);
      outline(label);
      const picH = info.url ? Math.min(130 * ps, 210) : 0;
      const textH = text ? label.height : 0;
      const w = 440, h = Math.max(180, picH + textH + 30);
      // обе рамки одинаковые, чтобы цвет не подсказывал ответ
      const parts = [this.add.rectangle(0, 0, w, h, 0xffffff, 0.35).setStrokeStyle(8, 0x26300a), label];
      if (info.url) {
        const pic = this.add.image(0, -textH / 2, info.url);
        pic.setScale(Math.min(400 / pic.width, picH / pic.height));
        parts.push(pic);
        label.setY(h / 2 - textH / 2 - 8);
      }
      const gate = this.add.container(x, h / 4, parts).setSize(w, h).setScale(0.5);
      gate.info = info;
      if (mode === 'mouse') gate.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.catchItem(gate));
      return gate;
    }

    catchItem(gate) {
      if (this.scene.isPaused() || !this.items.includes(gate)) return;
      const good = gate.info.good;
      this.score += good ? 1 : -1;
      this.scoreText.setText('Очки: ' + this.score);
      const gates = this.items;
      this.items = [];
      this.fitHero('hero2');
      this.time.delayedCall(500, () => this.fitHero('hero1'));
      this.tweens.add({ targets: this.hero, x: gate.x, duration: 250 });
      const mark = this.add.text(gate.x, gate.y, good ? '✔ +1' : '✘ -1', { fontSize: '72px', color: '#ffffff' })
        .setOrigin(0.5).setStroke(good ? '#1e7a34' : '#b3261e', 12).setDepth(1);
      gates.forEach(g => { g.disableInteractive(); this.tweens.add({ targets: g, alpha: 0, duration: 400, onComplete: () => g.destroy() }); });
      this.time.delayedCall(700, () => mark.destroy());
    }

    update(time, delta) {
      if (this.over) return;
      for (const g of this.items) {
        g.y += this.speed * delta / 1000;
        g.setScale(Phaser.Math.Clamp(0.5 + g.y / 900, 0.5, 1)); // ворота приближаются
      }
      // добежал и не выбрал: очки не меняются
      if (this.items.length && this.items[0].y > 440) {
        this.items.forEach(g => g.destroy());
        this.items = [];
      }
      if (this.queue && !this.queue.length && !this.items.length) this.finish();
    }
  }

  phaserGame = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game-container',
    width: 1280,
    height: 720,
    backgroundColor: '#4a5519',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
    loader: { crossOrigin: 'anonymous' },
    scene: set.game === 'runner' ? RunScene : CatchScene
  });

  if (mode === 'voice') startVoice(words.map(w => w.text).filter(Boolean));
}

// Пауза: кнопка в игре или пробел на компьютере
function setPause(on) {
  document.getElementById('pause-btn').textContent = on ? 'Продолжить' : 'Пауза';
  document.getElementById('screen-game').classList.toggle('paused', on);
}

function togglePause() {
  const scene = phaserGame && phaserGame.scene.scenes[0];
  if (!scene || scene.over) return;
  const pause = !scene.scene.isPaused();
  if (pause) scene.scene.pause(); else scene.scene.resume();
  setPause(pause);
}

document.getElementById('pause-btn').addEventListener('click', e => {
  e.currentTarget.blur();
  togglePause();
});
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' || !phaserGame) return;
  e.preventDefault(); // чтобы пробел не нажимал другие кнопки и не прокручивал страницу
  if (!e.repeat) togglePause();
});

function stopGame() {
  setPause(false);
  stopVoice();
  if (phaserGame) {
    phaserGame.destroy(true);
    phaserGame = null;
  }
  window.heardWord = null;
}
