// =====================================================================
// Duckling's Journey - 사운드 (Web Audio 합성: 외부 음원 파일 없음)
// =====================================================================
const Sfx = (() => {
  let ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
  let muted = false, musicOn = true;
  try { muted = localStorage.getItem('duckwaterway.muted') === '1'; } catch (e) {}
  try { musicOn = localStorage.getItem('duckwaterway.music') !== '0'; } catch (e) {}

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.2 : 0; musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  function quack(pitch = 1) {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let k = 0; k < 2; k++) {
      const t0 = t + k * 0.13;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(620 * pitch, t0);
      o.frequency.exponentialRampToValueAtTime(380 * pitch, t0 + 0.11);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300 * pitch; f.Q.value = 2.5;
      const g = ctx.createGain(); env(g, t0, 0.01, 0.35, 0.11);
      o.connect(f); f.connect(g); g.connect(sfxBus);
      o.start(t0); o.stop(t0 + 0.15);
    }
  }

  // 🪂 물길 밖으로 떨어짐: 낮은 '꽈악~' 한 번 + 아래로 미끄러지는 '휘이잉~' 휘파람 + 바람 소리
  //    (짧고 높은 2연타 꽥은 메신저 알림음처럼 들려서 따로 만듦)
  function fallOff() {
    if (!ctx) return;
    const t = ctx.currentTime;
    {   // 꽈악~ (한 번, 낮고 길게)
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(430, t);
      o.frequency.exponentialRampToValueAtTime(250, t + 0.26);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 950; f.Q.value = 2;
      const g = ctx.createGain(); env(g, t, 0.015, 0.3, 0.26);
      o.connect(f); f.connect(g); g.connect(sfxBus);
      o.start(t); o.stop(t + 0.32);
    }
    {   // 휘이잉~ (위에서 아래로 미끄러지는 휘파람, 살짝 떨림)
      const t0 = t + 0.08, d = 0.75;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(1150, t0);
      o.frequency.exponentialRampToValueAtTime(240, t0 + d);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 9;
      const lg = ctx.createGain(); lg.gain.value = 22;
      lfo.connect(lg); lg.connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.13, t0 + 0.06);
      g.gain.setValueAtTime(0.13, t0 + d * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(sfxBus);
      o.start(t0); lfo.start(t0); o.stop(t0 + d + 0.05); lfo.stop(t0 + d + 0.05);
    }
    noise(t + 0.05, 0.7, 500, 0.7, 0.07, 'lowpass');   // 쉬이~ 바람
  }

  function noise(t, dur, freq, q, peak, type = 'bandpass', bus = sfxBus) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); env(g, t, 0.003, peak, dur);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t); s.stop(t + dur + 0.05);
  }

  function splash(vol = 0.25) { if (ctx) noise(ctx.currentTime, 0.12, 1800, 0.8, vol); }

  function bump() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.08);
    const g = ctx.createGain(); env(g, t, 0.003, 0.4, 0.09);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.12);
    noise(t, 0.08, 1500, 1, 0.12);
  }

  function duckBump() {   // 🐥 오리끼리 콩: 고무오리처럼 말랑한 '뽀잉' + 작은 물소리 (벽 부딪힘과 다르게)
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(760, t + 0.05); o.frequency.exponentialRampToValueAtTime(520, t + 0.13);
    const g = ctx.createGain(); env(g, t, 0.005, 0.16, 0.13);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.18);
    noise(t + 0.02, 0.07, 2400, 0.9, 0.05);
  }

  function plop() { // 퐁당
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.22);
    const g = ctx.createGain(); env(g, t, 0.005, 0.6, 0.25);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.3);
    noise(t + 0.02, 0.45, 900, 0.6, 0.35, 'lowpass');
  }

  function balloon(k = 0) { // 🎈 풍선을 건드림: 뿅! 하고 위로 올라가는 소리 (k = 몇 번째인지 → 점점 높게)
    if (!ctx) return;
    const t = ctx.currentTime, b = 1 + k * 0.06;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(420 * b, t); o.frequency.exponentialRampToValueAtTime(1500 * b, t + 0.28);
    const g = ctx.createGain(); env(g, t, 0.005, 0.35, 0.3);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.35);
    tone(1320 * b, t + 0.12, 0.18, 'triangle', 0.12);
  }
  function gate() { // 🚪 출구가 열림: 덜컹 + 반짝 화음
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(t, 0.35, 260, 0.8, 0.4, 'lowpass');
    [523, 659, 784, 1047].forEach((f, i) => tone(f, t + 0.15 + i * 0.09, 0.3, 'triangle', 0.2));
  }

  function tone(freq, t, dur, type = 'triangle', peak = 0.3, bus = sfxBus) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain(); env(g, t, 0.01, peak, dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }

  function win() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) =>
      tone(f, t + i * 0.11, i === 5 ? 0.6 : 0.18, 'triangle', 0.28));
  }

  function fail() {
    if (!ctx) return;
    const t = ctx.currentTime + 0.25;
    [392, 349.23, 311.13].forEach((f, i) => tone(f, t + i * 0.16, 0.22, 'triangle', 0.18));
  }

  function coin() { // 🪙 코인: 짧게 띠링
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(1318.5, t, 0.08, 'square', 0.07); tone(1975.5, t + 0.06, 0.16, 'square', 0.07);
  }

  function heal() { // 하트 +1: 따뜻하게 올라가는 소리
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.07, 0.22, 'sine', 0.22));
  }

  function power() { // 방패 아이템: 위로 올라가는 반짝 소리
    if (!ctx) return;
    const t = ctx.currentTime;
    [659.25, 880, 1174.66, 1567.98].forEach((f, i) => tone(f, t + i * 0.06, 0.16, 'square', 0.12));
    tone(2093, t + 0.26, 0.3, 'sine', 0.15);
  }

  // 🐦 까마귀 울음: "까악! 까악! 까아악~" 진짜 까마귀처럼 목이 쉰 듯 거칠고 코맹맹이 소리
  //   · 'ㄲ': 울음마다 맨 앞에 아주 짧은 '탁' 하는 숨소리
  //   · 목소리: 톱니파(기본음) + 반 옥타브 아래 사각파(까마귀 특유의 '갈라지는' 소리, 가운데서 가장 거칠게) + 쉰 목 바람 소리
  //   · 음 높이와 크기가 불규칙하게 미세하게 떨려서 기계음 같지 않음
  //   · 입 모양 공명이 '까 → 아 → 악' 으로 움직임 (열렸다가 끝에 닫히며 뚝 끊김)
  //   · 하늘에서 울리는 듯 아주 짧은 울림(잔향)
  let crowShaper = null, crowVerb = null;
  function crowReverb() {   // 짧게 퍼지는 울림: 잡음이 빠르게 사그라드는 충격 응답
    if (crowVerb) return crowVerb;
    const len = Math.floor(ctx.sampleRate * 0.7), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) { const x = i / ctx.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-x * 7) * (x < 0.012 ? x / 0.012 : 1); } }
    const cv = ctx.createConvolver(); cv.buffer = ir;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;   // 울림은 부드럽게
    const g = ctx.createGain(); g.gain.value = 0.22;
    cv.connect(lp); lp.connect(g); g.connect(sfxBus);
    return (crowVerb = cv);
  }
  function slowNoise(rate, cutoff, depth, target, t0, end) {   // 천천히 출렁이는 불규칙한 값 → target(오디오 파라미터)에 더함
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = rate; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    const g = ctx.createGain(); g.gain.value = depth; s.connect(f); f.connect(g); g.connect(target);
    s.start(t0, Math.random() * 0.5); s.stop(end);
  }
  function crowCaw(t0, dur, p, vol) {
    const end = t0 + dur + 0.05, f0 = 560 * p;
    // 음 높이: 짧게 올라갔다가 → 끝으로 갈수록 내려감
    const pitch = (param, k) => {
      param.setValueAtTime(f0 * 0.9 * k, t0); param.linearRampToValueAtTime(f0 * 1.08 * k, t0 + 0.04);
      param.linearRampToValueAtTime(f0 * 1.0 * k, t0 + dur * 0.55); param.exponentialRampToValueAtTime(f0 * 0.72 * k, t0 + dur);
    };
    const mix = ctx.createGain(); mix.gain.value = 1;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; pitch(o.frequency, 1); o.connect(mix);
    const sub = ctx.createOscillator(); sub.type = 'square'; pitch(sub.frequency, 0.5);
    const sg = ctx.createGain(); sub.connect(sg); sg.connect(mix);   // 갈라지는 소리: 가운데서 가장 거칠고 끝은 덜 거칠게
    sg.gain.setValueAtTime(0.12, t0); sg.gain.linearRampToValueAtTime(0.38, t0 + dur * 0.4); sg.gain.linearRampToValueAtTime(0.18, t0 + dur);
    slowNoise(0.08, 35, f0 * 0.035, o.frequency, t0, end);    // 음 높이 미세 떨림
    slowNoise(0.08, 35, f0 * 0.0175, sub.frequency, t0, end);
    const rasp = ctx.createBufferSource(); rasp.buffer = noiseBuf; rasp.loop = true; rasp.playbackRate.value = 0.9 + Math.random() * 0.2;   // 쉰 목 바람
    const rf = ctx.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 1600; rf.Q.value = 0.9;
    const rg = ctx.createGain(); rg.gain.value = 0.5; rasp.connect(rf); rf.connect(rg); rg.connect(mix);
    if (!crowShaper) { const n = 512, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * 2.4); } crowShaper = c; }
    const ws = ctx.createWaveShaper(); ws.curve = crowShaper; ws.oversample = '2x'; mix.connect(ws);   // 살짝 찌그러뜨려 거칠게
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 450; ws.connect(hp);
    const outG = ctx.createGain(); outG.gain.value = 1;
    // 입 모양 공명: 까(조금 닫힘) → 아(활짝) → 악(닫히며 낮아짐)
    [[1150, 4, 1], [2050, 5, 0.65], [3000, 6, 0.22]].forEach(([fr, q, a], k) => {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      const F = fr * (0.97 + p * 0.03), close = k === 0 ? 0.68 : 0.82;
      bp.frequency.setValueAtTime(F * 0.85, t0); bp.frequency.linearRampToValueAtTime(F * 1.04, t0 + 0.06);
      bp.frequency.setValueAtTime(F, t0 + dur * 0.7); bp.frequency.exponentialRampToValueAtTime(F * close, t0 + dur);
      const bg = ctx.createGain(); bg.gain.value = a; hp.connect(bp); bp.connect(bg); bg.connect(outG);
    });
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200; outG.connect(lp);
    // 크기: 톡 쏘듯 시작 → 유지 → 끝에서 '악' 하고 뚝 끊김. 그 위에 불규칙한 흔들림(곱으로 → 조용할 땐 조용하게)
    const g = ctx.createGain(), g2 = ctx.createGain(); g2.gain.value = 1; lp.connect(g); g.connect(g2);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.setValueAtTime(vol, t0 + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(vol * 0.6, t0 + dur * 0.88);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    slowNoise(0.03, 30, 0.5, g2.gain, t0, end);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;   // 울음마다 살짝 다른 자리에서 들림
    const out = pan || ctx.createGain(); if (pan) pan.pan.value = (Math.random() - 0.5) * 0.4;
    g2.connect(out); out.connect(sfxBus); out.connect(crowReverb());
    // 'ㄲ': 맨 앞 아주 짧은 숨 터지는 소리
    const k = ctx.createBufferSource(); k.buffer = noiseBuf;
    const kf = ctx.createBiquadFilter(); kf.type = 'bandpass'; kf.frequency.value = 2600; kf.Q.value = 1.2;
    const kg = ctx.createGain(); kg.gain.setValueAtTime(0.0001, t0 - 0.012); kg.gain.exponentialRampToValueAtTime(vol * 0.7, t0 - 0.006); kg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.012);
    k.connect(kf); kf.connect(kg); kg.connect(out); k.start(t0 - 0.012, Math.random() * 0.4); k.stop(t0 + 0.02);
    [o, sub, rasp].forEach(s => s.start(t0)); [o, sub, rasp].forEach(s => s.stop(end));
  }
  function crow() {
    if (!ctx) return;
    const t = ctx.currentTime + 0.02, j = () => 1 + (Math.random() - 0.5) * 0.06;   // 들을 때마다 조금씩 다르게
    crowCaw(t, 0.27 * j(), 1.0 * j(), 0.6);
    crowCaw(t + 0.4 * j(), 0.25 * j(), 1.03 * j(), 0.54);
    crowCaw(t + 0.8, 0.42, 0.9 * j(), 0.57);   // 마지막은 조금 낮고 길게
    for (let k = 0; k < 3; k++) {   // 휙 휙: 날갯짓 바람 (부드럽게 부풀었다 사라짐)
      const t0 = t + 1.3 + k * 0.17, s = ctx.createBufferSource(); s.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8;
      f.frequency.setValueAtTime(450, t0); f.frequency.exponentialRampToValueAtTime(900, t0 + 0.06); f.frequency.exponentialRampToValueAtTime(400, t0 + 0.15);   // 휙 하고 스치는 느낌
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.2 - k * 0.04, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
      s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t0, Math.random() * 0.4); s.stop(t0 + 0.17);
    }
  }

  function eagle() { // 🦅 독수리 울음: 끼이이야아~ (높게 떨리다 내려감) + 날갯짓 바람
    if (!ctx) return;
    const t = ctx.currentTime;
    [[0, 1], [0.42, 0.85]].forEach(([d, p]) => {
      const t0 = t + d, dur = 0.55;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(2300 * p, t0);
      o.frequency.linearRampToValueAtTime(2900 * p, t0 + 0.08);
      o.frequency.exponentialRampToValueAtTime(1500 * p, t0 + dur);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 38;   // 목 떨림
      const lg = ctx.createGain(); lg.gain.value = 140 * p; lfo.connect(lg); lg.connect(o.frequency);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600 * p; f.Q.value = 3;
      const g = ctx.createGain(); env(g, t0, 0.03, 0.22, dur);
      o.connect(f); f.connect(g); g.connect(sfxBus);
      o.start(t0); o.stop(t0 + dur + 0.05); lfo.start(t0); lfo.stop(t0 + dur + 0.05);
    });
    for (let k = 0; k < 3; k++) noise(t + 0.9 + k * 0.22, 0.14, 420, 0.7, 0.18, 'lowpass');   // 퍼덕 퍼덕
  }

  function gravel() { // 🪨 자갈 위: 자글자글
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let k = 0; k < 3; k++) noise(t + k * 0.035 + Math.random() * 0.02, 0.03, 2200 + Math.random() * 1800, 1.2, 0.09 + Math.random() * 0.05);
  }

  function clack() { // 🚃 기차 레일 이음매: 덜컹 (낮은 쿵 + 쇠 딸깍)
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(t, 0.05, 260, 1.2, 0.22, 'lowpass');
    noise(t + 0.06, 0.03, 3200, 4, 0.08);
  }

  function lurk() { // 🫧 물속 천적이 다가올 때: 낮게 웅~ 하는 물속 울림 + 보글보글
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(52, t + 1.1);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 1.25);
    for (let k = 0; k < 6; k++) {   // 보글
      const t0 = t + 0.1 + k * 0.14 + Math.random() * 0.05, b = ctx.createOscillator(); b.type = 'sine';
      const f0 = 380 + Math.random() * 260; b.frequency.setValueAtTime(f0, t0); b.frequency.exponentialRampToValueAtTime(f0 * 2.2, t0 + 0.06);
      const bg = ctx.createGain(); env(bg, t0, 0.005, 0.07, 0.06); b.connect(bg); bg.connect(sfxBus); b.start(t0); b.stop(t0 + 0.09);
    }
  }
  function pinch() { // 🦀 꽃게 집게: 찰칵찰칵 (높은 가위 소리 두 번)
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const dt of [0, 0.11]) {
      const o = ctx.createOscillator(); o.type = 'square';
      o.frequency.setValueAtTime(2600, t + dt); o.frequency.exponentialRampToValueAtTime(700, t + dt + 0.04);
      const g = ctx.createGain(); env(g, t + dt, 0.002, 0.16, 0.05);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 2;
      o.connect(f); f.connect(g); g.connect(sfxBus); o.start(t + dt); o.stop(t + dt + 0.07);
      noise(t + dt, 0.025, 4200, 3, 0.07);
    }
  }

  function chomp() { // 🐊 튀어올라 덥석: 촤악(물) + 딱!(턱) + 쿵
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(t, 0.28, 1400, 0.7, 0.35);                 // 물을 박차고 튀어오르는 촤악
    const c = ctx.createOscillator(); c.type = 'square';   // 턱이 딱! 닫힘
    c.frequency.setValueAtTime(900, t + 0.2); c.frequency.exponentialRampToValueAtTime(180, t + 0.26);
    const cg = ctx.createGain(); env(cg, t + 0.2, 0.002, 0.22, 0.06);
    const cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 1200; cf.Q.value = 1.5;
    c.connect(cf); cf.connect(cg); cg.connect(sfxBus); c.start(t + 0.2); c.stop(t + 0.3);
    tone(95, t + 0.21, 0.18, 'sine', 0.3);           // 쿵
  }
  function swoop() { // 🦅 덮칠 때: 휘익 + 퍽
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.3);
    const g = ctx.createGain(); env(g, t, 0.15, 0.35, 0.2);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + 0.5);
  }

  function whoosh() { // 소용돌이: 휘이잉
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1400, t + 0.25); f.frequency.exponentialRampToValueAtTime(400, t + 0.55);
    const g = ctx.createGain(); env(g, t, 0.05, 0.4, 0.5);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + 0.6);
  }

  function click() { if (ctx) tone(880, ctx.currentTime, 0.06, 'sine', 0.15); }
  function stretch(k = 0) { // 🎯 새총 고무줄 당기는 소리: 팽팽할수록 높게 끼익
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(180 + k * 420, t, 0.08, 'sawtooth', 0.05); tone(360 + k * 840, t, 0.06, 'triangle', 0.06);
  }
  function boing() { // 🌸 꽃 트램펄린: 통~ (낮은 음에서 높이 휙)
    if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.22);
    const g = ctx.createGain(); env(g, t, 0.01, 0.35, 0.3);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.4);
  }
  function rumble() { // ⛰️ 바위가 굴러 나옴: 우르르
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let k = 0; k < 5; k++) noise(t + k * 0.09, 0.14, 120 + k * 15, 1.4, 0.2, 'lowpass');
  }
  // 👹 보스 등장: 쾅! (아주 낮은 울림 + 금속 부딪힘 + 쏴아)
  function bossSting() {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [f0, f1, pk, ty] of [[55, 32, 0.9, 'sine'], [110, 55, 0.35, 'sawtooth'], [165, 82, 0.2, 'sawtooth']]) {
      const o = ctx.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 1.4);
      const g = ctx.createGain(); env(g, t, 0.01, pk, 1.5); const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900;
      o.connect(fl); fl.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 1.7);
    }
    noise(t, 0.6, 180, 0.8, 0.5, 'lowpass'); noise(t, 1.2, 5000, 0.5, 0.18, 'highpass');
  }
  // 🐟🐊 으르렁: 낮게 떨리는 톱니파 + 거친 숨소리
  function growl(k = 1) {
    if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(95 * k, t); o.frequency.linearRampToValueAtTime(62 * k, t + 1.1);
    lfo.frequency.value = 23; lg.gain.value = 18; lfo.connect(lg); lg.connect(o.frequency);
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 520; fl.Q.value = 3;
    const g = ctx.createGain(); env(g, t, 0.08, 0.55, 1.2);
    o.connect(fl); fl.connect(g); g.connect(sfxBus); o.start(t); lfo.start(t); o.stop(t + 1.4); lfo.stop(t + 1.4);
    noise(t, 1.0, 260, 1.5, 0.3, 'lowpass');
  }
  // 🦅 대왕 독수리: 거칠고 긴 비명 (내려가는 톱니파 + 빠른 떨림 + 바람 소리)
  function screech() {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [d, pk] of [[0, 0.32], [7, 0.2]]) {
      const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sawtooth'; o.detune.value = d * 10; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(980, t + 0.25); o.frequency.exponentialRampToValueAtTime(520, t + 1.1);
      lfo.frequency.value = 34; lg.gain.value = 70; lfo.connect(lg); lg.connect(o.frequency);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 1.4;
      const g = ctx.createGain(); env(g, t, 0.02, pk, 1.15);
      o.connect(bp); bp.connect(g); g.connect(sfxBus); o.start(t); lfo.start(t); o.stop(t + 1.3); lfo.stop(t + 1.3);
    }
    noise(t, 0.9, 2600, 0.8, 0.14, 'bandpass');
  }
  // 🪷 연꽃이 핌: 맑은 종소리 화음 (피울수록 조금씩 높아짐)
  function bloom(i = 0) {
    if (!ctx) return;
    const t = ctx.currentTime, b = 660 * Math.pow(2, (i % 8) / 12);
    [1, 1.26, 1.5, 2].forEach((m, k) => tone(b * m, t + k * 0.05, 0.5, 'sine', 0.12 - k * 0.02));
    tone(b * 3, t + 0.2, 0.3, 'sine', 0.03);
  }
  // 🦅 매 울음: 깍-깍-깍 날카롭게 끊어 울다가 길게 끼이이익
  function hawkCry() {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const call = (t, f0, f1, dur, pk, vib) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      let lfo = null; if (vib) { lfo = ctx.createOscillator(); const lg = ctx.createGain(); lfo.frequency.value = vib; lg.gain.value = 60; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.05); }
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 2.2;
      const g = ctx.createGain(); env(g, t, 0.006, pk, dur);
      o.connect(bp); bp.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
    };
    for (let k = 0; k < 3; k++) call(t0 + k * 0.13, 2600, 1900, 0.08, 0.32, 0);   // 깍 깍 깍
    call(t0 + 0.42, 2900, 1500, 0.85, 0.36, 13); call(t0 + 0.42, 2905, 1510, 0.85, 0.18, 17);   // 끼이이익~
    noise(t0 + 0.42, 0.7, 3200, 1, 0.1, 'bandpass');
  }
  // 🌊🪨❄️ 우르릉 굉음: 점점 커지는 낮은 울림
  function roar() {
    if (!ctx) return;
    const t = ctx.currentTime, s2 = ctx.createBufferSource(); s2.buffer = noiseBuf; s2.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(150, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.8); f.frequency.exponentialRampToValueAtTime(160, t + 1.8);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
    s2.connect(f); f.connect(g); g.connect(sfxBus); s2.start(t); s2.stop(t + 2);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 42; const g2 = ctx.createGain(); env(g2, t, 0.3, 0.5, 1.6); o.connect(g2); g2.connect(sfxBus); o.start(t); o.stop(t + 2);
  }
  // 💓 쿵쿵 (보스가 가까울 때)
  function heartbeat(k = 1) {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [d, pk] of [[0, 0.55], [0.16, 0.4]]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, t + d); o.frequency.exponentialRampToValueAtTime(38, t + d + 0.12); const g = ctx.createGain(); env(g, t + d, 0.005, pk * k, 0.16); o.connect(g); g.connect(sfxBus); o.start(t + d); o.stop(t + d + 0.2); }
  }
  // 🪨💦 돌이 물에 떨어짐: 낮은 '쿵' + 물속 공기 방울이 내는 '꿀렁'(위로 올라가는 음) + 부드러운 '쏴아'
  //    (예전엔 끝에 고음 물방울 잡음을 넣어서 폭죽처럼 '탁탁' 들렸음 → 뺌)
  function kerplunk() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const sweep = (t0, f0, f1, dur, pk, atk) => {   // 사인파 미끄러짐 (a: 부드럽게 시작)
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.6);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(pk, t0 + atk); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(sfxBus); o.start(t0); o.stop(t0 + dur + 0.05);
    };
    sweep(t, 95, 52, 0.22, 0.42, 0.006);           // 쿵 (돌이 물을 때림)
    sweep(t + 0.035, 150, 330, 0.2, 0.3, 0.01);    // 꿀렁 (큰 공기 방울)
    sweep(t + 0.16, 260, 470, 0.12, 0.08, 0.008);  // 작은 꿀렁
    const s2 = ctx.createBufferSource(); s2.buffer = noiseBuf;   // 쏴아 (낮고 부드러운 물소리)
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(300, t + 0.5);
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.28, t + 0.03); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    s2.connect(lp); lp.connect(g2); g2.connect(sfxBus); s2.start(t); s2.stop(t + 0.58);
  }
  // 🌴 야자잎이 바스락바스락 (코코넛이 떨어지기 전): 높은 대역 잡음을 짧게 여러 번
  function rustle() {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let k = 0; k < 5; k++) {
      const t0 = t + k * 0.09 + Math.random() * 0.03, s2 = ctx.createBufferSource(); s2.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8; bp.frequency.value = 2600 + Math.random() * 1800;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
      s2.connect(bp); bp.connect(g); g.connect(sfxBus); s2.start(t0, Math.random() * 0.45); s2.stop(t0 + 0.1);
    }
  }
  // 🦅 새 울음 '꺄오~ 꺄오' : 높은 음에서 살짝 올라갔다 떨어지는 짧은 울음 두 번 (k: 음 높이. 0.5 = 낮고 거친 대머리수리 '끄아~')
  function gull(k = 1) {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [d, f00, pk] of [[0, 1350, 0.07], [0.22, 1250, 0.055]]) {
      const f0 = f00 * k;
      const o = ctx.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(f0, t + d); o.frequency.linearRampToValueAtTime(f0 * 1.25, t + d + 0.05); o.frequency.exponentialRampToValueAtTime(f0 * 0.62, t + d + 0.18);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(pk, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.2);
      o.connect(g); g.connect(sfxBus); o.start(t + d); o.stop(t + d + 0.22);
    }
  }
  // 🪨 절벽에서 돌이 굴러 부딪힘: 짧고 둔탁한 '탁 따닥' (낮은 대역 잡음 + 낮은 음)
  function tumble() {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let k = 0; k < 3; k++) {
      const t0 = t + k * (0.07 + Math.random() * 0.05), s2 = ctx.createBufferSource(); s2.buffer = noiseBuf;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900 - k * 200;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.22 - k * 0.05, t0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
      s2.connect(lp); lp.connect(g); g.connect(sfxBus); s2.start(t0, Math.random() * 0.45); s2.stop(t0 + 0.1);
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(140 - k * 20, t0); o.frequency.exponentialRampToValueAtTime(70, t0 + 0.07);
      const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, t0); g2.gain.exponentialRampToValueAtTime(0.15, t0 + 0.004); g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
      o.connect(g2); g2.connect(sfxBus); o.start(t0); o.stop(t0 + 0.1);
    }
  }
  function twang() { // 🎯 새총 놓을 때: 띠용~ (높은 음에서 뚝 떨어짐)
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.35);
    const g = ctx.createGain(); env(g, t, 0.01, 0.3, 0.4);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.5);
  }
  function beep(high) { if (ctx) tone(high ? 1046.5 : 659.25, ctx.currentTime, 0.15, 'triangle', 0.22); }

  // =====================================================================
  // 🎵 배경음악 (Web Audio 합성)
  //  - 믹서: 악기별 채널(음량·좌우 위치) → 리버브(울림)·딜레이(메아리) 보내기 → 컴프레서 → musicBus
  //  - 악기: 겹친 음(디튠)·필터·비브라토로 두껍고 부드러운 소리
  //  - 곡 구성: 인트로 → A → B → 브릿지(C) … 약 1분 길이로 돌고, 인트로 뒤부터 다시 반복
  //  - 사람이 치는 느낌: 타이밍·세기를 아주 조금씩 흔듦, 석양 곡은 스윙
  // 1스텝 = 8분음표, 한 구간 = 32스텝(4마디)
  // =====================================================================
  const BASE = 523.25; // C5
  const st = n => BASE * Math.pow(2, n / 12);
  let bgmTimer = null, step = 0, nextT = 0, song = 'day', mx = null;

  function makeImpulse(sec, decay) {   // 리버브용 잔향 (점점 작아지는 스테레오 잡음)
    const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  function initMixer() {
    if (mx) return;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.006; comp.release.value = 0.25;
    comp.connect(musicBus);
    const dry = ctx.createGain(); dry.connect(comp);
    const revIn = ctx.createGain(), revLp = ctx.createBiquadFilter(), rev = ctx.createConvolver(), revOut = ctx.createGain();
    revLp.type = 'lowpass'; revLp.frequency.value = 4500; rev.buffer = makeImpulse(2.6, 2.6); revOut.gain.value = 0.7;
    revIn.connect(revLp); revLp.connect(rev); rev.connect(revOut); revOut.connect(comp);
    const dlIn = ctx.createGain(), dl = ctx.createDelay(2), fb = ctx.createGain(), dlf = ctx.createBiquadFilter(), dlOut = ctx.createGain();
    dlf.type = 'lowpass'; dlf.frequency.value = 2600; fb.gain.value = 0.3; dlOut.gain.value = 0.45; dl.delayTime.value = 0.57;
    dlIn.connect(dl); dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(dlOut); dlOut.connect(comp); dlOut.connect(revIn);
    const ch = (vol, pan, r, d) => {
      const g = ctx.createGain(); g.gain.value = vol; let out = g;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
      out.connect(dry);
      const rs = ctx.createGain(); rs.gain.value = r; out.connect(rs); rs.connect(revIn);
      const ds = ctx.createGain(); ds.gain.value = d; out.connect(ds); ds.connect(dlIn);
      return g;
    };
    mx = { revOut, dl, fb, ch: {
      lead: ch(1, 0.08, 0.32, 0.2), keys: ch(1, -0.28, 0.3, 0), pad: ch(1, 0.22, 0.55, 0), bass: ch(1, 0, 0.04, 0),
      kick: ch(1, 0, 0.03, 0), drum: ch(1, 0.08, 0.16, 0), hat: ch(1, -0.32, 0.1, 0), bell: ch(1, 0.32, 0.45, 0.32) } };
  }

  // 악기 하나 = 여러 오실레이터 → (필터) → 음량 엔벨로프 → 채널
  // parts: [파형, 주파수 배수, 디튠(cent), 음량]
  function voice(chn, f, t, { parts, a = 0.01, peak = 0.3, hold = 0.1, rel = 0.15, filt = null, vib = 0 }) {
    const g = ctx.createGain(), end = t + a + hold + rel;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let dest = g;
    if (filt) {
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = filt.q || 0.8;
      fl.frequency.setValueAtTime(filt.from, t); fl.frequency.exponentialRampToValueAtTime(filt.to, t + (filt.time || 0.2));
      fl.connect(g); dest = fl;
    }
    let lfo = null;
    if (vib && hold > 0.18) {   // 긴 음은 살짝 떨림 (비브라토)
      lfo = ctx.createOscillator(); lfo.frequency.value = 5.2;
      const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + 0.25);
      lfo.connect(lg); lfo.start(t); lfo.stop(end + 0.05); lfo.lg = lg;
    }
    for (const [type, mul, det, lv] of parts) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * mul; o.detune.value = det;
      if (lfo) lfo.lg.connect(o.detune);
      const pg = ctx.createGain(); pg.gain.value = lv; o.connect(pg); pg.connect(dest);
      o.start(t); o.stop(end + 0.05);
    }
    g.connect(mx.ch[chn]);
  }
  function nz(chn, t, dur, freq, q, peak, type = 'bandpass') {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); env(g, t, 0.002, peak, dur);
    s.connect(f); f.connect(g); g.connect(mx.ch[chn]);
    if (dur > 0.25) s.loop = true;
    s.start(t, dur > 0.25 ? 0 : Math.random() * 0.3); s.stop(t + dur + 0.05);
  }
  // ---- 드럼 ----
  function kick(t, v = 1) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = ctx.createGain(); env(g, t, 0.002, 0.95 * v, 0.2);
    o.connect(g); g.connect(mx.ch.kick); o.start(t); o.stop(t + 0.26);
    nz('kick', t, 0.012, 3000, 0.8, 0.12 * v);   // 톡 하는 어택
  }
  function snare(t, v = 1) {
    nz('drum', t, 0.14, 1900, 0.8, 0.4 * v);
    nz('drum', t, 0.09, 6500, 0.6, 0.18 * v, 'highpass');
    voice('drum', 190, t, { parts: [['triangle', 1, 0, 1]], a: 0.002, peak: 0.22 * v, hold: 0, rel: 0.07 });
  }
  const hat = (t, v = 1, open = false) => nz('hat', t, open ? 0.12 : 0.035, 8500, 0.7, (open ? 0.12 : 0.08) * v, 'highpass');
  const rim = (t, v = 1) => { nz('drum', t, 0.025, 3200, 3, 0.25 * v); voice('drum', 820, t, { parts: [['sine', 1, 0, 1]], a: 0.001, peak: 0.08 * v, hold: 0, rel: 0.03 }); };
  const shaker = (t, v = 1) => nz('hat', t, 0.05, 6000, 1.2, 0.05 * v);
  const crash = (t, v = 1) => nz('hat', t, 1.3, 5200, 0.5, 0.09 * v, 'highpass');

  // ---- 곡 데이터 ----
  const R = -1;   // 쉼표
  const SONGS = {
    // 👹 보스전: 빠르고 어두운 D단조 (Dm-B♭-Gm-A) · 말 달리는 베이스 · 끊어 치는 현악 · 묵직한 드럼 · 긴 금관 멜로디
    boss: { step: 0.125, rev: 0.4, dly: 3, fb: 0.18 },
    // ☀️ 낮: 처음 만든 곡 그대로 (playDayClassic). 박자만 여기서 씀
    day: { step: 0.19, rev: 0.55, dly: 3, fb: 0.25 },
    // 🌅 석양: 느긋하고 따뜻한 보사노바 (Fmaj7-Em7-Dm7-Cmaj7 / 브릿지 Bbmaj7-Am7-Gm7-C7)
    sunset: {
      step: 0.27, swing: 0.14, rev: 0.75, dly: 3, fb: 0.3,
      progs: [
        { roots: [5, 4, 2, 0], chords: [[5, 9, 12, 16], [4, 7, 11, 14], [2, 5, 9, 12], [0, 4, 7, 11]] },
        { roots: [10, 9, 7, 0], chords: [[10, 14, 17, 21], [9, 12, 16, 19], [7, 10, 14, 17], [0, 4, 7, 10]] },
      ],
      mels: {
        A: [9, R, 7, 9, 12, R, R, R,   11, R, 9, 7, 4, R, R, R,   5, R, 9, 12, 14, R, 12, R,   11, R, 7, R, 4, R, R, R],
        B: [12, R, 16, R, 14, 12, 9, R,   11, R, 14, R, 12, 11, 7, R,   9, R, 12, R, 14, R, 17, R,   16, R, 14, 12, 11, R, R, R],
        C: [14, R, 12, 14, 17, R, R, R,   16, R, 12, R, 9, R, R, R,   10, R, 14, R, 17, R, 14, R,   16, R, R, R, 10, R, 7, R],
      },
      sections: {
        intro: { p: 0, mel: null, dr: 1, bass: 1, keys: 1 },
        A:  { p: 0, mel: 'A', dr: 2, bass: 1, keys: 1 },
        B:  { p: 0, mel: 'B', dr: 2, bass: 1, keys: 1, pad: 1 },
        C:  { p: 1, mel: 'C', dr: 2, bass: 1, keys: 1, pad: 1 },
        A2: { p: 0, mel: 'A', dr: 2, bass: 1, keys: 1, pad: 1, oct: 1 },
      },
      order: ['intro', 'A', 'B', 'A', 'C', 'C', 'A2', 'B'], loopTo: 1,
    },
    // 🌙 밤: 오르골 자장가 (C-Am-F-G / 브릿지 F-C-Dm-G), 드럼 없이
    night: {
      step: 0.32, swing: 0, rev: 1.05, dly: 3, fb: 0.35,
      progs: [
        { roots: [0, 9, 5, 7], chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]] },
        { roots: [5, 0, 2, 7], chords: [[5, 9, 12], [0, 4, 7], [2, 5, 9], [7, 11, 14]] },
      ],
      mels: {
        A: [7, R, 4, R, 7, R, 12, R,   9, R, 12, R, 9, R, 4, R,   5, R, 9, R, 12, R, 9, R,   7, R, 11, R, 14, R, R, R],
        B: [16, R, 14, R, 12, R, 7, R,   12, R, 9, R, 7, R, 4, R,   9, R, 5, R, 9, R, 12, R,   11, R, 7, R, 2, R, R, R],
        C: [12, R, 9, R, 5, R, 9, R,   7, R, 4, R, 0, R, 4, R,   5, R, 9, R, 14, R, 12, R,   11, R, R, R, 14, R, R, R],
      },
      sections: {
        intro: { p: 0, mel: null, pad: 1, arp: 1 },
        A:  { p: 0, mel: 'A', pad: 1, arp: 1, bass: 1 },
        B:  { p: 0, mel: 'B', pad: 1, arp: 1, bass: 1 },
        C:  { p: 1, mel: 'C', pad: 1, arp: 0, bass: 1 },
        A2: { p: 0, mel: 'A', pad: 1, arp: 1, bass: 1, oct: 1 },
      },
      order: ['intro', 'A', 'B', 'C', 'A2', 'B'], loopTo: 1,
    },
  };
  // 다음 음까지 몇 스텝인지 (음 길이)
  const noteLen = (mel, pos, max) => { let k = 1; while (k < max && pos + k < 32 && mel[pos + k] === R) k++; return k; };
  const hum = () => (Math.random() - 0.5) * 0.01;        // 타이밍 흔들림 (±5ms)
  const vel = () => 0.86 + Math.random() * 0.2;          // 세기 흔들림

  // ---- 낮: 처음 곡 그대로 (신나는 C-G-Am-F + 드럼 + 통통 튀는 베이스, 리버브 없이 바로 출력) ----
  const STEP = 0.19;
  const ROOTS = [0, 7, 9, 5];
  const CHORDS = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]];
  const MEL_A = [0, 4, 7, 4, 12, -1, 7, -1,   11, -1, 7, 11, 14, 12, 11, -1,
                 9, 12, 16, 12, 9, -1, 7, 9,  5, -1, 9, 12, 9, 7, 5, 4];
  const MEL_B = [12, 12, -1, 12, 14, 16, -1, 12,  14, -1, 11, 7, 11, 14, 19, -1,
                 16, 14, 12, -1, 9, 12, 16, 17,   16, 14, 12, 9, 7, -1, 4, 2];
  function kickC(t) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = ctx.createGain(); env(g, t, 0.003, 0.9, 0.16);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.2);
  }
  function snareC(t) {
    noise(t, 0.12, 1800, 0.7, 0.45, 'bandpass', musicBus);
    tone(220, t, 0.06, 'triangle', 0.25, musicBus);
  }
  function hatC(t, open) { noise(t, open ? 0.09 : 0.03, 8000, 0.5, open ? 0.16 : 0.1, 'highpass', musicBus); }
  function playDayClassic(t) {
    const i = step % 64, bar = Math.floor((step % 32) / 8), beat = step % 8;
    if (beat === 0 || beat === 4 || beat === 5) kickC(t);
    if (beat === 2 || beat === 6) snareC(t);
    hatC(t, beat % 2 === 1);
    if (step % 32 === 31) { snareC(t); snareC(t + STEP / 2); }
    const r = ROOTS[bar];
    tone(st(r - 36 + (beat % 2 ? 12 : 0)), t, STEP * 0.8, 'triangle', 0.55, musicBus);
    if (beat % 2 === 1) for (const c of CHORDS[bar]) tone(st(c - 12), t, 0.09, 'square', 0.035, musicBus);
    const m = (i < 32 ? MEL_A : MEL_B)[i % 32];
    if (m >= 0) {
      tone(st(m), t, STEP * 0.85, 'triangle', 0.3, musicBus);
      tone(st(m + 12), t, STEP * 0.5, 'sine', 0.06, musicBus);
    }
  }
  // ---- 석양 ----
  function playSunset(t, c, S) {
    const { sec, pos, bar, beat, root, chord, nextRoot } = c, sp = S.step;
    if (sec.dr >= 1) {
      if (beat === 0 || beat === 3) kick(t, beat === 0 ? 0.85 : 0.6);   // 쿵 . . 쿵 (보사 느낌)
      if (sec.dr >= 2 && (beat === 2 || beat === 6 || (bar % 2 === 1 && beat === 5))) rim(t + hum(), vel());
      shaker(t + hum(), (beat % 2 ? 1 : 0.55) * vel());
    }
    if (sec.bass) {
      const b = (n, h) => voice('bass', st(n - 36), t, { parts: [['triangle', 1, 0, 0.9], ['sine', 0.5, 0, 0.3]], a: 0.006, peak: 0.42 * vel(), hold: h, rel: 0.12, filt: { from: 900, to: 400, time: 0.15 } });
      if (beat === 0) b(root, sp * 2.2);
      if (beat === 3) b(root + 7, sp * 0.8);   // 5도
      if (beat === 4) b(root, sp * 2);
      if (beat === 7) b(nextRoot - 1, sp * 0.6);   // 다음 화음으로 반음 올라가며 이어줌
    }
    if (sec.keys && (beat === 0 || beat === 2 || beat === 5))   // 전자 피아노 느낌 코드
      for (const n of chord) voice('keys', st(n - 12), t + hum(), { parts: [['sine', 1, 0, 1], ['sine', 2, 3, 0.18], ['triangle', 1, -4, 0.2]],
        a: 0.004, peak: (beat === 0 ? 0.045 : 0.03) * vel(), hold: beat === 0 ? sp * 1.4 : 0.02, rel: beat === 0 ? 0.6 : 0.22 });
    if (sec.pad && beat === 0) for (const n of chord)
      voice('pad', st(n - 12), t, { parts: [['sawtooth', 1, -8, 0.5], ['triangle', 1, 8, 0.6]], a: 0.5, peak: 0.016, hold: sp * 6, rel: 0.8, filt: { from: 700, to: 1200, time: sp * 6 } });
    const m = sec.mel ? S.mels[sec.mel][pos] : R;
    if (m !== R) {   // 부드러운 플루트 느낌 멜로디
      const L = noteLen(S.mels[sec.mel], pos, 4) * sp;
      voice('lead', st(m), t + hum(), { parts: [['sine', 1, -4, 0.8], ['triangle', 1, 4, 0.35], ['sine', 2, 0, 0.06]],
        a: 0.03, peak: 0.24 * vel(), hold: L * 0.6, rel: 0.25, vib: 11 });
      nz('lead', t, 0.06, 2400, 1.5, 0.012);   // 숨소리
      if (sec.oct) voice('bell', st(m + 12), t, { parts: [['sine', 1, 0, 1]], a: 0.004, peak: 0.05, hold: 0, rel: 0.5 });
    }
  }
  // ---- 밤 ----
  const box = (f, t, pk) => voice('bell', f, t, { parts: [['sine', 1, 0, 1], ['sine', 2, 2, 0.22], ['sine', 3.01, 0, 0.08], ['sine', 4.2, 0, 0.04]], a: 0.002, peak: pk, hold: 0, rel: 1.3 });   // 오르골 종소리
  function playNight(t, c, S) {
    const { sec, pos, bar, beat, root, chord } = c, sp = S.step;
    if (sec.pad && beat === 0) for (const n of chord)
      voice('pad', st(n - 12), t, { parts: [['sine', 1, -5, 0.7], ['triangle', 1, 5, 0.4]], a: 0.8, peak: 0.032, hold: sp * 6, rel: 1.4 });
    if (sec.bass && (beat === 0 || (bar % 2 === 1 && beat === 4)))
      voice('bass', st(root - 36), t, { parts: [['sine', 1, 0, 1], ['triangle', 1, 0, 0.2]], a: 0.04, peak: 0.3, hold: sp * 2.5, rel: 0.8 });
    if (sec.arp && beat % 2 === 1) box(st(chord[(beat >> 1) % 3]), t + hum(), 0.04 * vel());   // 살랑이는 아르페지오
    if (pos === 0 && Math.random() < 0.6) for (let k = 0; k < 4; k++) box(st(24 + chord[k % 3] + (k > 2 ? 12 : 0)), t + 0.07 * k, 0.012);   // 반짝 풍경 소리
    const m = sec.mel ? S.mels[sec.mel][pos] : R;
    if (m !== R) { box(st(m + 12), t + hum(), 0.17 * vel()); if (sec.oct) box(st(m + 24), t + 0.012, 0.04); }
  }

  // ---- 👹 보스 ----
  const B_ROOTS = [2, -2, -5, -3], B_CH = [[2, 5, 9], [-2, 2, 5], [-5, -2, 2], [-3, 1, 4]];
  const B_MEL = (() => {   // 64스텝(4마디) 금관 멜로디: [시작 스텝, 음, 길이]
    const m = new Array(64).fill(R);
    for (const [at, n, L] of [[0, 14, 8], [8, 17, 4], [12, 16, 4], [16, 14, 8], [24, 12, 4], [28, 10, 4], [32, 10, 6], [38, 12, 2], [40, 14, 8], [48, 13, 8], [56, 16, 4], [60, 13, 4]]) { m[at] = [n, L]; }
    return m;
  })();
  function playBoss(t) {
    const sp = SONGS.boss.step, i = step % 64, bar = i >> 4, beat = i % 16, r = B_ROOTS[bar], ch = B_CH[bar], phrase = Math.floor(step / 64);
    if (beat % 4 === 0 || beat === 10 || beat === 14) kickC(t);
    if (beat === 4 || beat === 12) { snareC(t); noise(t, 0.18, 900, 0.6, 0.18, 'bandpass', musicBus); }
    hatC(t, beat % 4 === 2);
    if (i >= 60) { const f = st(r - 12 - (i - 60) * 3); tone(f, t, 0.1, 'triangle', 0.4, musicBus); noise(t, 0.08, 1200, 1, 0.25, 'bandpass', musicBus); }   // 둥둥 탐 필인
    const gal = [0, 0, 12, 0, 0, 12, 0, 13][beat % 8];   // 다그닥다그닥 베이스
    voice('bass', st(r - 36 + gal), t, { parts: [['sawtooth', 1, 0, 0.7], ['square', 0.5, 0, 0.35]], a: 0.003, peak: 0.22, hold: sp * 0.45, rel: 0.06, filt: { from: 1600, to: 280, time: 0.09 } });
    if (beat === 0 || beat === 3 || beat === 6 || (phrase % 2 && beat === 10)) for (const n of ch)   // 끊어 치는 현악 (다다-다)
      voice('keys', st(n - 12), t, { parts: [['sawtooth', 1, -7, 0.5], ['sawtooth', 1, 7, 0.5]], a: 0.004, peak: 0.032, hold: sp * 0.7, rel: 0.09, filt: { from: 3200, to: 800, time: 0.14 } });
    if (beat === 0) voice('pad', st(r - 24), t, { parts: [['sawtooth', 1, -5, 0.5], ['sawtooth', 0.5, 5, 0.5]], a: 0.25, peak: 0.022, hold: sp * 12, rel: 0.4, filt: { from: 500, to: 1400, time: sp * 14 } });   // 어둡게 깔리는 저음
    const m = phrase % 3 === 0 ? R : B_MEL[i];
    if (m !== R) voice('lead', st(m[0]), t, { parts: [['sawtooth', 1, -4, 0.5], ['square', 1, 4, 0.25], ['sawtooth', 0.5, 0, 0.3]], a: 0.04, peak: 0.13, hold: sp * m[1] * 0.85, rel: 0.18, vib: 9, filt: { from: 900, to: 2600, time: 0.25 } });
    if (i === 0 && phrase % 4 === 0) noise(t, 1.4, 6000, 0.6, 0.12, 'highpass', musicBus);   // 쨍~ 심벌
  }

  function playStep(t) {
    if (song === 'day') return playDayClassic(t);
    if (song === 'boss') return playBoss(t);
    const S = SONGS[song], si = Math.floor(step / 32), pos = step % 32;
    const span = S.order.length - S.loopTo;
    const oi = si < S.order.length ? si : S.loopTo + (si - S.loopTo) % span;
    const sec = S.sections[S.order[oi]], bar = Math.floor(pos / 8), beat = pos % 8;
    const pr = S.progs[sec.p], tt = t + (beat % 2 ? S.swing * S.step : 0);
    const c = { sec, pos, bar, beat, root: pr.roots[bar], chord: pr.chords[bar], nextRoot: pr.roots[(bar + 1) % 4] };
    if (song === 'sunset') playSunset(tt, c, S);
    else playNight(tt, c, S);
  }
  function applySong() {   // 곡마다 울림·메아리 정도
    if (!mx) return;
    const S = SONGS[song], now = ctx.currentTime;
    mx.revOut.gain.setTargetAtTime(S.rev, now, 0.3);
    mx.dl.delayTime.setTargetAtTime(S.step * S.dly, now, 0.05);
    mx.fb.gain.setTargetAtTime(S.fb, now, 0.3);
  }
  function setSong(name) {   // 'day' | 'sunset' | 'night' | 'boss'
    if (!SONGS[name] || name === song) return;
    song = name; step = 0;
    if (ctx) applySong();
  }
  function bgmStart() {
    if (!ctx || bgmTimer) return;
    initMixer(); applySong();
    nextT = ctx.currentTime + 0.1;
    bgmTimer = setInterval(() => {
      while (nextT < ctx.currentTime + 0.3) { playStep(nextT); nextT += SONGS[song].step; step++; }
    }, 60);
  }
  function bgmStop() { clearInterval(bgmTimer); bgmTimer = null; }

  function setMusic(on) { // 배경음악만 켜고 끄기 (효과음은 그대로)
    musicOn = on;
    try { localStorage.setItem('duckwaterway.music', on ? '1' : '0'); } catch (e) {}
    if (musicBus) musicBus.gain.value = on ? 0.2 : 0;
  }
  function setMuted(m) {
    muted = m;
    try { localStorage.setItem('duckwaterway.muted', m ? '1' : '0'); } catch (e) {}
    if (master) master.gain.value = m ? 0 : 1;
  }
  function suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); }
  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

  return { init, setSong, balloon, gate, quack, fallOff, splash, bump, duckBump, eagle, crow, swoop, lurk, chomp, pinch, gravel, clack, plop, win, fail, power, heal, coin, whoosh, click, stretch, twang, boing, rumble, bossSting, growl, screech, hawkCry, bloom, roar, heartbeat, kerplunk, rustle, gull, tumble, beep, bgmStart, bgmStop,
           setMuted, isMuted: () => muted, setMusic, isMusicOn: () => musicOn, suspend, resume };
})();
