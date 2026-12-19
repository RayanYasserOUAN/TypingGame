/* Ratashooter — original browser typing game */
(function () {
  'use strict';

  const WORDS = window.SHOOTER_WORDS || { levels: [{ name: 'First Steps', words: ['cat', 'dog', 'sun', 'hat', 'cup', 'map'] }], bonus: ['wonderful', 'adventure'] };
  const LEVELS = WORDS.levels;
  const BONUS_WORDS = WORDS.bonus;
  const TOTAL_LEVELS = LEVELS.length;

  const HEROES = ['mochi', 'mint', 'berry'];
  const PREFS_KEY = 'ratashooter.prefs.v1';
  const STATS_KEY = 'ratashooter.stats.v1';

  // Pacing is tuned to seconds-per-letter, so longer words get proportionally more room.
  const DIFFICULTY = {
    easy:   { travel: 1.28, pace: 1.22, maxWords: -1 },
    normal: { travel: 1.00, pace: 1.00, maxWords: 0 },
    hard:   { travel: 0.84, pace: 0.84, maxWords: 1 }
  };

  const SCORE_PER_LETTER = 1;
  const BONUS_PER_LETTER = 4;
  const PERFECT_BONUS = 10;
  const BONUS_PERFECT_BONUS = 40;
  const STREAK_BONUS = 10;
  const BLAST_COST = 100;
  const BLAST_ZONE = 0.4; // blast reaches words in the lower 60% of the field
  const LEVEL_QUOTAS = [8, 9, 10, 11, 10, 11, 12, 13, 14, 15, 16, 18];
  const ENDLESS_QUOTA_START = 18;
  const ENDLESS_QUOTA_END = 22;
  const WORD_START_Y = -8;
  const COUNTDOWN_STEP = 0.64;
  const GO_DURATION = 0.58;
  const LEVEL_BANNER_TIME = 1.7;
  const ENDLESS_BANNER_TIME = 0.95;
  const BREACH_DELAY = 0.72;
  const FIRST_BONUS_AT = 4;

  const audio = window.ShooterAudio || { play: function () {}, setMuted: function () {}, isMuted: function () { return false; } };

  const $ = function (id) { return document.getElementById(id); };

  const shell = $('gameShell');
  const introScreen = $('introScreen');
  const playScreen = $('playScreen');
  const overScreen = $('overScreen');
  const playfield = $('playfield');
  const wordsLayer = $('wordsLayer');
  const fxLayer = $('fxLayer');
  const heroWrap = $('heroWrap');
  const heroArt = $('heroArt');
  const targetBeam = $('targetBeam');
  const countdownOverlay = $('countdownOverlay');
  const countdownText = $('countdownText');
  const levelBanner = $('levelBanner');
  const bannerKicker = $('bannerKicker');
  const bannerTitle = $('bannerTitle');
  const bannerSub = $('bannerSub');
  const bannerTimerFill = $('bannerTimerFill');
  const pauseOverlay = $('pauseOverlay');
  const pauseBtn = $('pauseBtn');
  const pauseIconUse = $('pauseIconUse');
  const blastBtn = $('blastBtn');
  const scoreText = $('scoreText');
  const scoreBox = scoreText.parentElement;
  const finalScore = $('finalScore');
  const finalStreak = $('finalStreak');
  const finalBonus = $('finalBonus');
  const finalCpm = $('finalCpm');
  const finalAccuracy = $('finalAccuracy');
  const speedNote = $('speedNote');
  const accuracyNote = $('accuracyNote');
  const overHero = $('overHero');
  const overTitle = $('overTitle');
  const overSub = $('overSub');
  const endlessBtn = $('endlessBtn');
  const playAgainBtn = $('playAgainBtn');
  const a11yStatus = $('a11yStatus');
  const typeCapture = $('typeCapture');
  const soundIconUse = $('soundIconUse');

  const G = {
    screen: 'intro',
    state: 'idle', // idle | countdown | playing | levelup | dying | over
    paused: false,
    hero: 'mochi',
    difficulty: 'normal',
    mode: 'normal', // normal | endless
    runTimed: false,
    level: 1,
    quota: 8,
    cleared: 0,
    score: 0,
    charge: 0,
    lastChargePct: -1,
    words: [],
    active: null,
    correctChars: 0,
    totalKeys: 0,
    streak: 0,
    bestStreak: 0,
    streakBonusApplied: 0,
    wordsCleared: 0,
    playTime: 0,
    spawnTimer: 0,
    nextGap: 0.45,
    totalSpawned: 0,
    spawnedThisLevel: 0,
    nextBonusAt: FIRST_BONUS_AT,
    stateTime: 0,
    countdownMark: '',
    fieldW: 0,
    fieldH: 0,
    hitY: 0,
    heroX: 0,
    heroTop: 0,
    muzzleY: 0,
    lean: 0,
    nextWordId: 1,
    wordBag: [],
    bonusBag: [],
    lastWord: '',
    lastKeyHandledAt: -1,
    endBonus: 0,
    blastsUsed: 0,
    levelReached: 1,
    bannerMode: 'level', // level | start
    bannerDuration: LEVEL_BANNER_TIME
  };

  /* ───────────── Small helpers ───────────── */
  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function sfx(name) {
    if (isMuted()) return;
    try { audio.play(name); } catch (err) { /* sound is optional */ }
  }

  function isMuted() {
    try { return !!audio.isMuted(); } catch (err) { return false; }
  }

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) { return fallback; }
  }

  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* storage is optional */ }
  }

  function loadStats() {
    const raw = loadJSON(STATS_KEY, {}) || {};
    return {
      bestScore: Number.isFinite(Number(raw.bestScore)) && Number(raw.bestScore) > 0 ? Math.floor(Number(raw.bestScore)) : 0,
      bestCpm: Number.isFinite(Number(raw.bestCpm)) && Number(raw.bestCpm) > 0 ? Number(raw.bestCpm) : 0,
      bestLevel: Number.isFinite(Number(raw.bestLevel)) && Number(raw.bestLevel) > 0 ? Math.floor(Number(raw.bestLevel)) : 0
    };
  }

  function savePrefs() {
    saveJSON(PREFS_KEY, { hero: G.hero, difficulty: G.difficulty });
  }

  function announce(text) {
    if (!a11yStatus) return;
    a11yStatus.textContent = '';
    window.setTimeout(function () { a11yStatus.textContent = text; }, 30);
  }

  function shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  function formatScore(n) {
    const s = String(Math.max(0, Math.floor(n)));
    return s.length < 7 ? '0'.repeat(7 - s.length) + s : s;
  }

  function restartAnimation(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  /* ───────────── Level tuning ───────────── */
  function levelParams(level) {
    const lv = level || G.level;
    const tier = Math.min(lv, TOTAL_LEVELS) - 1;
    const f = TOTAL_LEVELS > 1 ? tier / (TOTAL_LEVELS - 1) : 1;
    const extra = Math.max(0, lv - TOTAL_LEVELS);
    const endless = extra > 0;
    const shortScale = Math.min(extra, 12) / 12;
    const longScale = Math.min(extra, 24) / 24;
    const diff = DIFFICULTY[G.difficulty] || DIFFICULTY.normal;
    return {
      tier: tier,
      name: endless ? 'Endless' : LEVELS[tier].name,
      quota: endless
        ? Math.round(lerp(ENDLESS_QUOTA_START, ENDLESS_QUOTA_END, longScale))
        : (LEVEL_QUOTAS[tier] || 8 + Math.floor(tier / 2)),
      // Long, forgiving falls (like the original) paired with a per-letter spawn gap.
      travel: lerp(20.0, 11.0, f) * (endless ? lerp(1, 0.86, shortScale) : 1) * diff.travel,
      perChar: Math.max(0.26, lerp(0.62, 0.35, f) * (endless ? lerp(1, 0.86, longScale) : 1)) * diff.pace,
      minGap: Math.max(0.72, lerp(1.15, 0.85, f)) * diff.pace,
      maxWords: Math.max(2, Math.min(6, Math.round(lerp(2, 5, f)) + diff.maxWords))
    };
  }

  /* ───────────── Screens & preferences ───────────── */
  function showScreen(name) {
    G.screen = name;
    introScreen.hidden = name !== 'intro';
    playScreen.hidden = name !== 'play';
    overScreen.hidden = name !== 'over';
    shell.dataset.screen = name;
    if (name !== 'play' && document.activeElement === typeCapture) typeCapture.blur();
  }

  function focusCapture() {
    if (G.screen !== 'play') return;
    try { typeCapture.focus({ preventScroll: true }); } catch (err) { typeCapture.focus(); }
  }

  function updateSoundUI() {
    const muted = isMuted();
    soundIconUse.setAttribute('href', muted ? '#icon-sound-off' : '#icon-sound-on');
    const btn = $('soundBtn');
    btn.classList.toggle('is-muted', muted);
    btn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    btn.title = muted ? 'Sound is off' : 'Sound is on';
  }

  function updateIntroFoot() {
    const foot = $('introFoot');
    const stats = loadStats();
    if (stats.bestScore > 0) {
      foot.textContent = 'Best run: ' + stats.bestScore.toLocaleString('en-US') + ' pts · ' + Math.round(stats.bestCpm) + ' cpm';
    } else {
      foot.textContent = TOTAL_LEVELS + ' levels · Endless mode after';
    }
  }

  function updateHeroUI() {
    const choices = document.querySelectorAll('.hero-choice');
    for (let i = 0; i < choices.length; i++) {
      const btn = choices[i];
      const selected = btn.dataset.hero === G.hero;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-checked', selected ? 'true' : 'false');
      btn.tabIndex = selected ? 0 : -1;
    }
    const art = '<svg viewBox="0 0 160 160"><use href="#hero-' + G.hero + '"></use></svg>';
    heroArt.innerHTML = art;
    overHero.innerHTML = art;
    shell.dataset.hero = G.hero;
  }

  function chooseHero(id, withSound) {
    if (HEROES.indexOf(id) === -1 || G.hero === id) return;
    G.hero = id;
    updateHeroUI();
    savePrefs();
    if (withSound !== false) sfx('click');
  }

  function loadPrefs() {
    const prefs = loadJSON(PREFS_KEY, {}) || {};
    if (HEROES.indexOf(prefs.hero) !== -1) G.hero = prefs.hero;
    if (DIFFICULTY[prefs.difficulty]) G.difficulty = prefs.difficulty;
    const select = $('difficultySelect');
    select.value = G.difficulty;
  }

  /* ───────────── Field measurement ───────────── */
  function measureField() {
    const fr = playfield.getBoundingClientRect();
    const hr = heroWrap.getBoundingClientRect();
    G.fieldW = fr.width;
    G.fieldH = fr.height;
    G.heroX = hr.left - fr.left + hr.width / 2;
    G.heroTop = hr.top - fr.top;
    G.muzzleY = G.heroTop + hr.height * 0.13;
    G.hitY = Math.max(70, G.heroTop + hr.height * 0.17);
  }

  function onResize() {
    if (G.screen !== 'play') return;
    const oldW = G.fieldW, oldHit = G.hitY;
    measureField();
    if (!oldW || !oldHit) return;
    const ratioX = G.fieldW / oldW;
    const ratioY = G.hitY / oldHit;
    for (let i = 0; i < G.words.length; i++) {
      const w = G.words[i];
      w.baseX = clamp(w.baseX * ratioX, 8, Math.max(8, G.fieldW - w.width - 8));
      w.y *= ratioY;
      w.speed *= ratioY;
      positionWord(w);
    }
    if (G.active) updateBeam();
  }

  /* ───────────── Word lifecycle ───────────── */
  function drawWord(bonus) {
    if (bonus && BONUS_WORDS.length) {
      if (!G.bonusBag.length) G.bonusBag = shuffleInPlace(BONUS_WORDS.slice());
      return G.bonusBag.pop();
    }
    const tier = Math.min(G.level, TOTAL_LEVELS) - 1;
    if (!G.wordBag.length) {
      G.wordBag = shuffleInPlace(LEVELS[tier].words.slice());
      if (G.wordBag.length > 1 && G.wordBag[G.wordBag.length - 1] === G.lastWord) {
        const tmp = G.wordBag[0]; G.wordBag[0] = G.wordBag[G.wordBag.length - 1]; G.wordBag[G.wordBag.length - 1] = tmp;
      }
    }
    const word = G.wordBag.pop();
    G.lastWord = word;
    return word;
  }

  function buildWordEl(w) {
    const pill = document.createElement('div');
    pill.className = 'word-pill' + (w.bonus ? ' is-bonus' : '');
    pill.dataset.id = String(w.id);
    pill.dataset.word = w.word;

    const inner = document.createElement('span');
    inner.className = 'word-inner';

    if (w.bonus) {
      const tag = document.createElement('span');
      tag.className = 'bonus-tag';
      tag.textContent = '4× points';
      inner.appendChild(tag);
    }

    const text = document.createElement('span');
    text.className = 'word-text';
    w.chars = [];
    for (let i = 0; i < w.word.length; i++) {
      const ch = document.createElement('span');
      ch.className = 'ch';
      ch.textContent = w.word[i];
      text.appendChild(ch);
      w.chars.push(ch);
    }
    inner.appendChild(text);
    pill.appendChild(inner);
    return pill;
  }

  function spawnWord(p) {
    if (G.cleared + G.words.length >= G.quota) return p.minGap;

    const bonus = G.totalSpawned + 1 >= G.nextBonusAt;
    const word = drawWord(bonus);

    const w = {
      id: G.nextWordId++,
      word: word,
      bonus: bonus,
      typed: 0,
      mistakes: 0,
      x: 0, y: WORD_START_Y,
      baseX: 0,
      width: 0, height: 0,
      speed: 0,
      age: 0,
      wobbleAmp: 6 + Math.random() * 15,
      wobbleSpeed: 0.65 + Math.random() * 0.7,
      phase: Math.random() * Math.PI * 2,
      chars: [],
      el: null
    };

    w.el = buildWordEl(w);
    w.el.classList.add('is-spawning');
    wordsLayer.appendChild(w.el);
    window.setTimeout(function () { w.el.classList.remove('is-spawning'); }, 600);
    w.width = w.el.offsetWidth;
    w.height = w.el.offsetHeight;

    const maxX = Math.max(1, G.fieldW - w.width - 16);
    w.baseX = 8 + Math.random() * maxX;
    for (let attempt = 0; attempt < 9; attempt++) {
      const cand = 8 + Math.random() * maxX;
      let crowded = false;
      for (let i = 0; i < G.words.length; i++) {
        const o = G.words[i];
        if (o.y < 150 && Math.abs((cand + w.width / 2) - (o.baseX + o.width / 2)) < (w.width + o.width) / 2 + 14) {
          crowded = true;
          break;
        }
      }
      if (!crowded) { w.baseX = cand; break; }
    }

    const travel = p.travel * (bonus ? 1.24 : 1) * (0.94 + Math.random() * 0.12);
    w.speed = Math.max(1, (G.hitY - WORD_START_Y) / travel);
    w.x = w.baseX;

    G.words.push(w);
    G.spawnedThisLevel++;
    G.totalSpawned++;
    if (bonus) G.nextBonusAt = G.totalSpawned + 5 + Math.floor(Math.random() * 3);
    positionWord(w);

    const jitter = bonus ? 1.04 : 0.94 + Math.random() * 0.12;
    return Math.max(p.minGap, word.length * p.perChar * jitter);
  }

  function positionWord(w) {
    const t = clamp(w.y / Math.max(1, G.hitY), 0, 1);
    const drift = (G.heroX - w.width / 2 - w.baseX) * 0.12 * t;
    const sway = Math.sin(w.age * w.wobbleSpeed + w.phase) * w.wobbleAmp * (0.45 + 0.55 * t);
    w.x = clamp(w.baseX + drift + sway, 8, Math.max(8, G.fieldW - w.width - 8));
    w.el.style.transform = 'translate3d(' + w.x.toFixed(1) + 'px, ' + w.y.toFixed(1) + 'px, 0)';
  }

  function renderWord(w) {
    for (let i = 0; i < w.chars.length; i++) {
      w.chars[i].classList.toggle('is-done', i < w.typed);
    }
  }

  function clearWordsLayer() {
    wordsLayer.replaceChildren();
    fxLayer.replaceChildren();
    G.words.length = 0;
    G.active = null;
    hideBeam();
  }

  /* ───────────── Aiming, beams & bolts ───────────── */
  function updateBeam() {
    const w = G.active;
    if (!w) { hideBeam(); return; }
    const tx = w.x + w.width / 2;
    const ty = w.y + w.height / 2;
    const lean = clamp((tx - G.heroX) * 0.075, -11, 11);
    G.lean = lean;
    heroWrap.style.setProperty('--lean', lean.toFixed(1) + 'px');
    const mx = G.heroX + lean;
    const my = G.muzzleY;
    const dx = tx - mx;
    const dy = ty - my;
    const len = Math.max(16, Math.hypot(dx, dy));
    targetBeam.style.width = len.toFixed(1) + 'px';
    targetBeam.style.transform = 'translate3d(' + mx.toFixed(1) + 'px, ' + (my - 2).toFixed(1) + 'px, 0) rotate(' + Math.atan2(dy, dx).toFixed(4) + 'rad)';
  }

  function hideBeam() {
    targetBeam.classList.remove('is-on', 'is-bonus');
    G.lean = 0;
    heroWrap.style.setProperty('--lean', '0px');
  }

  function heroAnim(cls) {
    heroWrap.classList.remove('is-firing', 'is-blasting', 'is-hurt');
    void heroWrap.offsetWidth;
    heroWrap.classList.add(cls);
  }

  function activateWord(w) {
    G.active = w;
    w.el.classList.add('is-active');
    targetBeam.classList.add('is-on');
    targetBeam.classList.toggle('is-bonus', w.bonus);
    updateBeam();
  }

  function clearActive(removeVisual) {
    const w = G.active;
    if (!w) return;
    if (removeVisual) w.el.classList.remove('is-active');
    G.active = null;
    hideBeam();
  }

  function fireBolt(w) {
    const tx = w.x + w.width / 2;
    const ty = w.y + w.height / 2;
    const mx = G.heroX + G.lean;
    const my = G.muzzleY;
    const dx = tx - mx;
    const dy = ty - my;
    const len = Math.max(24, Math.hypot(dx, dy));
    const bolt = document.createElement('div');
    bolt.className = 'bolt' + (w.bonus ? ' is-bonus' : '');
    bolt.style.width = len.toFixed(1) + 'px';
    bolt.style.transform = 'translate3d(' + mx.toFixed(1) + 'px, ' + (my - 2).toFixed(1) + 'px, 0) rotate(' + Math.atan2(dy, dx).toFixed(4) + 'rad)';
    fxLayer.appendChild(bolt);
    window.setTimeout(function () { if (bolt.parentNode) bolt.parentNode.removeChild(bolt); }, 240);
    heroAnim('is-firing');
  }

  /* ───────────── Score, charge & HUD ───────────── */
  function addScore(points) {
    if (!points) return;
    G.score += points;
    scoreText.textContent = formatScore(G.score);
    scoreBox.classList.add('is-active');
    restartAnimation(scoreBox, 'is-bump');
  }

  function updateChargeUI() {
    const pct = Math.round(G.charge);
    if (pct !== G.lastChargePct) {
      G.lastChargePct = pct;
      blastBtn.style.setProperty('--charge', String(pct));
      blastBtn.classList.toggle('has-charge', pct > 0);
      blastBtn.classList.toggle('is-ready', pct >= 100);
      if (pct >= 100) blastBtn.classList.remove('is-denied');
      blastBtn.setAttribute('aria-label', pct >= 100 ? 'Blast wave ready — press Enter' : 'Blast wave — ' + pct + '% charged');
    }
  }

  function addCharge(points) {
    if (G.charge >= BLAST_COST) return;
    G.charge = Math.min(BLAST_COST, G.charge + points);
    updateChargeUI();
    if (G.charge >= BLAST_COST) {
      announce('Blast wave ready. Press Enter.');
    }
  }

  function updateProgressUI() {
    const q = Math.max(1, G.quota);
    const c = Math.min(G.cleared, q);
    progressFill.style.width = (c / q * 100) + '%';
    progressTrack.setAttribute('aria-valuenow', String(c));
    progressTrack.setAttribute('aria-valuemax', String(q));
    progressText.textContent = c + '/' + q;
  }

  function setupLevel() {
    const p = levelParams();
    G.quota = p.quota;
    G.cleared = 0;
    G.spawnedThisLevel = 0;
    G.wordBag = [];
    G.spawnTimer = 0;
    G.nextGap = 0.45;
    G.levelReached = Math.max(G.levelReached, G.level);
    $('levelBadge').textContent = G.level > TOTAL_LEVELS ? 'LV ' + G.level : 'LV ' + G.level;
    $('levelName').textContent = p.name;
    updateProgressUI();
  }

  /* ───────────── Visual effects ───────────── */
  function spawnExplosion(x, y, bonus, perfect) {
    const colors = bonus
      ? ['#ffd24a', '#ffb01f', '#fff1a8', '#ff9f1a', '#ff8a3d']
      : (perfect ? ['#35b9f2', '#7cdcff', '#b9edff', '#ffffff', '#5ed0ff'] : ['#74c9f0', '#a7ddf7', '#d6f1ff', '#ffffff']);
    const count = bonus ? 18 : (perfect ? 13 : 9);
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'particle' + (i % 3 === 0 ? ' is-square' : '');
      const ang = (Math.PI * 2 * i / count) + (Math.random() - 0.5) * 0.6;
      const dist = 26 + Math.random() * (bonus ? 64 : 42);
      p.style.left = (x - 3) + 'px';
      p.style.top = (y - 3) + 'px';
      p.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      p.style.setProperty('--dy', (Math.sin(ang) * dist).toFixed(1) + 'px');
      p.style.setProperty('--c', colors[i % colors.length]);
      p.style.setProperty('--size', (4 + Math.random() * 5).toFixed(1) + 'px');
      p.style.setProperty('--dur', (0.42 + Math.random() * 0.24).toFixed(2) + 's');
      p.style.setProperty('--rot', Math.round(Math.random() * 360) + 'deg');
      fxLayer.appendChild(p);
      window.setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 850);
    }
    const ring = document.createElement('div');
    ring.className = 'ring-burst';
    ring.style.left = x.toFixed(1) + 'px';
    ring.style.top = y.toFixed(1) + 'px';
    ring.style.setProperty('--c', bonus ? '#ffc43a' : (perfect ? '#36c2f5' : '#8ddcf8'));
    if (bonus) {
      ring.style.width = '38px'; ring.style.height = '38px'; ring.style.margin = '-19px 0 0 -19px'; ring.style.borderWidth = '4px';
    }
    fxLayer.appendChild(ring);
    window.setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 650);
  }

  function showPopup(x, y, amount, bonus, perfect) {
    const el = document.createElement('div');
    el.className = 'points-popup' + (bonus ? ' is-bonus' : '') + (perfect ? '' : ' is-plain');
    const strong = document.createElement('strong');
    strong.textContent = '+' + amount;
    el.appendChild(strong);
    if (perfect) {
      const note = document.createElement('span');
      note.className = 'popup-note';
      note.textContent = bonus ? 'Perfect! +40' : 'Perfect! +10';
      el.appendChild(note);
    }
    const half = 58;
    el.style.left = clamp(x, half, Math.max(half, G.fieldW - half)).toFixed(1) + 'px';
    el.style.top = clamp(y, 46, Math.max(46, G.fieldH - 66)).toFixed(1) + 'px';
    fxLayer.appendChild(el);
    window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1050);
  }

  function shakeWord(w) {
    restartAnimation(w.el, 'is-wrong');
  }

  /* ───────────── Destroying words ───────────── */
  function destroyWord(w, mode) {
    const idx = G.words.indexOf(w);
    if (idx === -1) return;
    G.words.splice(idx, 1);

    const cx = w.x + w.width / 2;
    const cy = w.y + w.height / 2;
    const wasActive = G.active === w;
    w.el.classList.remove('is-active', 'is-wrong');
    if (wasActive) clearActive(false);

    let amount = 0;
    let perfect = false;

    if (mode === 'typed') {
      const letterPts = (w.bonus ? BONUS_PER_LETTER : SCORE_PER_LETTER) * w.word.length;
      perfect = w.mistakes === 0;
      if (perfect) {
        const perfectPts = w.bonus ? BONUS_PERFECT_BONUS : PERFECT_BONUS;
        G.streak++;
        G.bestStreak = Math.max(G.bestStreak, G.streak);
        addScore(perfectPts);
        addCharge(perfectPts);
        amount = letterPts + perfectPts;
      } else {
        G.streak = 0;
        amount = letterPts;
      }
      G.wordsCleared++;
      G.cleared++;
      w.el.classList.add('is-dying');
      spawnExplosion(cx, cy, w.bonus, perfect);
      showPopup(cx, cy, amount, w.bonus, perfect);
      sfx(w.bonus ? 'bonus' : 'word');
    } else {
      // Blast wave: no points, no effect on the accuracy streak.
      G.wordsCleared++;
      G.cleared++;
      w.el.classList.add('is-dying');
      spawnExplosion(cx, cy, w.bonus, false);
    }

    const el = w.el;
    window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 380);
    updateProgressUI();

    if (mode === 'typed' && G.cleared >= G.quota) completeLevel();
  }

  /* ───────────── Typing input ───────────── */
  // Only mistakes on an active word count. Unmatched keys and Space are ignored, like the original.
  function registerMiss(word) {
    G.totalKeys++;
    word.mistakes++;
    shakeWord(word);
    G.streak = 0;
    sfx('wrong');
  }

  function handleChar(raw) {
    if (G.state !== 'playing' || G.paused) return;
    const str = String(raw);
    if (str === ' ') return;
    if (!G.runTimed) G.runTimed = true;

    let w = G.active;
    if (!w) {
      const ch = str.toLowerCase();
      if (!/^[a-z]$/.test(ch)) return;
      let best = null;
      for (let i = 0; i < G.words.length; i++) {
        const cand = G.words[i];
        if (cand.word[0] === ch && (!best || cand.y > best.y)) best = cand;
      }
      // A key that doesn't start any word is ignored: no penalty, no streak reset.
      if (!best) return;
      activateWord(best);
      w = best;
    }

    if (str.toLowerCase() === w.word[w.typed]) {
      w.typed++;
      G.totalKeys++;
      G.correctChars++;
      const pts = w.bonus ? BONUS_PER_LETTER : SCORE_PER_LETTER;
      addScore(pts);
      addCharge(pts);
      renderWord(w);
      updateBeam();
      fireBolt(w);
      sfx('shoot');
      if (w.typed >= w.word.length) destroyWord(w, 'typed');
    } else {
      registerMiss(w);
    }
  }

  /* ───────────── Blast wave ───────────── */
  function denyBlast() {
    restartAnimation(blastBtn, 'is-denied');
  }

  function tryBlast() {
    if (G.state !== 'playing' || G.paused) return;
    if (G.charge < BLAST_COST) { denyBlast(); return; }

    // The wave only reaches the lower 60% of the field; words near the top survive.
    const zoneTop = G.fieldH * BLAST_ZONE;
    const targets = G.words.filter(function (w) { return w.y >= zoneTop; });
    G.charge = 0;
    G.blastsUsed++;
    G.lastChargePct = -1;
    updateChargeUI();

    if (G.active && targets.indexOf(G.active) !== -1) clearActive(true);

    const flash = document.createElement('div');
    flash.className = 'blast-flash';
    fxLayer.appendChild(flash);
    window.setTimeout(function () { if (flash.parentNode) flash.parentNode.removeChild(flash); }, 650);

    const wave = document.createElement('div');
    wave.className = 'blast-wave';
    wave.style.top = (G.muzzleY - 64).toFixed(1) + 'px';
    fxLayer.appendChild(wave);
    window.setTimeout(function () { if (wave.parentNode) wave.parentNode.removeChild(wave); }, 800);

    restartAnimation(playfield, 'is-shaking');
    heroAnim('is-blasting');
    sfx('blast');

    for (let i = 0; i < targets.length; i++) destroyWord(targets[i], 'blast');

    if (targets.length) {
      announce('Blast wave! ' + targets.length + (targets.length === 1 ? ' word destroyed.' : ' words destroyed.'));
    } else {
      announce('Blast wave! No words were in range.');
    }
    if (G.cleared >= G.quota) completeLevel();
  }

  /* ───────────── Level flow ───────────── */
  function completeLevel() {
    if (G.state !== 'playing') return;

    const finished = G.level;
    const leftovers = G.words.slice();
    G.words.length = 0;
    clearActive(true);
    for (let i = 0; i < leftovers.length; i++) {
      const w = leftovers[i];
      w.el.classList.remove('is-active', 'is-wrong');
      w.el.classList.add('is-dying');
      const el = w.el;
      window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 380);
    }
    fxLayer.replaceChildren();
    updateProgressUI();
    G.paused = false;
    setPauseUI(false);

    // Clearing level 12 wins a normal run; the results screen offers Endless mode.
    if (finished >= TOTAL_LEVELS && G.mode !== 'endless') {
      finishGame('win');
      return;
    }

    G.state = 'levelup';
    G.stateTime = 0;
    G.bannerMode = 'level';
    G.bannerDuration = LEVEL_BANNER_TIME;
    bannerKicker.textContent = 'Level complete';
    bannerKicker.classList.remove('is-champion');
    bannerTitle.textContent = 'Next up: Level ' + (finished + 1);
    bannerSub.textContent = G.mode === 'endless' ? 'Endless mode' : levelParams(finished + 1).name;
    bannerTimerFill.style.width = '0%';
    levelBanner.hidden = false;
    sfx('levelup');
    announce('Level ' + finished + ' complete!');
  }

  function updateLevelUp(dt) {
    G.stateTime += dt;
    bannerTimerFill.style.width = (clamp(G.stateTime / Math.max(0.1, G.bannerDuration), 0, 1) * 100).toFixed(1) + '%';
    if (G.stateTime < G.bannerDuration) return;
    levelBanner.hidden = true;

    if (G.bannerMode === 'start') {
      G.bannerMode = 'level';
      G.state = 'playing';
      G.paused = false;
      focusCapture();
      announce('Endless mode. Level ' + G.level + '.');
      return;
    }

    G.level++;
    setupLevel();
    G.state = 'playing';
    G.paused = false;
    focusCapture();
    announce('Level ' + G.level + '. ' + levelParams().name + '.');
  }

  function clearField() {
    wordsLayer.replaceChildren();
    fxLayer.replaceChildren();
    G.words.length = 0;
    G.active = null;
    hideBeam();
    levelBanner.hidden = true;
    countdownOverlay.hidden = true;
    heroWrap.classList.remove('is-firing', 'is-blasting', 'is-hurt');
    playfield.classList.remove('is-shaking');
    shell.classList.remove('is-hit');
  }

  /* ───────────── Starting, winning & ending a run ───────────── */
  function startGame() {
    // Reset the run (preferences survive).
    G.mode = 'normal';
    G.runTimed = false;
    G.state = 'countdown';
    G.paused = false;
    G.level = 1;
    G.quota = 8;
    G.cleared = 0;
    G.score = 0;
    G.charge = 0;
    G.lastChargePct = -1;
    G.correctChars = 0;
    G.totalKeys = 0;
    G.streak = 0;
    G.bestStreak = 0;
    G.streakBonusApplied = 0;
    G.wordsCleared = 0;
    G.playTime = 0;
    G.spawnTimer = 0;
    G.nextGap = 0.45;
    G.totalSpawned = 0;
    G.spawnedThisLevel = 0;
    G.nextBonusAt = FIRST_BONUS_AT;
    G.stateTime = 0;
    G.countdownMark = '';
    G.nextWordId = 1;
    G.wordBag = [];
    G.bonusBag = [];
    G.lastWord = '';
    G.lastKeyHandledAt = -1;
    G.endBonus = 0;
    G.blastsUsed = 0;
    G.levelReached = 1;
    G.bannerMode = 'level';
    G.bannerDuration = LEVEL_BANNER_TIME;
    G.lean = 0;

    clearField();
    showScreen('play');
    measureField();
    updateHeroUI();
    setupLevel();

    scoreText.textContent = formatScore(0);
    scoreBox.classList.remove('is-active', 'is-bump');
    blastBtn.classList.remove('is-denied');
    updateChargeUI();
    setPauseUI(false);
    endlessBtn.hidden = true;
    playAgainBtn.classList.add('btn-primary');
    playAgainBtn.classList.remove('btn-ghost');

    countdownText.textContent = '3';
    countdownText.classList.remove('is-go');
    countdownOverlay.hidden = false;
    showCountdownMark('3');
    focusCapture();
    announce('Get ready.');
  }

  function showCountdownMark(label) {
    if (G.countdownMark === label) return;
    G.countdownMark = label;
    countdownText.textContent = label;
    countdownText.classList.toggle('is-go', label === 'GO!');
    countdownText.style.animation = 'none';
    void countdownText.offsetWidth;
    countdownText.style.animation = '';
    sfx(label === 'GO!' ? 'go' : 'countdown');
  }

  function updateCountdown(dt) {
    G.stateTime += dt;
    const idx = Math.floor(G.stateTime / COUNTDOWN_STEP);
    const label = idx < 3 ? String(3 - idx) : 'GO!';
    if (label !== G.countdownMark) showCountdownMark(label);
    if (G.stateTime >= COUNTDOWN_STEP * 3 + GO_DURATION) {
      countdownOverlay.hidden = true;
      G.state = 'playing';
      G.paused = false;
      G.spawnTimer = 0;
      G.nextGap = 0.4;
      focusCapture();
      announce('Level 1. Type the words to shoot them!');
    }
  }

  function updatePlaying(dt) {
    if (G.runTimed) G.playTime += dt;
    const p = levelParams();

    // Spawn next word once the gap has elapsed, the screen has room and the level still needs words.
    G.spawnTimer += dt;
    const hasRoom = G.words.length < p.maxWords;
    const needsWords = G.cleared + G.words.length < G.quota;
    if (G.spawnTimer >= G.nextGap && hasRoom && needsWords) {
      G.nextGap = spawnWord(p);
      G.spawnTimer = 0;
    }

    // Advance words and check whether any of them reached the hero.
    for (let i = G.words.length - 1; i >= 0; i--) {
      const w = G.words[i];
      w.age += dt;
      w.y += w.speed * dt;
      positionWord(w);
      if (w.y + w.height >= G.hitY) {
        onWordReachedHero(w);
        return;
      }
    }
    if (G.active) updateBeam();
  }

  function onWordReachedHero(w) {
    if (G.state !== 'playing') return;
    G.state = 'dying';
    G.stateTime = 0;
    G.paused = false;

    const wasActive = G.active === w;
    w.el.classList.remove('is-active');
    w.el.classList.add('is-breach');
    if (wasActive) clearActive(false);
    else hideBeam();

    heroAnim('is-hurt');
    restartAnimation(shell, 'is-hit');
    sfx('wrong');
    announce('A word reached your hero!');
  }

  function updateDying(dt) {
    G.stateTime += dt;
    if (G.stateTime >= BREACH_DELAY) finishGame('breach');
  }

  function formatAccuracy(value) {
    const rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function finishGame(reason) {
    const isWin = reason === 'win';
    const cpm = G.playTime > 0 ? Math.round(G.correctChars / G.playTime * 60) : 0;
    const accuracy = G.totalKeys > 0 ? (G.correctChars / G.totalKeys * 100) : 0;

    // Accuracy-streak bonus: 10 x the best perfect-word streak, banked once per run.
    const bonus = Math.max(0, G.bestStreak * STREAK_BONUS - G.streakBonusApplied);
    G.endBonus = bonus;
    if (bonus > 0) {
      G.score += bonus;
      G.streakBonusApplied += bonus;
    }

    const stats = loadStats();
    const prevCpm = stats.bestCpm;
    const prevScore = stats.bestScore;
    const isCpmRecord = G.correctChars > 0 && cpm > prevCpm;
    const isScoreRecord = G.score > 0 && G.score > prevScore;

    stats.bestCpm = Math.max(prevCpm, cpm);
    stats.bestScore = Math.max(prevScore, G.score);
    stats.bestLevel = Math.max(stats.bestLevel, G.level);
    saveJSON(STATS_KEY, stats);

    finalScore.textContent = G.score.toLocaleString('en-US');
    finalStreak.textContent = 'Accuracy streak: ' + G.bestStreak + (G.bestStreak === 1 ? ' word' : ' words');
    finalBonus.hidden = bonus <= 0;
    finalBonus.textContent = bonus > 0 ? 'Includes +' + bonus + ' accuracy-streak bonus' : '';
    finalCpm.textContent = cpm.toLocaleString('en-US');
    finalAccuracy.textContent = formatAccuracy(accuracy);

    overTitle.textContent = isWin ? 'You won!' : 'Game over';
    overSub.textContent = isWin
      ? 'All ' + TOTAL_LEVELS + ' levels cleared · Endless mode available'
      : 'Level ' + G.level + ' · ' + G.wordsCleared + (G.wordsCleared === 1 ? ' word' : ' words') + ' cleared';

    endlessBtn.hidden = !isWin;
    playAgainBtn.classList.toggle('btn-primary', !isWin);
    playAgainBtn.classList.toggle('btn-ghost', isWin);

    speedNote.classList.toggle('is-record', isCpmRecord);
    if (isCpmRecord) speedNote.textContent = 'New record!';
    else if (prevCpm > 0) speedNote.textContent = 'Personal best: ' + prevCpm + ' cpm';
    else speedNote.textContent = G.correctChars > 0 ? 'Keep typing to set a record' : 'Type some words first';

    accuracyNote.classList.remove('is-record');
    if (accuracy >= 100) accuracyNote.textContent = 'Flawless!';
    else if (accuracy >= 97.5) accuracyNote.textContent = 'Sharp shooting!';
    else if (accuracy >= 88) accuracyNote.textContent = 'Nice and precise';
    else if (accuracy >= 75) accuracyNote.textContent = 'A little more focus';
    else accuracyNote.textContent = 'Accuracy is the key';

    G.state = 'over';
    setPauseUI(false);
    showScreen('over');
    sfx(isScoreRecord || isCpmRecord ? 'record' : (isWin ? 'levelup' : 'gameover'));
    announce((isWin ? 'You won! ' : 'Game over. ') + G.score + ' points. ' + finalStreak.textContent + '.');
    const focusTarget = isWin ? endlessBtn : playAgainBtn;
    window.setTimeout(function () { focusTarget.focus({ preventScroll: true }); }, 80);
  }

  function resumeEndless() {
    if (G.screen !== 'over' || G.mode === 'endless') return;
    G.mode = 'endless';
    G.level = TOTAL_LEVELS + 1;
    G.paused = false;
    G.runTimed = false;
    G.state = 'levelup';
    G.stateTime = 0;
    G.bannerMode = 'start';
    G.bannerDuration = ENDLESS_BANNER_TIME;

    clearField();
    showScreen('play');
    measureField();
    updateHeroUI();
    setupLevel(); // per-level counters only; score, charge, time and accuracy carry over

    scoreText.textContent = formatScore(G.score);
    scoreBox.classList.add('is-active');
    G.lastChargePct = -1;
    updateChargeUI();
    setPauseUI(false);

    bannerKicker.textContent = 'Endless mode';
    bannerKicker.classList.add('is-champion');
    bannerTitle.textContent = 'Level ' + G.level;
    bannerSub.textContent = 'The words never stop — how long can you last?';
    bannerTimerFill.style.width = '0%';
    levelBanner.hidden = false;
    sfx('levelup');
    announce('Endless mode. Level ' + G.level + '.');
    focusCapture();
  }

  function goIntro() {
    clearField();
    G.state = 'idle';
    G.paused = false;
    setPauseUI(false);
    updateHeroUI();
    updateIntroFoot();
    showScreen('intro');
    $('playBtn').focus({ preventScroll: true });
  }

  /* ───────────── Pause ───────────── */
  function setPauseUI(paused) {
    pauseOverlay.hidden = !paused;
    pauseIconUse.setAttribute('href', paused ? '#icon-play' : '#icon-pause');
    pauseBtn.setAttribute('aria-label', paused ? 'Resume game' : 'Pause game');
    pauseBtn.title = paused ? 'Resume (Esc)' : 'Pause (Esc)';
  }

  function setPaused(paused) {
    if (G.state !== 'playing' && G.state !== 'countdown') return;
    if (G.paused === paused) return;
    G.paused = paused;
    setPauseUI(paused);
    if (paused) {
      announce('Paused.');
      window.setTimeout(function () {
        if (G.paused) $('resumeBtn').focus({ preventScroll: true });
      }, 20);
    } else {
      focusCapture();
    }
  }

  /* ───────────── Input events ───────────── */
  function onKeyDown(e) {
    if (G.screen !== 'play') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (G.state === 'playing' || (G.state === 'countdown' && G.paused)) {
      if (G.paused) {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (!e.repeat) setPaused(false);
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (!e.repeat) setPaused(true);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) tryBlast();
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        return;
      }
      if (e.key.length === 1) {
        e.preventDefault();
        if (!e.repeat) {
          G.lastKeyHandledAt = performance.now();
          handleChar(e.key);
        }
      }
      return;
    }

    // Pausing during the countdown is allowed with Escape, but typing waits for GO.
    if (G.state === 'countdown' && e.key === 'Escape') {
      e.preventDefault();
      if (!e.repeat) setPaused(true);
    }
  }

  function onVirtualInput(e) {
    const value = typeCapture.value;
    typeCapture.value = '';
    if (G.state !== 'playing' || G.paused) return;
    if (performance.now() - G.lastKeyHandledAt < 60) return;

    if (e.inputType === 'deleteContentBackward') return;
    if (e.inputType === 'insertLineBreak') {
      tryBlast();
      return;
    }
    if (!value) return;
    for (let i = 0; i < value.length; i++) {
      const ch = value[i];
      if (ch === '\n' || ch === '\r') tryBlast();
      else handleChar(ch);
    }
  }

  /* ───────────── Wiring ───────────── */
  function bindEvents() {
    $('soundBtn').addEventListener('click', function () {
      const next = !isMuted();
      try { audio.setMuted(next); } catch (err) { /* ignore */ }
      updateSoundUI();
      if (!next) sfx('click');
    });

    $('heroPicker').addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('.hero-choice') : null;
      if (btn) chooseHero(btn.dataset.hero);
    });

    $('heroPicker').addEventListener('keydown', function (e) {
      let dir = 0;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') dir = 1;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') dir = -1;
      if (!dir) return;
      e.preventDefault();
      const cur = HEROES.indexOf(G.hero);
      const next = (cur + dir + HEROES.length) % HEROES.length;
      chooseHero(HEROES[next]);
      const btn = document.querySelector('.hero-choice[data-hero="' + HEROES[next] + '"]');
      if (btn) btn.focus();
    });

    $('difficultySelect').addEventListener('change', function (e) {
      const val = e.target.value;
      if (!DIFFICULTY[val]) return;
      G.difficulty = val;
      savePrefs();
      sfx('click');
    });

    $('playBtn').addEventListener('click', function () { sfx('click'); startGame(); });
    endlessBtn.addEventListener('click', function () { sfx('click'); resumeEndless(); });
    playAgainBtn.addEventListener('click', function () { sfx('click'); startGame(); });
    $('changeHeroBtn').addEventListener('click', function () { sfx('click'); goIntro(); });
    $('restartBtn').addEventListener('click', function () { sfx('click'); startGame(); });
    $('pauseRestartBtn').addEventListener('click', function () { sfx('click'); startGame(); });

    $('resumeBtn').addEventListener('click', function () { sfx('click'); setPaused(false); });

    pauseBtn.addEventListener('click', function () {
      if (G.state !== 'playing' && G.state !== 'countdown') return;
      const next = !G.paused;
      setPaused(next);
      if (!next) sfx('click');
    });

    blastBtn.addEventListener('click', function () {
      if (G.state === 'playing' && !G.paused) {
        tryBlast();
        focusCapture();
      }
    });

    playfield.addEventListener('pointerdown', function (e) {
      if (G.state !== 'countdown' || G.paused) return;
      if (e.target && e.target.closest && e.target.closest('button')) return;
      focusCapture();
    });

    // Keep keyboard focus on the capture field during play without blocking buttons.
    playScreen.addEventListener('pointerup', function (e) {
      if (G.state !== 'playing' || G.paused) return;
      if (e.target && e.target.closest && e.target.closest('button')) return;
      focusCapture();
    });

    window.addEventListener('keydown', onKeyDown);
    typeCapture.addEventListener('input', onVirtualInput);
    window.addEventListener('resize', onResize);

    window.addEventListener('blur', function () {
      if ((G.state === 'playing' || G.state === 'countdown') && !G.paused) setPaused(true);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && (G.state === 'playing' || G.state === 'countdown') && !G.paused) setPaused(true);
    });

    heroArt.addEventListener('animationend', function (e) {
      if (e.target !== heroArt) return;
      if (e.animationName === 'heroFire') heroWrap.classList.remove('is-firing');
      else if (e.animationName === 'heroBlast') heroWrap.classList.remove('is-blasting');
      else if (e.animationName === 'heroHurt') heroWrap.classList.remove('is-hurt');
    });
    shell.addEventListener('animationend', function (e) {
      if (e.target === shell && e.animationName === 'shellShake') shell.classList.remove('is-hit');
    });
    playfield.addEventListener('animationend', function (e) {
      if (e.target === playfield && e.animationName === 'fieldShake') playfield.classList.remove('is-shaking');
    });
    blastBtn.addEventListener('animationend', function (e) {
      if (e.target === blastBtn && e.animationName === 'denied') blastBtn.classList.remove('is-denied');
    });
  }

  /* ───────────── Main loop ───────────── */
  let lastFrame = 0;
  function frame(now) {
    const dt = lastFrame ? Math.min(0.05, Math.max(0, (now - lastFrame) / 1000)) : 0;
    lastFrame = now;
    if (!G.paused) {
      if (G.state === 'countdown') updateCountdown(dt);
      else if (G.state === 'playing') updatePlaying(dt);
      else if (G.state === 'levelup') updateLevelUp(dt);
      else if (G.state === 'dying') updateDying(dt);
    }
    window.requestAnimationFrame(frame);
  }

  function init() {
    loadPrefs();
    updateSoundUI();
    updateHeroUI();
    updateIntroFoot();
    bindEvents();
    showScreen('intro');
    window.requestAnimationFrame(frame);
  }

  init();
})();
