// =====================================================================
// Duckling's Journey - 게임 본체 (Three.js r128)
// =====================================================================
(() => {
'use strict';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

// ---------- 튜닝 상수 ----------
const DUCK_R = 0.36;      // 오리 충돌 반지름
const WATER_DRAG = 1.6;   // 물살이 오리 속도를 유속에 맞추는 정도
const INPUT_ACC = 7.5;    // 기울기/조이스틱 최대 가속도
const WALL_REST = 0.45;   // 벽 반발 계수
const GRAVITY = 20;
// 물길 높이: 5레벨마다 한 단계씩 높아짐 (호수가 그만큼 더 아래에 있음)
const LIMIT_1_5 = [29, 34, 25, 32, 24], STAR_1_5 = [16, 22, 18, 25, 19];   // 레벨 1~5 제한 시간 / ⭐시간 미션
const lakeYFor = n => -1.3 - Math.floor((n - 1) / 5) * 2;   // 1~5: 수면 바로 위(-1.3), 6~10: -3.3, ... 56~60: -23.3 (5레벨마다 2씩 높아짐)
let LAKE_Y = -6;          // 현재 레벨의 호수 높이
const SLIDE_RACE_FLOW = 2.0;   // 🛝🪙 코인 슬라이드 레이스의 슬라이드 물살 배수 (보통 슬라이드 1.75)
const DOCK_OFF = 2.4, DOCK_IN = 0.95;   // DOCK_IN: 레일 가운데에서 물 가장자리(돌턱)까지   // 🎢 롤러코스터 승강장·내리는 곳: 레일이 물길 가운데에서 왼쪽으로 이만큼 비켜남 (오른쪽은 물)
const FALL_BOOST = 14;    // 폭포 경사에서 받는 앞쪽 가속
const LIP_DROP = 3.0, LIP_A = 0.72, LIP_H = 0.32;   // 💦 큰 폭포(높이 3 이상) 끝의 살짝 들린 턱: 끝 28% 에서 0.32 더 내려갔다가 다시 올라옴
const TG_SCALE = 1.25;   // 🎯 멀리뛰기 과녁 크기 (점수 범위도 같이 커짐)
const SLIDE_GRIP = 0.85;  // 🌀 굽은 슬라이드·나선에서 원심력을 상쇄하는 비율 (1 = 완전히, 조금 남겨서 바깥으로 살짝 쏠리는 느낌은 유지)
const SLIDE_LAT_DAMP = 1.5;   // 슬라이드에서 옆으로 미끄러지는 속도를 줄이는 정도 (클수록 조작이 또렷)
const BOOST_K = 0.75;     // ⚡ 가속 물살: 물살 세기 +75%
const BOOST_T = 2.2;      // ⚡ 가속 물살 패드를 밟으면 빨라지는 시간(초)
const SHIELD_TIME = 5;    // 방패 아이템: 양쪽 벽이 세워지는 시간(초)
const MAX_HEARTS_BASE = 5;   // 하트(목숨) 기본 개수
// ❤️ 레벨별 하트 수: 1~10레벨 3개, 11~20레벨 4개, 그 뒤(레이스 포함) 5개
function maxHearts() { const d = LEVELS[levelIdx]; if (!d || d.race) return MAX_HEARTS_BASE; const n = levelIdx + 1; return n <= 10 ? 3 : n <= 20 ? 4 : MAX_HEARTS_BASE; }
const JUMP_G = 12;        // 점프 중 중력
const CLIFF_VMAX_ADD = 3.6, CLIFF_DIVE = 1.6;   // ⛰️ 절벽: 최고 속도 ≈ 유속 + 3.6, 느리면 1.6초 잠수 (쏙 → 물속 → 떠오름)
const HOP_V = 3.6, HOP_VY = 3.4;   // 🪨 징검다리 폴짝: 앞으로 3.6, 위로 3.4 → 약 2.0 앞에 착지
const JUMP_VY = 0.6;      // 점프대 끝에서 앞으로 가는 속도 × 이 값 만큼 위로 튀어오름
const GYRO_FULL_DEG = 22; // 이 각도만큼 기울이면 최대 입력
const GYRO_DEAD_DEG = 2.5;

// ---------- 저장 (PRD 6.2: 해금 상태/기록) ----------
// 개발용 로컬 서버(python serve.py → http://localhost:8123 등 포트 있음)에서만 테스트 기능을 켬.
// 안드로이드 앱은 https://localhost (포트 없음) 라서 출시판에선 꺼짐
const DEV_BUILD = location.protocol === 'http:' && location.port !== '';
const PRIVACY_URL = 'https://sedapa2010-k.github.io/ducklings-journey/';   // 🔒 개인정보처리방침 (GitHub Pages · docs/index.html)
const STORE_URL = 'https://play.google.com/store/apps/details?id=com.ducksway.ducklingsjourney';   // ⭐ 플레이 스토어 앱 페이지 (휴대폰에선 플레이 스토어 앱이 열려 평점·리뷰를 남길 수 있음)
const SAVE_KEY = 'duckwaterway.v1';
let save = { unlocked: 1, best: {}, missions: {}, equip: {} };   // missions[레벨] = 성공한 미션 비트(1·2·4)
try {
  const s = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (s && s.unlocked) save = Object.assign(save, s);
  if (!save.missions) save.missions = {};
  if (!save.equip) save.equip = {};
} catch (e) {}
// 🧪 테스트 중 저장 막기 (개발용 __duck.noSave = true): 테스트가 진짜 기록을 덮어쓰거나, 백업을 되돌리다 그사이 기록을 지우는 일이 없게
let noSave = false;
function persist() { if (noSave) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

// ---------- 렌더러/씬 ----------
const canvas = $('#game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;   // 물길·난간·기둥 그림자가 호수/섬에 드리움 (오리는 그림자 없음)
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const SKY = 0xbfe6ff;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 45, 120);

const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 300);

const hemi = new THREE.HemisphereLight(0xffffff, 0xb8d8c0, 0.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4e0, 0.75);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 160 });   // 높은 레벨의 깊은 호수까지
sun.shadow.bias = -0.0004;   // 그림자 깊이 범위가 160이라 -0.002면 0.3칸쯤 밀려서 나무 밑동 그림자가 지워졌음 → 줄여서 그림자가 밑동부터 이어짐
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// ---------- 📱 자동 화질 ----------
// 오래된 휴대폰에서 끊기면 저절로 한 단계씩 낮춤 (한 번 정한 화질은 그 기기에 저장 → 다음에 켤 때 바로 그 화질로)
//   2 = 높음 (해상도 최대 2배 · 부드러운 그림자)   1 = 보통 (해상도 1.25배 · 작은 그림자 지도 · 단순 그림자)
//   0 = 낮음 (해상도 1배 · 그림자 없음 · 물방울 절반)
const QUALITY_KEY = 'duckwaterway.quality';
let quality = 2;
try { const q = localStorage.getItem(QUALITY_KEY); if (q === '0' || q === '1') quality = +q; } catch (e) {}
// ⚙️ 설정의 화질: 'auto' = 위처럼 저절로 (높음·보통·낮음 사이를 오감) / '0'·'2' = 직접 고른 낮음·높음 고정 (자동 조절 안 함)
//    (예전에 고를 수 있던 '1' 보통 고정은 버튼에서 빠져서, 저장돼 있으면 자동으로 봄)
const QUALITY_MODE_KEY = 'duckwaterway.qualityMode';
let qualityMode = 'auto';
try { const m = localStorage.getItem(QUALITY_MODE_KEY); if (m === '0' || m === '2') { qualityMode = m; quality = +m; } } catch (e) {}
function applyQuality(recompile) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, [1, 1.25, 2][quality]));
  renderer.shadowMap.type = quality === 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  const ms = quality === 2 ? 1024 : 512;
  if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  sun.castShadow = quality > 0;
  if (recompile) scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });   // 그림자 방식이 바뀌었으니 셰이더 다시 만들기
}
function setQuality(q, keep = true) {
  q = Math.max(0, Math.min(2, q));
  if (q === quality) return;
  quality = q; applyQuality(true);
  if (keep) try { localStorage.setItem(QUALITY_KEY, String(q)); } catch (e) {}
}
applyQuality(false);
// 프레임 재기: 플레이 중 3초마다 평균 fps. 두 번 연속 45 아래면 한 단계 낮춤
// (레벨 시작 직후 2초·화질 바꾼 직후 4초는 원래 잠깐 느리니 안 잼. 너무 긴 프레임 = 화면이 꺼졌다 켜진 것도 안 잼)
// 낮춘 뒤 20초 넘게 아주 부드러우면(58 이상) 한 번만 다시 올려 봄 (잠깐 버벅인 것 때문에 계속 낮은 화질로 남지 않게)
const perf = { t: 0, n: 0, skip: 2, bad: 0, good: 0, upTried: false, wasPlaying: false };
function perfWatch(raw) {
  if (qualityMode !== 'auto') return;   // (설정에서 화질을 직접 골랐으면 그대로)
  const playing = state === 'playing' && !document.hidden;
  if (!playing) { perf.wasPlaying = false; return; }
  if (!perf.wasPlaying) { perf.wasPlaying = true; perf.skip = 2; perf.t = 0; perf.n = 0; }
  if (raw > 0.25) { perf.t = 0; perf.n = 0; return; }
  if (perf.skip > 0) { perf.skip -= raw; return; }
  perf.t += raw; perf.n++;
  if (perf.t < 3) return;
  const fps = perf.n / perf.t; perf.t = 0; perf.n = 0;
  if (fps < 45) { perf.good = 0; if (++perf.bad >= 2 && quality > 0) { perf.bad = 0; perf.skip = 4; setQuality(quality - 1); } }
  else {
    perf.bad = 0;
    if (fps >= 58 && quality < 2 && !perf.upTried) { if (++perf.good >= 7) { perf.upTried = true; perf.good = 0; perf.skip = 4; setQuality(quality + 1); } }
    else perf.good = 0;
  }
}

// 툰 셰이딩용 3단계 그라디언트
const gradTex = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.LuminanceFormat);
gradTex.minFilter = gradTex.magFilter = THREE.NearestFilter;
gradTex.needsUpdate = true;
const matCache = {};
function toon(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!matCache[key]) matCache[key] = new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: gradTex }, extra || {}));
  return matCache[key];
}
// 바닥에 깔리는 둥근 그림자 (가운데가 진하고 가장자리로 흐려짐)
const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(25,35,25,0.8)'); grd.addColorStop(0.55, 'rgba(25,35,25,0.4)'); grd.addColorStop(1, 'rgba(30,40,30,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const blobGeo = new THREE.PlaneGeometry(1, 1); blobGeo.userData.keep = true;
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
// 🦅 하늘을 나는 새 그림자: 날개를 활짝 편 새 모양 (머리가 그림 위쪽), 가장자리는 흐릿하게
const birdShadowTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 80; const g = c.getContext('2d');
  if ('filter' in g) g.filter = 'blur(2.5px)';
  g.fillStyle = 'rgba(20,30,25,0.62)';
  g.beginPath();   // 날개 (가운데에서 양쪽 끝으로 살짝 뒤로 젖혀진 갈매기 모양 + 끝 깃털)
  g.moveTo(64, 26);
  g.quadraticCurveTo(40, 16, 8, 30); g.lineTo(14, 36); g.lineTo(6, 38); g.lineTo(16, 42); g.lineTo(10, 46);
  g.quadraticCurveTo(40, 40, 60, 46);
  g.lineTo(68, 46); g.quadraticCurveTo(88, 40, 118, 46); g.lineTo(112, 42); g.lineTo(122, 38); g.lineTo(114, 36); g.lineTo(120, 30);
  g.quadraticCurveTo(88, 16, 64, 26); g.fill();
  g.beginPath(); g.ellipse(64, 34, 7, 20, 0, 0, Math.PI * 2); g.fill();   // 몸
  g.beginPath(); g.ellipse(64, 13, 5, 6, 0, 0, Math.PI * 2); g.fill();    // 머리
  g.beginPath(); g.moveTo(57, 50); g.lineTo(71, 50); g.lineTo(76, 70); g.lineTo(64, 64); g.lineTo(52, 70); g.closePath(); g.fill();   // 꼬리깃
  const t = new THREE.CanvasTexture(c); return t; })();
const birdShadowMat = new THREE.MeshBasicMaterial({ map: birdShadowTex, transparent: true, depthWrite: false });
// 물 위에 눕는 그림자(꽃게·물새·오리 가족): 물 표면 바로 위라 멀리서 깊이가 겹쳐 깜빡였음 → 조금 띄우고 깊이를 앞으로 당김
const waterShadowMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const smooth01 = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// ⛰️ 절벽 웅덩이 짙은 파랑 덧칠: 꼭짓점마다 'fade' 값만큼 진하게 (끝쪽은 투명 → 자연스러운 그라데이션)
const poolTintMat = new THREE.ShaderMaterial({
  uniforms: { col: { value: new THREE.Color(0x0f4f96) } },
  vertexShader: 'attribute float fade; varying float vF; void main(){ vF = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 col; varying float vF; void main(){ gl_FragColor = vec4(col, 0.5 * vF); }',
  transparent: true, depthWrite: false,
});
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x5a4632, side: THREE.BackSide });
// 🌊 물 위 군데군데 짙은 파랑 얼룩 (깊은 곳처럼): 얼룩 모양은 화면 픽셀마다 부드러운 구름 무늬(월드 좌표)로 그려서
//    각지거나 줄무늬처럼 보이지 않게, 천천히 흘러가며 가장자리는 물에 스며들 듯 흐려짐.
//    꼭짓점 'fade' 는 얼룩이 생겨도 되는 정도 (폭포·슬라이드 근처와 물가 쪽은 서서히 0으로)
const patchMat = new THREE.ShaderMaterial({
  uniforms: { col: { value: new THREE.Color(0x1d5f9e) }, time: { value: 0 } },
  vertexShader: 'attribute float fade; varying float vF; varying vec2 vW; void main(){ vF = fade; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `
    uniform vec3 col; uniform float time; varying float vF; varying vec2 vW;
    // sin 을 쓰는 해시는 좌표가 커지면(원점에서 먼 코스) 정밀도가 떨어져 줄무늬가 생김 → sin 없는 해시 + 좌표를 작게 접음
    float h(vec2 p){ p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1.0, 0.0)), u.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), u.x), u.y); }
    void main(){
      vec2 p = vW * 0.16 + vec2(time * 0.02, time * 0.013);
      float n = vn(p) * 0.65 + vn(p * 2.3 + 7.1) * 0.35;           // 큰 얼룩 + 작은 일렁임
      float a = smoothstep(0.42, 0.7, n) * vF * 0.36;               // 진한 곳도 은은하게
      gl_FragColor = vec4(col, a);
    }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
function addWaterPatches(group, S, a, b) {
  const C = 8, pos = [], fade = [], idx = [], RAMP = 16;
  // 폭포·슬라이드·오르막 같은 곳에서 얼룩이 뚝 끊기지 않게, 그곳까지의 거리로 서서히 옅어짐
  const skipAt = i => { const s = S[i]; return !s || s.fall || s.pool || s.slide || s.lift || s.jet; };
  const away = new Array(b - a + 1).fill(RAMP);
  for (let i = a, last = -1e9; i <= b; i++) { if (skipAt(i)) last = i; away[i - a] = Math.min(away[i - a], i - last); }
  for (let i = b, last = 1e9; i >= a; i--) { if (skipAt(i)) last = i; away[i - a] = Math.min(away[i - a], last - i); }
  let rows = 0;
  for (let i = a; i <= b; i++) {
    const s = S[i], ramp = smooth01(away[i - a] / RAMP);
    for (let c = 0; c <= C; c++) {
      const u = c / C * 2 - 1, lat = u * s.w, bk = s.bank || 0;
      pos.push(s.x + s.nx * lat, s.y + 0.035 + bk * lat, s.z + s.nz * lat);
      fade.push(ramp * (1 - smooth01((Math.abs(u) - 0.55) / 0.45) * 0.8));   // 물가 쪽은 옅게
    }
    if (rows) { const r0 = (rows - 1) * (C + 1), r1 = rows * (C + 1); for (let c = 0; c < C; c++) idx.push(r0 + c, r1 + c, r0 + c + 1, r0 + c + 1, r1 + c, r1 + c + 1); }
    rows++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('fade', new THREE.Float32BufferAttribute(fade, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, patchMat); m.renderOrder = 1; group.add(m);
  return m;
}

// ---------- 캔버스 텍스처 ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  return t;
}
const waterTex = canvasTex(128, 256, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, w, 0);
  grd.addColorStop(0, '#7fd0f5'); grd.addColorStop(0.5, '#a8e6ff'); grd.addColorStop(1, '#7fd0f5');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  // 물결 줄무늬
  g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = 10 + ((i * 47) % 110), y = (i * 61) % h, len = 18 + (i % 3) * 10;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 4, y - len / 2, x, y - len); g.stroke();
  }
});
waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
const waterMat = new THREE.MeshToonMaterial({ map: waterTex, gradientMap: gradTex, transparent: true, opacity: 0.93, side: THREE.DoubleSide });
const waterMatDeep = waterMat.clone(); waterMatDeep.color.set(0x9cc2e4); waterMatDeep.opacity = 0.96;   // 🌊 레벨 50~: 조금 더 짙은 물
// ❄️🛷 눈썰매 레이스 눈길: 하얀 눈 + 썰매 자국 + 반짝이 (흐르지 않음)
const snowTrackTex = canvasTex(128, 128, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, w, 0);
  grd.addColorStop(0, '#dfeefa'); grd.addColorStop(0.5, '#ffffff'); grd.addColorStop(1, '#dfeefa');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(150,185,220,0.45)'; g.lineWidth = 3;
  for (const x of [34, 44, 84, 94]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }   // 썰매 자국 두 쌍
  g.fillStyle = 'rgba(160,200,235,0.7)';
  for (let i = 0; i < 26; i++) { const x = (i * 53) % w, y = (i * 37) % h; g.fillRect(x, y, 2, 2); }
});
snowTrackTex.wrapS = snowTrackTex.wrapT = THREE.RepeatWrapping;
const snowTrackMat = new THREE.MeshToonMaterial({ map: snowTrackTex, gradientMap: gradTex, side: THREE.DoubleSide });
// 🌇 저녁·🌙 밤: 물길 물빛도 하늘빛에 맞춤 (도착 연못 입구 그라데이션과 같은 색조)
const THEME_WATER = { sunset: 0xc9b8f0, night: 0x5f72b8 };   // 저녁: 보랏빛 노을 물, 밤: 짙은 남색
const waterMatCache = {};
function waterMatFor(theme, deep) {
  const key = (theme || 'day') + (deep ? '_d' : '');
  if (waterMatCache[key]) return waterMatCache[key];
  if (!THEME_WATER[theme]) return (waterMatCache[key] = deep ? waterMatDeep : waterMat);
  const m = (deep ? waterMatDeep : waterMat).clone();
  m.color.multiply(new THREE.Color(THEME_WATER[theme]));
  return (waterMatCache[key] = m);
}
// ⚡ 가속 물살: 노란 화살표(⌃)만 물 위로 앞으로 흘러감
const boostTex = canvasTex(64, 64, (g, w, h) => {
  // 바탕색 없이 화살표만 (물길 색과 따로 놀지 않게)
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 14; g.beginPath(); g.moveTo(12, 46); g.lineTo(32, 22); g.lineTo(52, 46); g.stroke();
  g.strokeStyle = 'rgba(255,214,60,1)'; g.lineWidth = 8; g.beginPath(); g.moveTo(12, 46); g.lineTo(32, 22); g.lineTo(52, 46); g.stroke();
});
boostTex.wrapS = boostTex.wrapT = THREE.RepeatWrapping;
// 긴 가속 구간(슬라이드·나선·물 엘리베이터·멀리뛰기 경사로)용: 같은 화살표를 3배 간격으로 듬성듬성
const boostTexSparse = canvasTex(64, 192, (g, w, h) => {
  // 바탕색 없이 화살표만 (물길 색과 따로 놀지 않게)
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 14; g.beginPath(); g.moveTo(12, 46); g.lineTo(32, 22); g.lineTo(52, 46); g.stroke();
  g.strokeStyle = 'rgba(255,214,60,1)'; g.lineWidth = 8; g.beginPath(); g.moveTo(12, 46); g.lineTo(32, 22); g.lineTo(52, 46); g.stroke();
});
boostTexSparse.wrapS = boostTexSparse.wrapT = THREE.RepeatWrapping;
const boostMat = new THREE.MeshBasicMaterial({ map: boostTex, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const boostMatSparse = new THREE.MeshBasicMaterial({ map: boostTexSparse, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
// 화살표 띠 양 끝(과 좁아지는 곳)에서 화살표가 뚝 잘려 보이지 않게, 끝으로 갈수록 서서히 투명하게
const boostFadeMat = fadeVariant(boostMat, 'boost'), boostSparseFadeMat = fadeVariant(boostMatSparse, 'boostS');
const endFade = (i0, i1, n) => i => Math.min(1, (i - i0) / n, (i1 - i) / n);
// 🔺 역류 물살 (코인 슬라이드 레이스): 뒤쪽을 가리키는 빨간 화살표가 거꾸로 흘러감
const backTex = canvasTex(64, 64, (g) => {
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 14; g.beginPath(); g.moveTo(12, 22); g.lineTo(32, 46); g.lineTo(52, 22); g.stroke();
  g.strokeStyle = 'rgba(240,70,60,1)'; g.lineWidth = 8; g.beginPath(); g.moveTo(12, 22); g.lineTo(32, 46); g.lineTo(52, 22); g.stroke();
});
backTex.wrapS = backTex.wrapT = THREE.RepeatWrapping;
const backFadeMat = fadeVariant(new THREE.MeshBasicMaterial({ map: backTex, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'back');
const forkSignTex = canvasTex(64, 64, (g) => {   // 갈림길 표지: 노란 동그라미 + "?" (어느 쪽이 빠른 길일까?)
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffd43b'; g.beginPath(); g.arc(32, 32, 25, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e8590c'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 32, 35);
});

// 폭포 물줄기 / 폭포 아래 거품
const fallTex = canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(255,255,255,${0.5 + (i % 3) * 0.15})`;
    g.fillRect((i * 23) % w, (i * 37) % h, 3 + (i % 3) * 2, 22 + (i % 4) * 12);
  }
});
fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
const fallMat = new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
// 🪃 부메랑 미끄럼틀: 청록·크림 띠 (길이 방향, 물길·풀밭과 어울리게) · 반짝이는 물 막 · 옆 막이 · 노란 테두리
const boomTex = canvasTex(64, 8, (g, w, h) => { g.fillStyle = '#3cbfc6'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff1d2'; g.fillRect(w * 0.5, 0, w * 0.5, h); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(w * 0.5 - 2, 0, 2, h); g.fillRect(w - 2, 0, 2, h); });
boomTex.wrapS = boomTex.wrapT = THREE.RepeatWrapping;
const boomMat = new THREE.MeshToonMaterial({ map: boomTex, gradientMap: gradTex, side: THREE.DoubleSide });
const boomFilmMat = new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
const boomSideMat = new THREE.MeshToonMaterial({ color: 0x2b97a3, gradientMap: gradTex, side: THREE.DoubleSide });
const boomDeckMat = new THREE.MeshToonMaterial({ color: 0xcdb48c, gradientMap: gradTex, side: THREE.DoubleSide });   // 두 물길 사이 받침 (밝은 돌바닥)
const boomRimMat = new THREE.MeshToonMaterial({ color: 0xffe08a, gradientMap: gradTex });
// 🌪️ 깔때기 미끄럼틀: 파랑·연두 체크 (사진처럼, 조금 부드러운 색) · 흰 테두리·기둥
const funTex = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#4b9be0'; g.fillRect(0, 0, w, h); g.fillStyle = '#8fd46a'; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2); });
funTex.wrapS = funTex.wrapT = THREE.RepeatWrapping;
const funMat = new THREE.MeshToonMaterial({ map: funTex, gradientMap: gradTex, side: THREE.DoubleSide });
const funRimMat = new THREE.MeshToonMaterial({ color: 0xf4f7fb, gradientMap: gradTex });
// 🌪️💧 그릇 위를 빙글빙글 흘러 들어가는 얇은 물: 옅은 물빛 + 둘레 방향으로 긴 하얀 물결 줄 (텍스처를 돌려서 소용돌이처럼 흐름)
const funFlowTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = 'rgba(150,215,255,0.22)'; g.fillRect(0, 0, w, h);
  let sd = 13; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  g.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const x = rnd() * w, y = rnd() * h, len = 14 + rnd() * 34;
    g.strokeStyle = `rgba(255,255,255,${0.35 + rnd() * 0.45})`; g.lineWidth = 1.5 + rnd() * 2.5;
    for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.quadraticCurveTo(x + dx + len / 2, y + dy - 3, x + dx + len, y + dy); g.stroke(); }
  }
});
funFlowTex.wrapS = funFlowTex.wrapT = THREE.RepeatWrapping;
const funWaterMat = new THREE.MeshBasicMaterial({ color: 0x6cc4ee, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide });   // 🌪️ 바위 웅덩이를 덮은 물빛
const funFlowMat = new THREE.MeshBasicMaterial({ map: funFlowTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
// ⛰️ 절벽 폭포: 흘러내리는 물줄기 무늬 (세로로 긴 하얀 줄 여러 겹, 길이·굵기·밝기가 제각각) → 아래로 흐르게 움직임
const cascadeTex = canvasTex(128, 256, (g, w, h) => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const x = rnd() * w, y = rnd() * h, len = 40 + rnd() * 150, sw = 1.5 + rnd() * 5, a = 0.35 + rnd() * 0.6;
    const grd = g.createLinearGradient(0, y, 0, y + len); grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.3, `rgba(255,255,255,${a})`); grd.addColorStop(1, 'rgba(235,248,255,0)');
    g.fillStyle = grd;
    for (const yy of [y, y - h]) for (const xx of [x, x - w, x + w]) { g.beginPath(); g.ellipse(xx, yy + len / 2, sw, len / 2, 0, 0, Math.PI * 2); g.fill(); }   // (위아래·좌우가 이어지게)
  }
});
cascadeTex.wrapS = cascadeTex.wrapT = THREE.RepeatWrapping; cascadeTex.repeat.set(2.5, 1);
const cascadeMat = new THREE.MeshBasicMaterial({ map: cascadeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
const cascadeMat2 = new THREE.MeshBasicMaterial({ map: cascadeTex, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });   // 뒤 겹 (더 느리게 흘러 깊이감)
const cliffEdgeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });   // 물줄기 양쪽 가장자리 하얀 거품
// 절벽 아래 거품: 가운데가 진하고 가장자리로 갈수록 옅은 동글동글 거품 무늬 (빙글빙글 돌며 부글부글)
const churnTex = canvasTex(128, 128, (g, w, h) => {
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 56, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, rr = 4 + rnd() * 12 * (1 - r / 70);
    g.fillStyle = `rgba(255,255,255,${(0.35 + rnd() * 0.5) * (1 - r / 64) ** 0.6})`; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
  }
});
const cliffWaterMat = new THREE.MeshBasicMaterial({ color: 0x5fb6ea, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });   // ⛰️ 절벽 물줄기 바탕
const foamTex = canvasTex(64, 64, (g, w, h) => {
  for (let i = 0; i < 30; i++) {
    g.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.5})`;
    g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 0, Math.PI * 2); g.fill();
  }
});
foamTex.wrapS = foamTex.wrapT = THREE.RepeatWrapping;
const foamMat = new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
// 꼭짓점마다 'fade'(0~1) 만큼만 보이는 재질: 폭포 끝이 물길로 스르르 이어지게 (그라데이션)
function fadeVariant(mat, key) {
  const m = mat.clone();
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float fade;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;');
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor.a *= vFade;\n#include <dithering_fragment>');
  };
  m.customProgramCacheKey = () => 'fade_' + key;
  return m;
}
const fallFadeMat = fadeVariant(fallMat, 'fall'), foamFadeMat = fadeVariant(foamMat, 'foam');
function setFade(mesh, i0, i1, f) {   // ribbon 꼭짓점(샘플마다 2개)에 fade 값
  const al = []; for (let i = i0; i <= i1; i++) { const v = clamp(f(i), 0, 1); al.push(v, v); }
  mesh.geometry.setAttribute('fade', new THREE.Float32BufferAttribute(al, 1));
  return mesh;
}

const shieldMat = new THREE.MeshBasicMaterial({ color: 0x3fb8ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });

const pondTex = canvasTex(256, 256, (g, w, h) => {
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, '#2c7cc9'); grd.addColorStop(0.55, '#4597dc'); grd.addColorStop(0.85, '#79c2f0'); grd.addColorStop(1, '#9ddcfa');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 4;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 30 + (i * 37) % 80;
    g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 12 + i % 3 * 5, 0.3, 2.2); g.stroke();
  }
});

function emojiTex(draw) { return canvasTex(64, 64, draw); }
const heartTex = emojiTex(g => {
  g.fillStyle = '#ff7fa0'; g.strokeStyle = '#fff'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(32, 54);
  g.bezierCurveTo(4, 34, 6, 10, 22, 10); g.bezierCurveTo(28, 10, 32, 16, 32, 20);
  g.bezierCurveTo(32, 16, 36, 10, 42, 10); g.bezierCurveTo(58, 10, 60, 34, 32, 54);
  g.closePath(); g.fill(); g.stroke();
});
const starTex = emojiTex(g => {
  g.fillStyle = '#ffd84d'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 12 : 27, a = -Math.PI / 2 + i * Math.PI / 5;
    g.lineTo(32 + Math.cos(a) * r, 34 + Math.sin(a) * r);
  }
  g.closePath(); g.fill(); g.stroke();
});

// ---------- 정적 배경 (호수, 구름) ----------
const lakeMat = new THREE.MeshToonMaterial({ color: 0x4f8fd6, gradientMap: gradTex });
const lake = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), lakeMat);   // 진한 파란 호수 (물길과 구분)
lake.rotation.x = -Math.PI / 2; lake.position.y = LAKE_Y; lake.receiveShadow = true;
scene.add(lake);

const cloudMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradTex });

// ---------- 배경 테마: 5의 배수 레벨 = 밤, 그 바로 앞 레벨 = 노을, 나머지 = 낮 ----------
const THEMES = {
  day:    { bg: SKY,      fog: [55, 150], hemi: [0xffffff, 0xb8d8c0, 0.75], sun: [0xfff4e0, 0.75], sunOff: [8, 20, 6],  lake: 0x4f8fd6, cloud: 0xffffff, glow: 0 },
  sunset: { bg: 0xf59a7a, fog: [30, 110], hemi: [0xffe6d2, 0x6f78c8, 0.7], sun: [0xffb784, 0.75], sunOff: [11, 15, 3], lake: 0x5b5fb0, cloud: 0xffb7a8, glow: 0 },
  night:  { bg: 0x18213f, fog: [25, 95],  hemi: [0x8090e0, 0x303a66, 0.55], sun: [0xb8c4ff, 0.5],  sunOff: [-6, 18, 4], lake: 0x1d3566, cloud: 0x5a6496, glow: 1.1 },
};
const themeFor = n => (n % 5 === 0 ? 'night' : n % 5 === 4 ? 'sunset' : 'day');
const sunOff = new THREE.Vector3(8, 20, 6);
const duckGlow = new THREE.PointLight(0xfff0c0, 0, 7, 1.5);   // 밤에 오리 주변을 비추는 따뜻한 등불
scene.add(duckGlow);
// ---------- 풍경(바이옴): 10레벨마다 바뀜. 위의 낮/노을/밤과 겹쳐서 적용 ----------
const BIOMES = [
  { id: 'lake',     lake: 0x2f6fc0, sky: 0xbfe6ff, cloud: 0xffffff },   //  1~10 🏞️ 호수 (조금 진한 파랑)
  { id: 'meadow',   lake: 0x5aa9dc, sky: 0xcdeeff, cloud: 0xffffff },   // 11~20 🌼 꽃 들판
  { id: 'mountain', lake: 0x3d9bb8, sky: 0xb1daf3, cloud: 0xffffff },   // 21~30 ⛰️ 산
  { id: 'canyon',   lake: 0x2fb3ad, sky: 0xffdcb6, cloud: 0xfff1e0 },   // 31~40 🏜️ 계곡
  { id: 'forest',   lake: 0x2e8780, sky: 0xc6ecdc, cloud: 0xf4fff8 },   // 41~50 🌲 숲
  { id: 'snow',     lake: 0x3a7fb8, sky: 0xe4f2fb, cloud: 0xffffff },   // 51~60 ❄️ 설원 (호수는 깊은 겨울 바다색: 연한 물길과 구분되게)
];
const biomeFor = n => BIOMES[Math.min(BIOMES.length - 1, Math.floor((n - 1) / 10))];
function applyTheme(name, biome) {
  const T = THEMES[name], B = biome || BIOMES[0];
  const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
  // 낮: 바이옴 색 그대로 / 노을·밤: 바이옴 색에 노을·밤 색을 섞음
  const k = name === 'day' ? 0 : name === 'sunset' ? 0.6 : 0.78;
  const bg = name === 'day' ? B.sky : T.bg;
  scene.background.setHex(bg);
  scene.fog.color.setHex(bg); scene.fog.near = T.fog[0]; scene.fog.far = T.fog[1];
  hemi.color.setHex(T.hemi[0]); hemi.groundColor.setHex(T.hemi[1]); hemi.intensity = T.hemi[2];
  sun.color.setHex(T.sun[0]); sun.intensity = T.sun[1]; sunOff.set(...T.sunOff);
  lakeMat.color.setHex(mix(B.lake, T.lake, k)); cloudMat.color.setHex(mix(B.cloud, T.cloud, k));
  duckGlow.intensity = T.glow;
}
// 반딧불·별빛용 동그란 빛
const steamTex = canvasTex(64, 64, (g, w, h) => {   // ♨️ 김: 가장자리가 흐릿한 흰 구름 덩이
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
});
const glowTex = canvasTex(64, 64, (g, w, h) => {
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,250,200,0.9)'); grd.addColorStop(1, 'rgba(255,240,150,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
});
const fireflyTex = canvasTex(64, 64, (g, w, h) => {
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,220,1)'); grd.addColorStop(0.3, 'rgba(220,255,120,0.85)'); grd.addColorStop(1, 'rgba(180,255,80,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
});
const clouds = [];
for (let i = 0; i < 14; i++) {
  const c = new THREE.Group();
  const n = 3 + (i % 3);
  for (let k = 0; k < n; k++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1.4 + Math.random() * 1.2, 10, 8), cloudMat);
    s.position.set(k * 1.7 - n * 0.8, Math.random() * 0.6, Math.random() * 1.2);
    c.add(s);
  }
  c.position.set((Math.random() - 0.5) * 160, 16 + Math.random() * 10, (Math.random() - 0.5) * 160);
  c.userData.speed = 0.4 + Math.random() * 0.6;
  scene.add(c); clouds.push(c);
}

// ---------- 오리 모델 ----------
function addOutlined(group, geo, mat, pos, scale, outline = true, e = 0.024) {
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(pos); if (scale) m.scale.copy(scale);
  m.castShadow = false;   // 오리는 그림자 없음
  group.add(m);
  if (outline) {
    // 윤곽선: 부품의 자식으로 붙여서 날개 퍼덕임·깃털 기울기를 같이 따라감.
    // 두께를 일정하게(+0.024) 해서 작은 부품(깃털·날개)도 윤곽이 또렷하게
    const sc = scale || V(1, 1, 1);
    const o = new THREE.Mesh(geo, outlineMat);
    o.scale.set((sc.x + e) / sc.x, (sc.y + e) / sc.y, (sc.z + e) / sc.z);
    m.add(o);
  }
  return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sph = new THREE.SphereGeometry(1, 20, 14);
const sphLow = new THREE.SphereGeometry(1, 10, 8);
// 🪨 울퉁불퉁 돌 모양 4가지: 각진 공을 자리마다 다르게 들쭉날쭉 + 바닥은 납작 (같은 자리 꼭짓점은 같이 움직여 틈이 안 생김)
const bumpyRockGeo = [0, 1, 2, 3].map(k => {
  const geo = new THREE.IcosahedronGeometry(1, 1), p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3.1 + k * 1.7) * Math.cos(v.z * 2.7 - k) + Math.sin(v.y * 4.3 + v.x * 1.9 + k * 2.3) * 0.6;
    v.multiplyScalar(1 + n * 0.17);
    if (v.y < -0.35) v.y = -0.35 + (v.y + 0.35) * 0.2;   // 바닥은 땅에 붙게 납작
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals(); geo.userData.keep = true; return geo;
});
const sphHi = new THREE.SphereGeometry(1, 36, 26);   // 오리 몸·머리용 매끈한 구
const sphMid = new THREE.SphereGeometry(1, 18, 14);
sphHi.userData.keep = sphMid.userData.keep = true;

// 오리 전용 재질: 4단계 부드러운 툰 음영 + 가장자리 림 라이트(테두리가 은은하게 밝아짐)
const duckGrad = new THREE.DataTexture(new Uint8Array([150, 200, 235, 255]), 4, 1, THREE.LuminanceFormat);
duckGrad.minFilter = duckGrad.magFilter = THREE.NearestFilter; duckGrad.needsUpdate = true;
const duckMatCache = {};
function duckToon(color, rim = 0.32) {
  const key = color + '_' + rim;
  if (duckMatCache[key]) return duckMatCache[key];
  const m = new THREE.MeshToonMaterial({ color, gradientMap: duckGrad });
  m.onBeforeCompile = sh => {
    sh.uniforms.rimStr = { value: rim };
    sh.fragmentShader = 'uniform float rimStr;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
      `float rimF = 1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
       gl_FragColor.rgb += vec3(1.0, 0.97, 0.85) * smoothstep(0.55, 0.95, rimF) * rimStr;
       #include <dithering_fragment>`);
  };
  m.customProgramCacheKey = () => 'duckRim' + rim;
  return (duckMatCache[key] = m);
}

const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2b1d14 });
const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const blushMat = new THREE.MeshBasicMaterial({ color: 0xff8fab, transparent: true, opacity: 0.75 });
const irisMat = new THREE.MeshBasicMaterial({ color: 0x6b4a2e });
const nostrilMat = new THREE.MeshBasicMaterial({ color: 0xb4581c });

// 소용돌이 무늬: 물길과 같은 물빛으로, 가운데만 살짝 깊은 파랑 → 가장자리는 물에 스며들 듯 투명.
// 팔은 물길 물결 줄무늬처럼 반투명 흰 곡선이고, 안쪽은 굵고 바깥으로 갈수록 가늘고 흐려짐
const whirlTex = canvasTex(128, 128, (g, w, h) => {
  const grd = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grd.addColorStop(0, 'rgba(40,130,205,0.7)'); grd.addColorStop(0.35, 'rgba(80,170,225,0.45)'); grd.addColorStop(0.75, 'rgba(127,208,245,0.15)'); grd.addColorStop(1, 'rgba(127,208,245,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(64, 64, 64, 0, Math.PI * 2); g.fill();
  g.lineCap = 'round';
  for (let arm = 0; arm < 4; arm++) {
    for (let t = 0; t < 0.98; t += 0.02) {   // 짧은 조각으로 그려서 굵기·진하기가 바깥으로 갈수록 줄어듦
      const P0 = u => { const a = arm * Math.PI / 2 + u * Math.PI * 2.4, r = 5 + u * 52; return [64 + Math.cos(a) * r, 64 + Math.sin(a) * r]; };
      const [x0, y0] = P0(t), [x1, y1] = P0(t + 0.025);
      g.strokeStyle = `rgba(255,255,255,${(0.9 * Math.min(1, t * 6) * Math.pow(1 - t, 0.6)).toFixed(3)})`; g.lineWidth = 2 + (1 - t) * 4;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
  }
});
const whirlMat = new THREE.MeshBasicMaterial({ map: whirlTex, transparent: true, depthWrite: false });
// 분수 물기둥: 물길 물과 같은 하늘색 그라데이션 + 물길처럼 반투명 흰 물결 줄 (위로 흘러가게 애니메이션)
const fountainTex = canvasTex(64, 128, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, w, 0);
  grd.addColorStop(0, 'rgba(127,208,245,0.8)'); grd.addColorStop(0.5, 'rgba(168,230,255,0.8)'); grd.addColorStop(1, 'rgba(127,208,245,0.8)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const x = 6 + ((i * 23) % 52), y = (i * 41) % h + 20, len = 18 + (i % 3) * 10;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 3, y - len / 2, x, y - len); g.stroke();
  }
});
fountainTex.wrapS = fountainTex.wrapT = THREE.RepeatWrapping; fountainTex.repeat.set(2, 1.5);
const fountainMat = new THREE.MeshBasicMaterial({ map: fountainTex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });   // 분수 물기둥
const fountainCoreMat = new THREE.MeshBasicMaterial({ color: 0xd4f2ff, transparent: true, opacity: 0.45, depthWrite: false });
const fountainBoilMat = new THREE.MeshBasicMaterial({ color: 0xc8eeff, transparent: true, opacity: 0.85 });
const fountainTopMat = new THREE.MeshBasicMaterial({ color: 0xb8e8fc, transparent: true, opacity: 0.85 });
// 분수 구멍 자리: 테두리 없이, 물속이 깊어 보이는 둥근 그라데이션 + 옅은 물결 고리 두 줄
const fountainPoolTex = canvasTex(128, 128, (g, w, h) => {
  const grd = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grd.addColorStop(0, 'rgba(30,115,195,0.75)'); grd.addColorStop(0.45, 'rgba(60,150,215,0.5)'); grd.addColorStop(0.8, 'rgba(127,208,245,0.15)'); grd.addColorStop(1, 'rgba(127,208,245,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(64, 64, 64, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2.5;
  for (const r of [34, 50]) { g.beginPath(); g.arc(64, 64, r, 0, Math.PI * 2); g.stroke(); }
});
const fountainPoolMat = new THREE.MeshBasicMaterial({ map: fountainPoolTex, transparent: true, depthWrite: false });
const fountainRippleGeo = new THREE.RingGeometry(0.9, 1, 32); fountainRippleGeo.userData.keep = true;
// 🌇🌙 저녁·밤 물길이면 소용돌이·분수도 같은 물빛으로 물들임 (물길 재질 색을 그대로 곱함)
const WHIRL_FOUNT_MATS = [whirlMat, fountainMat, fountainCoreMat, fountainBoilMat, fountainTopMat, fountainPoolMat];
WHIRL_FOUNT_MATS.forEach(m => { m.userData.base = m.color.clone(); });
function tintWaterProps(waterM) { for (const m of WHIRL_FOUNT_MATS) m.color.copy(m.userData.base).multiply(waterM.color); }

// 꽃게 (좌우로 왔다 갔다)
function makeFrog() {   // 🐸 앞(-z)이 오리 쪽
  const g = new THREE.Group(), green = toon(0x6cc24a);
  addOutlined(g, sphLow, green, V(0, 0.14, 0), V(0.2, 0.14, 0.22), true, 0.02);
  const belly = new THREE.Mesh(sphLow, toon(0xd9f2a6)); belly.scale.set(0.15, 0.08, 0.12); belly.position.set(0, 0.1, -0.1); g.add(belly);
  for (const sx of [-1, 1]) {
    addOutlined(g, sphLow, toon(0xffffff), V(sx * 0.09, 0.27, -0.1), V(0.065, 0.065, 0.065), true, 0.015);
    const pu = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0x222222 })); pu.scale.setScalar(0.033); pu.position.set(sx * 0.09, 0.28, -0.155); g.add(pu);
    const leg = new THREE.Mesh(sphLow, green); leg.scale.set(0.07, 0.05, 0.13); leg.position.set(sx * 0.17, 0.06, 0.04); g.add(leg);
    const arm = new THREE.Mesh(sphLow, green); arm.scale.set(0.04, 0.06, 0.04); arm.position.set(sx * 0.1, 0.05, -0.15); g.add(arm);
  }
  const cheek = new THREE.Mesh(sphLow, toon(0xff9fb6)); cheek.scale.set(0.12, 0.02, 0.02); cheek.position.set(0, 0.17, -0.2); g.add(cheek);   // 웃는 입
  return g;
}
function makeCrab() {   // 🦀 무서운 꽃게: 가시 돋친 검붉은 등껍질, 크고 뾰족한 집게(딱딱), 화난 눈썹, 이빨
  const g = new THREE.Group();
  const shell = toon(0xb3261e), dark = toon(0x7a140e), claw = toon(0xd2402a), tip = toon(0x3a0d0a);
  addOutlined(g, sph, shell, V(0, 0.2, 0), V(0.46, 0.2, 0.34));                       // 넓적한 등껍질
  for (const [x, z, s] of [[0, -0.05, 1], [-0.2, 0.02, 0.8], [0.2, 0.02, 0.8], [-0.1, 0.16, 0.7], [0.1, 0.16, 0.7], [0, 0.2, 0.6]]) {   // 등 가시
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.05 * s, 0.16 * s, 6), dark);
    sp.position.set(x, 0.36 + (0.1 - Math.abs(x)) * 0.25, z); g.add(sp);
  }
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(sx * 0.46, 0.22, -0.2); arm.userData.sx = sx; g.add(arm);   // 집게 팔 (좌우로 휘두름)
    addOutlined(arm, sphLow, claw, V(sx * 0.06, 0, 0), V(0.18, 0.13, 0.15));
    const lower = addOutlined(arm, new THREE.ConeGeometry(0.07, 0.34, 7), claw, V(sx * 0.1, -0.02, -0.24), null);   // 아래 집게날
    lower.rotation.x = -Math.PI / 2;
    const jaw = new THREE.Group(); jaw.position.set(sx * 0.1, 0.06, -0.1); arm.add(jaw);                     // 위 집게날 (딱딱 여닫음)
    const upper = addOutlined(jaw, new THREE.ConeGeometry(0.06, 0.3, 7), claw, V(0, 0, -0.14), null);
    upper.rotation.x = -Math.PI / 2;
    for (const c of [lower, upper]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 5), tip); t.position.y = 0.17; c.add(t); }   // 검은 집게 끝
    arm.userData.jaw = jaw;
    for (let k = 0; k < 3; k++) {   // 뾰족한 다리 3쌍
      const leg = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.36, 5), dark);
      leg.position.set(sx * 0.48, 0.1, -0.02 + k * 0.13); leg.rotation.z = sx * 1.15; g.add(leg);
    }
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6), dark);
    stalk.position.set(sx * 0.12, 0.44, -0.16); g.add(stalk);
    const eye = new THREE.Mesh(sphLow, toon(0xfff2a8)); eye.scale.setScalar(0.075); eye.position.set(sx * 0.12, 0.54, -0.17); g.add(eye);   // 노르스름한 눈
    const pupil = new THREE.Mesh(sphLow, eyeMat); pupil.scale.set(0.02, 0.045, 0.02); pupil.position.set(sx * 0.12, 0.54, -0.24); g.add(pupil);   // 세로로 찢어진 눈동자
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.04), tip);   // 화난 눈썹 (안쪽이 아래로)
    brow.position.set(sx * 0.13, 0.63, -0.2); brow.rotation.z = sx * 0.55; g.add(brow);
  }
  for (let k = -2; k <= 2; k++) {   // 삐죽삐죽 이빨
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 4), shineMat);
    tooth.position.set(k * 0.05, 0.16, -0.33); tooth.rotation.x = Math.PI; g.add(tooth);
  }
  const sh = new THREE.Mesh(blobGeo, waterShadowMat);   // 물 위 그림자 (몸·집게 넓이만큼 옆으로 넓게)
  sh.rotation.x = -Math.PI / 2; sh.scale.set(1.5, 1.1, 1); sh.position.set(0, 0.03, -0.05); sh.renderOrder = 3; g.add(sh); g.userData.sh = sh;
  return g;
}
// 🪿 물길의 물새 (장식): 오리가 아닌 여러 물새 — 기러기·원앙(수컷/암컷)·백조·논병아리. 귀엽게 큰 눈 + 볼터치. 얼굴은 로컬 -z
const SWIM_KINDS = ['goose', 'mandarin', 'swan', 'grebe'];
const SWIM_FROM = { mandarin: 2, grebe: 8, goose: 14, swan: 24 };   // 📒 물새가 처음 나오는 레벨 (도감이 한꺼번에 차지 않게 구간마다 하나씩)
const BUG_FROM = 11;   // 🦋 물길 연꽃 봉오리에 나비가 앉는 레벨 (꽃 들판부터, 밤 레벨 빼고)
function makeSwimBird(kind, baby) {
  const g = new THREE.Group(), bob = new THREE.Group(); g.add(bob);
  const O = (parent, geo, col, p, s, line = true, th = 0.022) => addOutlined(parent, geo, typeof col === 'number' ? toon(col) : col, p, s, line, th);
  const head = new THREE.Group(); bob.add(head);
  const wings = [], tailG = new THREE.Group(); bob.add(tailG);
  const wing = (col, x, y, z, sx, sy, sz) => {   // 어깨 축에 매단 날개: rotation.z 로 위·바깥으로 펼침 (퍼덕퍼덕)
    const side = Math.sign(x), pv = new THREE.Group(); pv.position.set(x * 0.55, y + sy * 0.55, z); bob.add(pv);
    const m = O(pv, sph, col, V(x * 0.45, -sy * 0.55, 0), V(sx, sy, sz)); wings.push({ pv, m, side, sy }); return pv;
  };
  const tail = (col, r, len, y, z, tilt) => { tailG.position.set(0, y, z); const t = new THREE.Mesh(new THREE.ConeGeometry(r, len, 6), toon(col)); t.rotation.x = -Math.PI / 2 - tilt; t.position.z = len * 0.35; tailG.add(t); };
  let headR = 0.11, beakCol = 0xff9a3c, beakLen = 0.1, eyeX = 0.065, cheek = 0xffb3c7, sc = 1.5;
  const neck = (col, pts, r) => {   // 매끈한 곡선 목 (+ 같은 곡선의 조금 굵은 윤곽선)
    const curve = new THREE.CatmullRomCurve3(pts.map(([y, z]) => V(0, y, z)));
    bob.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, r, 10, false), toon(col)));
    bob.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, r + 0.02, 10, false), outlineMat));
  };
  if (kind === 'goose') {   // 🪿 기러기: 회갈색 몸 + 날개 끝 줄무늬, 긴 목, 흰 이마, 주황 부리
    O(bob, sph, 0x9c9184, V(0, 0.14, 0.04), V(0.24, 0.16, 0.36));
    O(bob, sph, 0xe9e3d6, V(0, 0.09, -0.06), V(0.2, 0.1, 0.26), false);   // 밝은 배
    for (const sx of [-1, 1]) { const pv = wing(0x6f655a, sx * 0.17, 0.2, 0.1, 0.08, 0.09, 0.26); for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(sphLow, toon(0xf3eee4)); st.scale.set(0.012, 0.012, 0.06); st.position.set(sx * 0.15, -0.05 - k * 0.035, 0.02 + k * 0.03); pv.add(st); } }   // 날개 + 끝 줄무늬
    tail(0x4a423a, 0.08, 0.16, 0.22, 0.32, 0.5);
    neck(0x7d7367, [[0.18, -0.2], [0.32, -0.25], [0.45, -0.26], [0.55, -0.28]], 0.06);
    head.position.set(0, 0.58, -0.29); O(head, sph, 0x6b6157, V(0, 0, 0), V(0.11, 0.1, 0.12));
    const fh = new THREE.Mesh(sphLow, toon(0xffffff)); fh.scale.set(0.05, 0.035, 0.02); fh.position.set(0, 0.0, -0.115); head.add(fh);   // 흰 이마
    beakCol = 0xf28c5c; headR = 0.11; sc = 1.2;
  } else if (kind === 'swan') {   // 🦢 백조: 새하얀 몸 + S자 긴 목 + 주황 부리(검은 혹)
    O(bob, sph, 0xffffff, V(0, 0.15, 0.04), V(0.26, 0.17, 0.38));
    for (const sx of [-1, 1]) wing(0xf3f6fa, sx * 0.16, 0.24, 0.12, 0.1, 0.1, 0.26);   // 살짝 부푼 날개
    tail(0xffffff, 0.07, 0.14, 0.24, 0.36, 0.7);
    neck(0xffffff, [[0.2, -0.24], [0.36, -0.21], [0.48, -0.14], [0.6, -0.19], [0.65, -0.27]], 0.055);   // S자 목
    head.position.set(0, 0.67, -0.31); O(head, sph, 0xffffff, V(0, 0, 0), V(0.1, 0.095, 0.115));
    const knob = new THREE.Mesh(sphLow, toon(0x222222)); knob.scale.set(0.035, 0.03, 0.03); knob.position.set(0, 0.0, -0.1); head.add(knob);
    beakCol = 0xff8c2a; headR = 0.1; sc = 1.25;
  } else if (kind === 'mandarin' || kind === 'mandarinF') {   // 원앙: 수컷은 주황 돛깃·보라 가슴·흰 눈썹 줄·빨간 부리, 암컷은 회갈색 + 흰 눈테
    const male = kind === 'mandarin';
    O(bob, sph, male ? 0xd9904a : 0x8f8378, V(0, 0.13, 0.04), V(0.22, 0.15, 0.3));
    if (male) {
      O(bob, sph, 0x6b3f7a, V(0, 0.16, -0.18), V(0.17, 0.13, 0.12));   // 보라 가슴
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 6, 20), toon(0xffffff)); band.position.set(0, 0.16, -0.13); band.scale.set(1, 0.75, 1); bob.add(band);   // 가슴의 흰 줄
      O(bob, sph, 0x3b3245, V(0, 0.24, 0.12), V(0.15, 0.06, 0.2));   // 짙은 등
      for (const sx of [-1, 1]) { const pv = wing(0x7a5a48, sx * 0.17, 0.17, 0.08, 0.06, 0.08, 0.19); const sail = O(pv, sph, 0xff8a1f, V(sx * 0.0, 0.1, 0.04), V(0.03, 0.12, 0.1), true, 0.018); sail.rotation.z = sx * -0.25; }   // 날개 + 🧡 주황 돛깃 (원앙의 상징, 날개와 함께 움직임)
    } else for (const sx of [-1, 1]) wing(0x756a60, sx * 0.16, 0.18, 0.08, 0.07, 0.08, 0.2);
    tail(male ? 0x3b3245 : 0x6f645a, 0.06, 0.13, 0.2, 0.28, 0.5);
    head.position.set(0, 0.33, -0.2);
    O(head, sph, male ? 0xe08a3a : 0x9a8f86, V(0, 0, 0), V(0.14, 0.13, 0.14));
    if (male) {
      O(head, sph, 0x2f7d5a, V(0, 0.08, 0.03), V(0.11, 0.07, 0.14), false);   // 초록빛 정수리
      const crest = new THREE.Mesh(sphLow, toon(0x2f7d5a)); crest.scale.set(0.05, 0.06, 0.1); crest.position.set(0, 0.06, 0.12); crest.rotation.x = 0.6; head.add(crest);   // 뒤로 늘어진 머리깃
      for (const sx of [-1, 1]) { const st = new THREE.Mesh(sphLow, toon(0xffffff)); st.scale.set(0.02, 0.03, 0.09); st.position.set(sx * 0.1, 0.045, 0.02); st.rotation.y = sx * 0.3; head.add(st); }   // 넓은 흰 눈썹 줄
      for (const sx of [-1, 1]) { const wh = new THREE.Mesh(sphLow, toon(0xff9a3c)); wh.scale.set(0.05, 0.04, 0.05); wh.position.set(sx * 0.09, -0.06, 0.0); head.add(wh); }   // 주황 수염깃
    } else for (const sx of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 14), toon(0xffffff)); ring.position.set(sx * 0.07, 0.03, -0.1); ring.rotation.y = sx * 0.5; head.add(ring); const ln = new THREE.Mesh(sphLow, toon(0xffffff)); ln.scale.set(0.01, 0.01, 0.06); ln.position.set(sx * 0.095, 0.03, -0.03); head.add(ln); }   // 암컷: 흰 눈테 + 눈 뒤 흰 줄
    beakCol = male ? 0xe8433a : 0x7a6e66; headR = 0.14; beakLen = 0.08; eyeX = 0.07; sc = 1.1;
  } else {   // 🐤 논병아리: 작고 동글, 짙은 갈색 몸 + 적갈색 목·볼 + 엉덩이가 뽀송하게 솟음
    O(bob, sph, 0x6e5a48, V(0, 0.12, 0.03), V(0.2, 0.14, 0.24));
    O(bob, sph, 0xd8c9b4, V(0, 0.21, 0.2), V(0.1, 0.08, 0.08));   // 뽀송한 엉덩이
    for (const sx of [-1, 1]) wing(0x5a4838, sx * 0.15, 0.15, 0.04, 0.05, 0.07, 0.15);
    head.position.set(0, 0.3, -0.13);
    O(head, sph, 0x3d2f26, V(0, 0, 0), V(0.12, 0.115, 0.12));
    for (const sx of [-1, 1]) { const ch = new THREE.Mesh(sphLow, toon(0xb5532e)); ch.scale.set(0.05, 0.06, 0.07); ch.position.set(sx * 0.07, -0.04, -0.02); head.add(ch); }   // 적갈색 볼
    const gape = new THREE.Mesh(sphLow, toon(0xf1e3a0)); gape.scale.setScalar(0.02); gape.position.set(0, -0.02, -0.11); head.add(gape);   // 부리 밑 노란 점
    beakCol = 0x2b2420; headR = 0.12; beakLen = 0.07; eyeX = 0.06; sc = 0.95;
  }
  const bk = new THREE.Mesh(new THREE.ConeGeometry(0.035, beakLen, 6), toon(beakCol)); bk.rotation.x = -Math.PI / 2; bk.position.set(0, -0.015, -headR - beakLen * 0.35); head.add(bk);
  for (const sx of [-1, 1]) {   // 반짝이는 큰 눈 + 볼터치
    const eye = new THREE.Mesh(sphLow, eyeMat); eye.scale.set(0.024, 0.03, 0.018); eye.position.set(sx * eyeX, 0.025, -headR * 0.82); head.add(eye);
    const hl = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0xffffff })); hl.scale.setScalar(0.009); hl.position.set(sx * eyeX + 0.007, 0.038, -headR * 0.82 - 0.016); head.add(hl);
    const ck = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: cheek, transparent: true, opacity: 0.75 })); ck.scale.set(0.024, 0.014, 0.01); ck.position.set(sx * (eyeX + 0.025), -0.025, -headR * 0.7); head.add(ck);
  }
  const sh = new THREE.Mesh(blobGeo, waterShadowMat); sh.rotation.x = -Math.PI / 2; sh.scale.set(0.6, 0.85, 1); sh.position.y = 0.025; sh.renderOrder = 3; g.add(sh);
  g.userData = { bob, head, wings, tailG, sh };
  g.scale.setScalar(sc * (baby ? 0.62 : 1));
  return g;
}
// 물새들의 행동: 진짜 물새처럼 — 발로 물을 저을 때마다 쭉 나아갔다 미끄러지는 헤엄, 부드럽게 방향 틀기(몸도 살짝 기울임),
//   가만히 떠서 두리번, 깃털 다듬기, 날개 퍼덕이기, 물구나무 먹이 찾기(기러기·원앙·백조), 잠수(논병아리), 물 털기. 새끼는 엄마를 졸졸
//   위치는 물길 기준 (al: 무리 자리에서 앞뒤 거리, lt: 옆 거리, h: 물길 방향 기준 머리 방향)
function sbPickAct(b) {   // 다음 행동 고르기
  b.at = 0; b.tlook = 0;
  const s = world.samples[b.i], wl = Math.max(0.3, s.w - 0.45);
  if (b.baby && b.lead) { b.act = Math.random() < 0.8 ? 'swim' : 'float'; b.dur = 0.8 + Math.random() * 1.5; return; }   // 새끼: 엄마 뒤를 졸졸
  const r = Math.random();
  if (r < 0.42) {   // 헤엄쳐서 새 자리로 (무리 대장 근처, 대장은 무리 자리 안에서)
    b.act = 'swim';
    const L = b.lead && !b.lead.baby ? b.lead : null;
    b.tal = L ? clamp(L.al + (Math.random() - 0.5) * 2.2, -b.A, b.A) : (Math.random() * 2 - 1) * b.A;
    b.tlt = clamp(L ? L.lt + (Math.random() - 0.5) * 1.4 : (Math.random() * 2 - 1) * wl, -wl, wl);
    b.dur = 9;
  } else if (r < 0.62) { b.act = 'float'; b.dur = 1.5 + Math.random() * 2.5; }
  else if (r < 0.74) { b.act = 'preen'; b.dur = 1.8 + Math.random() * 1.4; b.ps = Math.random() < 0.5 ? 1 : -1; }
  else if (r < 0.84) { b.act = 'flap'; b.dur = 1.3; }
  else { b.act = b.kind === 'grebe' ? 'dive' : 'dabble'; b.dur = b.kind === 'grebe' ? 2.6 : 1.7; }
}
const sbTmp = {};
function updateSwimBirds(dt) {
  const S = world && world.samples;
  if (!S || !world.swimBirds || dt <= 0) return;
  const BS = world.swimBirds;
  for (const b of BS) {
    const s0 = S[b.i], wl = Math.max(0.3, s0.w - 0.45);
    b.at += dt;
    // 🦆 오리가 가까이 오면: 하던 걸 멈추고 반대쪽으로 서둘러 헤엄쳐 비킴
    const near = Math.hypot(P.x - b.x, P.z - b.z) < 2.0 && Math.abs(P.y - s0.y) < 1 && b.act !== 'dive';
    if (near && !b.flee) { b.flee = 1.6; b.act = 'swim'; b.at = 0; b.dur = 3; b.tlt = clamp((P.lat > b.lt ? -1 : 1) * wl, -wl, wl); b.tal = clamp(b.al + (Math.random() - 0.5), -b.A, b.A); }
    if (b.flee) b.flee = Math.max(0, b.flee - dt);
    if (b.baby && b.lead && b.act === 'swim') { const L = b.lead, gap = 0.5 * (1 + b.k * 0.45); b.tal = clamp(L.al - Math.cos(L.h) * gap, -b.A - 1, b.A + 1); b.tlt = clamp(L.lt - Math.sin(L.h) * gap, -wl, wl); }
    // 이번 행동에서 바라는 몸 자세 (아래에서 부드럽게 따라감)
    let vGoal = 0, pitchG = 0, riseG = 0, headY = 0, headX = 0, wingG = 0, wingSpread = 0, rollG = 0;
    b.pad += dt * (b.flee ? 10 : b.baby ? 7.5 : 5);   // 발 젓기 박자
    const thrust = Math.max(0, Math.sin(b.pad));   // 젓는 순간 쭉 → 그다음 미끄러짐
    if (b.act === 'swim') {
      const dAl = b.tal - b.al, dLt = b.tlt - b.lt, dist = Math.hypot(dAl, dLt);
      const want = Math.atan2(dLt, dAl), dh = Math.atan2(Math.sin(want - b.h), Math.cos(want - b.h));
      const rate = b.flee ? 3.2 : 1.3, turn = clamp(dh, -dt * rate, dt * rate);
      b.h += turn; rollG = -turn / dt * 0.12;   // 도는 쪽으로 몸이 살짝 기울어짐
      const facing = Math.cos(dh) > 0.3 ? 1 : 0.25;   // 방향을 다 틀기 전엔 천천히
      vGoal = (b.flee ? 0.75 : b.baby ? 0.42 : 0.3) * (0.35 + 0.9 * thrust) * facing * Math.min(1, dist / 0.35 + 0.2);
      pitchG = -0.05 * thrust; headX = 0.06 * thrust;   // 저을 때 고개가 살짝 앞으로
      headY = Math.sin(b.at * 0.9 + b.ph) * 0.15;
      if ((dist < 0.12 && !b.baby) || b.at > b.dur) sbPickAct(b);
    } else if (b.act === 'float') {   // 가만히 떠서 두리번두리번
      b.tlook -= dt; if (b.tlook <= 0) { b.tlook = 0.6 + Math.random() * 1.2; b.look = (Math.random() - 0.5) * 1.6; }
      headY = b.look || 0; headX = Math.sin(b.at * 1.3 + b.ph) * 0.06;
      b.h += Math.sin(b.at * 0.5 + b.ph) * dt * 0.15;   // 물살에 몸이 아주 천천히 돌아감
      if (b.at > b.dur) sbPickAct(b);
    } else if (b.act === 'preen') {   // 고개를 돌려 날개 깃털 콕콕 다듬기
      const k = smooth01(b.at / 0.4) * smooth01((b.dur - b.at) / 0.4);
      headY = b.ps * 2.3 * k; headX = (-0.45 + Math.sin(b.at * 22) * 0.12) * k; rollG = b.ps * 0.12 * k;
      wingG = 0.3 * k;
      if (b.at > b.dur) sbPickAct(b);
    } else if (b.act === 'flap') {   // 가슴을 세우고 날개를 활짝 퍼덕퍼덕 + 물방울
      const k = smooth01(b.at / 0.25) * smooth01((b.dur - b.at) / 0.25);
      pitchG = 0.55 * k; riseG = 0.07 * k; wingSpread = k; headX = -0.3 * k;
      wingG = k * (1.0 + 0.65 * Math.sin(b.at * 17));
      if (k > 0.5 && Math.random() < dt * 25) { const sd = Math.random() < 0.5 ? 1 : -1, fx = Math.cos(b.yaw), fz = -Math.sin(b.yaw); spawnDrop(b.x + fx * sd * 0.3, b.g.position.y + 0.25, b.z + fz * sd * 0.3, fx * sd * 1.2, 1 + Math.random(), fz * sd * 1.2, 0.035, 0.45); }
      if (b.at > b.dur) { b.act = 'shake'; b.at = 0; b.dur = 0.5; }
    } else if (b.act === 'dabble') {   // 엉덩이를 하늘로! 물구나무서서 먹이 찾기
      const k = smooth01(b.at / 0.35) * smooth01((b.dur - b.at) / 0.35);
      pitchG = -1.25 * k; riseG = -0.06 * k; headX = -0.4 * k;
      if (b.at > 0.3 && !b.splashed) { b.splashed = true; spawnRipple(b.x, b.g.position.y, b.z, 0.6 * b.g.scale.x); }
      if (b.at > b.dur) { b.splashed = false; b.act = 'shake'; b.at = 0; b.dur = 0.5; }
    } else if (b.act === 'dive') {   // 논병아리: 쏙 잠수 → 물속에서 이동 → 다른 곳에서 퐁 떠오름
      if (b.at < 0.3) { pitchG = -0.9; riseG = -0.4 * (b.at / 0.3); }
      else if (b.at < b.dur - 0.3) {
        if (b.g.visible) { b.g.visible = false; spawnRipple(b.x, b.g.position.y, b.z, 0.5); b.tal = (Math.random() * 2 - 1) * b.A; b.tlt = (Math.random() * 2 - 1) * wl; }
        b.al += (b.tal - b.al) * damp(1.2, dt); b.lt += (b.tlt - b.lt) * damp(1.2, dt);
        riseG = -0.4;
      } else if (!b.g.visible) {
        b.g.visible = true; b.rise = -0.3;
        spawnRipple(b.x, b.g.position.y, b.z, 0.55);
        for (let q = 0; q < 6; q++) spawnDrop(b.x, b.g.position.y + 0.1, b.z, (Math.random() - 0.5) * 0.8, 0.8 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8, 0.03, 0.4);
      }
      if (b.at > b.dur) { b.act = 'shake'; b.at = 0; b.dur = 0.5; }
    } else if (b.act === 'shake') {   // 부르르 물 털기
      const k = Math.sin(Math.min(1, b.at / b.dur) * Math.PI);
      rollG = Math.sin(b.at * 45) * 0.28 * k; headY = Math.sin(b.at * 45 + 1) * 0.4 * k;
      if (Math.random() < dt * 30 * k) spawnDrop(b.x, b.g.position.y + 0.2, b.z, (Math.random() - 0.5) * 1.4, 0.6 + Math.random() * 0.6, (Math.random() - 0.5) * 1.4, 0.025, 0.35);
      if (b.at > b.dur) sbPickAct(b);
    }
    // 움직이기 (물길 기준): 저으면 빨리 붙고, 멈출 땐 천천히 미끄러짐
    b.v += (vGoal - b.v) * damp(vGoal > b.v ? 6 : 1.6, dt);
    b.al += Math.cos(b.h) * b.v * dt; b.lt += Math.sin(b.h) * b.v * dt;
    b.al = clamp(b.al, -b.A - 1.2, b.A + 1.2); b.lt = clamp(b.lt, -wl, wl);
    const D6 = damp(6, dt);
    b.pitch += (pitchG - b.pitch) * D6; b.roll += (rollG - b.roll) * D6; b.rise += (riseG - b.rise) * D6;
    b.hy += (headY - b.hy) * damp(5, dt); b.hx += (headX - b.hx) * damp(8, dt);
    b.wing += (wingG - b.wing) * damp(14, dt); b.spread += (wingSpread - b.spread) * D6;
  }
  for (let i = 0; i < BS.length; i++) for (let j = i + 1; j < BS.length; j++) {   // 서로 몸이 겹치지 않게 살짝 밀어냄
    const a = BS[i], c = BS[j]; if (a.i !== c.i || !a.g.visible || !c.g.visible) continue;
    const dA = c.al - a.al, dL = c.lt - a.lt, d = Math.hypot(dA, dL), minD = 0.32 * (a.g.scale.x + c.g.scale.x);
    if (d < minD && d > 1e-4) { const push = (minD - d) * 0.5 * Math.min(1, dt * 8); a.al -= dA / d * push; a.lt -= dL / d * push; c.al += dA / d * push; c.lt += dL / d * push; }
  }
  // 🦆💥 오리가 물새 무리를 뚫고 지나가지 않게: 몸이 닿으면 물새를 살짝 밀어내며 지나감 (오리도 아주 조금 옆으로 밀림)
  if (state === 'playing' && !P.air) for (const b of BS) {
    const s0 = S[b.i];
    if (!b.g.visible || Math.abs(P.y - s0.y) > 0.8 || Math.abs(P.prog - s0.d) > b.A + 3) continue;
    const dA = b.al - (P.prog - s0.d), dL = b.lt - P.lat, d = Math.hypot(dA, dL), minD = 0.3 * b.g.scale.x + 0.42 * duck.scale.x;
    if (d >= minD) continue;
    const ua = d > 1e-4 ? dA / d : 0, ul = d > 1e-4 ? dL / d : (P.lat > 0 ? -1 : 1), push = minD - d;
    b.al += ua * push * 0.85; b.lt += ul * push * 0.85;   // 물새가 대부분 밀려남
    b.v = Math.max(b.v, 0.4); if (!b.flee) { b.flee = 1.2; b.act = 'swim'; b.at = 0; b.dur = 2.5; }
    P.x -= s0.nx * ul * push * 0.15; P.z -= s0.nz * ul * push * 0.15;   // 오리는 살짝만
    if (elapsed - (b.bumpT || -9) > 0.6) { b.bumpT = elapsed; spawnRipple(b.x, s0.y, b.z, 0.5); }
  }
  for (const b of BS) {   // 그리기
    // 샘플 사이를 이어서(보간) 위치·방향을 구함 — 가장 가까운 샘플로 반올림하면 0.25씩 툭툭 끊겨 움직였음
    const u = b.g.userData, fi = clamp(b.i + b.al / 0.25, 0, S.length - 1.001), i0 = Math.floor(fi), f = fi - i0, A0 = S[i0], A1 = S[i0 + 1];
    const s = sbTmp; for (const key of ['x', 'y', 'z', 'tx', 'tz', 'nx', 'nz']) s[key] = A0[key] + (A1[key] - A0[key]) * f;
    s.bank = (A0.bank || 0) + ((A1.bank || 0) - (A0.bank || 0)) * f;
    const x = s.x + s.nx * b.lt, z = s.z + s.nz * b.lt;
    const dx = s.tx * Math.cos(b.h) + s.nx * Math.sin(b.h), dz = s.tz * Math.cos(b.h) + s.nz * Math.sin(b.h);
    let dy = Math.atan2(-dx, -dz) - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * damp(10, dt);
    b.x = x; b.z = z;
    b.g.position.set(x, s.y + (s.bank || 0) * b.lt + 0.02, z); b.g.rotation.y = b.yaw;
    const fl = Math.sin(elapsed * 2.1 + b.ph) * 0.012;   // 물결에 둥실
    u.bob.position.y = fl + b.rise; u.bob.rotation.x = b.pitch; u.bob.rotation.z = b.roll + Math.sin(elapsed * 1.5 + b.ph) * 0.03;
    u.head.rotation.y = b.hy; u.head.rotation.x = b.hx;
    for (const w of u.wings) {   // 날개: 접힘 0 → 퍼덕(위·바깥) / 깃털 다듬을 땐 고개 돌린 쪽만 살짝
      const a = b.act === 'preen' ? (w.side === b.ps ? b.wing : 0) : b.wing;
      w.pv.rotation.z = w.side * a; w.m.scale.y = w.sy * (1 + b.spread * 1.3);
    }
    u.tailG.rotation.y = Math.sin(elapsed * (b.act === 'shake' ? 40 : 3) + b.ph) * (b.act === 'shake' ? 0.5 : 0.12);   // 꽁지 살랑
    u.sh.position.y = 0.025 - b.rise - fl;   // 그림자는 물 위에 그대로
    if (b.v > 0.12 && b.g.visible && Math.random() < dt * 4 * b.v) spawnRipple(x - dx * 0.25 * b.g.scale.x, s.y, z - dz * 0.25 * b.g.scale.x, 0.32 * b.g.scale.x);   // 헤엄친 뒤로 물결
  }
}

// 귀여운 오리: 큰 머리(2등신), 반짝이는 큰 눈 + 깜빡임, 볼터치, 머리 깃털, 작은 부리
function makeDuck(opts = {}) {
  const body = opts.body || 0xffd84d, bill = opts.bill || 0xff9a3c;
  const root = new THREE.Group();
  const bob = new THREE.Group(); root.add(bob);
  const B = duckToon(body), Bi = duckToon(bill, 0.2);
  const belly = new THREE.Color(body).lerp(new THREE.Color(0xfff6d0), 0.38).getHex();   // 배·볼은 살짝 밝은 크림색
  addOutlined(bob, sphHi, B, V(0, 0.22, 0.04), V(0.4, 0.31, 0.44));                 // 몸통 (작고 동글)
  addOutlined(bob, sphMid, duckToon(belly, 0.2), V(0, 0.23, -0.23), V(0.24, 0.17, 0.18), false);   // 앞가슴 밝은 털
  const tail = addOutlined(bob, sphMid, B, V(0, 0.4, 0.42), V(0.12, 0.1, 0.15));    // 꼬리
  tail.rotation.x = -0.6;
  const tail2 = addOutlined(bob, sphMid, B, V(0, 0.47, 0.5), V(0.06, 0.06, 0.09));  // 꼬리 끝 살짝 위로
  tail2.rotation.x = -0.9;
  addOutlined(bob, sphHi, B, V(0, 0.74, -0.2), V(0.34, 0.32, 0.32));                // 큰 머리
  addOutlined(bob, sphMid, duckToon(belly, 0.15), V(0, 0.665, -0.41), V(0.16, 0.1, 0.1), false);  // 부리 주변 밝은 얼굴
  // 머리 깃털 3가닥
  const tufts = [];
  [[0, 1.08, -0.16, 0], [-0.06, 1.05, -0.12, 0.5], [0.06, 1.05, -0.12, -0.5]].forEach(([x, y, z, r]) => {
    const t = addOutlined(bob, sphMid, B, V(x, y, z), V(0.04, 0.1, 0.04));
    t.rotation.z = r; t.rotation.x = -0.3; tufts.push(t);
  });
  // 부리: 위아래 두 겹으로 살짝 웃는 모양 + 콧구멍
  const up = addOutlined(bob, sphMid, Bi, V(0, 0.68, -0.52), V(0.12, 0.045, 0.1));
  up.rotation.x = -0.15;
  addOutlined(bob, sphMid, duckToon(0xf08a2c, 0.15), V(0, 0.645, -0.5), V(0.09, 0.03, 0.08), false);
  for (const sx of [-1, 1]) {
    const n = new THREE.Mesh(sphLow, nostrilMat); n.scale.set(0.012, 0.007, 0.01); n.position.set(sx * 0.035, 0.712, -0.6); bob.add(n);
  }
  // 날개: 몸보다 조금 진한 노랑 + 윤곽선, 끝에 깃털 두 겹
  const wingCol = opts.wing || 0xf2b01e, W = duckToon(wingCol, 0.25);
  const tip = duckToon(new THREE.Color(wingCol).multiplyScalar(0.9).getHex(), 0.2);
  const wingL = addOutlined(bob, sphHi, W, V(-0.39, 0.28, 0.06), V(0.08, 0.15, 0.25));
  const wingR = addOutlined(bob, sphHi, W, V(0.39, 0.28, 0.06), V(0.08, 0.15, 0.25));
  for (const w of [wingL, wingR]) for (const [y, z] of [[-0.35, 0.55], [-0.05, 0.8]]) {
    const f = new THREE.Mesh(sphMid, tip); f.scale.set(0.9, 0.45, 0.35); f.position.set(0, y, z); w.add(f);   // 날개 끝 깃털 (날개 크기 기준)
  }
  const eyes = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(sx * 0.135, 0.79, -0.475);
    eye.rotation.y = sx * -0.35;
    const pupil = new THREE.Mesh(sphMid, eyeMat); pupil.scale.set(0.065, 0.085, 0.04); eye.add(pupil);
    const iris = new THREE.Mesh(sphMid, irisMat); iris.scale.set(0.045, 0.04, 0.01); iris.position.set(0, -0.032, -0.033); eye.add(iris);   // 눈 아래쪽 갈색 반사
    const s1 = new THREE.Mesh(sphMid, shineMat); s1.scale.set(0.026, 0.028, 0.01); s1.position.set(-sx * 0.018, 0.03, -0.037); eye.add(s1);
    const s2 = new THREE.Mesh(sphMid, shineMat); s2.scale.setScalar(0.012); s2.position.set(sx * 0.02, -0.028, -0.04); eye.add(s2);
    bob.add(eye); eyes.push(eye);
    const blush = new THREE.Mesh(sphMid, blushMat);
    blush.scale.set(0.075, 0.04, 0.02); blush.position.set(sx * 0.22, 0.665, -0.44); blush.rotation.y = sx * -0.6;
    bob.add(blush);
  }
  if (opts.bow) { // 엄마 오리 리본
    addOutlined(bob, sphLow, toon(0xff7fa0), V(-0.1, 1.04, -0.12), V(0.1, 0.065, 0.045), false);
    addOutlined(bob, sphLow, toon(0xff7fa0), V(0.1, 1.04, -0.12), V(0.1, 0.065, 0.045), false);
    addOutlined(bob, sphLow, toon(0xff5f88), V(0, 1.04, -0.12), V(0.045, 0.045, 0.045), false);
  }
  root.userData = { bob, wingL, wingR, eyes, tufts, blinkT: 1 + Math.random() * 3 };
  const s = opts.scale || 1; root.scale.setScalar(s);
  return root;
}
// 🏁 라이벌 오리: 🐥 꼬마 경주 오리(주황+빨간 머리띠) / 😎 번개 오리(하늘색+선글라스) / 👑 챔피언 오리(보라+금관)
function makeRival(kind, body) {
  const d = makeDuck({ body: body || (kind === 'champ' ? 0xc6a4ff : kind === 'bolt' ? 0x7cc8ff : 0xffb35c) });
  const bob = d.userData.bob;
  if (kind === 'kid') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.045, 8, 28), toon(0xff4d5a)); band.rotation.x = Math.PI / 2 - 0.25; band.position.set(0, 0.9, -0.2); bob.add(band);
    const knot = new THREE.Mesh(sphLow, toon(0xff4d5a)); knot.scale.set(0.08, 0.06, 0.1); knot.position.set(0, 0.95, 0.12); bob.add(knot);
  } else if (kind === 'bolt') {
    const black = toon(0x1d1d28);
    for (const sx of [-1, 1]) { const lens = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.03), black); lens.position.set(sx * 0.13, 0.8, -0.5); lens.rotation.y = sx * -0.3; bob.add(lens); }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.02), black); bridge.position.set(0, 0.82, -0.53); bob.add(bridge);
  } else {
    const gold = toon(0xffcf3a), crown = new THREE.Group(); crown.position.set(0, 1.0, -0.18); bob.add(crown);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.12, 14, 1, true), gold); crown.add(ring);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 5), gold); sp.position.set(Math.cos(a) * 0.17, 0.11, Math.sin(a) * 0.17); crown.add(sp); }
  }
  return d;
}
// ❄️🛷 썰매: 나무 판 + 앞이 둥글게 말린 쇠 날 두 줄 + 앞 손잡이 끈. 오리 몸 아래에 깔림 (오리 기준 크기)
const SLED_COLS = [0xff922b, 0x4dabf7, 0xb197fc, 0x69db7c];   // 라이벌 썰매 색 (내 썰매는 빨강)
function makeSled(col = 0xe03131) {
  const g = new THREE.Group(), wood = toon(col), metal = toon(0x868e96), E = 0.025;
  addOutlined(g, BOX, wood, V(0, -0.1, 0.02), V(0.62, 0.06, 1.0), true, E);                       // 앉는 판
  for (const sx of [-1, 1]) {
    addOutlined(g, BOX, wood, V(sx * 0.2, -0.15, 0.02), V(0.06, 0.06, 0.8), true, 0.02);          // 다리
    const run = new THREE.Mesh(BOX, metal); run.scale.set(0.05, 0.03, 1.05); run.position.set(sx * 0.24, -0.19, 0.04); g.add(run);   // 쇠 날
    const tg = new THREE.TorusGeometry(0.1, 0.022, 6, 12, Math.PI); tg.rotateZ(-Math.PI / 2);   // 앞쪽 말린 날: 쇠 날 끝에서 앞으로 둥글게 말려 올라감 (C 모양)
    const tip = new THREE.Mesh(tg, metal); tip.rotation.set(0, Math.PI / 2, 0); tip.position.set(sx * 0.24, -0.09, -0.48); g.add(tip);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), metal); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.01, -0.5); g.add(bar);
  return g;
}
let sledMine = null;   // 내 오리 썰매 (눈썰매 레이스·❄️ 언 물길에서 붙임)
const FROZEN_LEVELS = [51, 52, 53, 54, 55, 56, 57, 58, 59];   // ❄️ 겨울(12~2월)에 물길이 눈길로 바뀌는 레벨 (시험: 51 → 괜찮으면 51~59)
const FROZEN_LIFT = 0.2;      // 언 물길: 눈은 물 높이 그대로라 오리(+썰매)를 이만큼 올려 그림
const FROZEN_END = 10;        // 언 물길: 끝 10칸은 물 (눈길이 연못 물빛으로 녹아듦 · 여기서 썰매를 내리고 헤엄쳐 들어감)
let frozenLift = 0;           // 지금 오리를 올려 그리는 높이 (물에 닿으면 부드럽게 0 으로)
function frozenSnowAt() { return !!(world && world.frozen && state !== 'win' && state !== 'outro' && P.idx < world.samples.length - 1 - FROZEN_END); }
function setDuckSled(on) {
  if (on && !sledMine) sledMine = makeSled();
  if (!sledMine) return;
  if (on && sledMine.parent !== duck) duck.add(sledMine);
  if (on) sledMine.visible = true;
  if (!on && sledMine.parent) sledMine.parent.remove(sledMine);
}
// ❄️ 눈송이: 여섯 갈래 + 잔가지, 은은한 하늘빛 (빙글빙글 둥실)
const flakeMat = new THREE.MeshBasicMaterial({ color: 0xe7f5ff }), flakeMat2 = new THREE.MeshBasicMaterial({ color: 0x74c0fc });
function makeSnowflake() {
  const g = new THREE.Group(), arm = new THREE.Group();
  for (let k = 0; k < 6; k++) {
    const a = new THREE.Group(); a.rotation.z = k * Math.PI / 3; arm.add(a);
    const o = new THREE.Mesh(BOX, flakeMat2); o.scale.set(0.1, 0.42, 0.06); o.position.y = 0.2; a.add(o);
    const m = new THREE.Mesh(BOX, flakeMat); m.scale.set(0.06, 0.4, 0.08); m.position.y = 0.2; a.add(m);
    for (const sx of [-1, 1]) { const b = new THREE.Mesh(BOX, flakeMat); b.scale.set(0.05, 0.14, 0.08); b.position.set(sx * 0.06, 0.28, 0); b.rotation.z = -sx * 0.8; a.add(b); }
  }
  const c = new THREE.Mesh(sphLow, flakeMat); c.scale.set(0.09, 0.09, 0.06); arm.add(c);
  g.add(arm); g.userData.arm = arm;
  return g;
}
// ⛄ 꼬마 눈사람 (언 물길에서 연꽃 대신): 처음엔 맨몸 + 눈만, 닿으면 core(모자·목도리·당근 코·팔)가 뿅
function makeBudSnowman() {
  const g = new THREE.Group(), snowM = toon(0xffffff), coal = toon(0x2b2b33);
  addOutlined(g, sphLow, snowM, V(0, 0.2, 0), V(0.26, 0.24, 0.26), true, 0.03);
  addOutlined(g, sphLow, snowM, V(0, 0.52, 0), V(0.18, 0.17, 0.18), true, 0.03);
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(sphLow, coal); e.scale.setScalar(0.025); e.position.set(sx * 0.06, 0.56, 0.15); g.add(e); }
  const core = new THREE.Group(); g.add(core); core.scale.setScalar(0.01);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 8), toon(0xff7a1a)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.52, 0.2); core.add(nose);
  const red = toon(0xe03131);
  addOutlined(core, new THREE.TorusGeometry(1, 0.35, 8, 20), red, V(0, 0.38, 0), V(0.17, 0.17, 0.12), true, 0.02).rotation.x = Math.PI / 2;   // 목도리
  addOutlined(core, BOX, red, V(0.1, 0.3, 0.14), V(0.06, 0.14, 0.03), true, 0.015);
  addOutlined(core, new THREE.CylinderGeometry(1, 1, 1, 14), toon(0x2b2b33), V(0, 0.68, 0), V(0.14, 0.03, 0.14), true, 0.02);   // 모자
  addOutlined(core, new THREE.CylinderGeometry(1, 1, 1, 14), toon(0x2b2b33), V(0, 0.77, 0), V(0.09, 0.16, 0.09), true, 0.02);
  for (const sx of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 5), toon(0x7a4a24)); a.position.set(sx * 0.25, 0.48, 0); a.rotation.z = sx * -0.9; core.add(a); }
  g.scale.setScalar(1.5);   // (하얀 눈 위라 연꽃보다 크게)
  return { g, core };
}
const flagTex = label => canvasTex(256, 48, (g, w, h) => {   // 체크무늬 + 글자 현수막
  for (let x = 0; x < w / 12; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#222' : '#fff'; g.fillRect(x * 12, y * 12, 12, 12); }
  g.fillStyle = 'rgba(255,255,255,.88)'; g.fillRect(w / 2 - 62, 6, 124, 36);
  g.fillStyle = '#e8590c'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, w / 2, 25);
});
const startTex = flagTex('START'), finishTex = flagTex('FINISH');
const checkerTex = canvasTex(64, 64, (g) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { g.fillStyle = (x + y) % 2 ? '#222' : '#fff'; g.fillRect(x * 8, y * 8, 8, 8); } });
// 🏁 레이스 출발선: 빨강·노랑 체크 (하얀 선은 물빛과 잘 구분이 안 됐음)
const startLineTex = canvasTex(128, 32, (g) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#ffd43b' : '#f03e3e'; g.fillRect(x * 16, y * 16, 16, 16); } });
startLineTex.wrapT = THREE.RepeatWrapping;
const startLineMat = new THREE.MeshBasicMaterial({ map: startLineTex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
const checkerMat = new THREE.MeshBasicMaterial({ map: checkerTex, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
// 눈 깜빡임 + 몸 말랑말랑 (모든 오리 공통)
function cuteIdle(d, dt, t) {
  const u = d.userData;
  u.blinkT -= dt;
  let k = 1;
  if (u.blinkT < 0.12) k = 0.12;
  if (u.blinkT < 0) u.blinkT = 2 + Math.random() * 3;
  for (const e of u.eyes) e.scale.y = k;
  const sq = Math.sin(t * 8.4) * 0.035;
  u.bob.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5);
}

// ---------- 파티클 (물보라, 하트/별 폭죽) ----------
const particles = [];
const dropGeo = new THREE.SphereGeometry(1, 6, 4);
const dropMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
const dropPool = [], spritePool = [];
function spawnDrop(x, y, z, vx, vy, vz, size, life, mat) {
  if (quality === 0 && Math.random() < 0.5) return;   // 📱 낮은 화질: 물방울 절반만
  const m = dropPool.pop() || new THREE.Mesh(dropGeo, dropMat);
  m.material = mat || dropMat;
  m.position.set(x, y, z); m.visible = true; scene.add(m);
  particles.push({ m, vx, vy, vz, life, max: life, size, grav: 9, kind: 'drop' });
}
function spawnSprite(tex, x, y, z, vx, vy, vz, size, life, grav = 2.2) {
  let s = spritePool.pop();
  if (!s) s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
  s.material.map = tex; s.material.opacity = 1; s.material.needsUpdate = true;
  s.position.set(x, y, z); scene.add(s);
  particles.push({ m: s, vx, vy, vz, life, max: life, size, grav, kind: 'sprite' });
}
function burst(x, y, z, n, power, size, life = 0.7) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * power;
    spawnDrop(x, y, z, Math.cos(a) * r, power * (0.8 + Math.random()), Math.sin(a) * r, size * (0.6 + Math.random() * 0.6), life * (0.7 + Math.random() * 0.6));
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.m);
      (p.kind === 'drop' ? dropPool : spritePool).push(p.m);
      particles.splice(i, 1); continue;
    }
    p.vy -= p.grav * dt;
    p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
    const k = p.life / p.max;
    if (p.kind === 'drop') p.m.scale.setScalar(p.size * (0.3 + 0.7 * k));
    else { p.m.scale.setScalar(p.size * (0.6 + 0.4 * Math.sin(Math.min(1, (1 - k) * 4) * Math.PI / 2))); p.m.material.opacity = Math.min(1, k * 2.5); }
  }
}

// ---------- 트랙 생성 ----------
// 🙂 보통 / 🔥 어려움: 차이는 물길 폭. 어려움 = 원래 폭, 보통 = 레벨 4부터 점점 넓어져 레벨 20~ 은 1.24배
const isHard = () => save.diff === 'hard';
const widthMul = n => isHard() ? 1 : 1 + 0.24 * clamp((n - 3) / 17, 0, 1);
// 🛣️ 보통 난이도: 바깥쪽에 벽이 없는 코너는 바깥쪽이 살짝 높게 기울임 (원심력을 조금 버텨 줌)
// bank = 옆으로 1 갈 때 높아지는 양 (+ 면 왼쪽이 높음). 코너 앞뒤로 부드럽게 기울었다 펴짐
const BANK_MAX = Math.tan(Math.PI / 6), BANK_G = 4.5;   // 최대 30° / 안쪽으로 미는 세기
function bankTrack(S) {
  const N = S.length, raw = new Float32Array(N), plain = q => !(q.fall || q.ramp || q.gap || q.jet || q.lift || q.slide || q.loopZone || q.fork || q.stone || q.cliff || q.pool || q.land || q.race || q.hop || q.rail || q.ih > 0.02);
  const bendAt = i => { const s = S[i], a = S[i - 4], b = S[i + 4]; return (b.tx - a.tx) * s.nx + (b.tz - a.tz) * s.nz; };   // + : 왼쪽으로 휨 → 바깥 = 오른쪽
  const segs = [];   // 기울일 코너들
  for (let i = 4; i < N - 4; i++) {
    const bend = bendAt(i);
    if (Math.abs(bend) < 0.06) continue;
    // 한 코너(같은 쪽으로 휘는 구간)를 통째로 봄: 바깥 난간이 조금이라도 있으면 그 코너는 기울이지 않음
    // (예전엔 난간 끊긴 가운데만 솟아서 물 가장자리가 출렁이는 것처럼 보였음)
    let j = i;
    while (j + 1 < N - 4 && Math.abs(bendAt(j + 1)) >= 0.06 && Math.sign(bendAt(j + 1)) === Math.sign(bend)) j++;
    let walled = false, ok = true;
    for (let k = i; k <= j; k++) {
      if (k >= i + 5 && k <= j - 5 && (bend > 0 ? S[k].wr : S[k].wl)) walled = true;   // 앞뒤 5칸은 직선(난간 있음)과 겹쳐 재는 곳이라 빼고 봄
      if (!plain(S[k])) ok = false;
    }
    // 짧은 코너, 또는 바로 앞뒤에 같은 쪽으로 도는 코너가 붙어 있으면 기울이지 않음 → 기울었다 폈다가 금방 반복되면 물이 출렁이는 것처럼 보임
    if (j - i < 28) ok = false;
    for (let k = Math.max(4, i - 14); k < i && ok; k++) if (Math.abs(bendAt(k)) >= 0.06 && Math.sign(bendAt(k)) === Math.sign(bend)) ok = false;
    for (let k = j + 1; k <= Math.min(N - 5, j + 14) && ok; k++) if (Math.abs(bendAt(k)) >= 0.06 && Math.sign(bendAt(k)) === Math.sign(bend)) ok = false;
    if (!walled && ok) segs.push({ i, j, sg: Math.sign(bend) });
    i = j;
  }
  // 반대쪽으로 도는 코너가 바로 이어지면(S자) 한쪽 높음 → 반대쪽 높음으로 금방 뒤집혀 물이 울렁이는 것처럼 보임
  // → 가까이(40칸 안) 붙은 반대 방향 코너 쌍은 긴 쪽 하나만 기울임
  for (let k = 0; k + 1 < segs.length; k++) {
    const p = segs[k], q = segs[k + 1];
    if (p.drop || p.sg === q.sg || q.i - p.j > 40) continue;
    if (q.j - q.i > p.j - p.i) p.drop = true; else q.drop = true;
  }
  for (const g of segs) if (!g.drop) for (let k = g.i; k <= g.j; k++) raw[k] = -clamp(bendAt(k) * 2.6, -BANK_MAX, BANK_MAX);   // 바깥쪽이 높아지도록
  let cur = raw;
  for (let pass = 0; pass < 2; pass++) {   // 앞뒤 12칸 평균으로 부드럽게 (두 번)
    const out = new Float32Array(N); let acc = 0;
    for (let i = 0; i < N; i++) {
      acc += cur[Math.min(N - 1, i + 12)] - (i - 13 >= 0 ? cur[i - 13] : 0);
      if (i === 0) { acc = 0; for (let k = 0; k <= 12; k++) acc += cur[k]; }
      out[i] = acc / 25;
    }
    cur = out;
  }
  // 폭포·점프 등(기울이지 않는 곳) 바로 앞뒤에서 기울기가 뚝 0이 되면 물 가장자리에 턱(작은 낙차)이 생김 → 12칸에 걸쳐 서서히 0으로
  const near = new Float32Array(N).fill(99);
  for (let i = 0, last = -99; i < N; i++) { if (!plain(S[i])) last = i; near[i] = i - last; }
  for (let i = N - 1, last = N + 99; i >= 0; i--) { if (!plain(S[i])) last = i; near[i] = Math.min(near[i], last - i); }
  for (let i = 0; i < N; i++) { const v = cur[i] * Math.min(1, near[i] / 12); if (Math.abs(v) > 0.004 && plain(S[i])) S[i].bank = v; }
}
function sampleTrack(def) {
  const out = []; const STEP = 0.25, WM = widthMul(def.no || 1);
  let x = 0, y = 0, z = 0, th = -Math.PI / 2, d = 0;   // 동쪽(화면 오른쪽)으로 출발
  const push = (p, slope = 0, flags = {}) => {
    const fx = -Math.sin(th), fz = -Math.cos(th);
    out.push({ x, y, z, tx: fx, tz: fz, nx: fz, nz: -fx, d, slope,   // n = 진행 방향의 왼쪽
      fall: p.t === 'F' || !!flags.fall, lip: !!flags.lip, lift: !!flags.lift, vlift: !!flags.vlift, rail: !!flags.rail, rlane: flags.rlane || 0, rlaneW: flags.rlaneW || 0, ramp: !!flags.ramp, gap: !!flags.gap || !!p.hopGap, jet: !!flags.jet, big: !!flags.big, loopIn: !!flags.loopIn, lf: flags.lf || 0, lfv: flags.lfv || 0, loopZone: !!p.loop || !!p.arena || !!p.boom || !!p.bmIn || !!p.fun || !!p.ride || !!p.fnIn, arena: !!p.arena, boom: !!p.boom, bmIn: !!p.bmIn, fun: !!p.fun, fnIn: !!p.fnIn, fnRb: p.rb || 0, fnSg: p.sg || 0, cliff: !!flags.cliff, pool: !!flags.pool, land: !!p.land, slide: !!p.slide, stone: !!p.stone, so: p.stone ? p.so : 0, hop: !!p.hopGap, race: !!p.race, epi: !!p.epi, coaster: !!p.hills, crest: !!flags.crest, chain: !!flags.chain, dock: !!flags.dock, dockOff: flags.dockOff || 0,
      fork: !!p.fork, fside: p.fork ? p.fside : 0, fv: p.fork ? p.fv || 'classic' : '', ih: (flags.ih || 0) * WM, ic: (flags.ic || 0) * WM, fast: !!flags.fast,   // 🔀 갈림길: 가운데 섬 반폭(ih), 빠른 쪽(fside)
      w: p.arena ? (p.ad * (p.aw - AR_CELL / 2) / Math.hypot(p.ad, p.aw - AR_CELL)) + 0.3 : (p.w || def.width) / 2 * WM,   // 🎈🧩 공터: 대각선 샘플에서 네모 구석까지 덮는 반폭 (장식·기둥이 공터를 피하게)
      wl: p.walls === 'both' || p.walls === 'L',
      wr: p.walls === 'both' || p.walls === 'R' });
  };
  push(def.pieces[0]);
  for (const p of def.pieces) {
    const len = p.t === 'C' ? Math.abs(p.angle * Math.PI / 180) * p.radius : p.len;
    const n = Math.max(1, Math.round(len / STEP)), ds = len / n;
    const dth = p.t === 'C' ? (p.angle * Math.PI / 180) / n : 0;
    const y0 = y;
    if (p.t === 'AR') {   // 🎈🧩 공터: 입구(아래 구석) → 출구(대각선 위 구석)로 곧게. 방향(th)은 그대로 앞쪽
      const fx = -Math.sin(th), fz = -Math.cos(th), nx = fz, nz = -fx, sh = -p.sg * (p.aw - AR_CELL), x0 = x, z0 = z;
      for (let i = 0; i < n; i++) { const u = (i + 1) / n; x = x0 + fx * p.ad * u + nx * sh * u; z = z0 + fz * p.ad * u + nz * sh * u; d += ds; push(p); }
      continue;
    }
    for (let i = 0; i < n; i++) {
      th += dth / 2; x += -Math.sin(th) * ds; z += -Math.cos(th) * ds; th += dth / 2; d += ds;
      let slope = 0;
      if (p.t === 'J') {   // 점프대: 경사로로 올라갔다가 → 물길이 끊긴 구간(gap)
        const u = (i + 1) * ds;
        if (u <= p.ramp + 1e-6) { const v = u / p.ramp; y = y0 + p.h * v * v; push(p, 0, { ramp: true, jet: !!p.jet }); }
        else { y = y0 - (p.gdrop || 0) * (u - p.ramp) / (p.len - p.ramp); push(p, 0, { gap: true }); }   // gdrop: 내리막 점프 (착지점이 더 낮음)
        continue;
      }
      if (p.t === 'CL') {   // ⛰️ 절벽: 짧은 빈 공간(떨어지는 곳) → 아래 깊은 웅덩이
        const u = (i + 1) * ds;
        y = y0 - p.drop;
        push(p, 0, u <= p.gap + 1e-6 ? { gap: true, cliff: true } : { pool: u <= p.gap + p.poolLen });
        continue;
      }
      if (p.t === 'L') {   // 🎯 멀리뛰기: 가속 경사로 → 아래로 내려간 넓은 빈 공간
        const u = (i + 1) * ds;
        if (u <= p.ramp + 1e-6) { const v = u / p.ramp; y = y0 + p.h * v * v; push(p, 0, { ramp: true, jet: true }); }
        else { y = y0 - p.drop; push(p, 0, { gap: true, big: true }); }
        continue;
      }
      if (p.liftUp) {   // 🛗 물 엘리베이터 오르막 (나선 슬라이드 뒤)
        const v = (i + 1) / n;
        y = y0 + p.rise * v * v * (3 - 2 * v); push(p, -p.rise * 6 * v * (1 - v) / len, { lift: true });
        continue;
      }
      if (p.slide) {   // 🛝 워터슬라이드: 일정하게 쭉 내려감 (drop 이 음수면 🌀 물살에 밀려 빙글빙글 올라감)
        const u = (i + 1) / n;
        if (p.hills) {   // 🎢 롤러코스터: 언덕 = sin² 혹 (꼭대기 crest 표시)
          const v = Math.PI * p.hills * u, sl = p.drop / len - p.amp * Math.PI * p.hills * Math.sin(2 * v) / len;
          const vp = Math.PI * p.hills * i / n;
          y = y0 - p.drop * u + p.amp * Math.sin(v) ** 2;
          push(p, sl, { crest: Math.sin(2 * vp) > 0 && Math.sin(2 * v) <= 0 });
          continue;
        }
        y = y0 - p.drop * u; push(p, p.drop / len, p.drop < 0 ? { lift: true } : {});
        continue;
      }
      if (p.t === 'V') {   // 🎢 골짜기: 앞 35% 는 깊은 폭포, 뒤 65% 는 물 엘리베이터로 다시 올라감
        const u = (i + 1) / n, A = p.A || 0.35;
        if (u <= A) { const v = u / A; y = y0 - p.depth * v * v * (3 - 2 * v); push(p, p.depth * 6 * v * (1 - v) / (A * len), { fall: true }); }
        else { const v = (u - A) / (1 - A); y = y0 - p.depth * (1 - v * v * (3 - 2 * v)); push(p, -p.depth * 6 * v * (1 - v) / ((1 - A) * len), { lift: true, vlift: true }); }
        continue;
      }
      if (p.t === 'F') { // 부드러운 S자 낙차 (가운데가 가장 가파름)
        const u = (i + 1) / n;
        y = y0 - p.drop * (u * u * (3 - 2 * u));
        slope = p.drop * 6 * u * (1 - u) / len;
        if (p.drop >= LIP_DROP) {   // 💦 큰 폭포: 끝에서 살짝 더 내려갔다가 다시 올라옴 → 끝이 살짝 들려 있어서 붕 뛰는 듯
          const a = clamp((u - LIP_A) / (1 - LIP_A), 0, 1);
          y -= LIP_H * Math.sin(Math.PI * a);
          slope += LIP_H * Math.PI / (1 - LIP_A) * Math.cos(Math.PI * a) / len;
          push(p, slope, { lip: a > 0.5 });
          continue;
        }
      }
      if (p.cart) {   // 🚃 광산 기차 레일: 승강장(평평) → 언덕 두 번 오르내림 → 끝(평평). 가운데쯤에서 레일이 둘로 갈라졌다 다시 합쳐짐
        const u = (p.cu0 ?? 0) + (i + 1) / n * ((p.cu1 ?? 1) - (p.cu0 ?? 0)), v = clamp((u - 0.05) / 0.9, 0, 1);   // u: 레일 전체에서의 위치
        const hill = uu => { const vv = clamp((uu - 0.05) / 0.9, 0, 1); return uu < 0.05 || uu > 0.95 ? 0 : 2.0 * Math.sin(Math.PI * vv) + 1.0 * Math.sin(5 * Math.PI * vv); };
        y = y0 + hill(u) - hill(p.cu0 ?? 0);   // 오르락내리락 언덕 여러 개 (y0 = 이 조각 시작 높이라서 그 높이의 언덕만큼 빼 줌 → 조각 이음매가 매끈)
        if (p.ride) {   // 🎢 놀이동산 롤러코스터 (코인 슬라이드 레이스): 레일 하나 · 체인으로 천천히 높이 올라가 → 크게 뚝 떨어지고 → 통통 언덕 셋
          const ss = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
          // 승강장(앞 14%)·내리는 곳(뒤 16%)은 평평 + 레일이 물길 한쪽 옆으로 붙고 남는 쪽은 물 (dock: 옆에서 타고 옆으로 내림)
          const fh = uu => uu < 0.14 ? 0 : uu < 0.36 ? 8 * ss((uu - 0.14) / 0.22) : uu < 0.48 ? 8 - 11 * ss((uu - 0.36) / 0.12)
            : uu < 0.82 ? -3 + 3 * ss((uu - 0.48) / 0.34) + 2.2 * Math.sin(3 * Math.PI * (uu - 0.48) / 0.34) ** 2 : 0;
          y = y0 + fh(u) - fh(p.cu0 ?? 0);
          const env = Math.max(1 - ss((u - 0.13) / 0.05), ss((u - 0.83) / 0.04));
          // 통통 언덕 구간에서 레일이 둘로: ⚡ 빠른 레일(가깝게 나란히) / 🪙 코인 레일(바깥으로 크게 빙 돎)
          const sp = ss((u - 0.48) / 0.05) * ss((0.8 - u) / 0.05), tt = clamp((u - 0.5) / 0.28, 0, 1);
          push(p, 0, { rail: true, rlane: 0.85 * sp, rlaneW: 0.95 * sp + 3.4 * Math.sin(Math.PI * tt) ** 1.3, dockOff: DOCK_OFF * env, chain: u > 0.14 && u < 0.36, dock: env > 0.98 });
          continue;
        }
        const sm01 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
        const env = sm01((v - 0.32) / 0.1) * sm01((0.74 - v) / 0.1), tt = clamp((v - 0.32) / 0.42, 0, 1);
        // rlane: 빠른 레일 (가깝게 나란히) / rlaneW: 🪙 코인 레일 (바깥으로 크게 빙 돌아감)
        push(p, 0, { rail: true, rlane: 0.85 * env, rlaneW: 0.95 * env + 3.4 * Math.sin(Math.PI * tt) ** 1.3 });
        continue;
      }
      if (p.fun) {   // 🌪️ 깔때기 구간: 물길은 없음 (그릇·아래 관은 따로 그림). 높이만 나오는 물길까지 고르게
        y = y0 - p.drop * (i + 1) / n; push(p, 0); continue;
      }
      if (p.loop) {   // 🎢 루프 직선: 앞 45%는 가속 물살, 55% 지점에서 루프 관으로 들어감
        const dd = (i + 1) * ds, lin = len * 0.55, s01 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
        // 깔때기: 입구 앞에서 왼쪽(출구 줄) 절반이 서서히 막혀 물길이 입구 관 폭으로 좁아짐 → 오리가 자연스럽게 입구로 들어감
        //   lf = 좁아진 정도(0~1), lfv = 깔때기 둑 높이(1 → 끝에서 물속으로 비스듬히 사라짐. 내려오는 출구 관과 겹치지 않게 입구 2.2 앞에서 끝남)
        const lf = dd < lin ? s01((dd - 1.0) / 4.5) : 0, lfv = dd < lin ? s01((lin - 2.2 - dd) / 0.8) * lf : 0;
        push(p, 0, { jet: dd < len * 0.45, loopIn: dd >= lin && dd - ds < lin, lf, lfv });
        continue;
      }
      if (p.fork) {   // 섬은 앞뒤 끝이 뾰족하게 (물길이 넓어진 뒤에 시작)
        const dd = (i + 1) * ds, r = x => { const u = clamp((x - 2) / 3, 0, 1); return u * u * (3 - 2 * u); };
        const ns = p.ns ?? 0.38, mid = clamp((dd / len - ns) / 0.17, 0, 1), sq = mid * mid * (3 - 2 * mid) * r(len - dd);
        push(p, 0, { ih: p.ih * r(dd) * r(len - dd), ic: p.fside * (p.sq ?? 0.65) * sq, fast: dd / len > ns + 0.07 && len - dd > 3.5 });
        continue;
      }
      push(p, slope);
    }
  }
  // 폭 변화를 부드럽게
  const raw = out.map(s => s.w);
  for (let i = 0; i < out.length; i++) {
    if (out[i].arena) continue;   // 🎈 공터 샘플은 폭을 섞지 않음 (앞뒤 물길이 넓어지지 않게)
    let sum = 0, c = 0;
    for (let k = -8; k <= 8; k++) { const j = i + k; if (j >= 0 && j < out.length && !out[j].arena) { sum += raw[j]; c++; } }
    out[i].w = sum / c;
  }
  return out;
}

// 샘플을 따라 리본 메쉬 생성: offA/offB(s) = 법선 방향 오프셋, yA/yB = 높이
function ribbon(samples, i0, i1, offA, yA, offB, yB, mat, vScale) {
  const pos = [], uv = [], idx = [];
  for (let i = i0; i <= i1; i++) {
    const s = samples[i];
    const a = offA(s), b = offB(s), ya = typeof yA === 'function' ? yA(s) : yA, yb = typeof yB === 'function' ? yB(s) : yB;   // 높이도 샘플마다 다르게 줄 수 있음
    const bk = s.bank || 0;   // 🛣️ 기울어진 코너: 옆으로 갈수록 높이가 달라짐
    pos.push(s.x + s.nx * a, s.y + ya + bk * a, s.z + s.nz * a, s.x + s.nx * b, s.y + yb + bk * b, s.z + s.nz * b);
    const v = vScale ? s.d / vScale : 0;
    uv.push(0, v, 1, v);
    if (i < i1) { const k = (i - i0) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

// 🌊 물 표면은 기울기(경사 코너·비탈)와 상관없이 같은 밝기로: 법선을 모두 위로
// (툰 셰이딩이 기울어진 면을 다른 단계로 칠해서 코너만 물색이 달라 보였음)
function flatUp(mesh) {
  const nm = mesh.geometry.attributes.normal;
  for (let i = 0; i < nm.count; i++) nm.setXYZ(i, 0, 1, 0);
  nm.needsUpdate = true; return mesh;
}

// 🎢 루프 입구 깔때기: 물길 왼쪽(+lat)이 막히는 안쪽 경계. lf=1 이면 입구 관(오른쪽 절반)의 왼쪽 벽 자리
function funnelEdge(s) {
  const tubeEdge = -0.5 * s.w + Math.min(0.85, 0.5 * s.w - 0.04) + 0.06;
  return s.w - s.lf * (s.w - tubeEdge);
}

// 플래그가 켜진 연속 구간 [시작, 끝] 목록
function runs(samples, key) {
  const r = []; let st = -1;
  for (let i = 0; i < samples.length; i++) {
    const on = samples[i][key] && (i === 0 || true);
    if (on && st < 0) st = i;
    if ((!on || i === samples.length - 1) && st >= 0) { r.push([st, on ? i : i - 1]); st = -1; }
  }
  return r.filter(([a, b]) => b > a);
}

const WALL_T = 0.32, WALL_H = 0.5, BASE_D = 0.9;
// 🪃 부메랑 미끄럼틀 벽: 휜 벽(사분원) 반지름 · 꼭대기 높이 · 벽 끝 각도
const BOOM_RQ = 5.0, BOOM_H = 4.5, BOOM_TOP = 1.5, BOOM_UR = 2.4;   // BOOM_UR: 벽 양 끝 U자 반지름
// 벽 위 오리 자리: tau 0 → 1 (올라갔다 내려옴), h = 올라가는 높이, lat0 = 들어온 줄에서의 옆 위치
//   앞으로는 벽 곡면을 따라 (높이 ↔ 앞 거리), 옆으로는 들어온 줄 → 나가는 줄로 서서히 옮겨 감
// 🌊🪨 자연 바위 파도 벽 (일반 레벨 부메랑): 레벨 지형 색의 오목한 바위 벽 + 꼭대기는 파도처럼 앞으로 말림 + 위에서 흘러내리는 얇은 물
//    벽 밑·옆·뒤는 땅까지 이어진 바위 덩어리, 가장자리엔 큰 돌·덤불, 두 물길 사이는 바위 언덕
const ROCK_PAL = {
  canyon:   { bands: ['#e9a86a', '#d98b52', '#f2c48c', '#c97a45', '#e3995e'], boulder: 0xc98a55, top: 0xd99a5f, bush: 0x8fb35a },
  forest:   { bands: ['#9aa39a', '#8a938b', '#a9b1a6', '#7f8880', '#959e94'], boulder: 0x8d948b, top: 0x6fae5f, bush: 0x4f9a52 },
  snow:     { bands: ['#e3f1f9', '#d2e6f2', '#eef8fd', '#c3dbeb', '#dcecf6'], boulder: 0xd6e8f3, top: 0xffffff, bush: 0xeaf4fa },
  mountain: { bands: ['#a8a39b', '#97928a', '#b6b1a8', '#8b867f', '#a09b93'], boulder: 0x9a958c, top: 0x7cc576, bush: 0x5fbf6a },
};
const rockTexCache = {};
const rapidMat = new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });   // 🪃🌪️ 들어가는 급류의 하얀 물살 (물색은 그대로 비치게 옅게)
const rockFilmMat = new THREE.MeshBasicMaterial({ color: 0x8fd3f5, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });   // 바위 벽을 흘러내리는 얇은 물
const boomStreamMat = new THREE.MeshBasicMaterial({ map: cascadeTex, color: 0xf2fbff, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });   // 바위 벽을 타고 내려오는 물줄기 몇 가닥
// 🌇🌙 부메랑·깔때기 물도 레벨 물빛(저녁 보랏빛·밤 남색·50~ 짙은 물)에 맞춤 (tintWaterProps 가 같이 물들임)
for (const m of [rockFilmMat, boomStreamMat, rapidMat, funWaterMat, funFlowMat]) { m.userData.base = m.color.clone(); WHIRL_FOUNT_MATS.push(m); }
function rockTex(id) {   // 가로로 켜켜이 쌓인 바위 결 + 작은 얼룩
  if (rockTexCache[id]) return rockTexCache[id];
  const pal = ROCK_PAL[id] || ROCK_PAL.mountain;
  const tex = canvasTex(128, 128, (g, w, h) => {
    let y = 0, k = 0, sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    while (y < h) { const bh = 8 + rnd() * 18; g.fillStyle = pal.bands[k++ % pal.bands.length]; g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + k) * 2.5); g.lineTo(w, y + bh); g.lineTo(0, y + bh); g.fill(); y += bh; }
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 + rnd() * 0.08})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 3, 0, Math.PI * 2); g.fill(); }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return (rockTexCache[id] = tex);
}
function buildRockWave(add, B, E, O, prof, P3, lo, hi, biomeId) {
  const pal = ROCK_PAL[biomeId] || ROCK_PAL.mountain, rockMat = new THREE.MeshToonMaterial({ map: rockTex(biomeId), gradientMap: gradTex, side: THREE.DoubleSide });
  const simple = (B.k || 1) < 1;   // 🪃 작은 부메랑: 큰 돌·덤불·울퉁불퉁한 가장자리 없이 매끈한 벽만 (간소하게)
  const base = Math.min(E.y - BASE_D - 0.5, LAKE_Y - 0.5) - E.y;   // 땅(호수 바닥) 높이 (E 기준)
  // 꼭대기를 파도처럼 앞으로 말기: 벽 끝에서 작은 반지름으로 더 돌아 앞으로 굽음
  const full = prof.slice(), [fT, uT] = prof[prof.length - 1];
  for (let k = 1; k <= 6; k++) { const ph = BOOM_TOP + 0.6 * k / 6, rr = 1.1 * B.k; full.push([fT + rr * (Math.sin(ph) - Math.sin(BOOM_TOP)), uT + rr * (Math.cos(BOOM_TOP) - Math.cos(ph))]); }
  const ext = simple ? 0.12 : 0.35, lo2 = lo - ext, hi2 = hi + ext, C = 30;   // (물길 폭보다 조금만 넓게: 작은 부메랑은 거의 딱 맞게)
  const noise = (lat, r) => Math.sin(lat * 1.7 + r * 0.9) * Math.cos(lat * 0.8 - r * 1.3) + Math.sin(r * 2.3 + lat * 0.4) * 0.5;
  { // 바위 벽 면 (가운데 오리가 타는 곳은 매끈, 가장자리·꼭대기는 울퉁불퉁)
    const pos = [], uv = [], idx = [];
    let arc = 0;
    full.forEach(([f, up], r) => {
      if (r) arc += Math.hypot(f - full[r - 1][0], up - full[r - 1][1]);
      for (let c = 0; c <= C; c++) {
        const lat = hi2 - (hi2 - lo2) * c / C, edge = Math.min(1, Math.max(0, (Math.min(lat - lo, hi - lat) < 1.2 ? 1 - Math.min(lat - lo2, hi2 - lat) / 1.8 : 0)), Math.max(0, (r - prof.length + 3) / 8));
        const bump = simple ? 0 : noise(lat, r * 0.4) * (0.06 + 0.4 * edge), up2 = up + (r === full.length - 1 ? 0.15 * noise(lat * 2, 3) : 0);
        pos.push(...P3(lat, f - bump * 0.5, up2 + bump * 0.6)); uv.push((lat - lo2) / 4, arc / 3);
      }
      if (r) { const r0 = (r - 1) * (C + 1), r1 = r * (C + 1); for (let c = 0; c < C; c++) idx.push(r0 + c, r0 + c + 1, r1 + c, r0 + c + 1, r1 + c + 1, r1 + c); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, rockMat); m.receiveShadow = true; add(m);
  }
  { // 💧 위에서 흘러내리는 얇은 물 (오리가 타는 가운데 부분, 꼭대기 말린 곳 아래부터 앞 바닥까지): 물빛 막 + 하얀 물줄기가 아래로 흐름
    const UXT = B.ur * Math.PI / 2 * 0.96, pr = prof.slice().reverse(), la = lo + UXT + 0.3, lb = hi - UXT - 0.3, M = 16, pos = [], uv = [], idx = [];
    let arc = 0;
    pr.forEach(([f, up], r) => {
      if (r) arc += Math.hypot(f - pr[r - 1][0], up - pr[r - 1][1]);
      for (let c = 0; c <= M; c++) { const lat = lb - (lb - la) * c / M; pos.push(...P3(lat, f - 0.04, up + 0.05)); uv.push((lat - la) / 3, arc / 2.4); }
      if (r) { const r0 = (r - 1) * (M + 1), r1 = r * (M + 1); for (let c = 0; c < M; c++) idx.push(r0 + c, r0 + c + 1, r1 + c, r0 + c + 1, r1 + c + 1, r1 + c); }
    });
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, rockFilmMat); m.renderOrder = 2; add(m); }   // 벽 전체를 덮은 얇은 물빛 막 (레벨 물빛)
    // 💦 물줄기: 벽 전체를 덮던 하얀 커튼 대신, 굵기가 제각각인 몇 가닥이 꼭대기에서 좁게 시작해 아래로 갈수록 퍼지며 흘러내림
    const sr = mulberry(B.i0 * 17 + 3), K = Math.max(3, Math.round((lb - la) / 1.5)), total = arc;
    for (let j = 0; j < K; j++) {
      const c0 = la + (lb - la) * (j + 0.5) / K + (sr() - 0.5) * (lb - la) / K * 0.5, w0 = 0.22 + sr() * 0.35, u0 = sr();
      const sp = [], su = [], si = []; let ac = 0;
      pr.forEach(([f, up], r) => {
        if (r) ac += Math.hypot(f - pr[r - 1][0], up - pr[r - 1][1]);
        const hw = w0 * (0.45 + 0.55 * ac / (total || 1));   // 위는 가늘게 → 아래로 퍼짐
        for (const e of [-1, 1]) { sp.push(...P3(clamp(c0 + e * hw, la, lb), f - 0.06, up + 0.07)); su.push(u0 + (e + 1) * hw * 0.35, ac / 2.4 + u0); }
        if (r) { const k = (r - 1) * 2; si.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); g.setIndex(si); g.computeVertexNormals();
      const m = new THREE.Mesh(g, boomStreamMat); m.renderOrder = 3; add(m);
    }
    // 바닥에 닿는 곳 하얀 물거품 띠
    const fp = [], fi = [];
    for (let c = 0; c <= M; c++) { const lat = lb - (lb - la) * c / M; fp.push(...P3(lat, -0.2, 0.08), ...P3(lat, 0.55, 0.08)); if (c) { const k = (c - 1) * 2; fi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setIndex(fi); fg.computeVertexNormals();
    const foam = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })); foam.renderOrder = 3; add(foam);
  }
  // 벽 뒤·양옆·밑: 땅까지 이어진 바위 덩어리 (단면 판을 땅까지 내리고, 꼭대기 뒤로 비스듬한 뒷면)
  const [fTop, uTop] = full[full.length - 1];
  for (const lat of [lo2, hi2]) {
    const pos = [], idx = [];
    full.forEach(([f, up], r) => { pos.push(...P3(lat, f, up), ...P3(lat, f, base)); if (r) { const k = (r - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(new THREE.Mesh(g, rockMat));
  }
  { // 꼭대기 뒤: 평평한 바위 꼭대기(위를 향해 밝게, 풀·눈 색) → 뒤는 땅까지 곧게 선 벽 (앞에서 보면 꼭대기만 보임)
    const fBack = Math.max(...full.map(q => q[0])) + 2.6, topMat = new THREE.MeshToonMaterial({ color: pal.top, gradientMap: gradTex, side: THREE.DoubleSide });
    const quad = (pts, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); add(new THREE.Mesh(g, mat)); };
    const C3 = 16, tp = [], ti = [];
    for (let c = 0; c <= C3; c++) { const lat = lerp(lo2, hi2, c / C3); tp.push(...P3(lat, fTop - 0.1, uTop + 0.02), ...P3(lat, fBack, uTop + 0.15 + 0.2 * noise(lat, 9))); if (c) { const k = (c - 1) * 2; ti.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); g.setIndex(ti); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { ti.reverse(); g.setIndex(ti); g.computeVertexNormals(); } add(new THREE.Mesh(g, topMat));
    { const bp = [], bi = [];   // 뒤 벽 (꼭대기 뒤 끝을 따라 땅까지: 한 장짜리 판이면 U자로 솟은 양 끝 때문에 가운데가 꼭대기 위로 튀어나왔음)
      for (let c = 0; c <= C3; c++) { const lat = lerp(lo2, hi2, c / C3); bp.push(...P3(lat, fBack, uTop + 0.12 + 0.2 * noise(lat, 9)), ...P3(lat, fBack, base)); if (c) { const k = (c - 1) * 2; bi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setIndex(bi); bg.computeVertexNormals(); add(new THREE.Mesh(bg, rockMat)); }
    for (const lat of [lo2, hi2]) quad([P3(lat, fTop - 0.1, uTop), P3(lat, fBack, uTop + 0.1), P3(lat, fBack, base), P3(lat, fTop, base)], rockMat);   // 양옆
  }

  { // 앞 바닥 밑 (앞 바닥 끝에서 땅까지): 앞 바닥 끝을 따라 (U자로 솟은 양 끝도 따라감)
    const f0 = prof[0][0], fp = [], fi = [], C4 = 20;
    for (let c = 0; c <= C4; c++) { const lat = lerp(lo2, hi2, c / C4); fp.push(...P3(lat, f0, 0), ...P3(lat, f0, base)); if (c) { const k = (c - 1) * 2; fi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); g.setIndex(fi); g.computeVertexNormals(); add(new THREE.Mesh(g, rockMat));
  }

  if (simple) {   // 🐰 작은 부메랑 꼭대기 풀밭: 작은 토끼들이 폴짝폴짝 놀고 있음 (보는 재미)
    const fB = Math.max(...full.map(q => q[0])) + 2.6, f0 = fTop + 0.35, f1 = fB - 0.35, l0 = lo2 + 0.45, l1 = hi2 - 0.45;
    const topY = (lat, f) => lerp(uTop + 0.02, uTop + 0.15 + 0.2 * noise(lat, 9), clamp((f - fTop + 0.1) / (fB - fTop + 0.1), 0, 1));
    const cr = mulberry(B.i0 * 23 + 9), cols = [[0xffffff, 0xffc9d6], [0xc8a27a, 0xf2d2b6], [0xe9e1d6, 0xffc9d6]];
    B.critters = [];
    for (let k = 0; k < 3 + Math.floor(cr() * 2); k++) {
      const [fur, inner] = cols[k % cols.length], g = new THREE.Group(), body = new THREE.Group(); g.add(body);
      addOutlined(body, sphLow, toon(fur), V(0, 0.17, 0), V(0.17, 0.15, 0.22), true, 0.02);                 // 몸
      addOutlined(body, sphLow, toon(fur), V(0, 0.33, -0.15), V(0.12, 0.11, 0.12), true, 0.02);             // 머리 (앞 = -z)
      for (const sx of [-1, 1]) {
        const ear = addOutlined(body, sphLow, toon(fur), V(sx * 0.05, 0.5, -0.12), V(0.035, 0.11, 0.025), true, 0.015); ear.rotation.z = -sx * 0.18;
        const ein = new THREE.Mesh(sphLow, toon(inner)); ein.scale.set(0.5, 0.75, 0.6); ein.position.z = -0.4; ear.add(ein);
        const eye = new THREE.Mesh(sphLow, toon(0x2b2b33)); eye.scale.setScalar(0.022); eye.position.set(sx * 0.055, 0.35, -0.255); body.add(eye);
      }
      const tail = new THREE.Mesh(sphLow, toon(0xffffff)); tail.scale.setScalar(0.06); tail.position.set(0, 0.2, 0.22); body.add(tail);
      const lat = lerp(l0, l1, cr()), f = lerp(f0, f1, cr()), [x, y, z] = P3(lat, f, topY(lat, f));
      g.position.set(x, y, z); g.rotation.y = cr() * 6.28; g.scale.setScalar(1.15); add(g);
      B.critters.push({ g, body, lat, f, a: [lat, f], b: [lat, f], t: 1, wait: cr() * 1.5, yaw: g.rotation.y, P3, topY, l0, l1, f0, f1 });
    }
    return;   // (작은 부메랑은 여기까지: 큰 돌·덤불 없음)
  }
  // 🪨 큰 돌 + 덤불: 벽 양 끝 · 꼭대기 · 두 물길 사이 바위 언덕
  const rr = mulberry(B.i0 * 31 + 5), boulder = toon(pal.boulder), bushM = toon(pal.bush), topM = toon(pal.top);
  const stone = (x, y, z, sc) => { const m = new THREE.Mesh(bumpyRockGeo[(rr() * 4) | 0], boulder); m.scale.set(sc * (1 + rr() * 0.4), sc * (0.8 + rr() * 0.3), sc * (1 + rr() * 0.3)); m.rotation.y = rr() * 6; m.position.set(x, y, z); m.castShadow = true; add(m); };
  const bush = (x, y, z, sc) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), bushM); m.scale.set(sc, sc * 0.8, sc); m.position.set(x, y + sc * 0.5, z); add(m); };
  for (const lat of [lo2, hi2]) for (let r = 2; r < full.length; r += 4) { const [f, up] = full[r], [x, y, z] = P3(lat + (lat < 0 ? -0.2 : 0.2) * Math.sign(lat || 1), f, up); stone(x, y - 0.2, z, 0.55 + rr() * 0.5); }
  for (let k = 0; k <= 6; k++) { const lat = lerp(lo2, hi2, k / 6), [x, y, z] = P3(lat, fTop + 0.5, uTop); if (rr() < 0.5) bush(x, y - 0.1, z, 0.4 + rr() * 0.3); else stone(x, y - 0.1, z, 0.4 + rr() * 0.35); }
  { const sg = B.sg, la = sg * (E.w + WALL_T), lb = sg * (B.L - O.w - WALL_T), f0 = -7.5, f1 = prof[0][0] + 0.05;   // 두 물길 사이 바위 언덕 (위는 풀·눈)
    const C2 = 8, R2 = 10, pos = [], uv = [], idx = [];
    for (let r = 0; r <= R2; r++) for (let c = 0; c <= C2; c++) {
      const u = c / C2, v = r / R2, lat = lerp(la, lb, u), f = lerp(f0, f1, v), hump = 0.9 * Math.sin(Math.PI * u) * Math.min(1, v * 3, (1 - v) * 6 + 0.4) + 0.12 * noise(lat * 3, f);
      pos.push(...P3(lat, f, 0.25 + Math.max(0, hump))); uv.push(u * 2, v * 3);
      if (r && c) { const i0 = (r - 1) * (C2 + 1) + c - 1, i1 = r * (C2 + 1) + c - 1; idx.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    add(new THREE.Mesh(g, new THREE.MeshToonMaterial({ color: pal.top, gradientMap: gradTex, side: THREE.DoubleSide })));
    for (const f of [f0, f1]) { const q4 = [P3(la, f, 0.25), P3(lb, f, 0.25), P3(lb, f, -BASE_D), P3(la, f, -BASE_D)], g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(q4.flat(), 3)); g2.setIndex([0, 1, 2, 0, 2, 3]); g2.computeVertexNormals(); add(new THREE.Mesh(g2, rockMat)); }
    for (let k = 0; k < 4; k++) { const [x, y, z] = P3(lerp(la, lb, 0.3 + rr() * 0.4), lerp(f0 + 0.8, f1 - 0.8, rr()), 0.6); if (k % 2) stone(x, y, z, 0.45 + rr() * 0.3); else bush(x, y, z, 0.45 + rr() * 0.25); }
  }
}
// 🪃🪃 아주 작은 부메랑: 돌산 대신 오리길 그대로 (물 · 모래 바닥 · 돌 받침 · 나무 난간) 끝이 위로 휘어 오른 짧은 벽
function buildTinyBoomPath(add, B, E, O, P3, wMat, S) {
  const la = -B.sg * E.w, lb = B.sg * (B.L + O.w), lo = Math.min(la, lb), hi = Math.max(la, lb), RQ = B.rq, rows = [];
  for (let k = 0; k <= 26; k++) { const ph = BOOM_TOP * k / 26; rows.push({ f: RQ * Math.sin(ph), u: RQ * (1 - Math.cos(ph)), nf: -Math.sin(ph), nu: Math.cos(ph), t: k <= 16 ? 1 : lerp(1, 0.06, (k - 16) / 10) }); }
  const oF = -(S && S[B.out] ? (S[B.out].x - E.x) * E.tx + (S[B.out].z - E.z) * E.tz : 0) + 0.04;   // 나오는 물길은 벽 앞선보다 조금 뒤에서 시작 → 그쪽 반은 벽 바닥을 그만큼 늘려 틈을 메움
  const at = (lat, r, d) => { d = d < 0 ? d * r.t : d; const back = r === rows[0] ? -Math.max(0, oF) * smooth01((B.sg * lat - B.L / 2) / 0.4 + 0.5) : 0; return P3(lat, r.f + r.nf * d + back, r.u + r.nu * d); };   // d: 면에서 수직으로 떨어진 만큼 (+ = 물 위쪽). 밑으로는 꼭대기로 갈수록 얇게 (꼭대기에 두꺼운 평평한 턱이 안 보이게)
  const mesh = (C, fn, mat) => {   // rows × (C+1) 격자
    const pos = [], idx = [];
    rows.forEach((r, i) => { for (let c = 0; c <= C; c++) pos.push(...fn(r, c / C)); if (i) { const r0 = (i - 1) * (C + 1), r1 = i * (C + 1); for (let c = 0; c < C; c++) idx.push(r0 + c, r1 + c, r0 + c + 1, r0 + c + 1, r1 + c, r1 + c + 1); } });   // (앞면이 위를 보게: 반대면 양면 재질이 법선을 뒤집어 물빛이 어두웠음)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; add(m); return m;
  };
  const strip = (fa, fb, mat) => mesh(1, (r, u) => u ? fb(r) : fa(r), mat);
  // 면 방향(위쪽) 법선을 직접 넣음: 자동 법선은 뒤집혀서 물빛이 물길보다 어둡게 보였음 (이어지는 곳에 경계선)
  const setN = (m, C, sgn = 1) => { const nm = []; rows.forEach(r => { for (let c = 0; c <= C; c++) nm.push(sgn * B.tx * r.nf, sgn * r.nu, sgn * B.tz * r.nf); }); m.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nm, 3)); return m; };
  { // 물: 물길과 똑같이 보이게 (법선은 위 · 물결 무늬는 물길마다 가운데가 밝고 가장자리가 짙은 그대로 이어짐)
    //   예전엔 두 물길 폭을 한 장으로 늘려 무늬 밝기가 물길과 어긋나 색이 살짝 달라 보였음
    const CW = 48, g = flatUp(mesh(CW, (r, u) => at(lerp(lo, hi, u), r, 0.02), wMat)); g.renderOrder = 1; g.receiveShadow = false;
    const Ow = O.w, Od = S && S[B.out] ? S[B.out].d : E.d, uv = []; let arc = 0;
    rows.forEach((r, i) => {
      if (i) arc += Math.hypot(r.f - rows[i - 1].f, r.u - rows[i - 1].u);
      for (let c = 0; c <= CW; c++) {
        const lat = lerp(lo, hi, c / CW), inSide = Math.abs(lat) <= Math.abs(lat - B.sg * B.L);
        if (inSide) uv.push(clamp((E.w - lat) / (2 * E.w), 0, 1), (E.d + arc) / 4);
        else uv.push(clamp((Ow + lat - B.sg * B.L) / (2 * Ow), 0, 1), (Od - arc) / 4);
      }
    });
    g.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
  setN(mesh(6, (r, u) => at(lerp(lo, hi, u), r, -0.35), toon(0xf3e2b8, { side: THREE.DoubleSide })), 6);   // 모래 바닥
  const lo2 = lo - WALL_T, hi2 = hi + WALL_T;
  mesh(6, (r, u) => at(lerp(lo2, hi2, u), r, -BASE_D), stoneMat());   // 돌 받침 밑면
  for (const [e, o] of [[lo, -1], [hi, 1]]) {   // 양옆 나무 난간 (물길 난간과 같은 모양으로 벽을 따라 휘어 오름)
    const e2 = e + o * WALL_T;
    strip(r => at(e, r, -0.05), r => at(e, r, WALL_H), woodMat());
    strip(r => at(e, r, WALL_H), r => at(e2, r, WALL_H), woodMat());
    strip(r => at(e2, r, -BASE_D), r => at(e2, r, WALL_H), toon(0xb47a48, { side: THREE.DoubleSide }));
    for (const ri of [9, 18, 26]) {   // 난간 기둥
      const r = rows[ri], [x, y, z] = at(e + o * WALL_T / 2, r, WALL_H - 0.3 + 0.375), pm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.75, 8), toon(0xb47a48));
      pm.position.set(x, y, z); pm.rotation.order = 'YXZ'; pm.rotation.y = Math.atan2(B.tx, B.tz); pm.rotation.x = -Math.atan2(-r.nf, r.nu); pm.castShadow = true; add(pm);
    }
  }
  { // 🪵 꼭대기 울타리: 벽 끝에서 위로 이어 올라간 나무 난간 (물길 난간과 같은 두께·색 + 기둥)
    const r = rows[rows.length - 1], ph = BOOM_TOP, tf = Math.cos(ph), tu = Math.sin(ph);
    const tp = (lat, d, s) => P3(lat, r.f + r.nf * d + tf * s, r.u + r.nu * d + tu * s);
    const quad = (pts, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); add(new THREE.Mesh(g, mat)); };
    const H = WALL_H + 0.1, dIn = 0.02, dOut = -WALL_T;
    quad([tp(lo2, dIn, -0.1), tp(hi2, dIn, -0.1), tp(hi2, dIn, H), tp(lo2, dIn, H)], woodMat());                    // 물 쪽 면
    quad([tp(lo2, dIn, H), tp(hi2, dIn, H), tp(hi2, dOut, H), tp(lo2, dOut, H)], woodMat());                         // 윗면
    quad([tp(lo2, dOut, -0.3), tp(hi2, dOut, -0.3), tp(hi2, dOut, H), tp(lo2, dOut, H)], toon(0xb47a48, { side: THREE.DoubleSide }));   // 바깥 면
    for (const lat of [lo2, hi2]) quad([tp(lat, dIn, -0.1), tp(lat, dOut, -0.3), tp(lat, dOut, H), tp(lat, dIn, H)], woodMat());   // 양 끝
    const nP = Math.max(2, Math.round((hi2 - lo2) / 1.1));
    for (let k = 0; k <= nP; k++) {   // 기둥
      const [x, y, z] = tp(lerp(lo2 + 0.1, hi2 - 0.1, k / nP), dOut / 2, H - 0.3 + 0.375), pm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.75, 8), toon(0xb47a48));
      pm.position.set(x, y, z); pm.rotation.order = 'YXZ'; pm.rotation.y = Math.atan2(B.tx, B.tz); pm.rotation.x = Math.PI / 2 - ph; pm.castShadow = true; add(pm);
    }
  }
  if (S) { // 🪵 두 물길 사이 가운데 난간: 난간 둘 사이 틈(·높이 차이)을 나무 둑으로 메워 벽까지 한 덩어리로 이어짐 (예전엔 벽 앞에서 틈이 보여 끊겨 보였음)
    const sg = B.sg, top = [], bot = [], side = [];
    for (let k = 0; k < 60; k++) {
      const a = S[B.i0 - 1 - k], o = S[B.out + k];
      if (!a || !o || a.boom || o.boom || a.tx * E.tx + a.tz * E.tz < 0.995 || o.tx * E.tx + o.tz * E.tz > -0.995 || !(sg > 0 ? a.wl : a.wr) || !(sg > 0 ? o.wl : o.wr)) break;
      const pa = sg * (a.w + WALL_T), po = sg * (o.w + WALL_T);   // 양쪽 난간 바깥 끝 사이
      const A = [a.x + a.nx * pa, a.y + WALL_H, a.z + a.nz * pa], Ob = [o.x + o.nx * po, o.y + WALL_H, o.z + o.nz * po];
      top.push(A, Ob); bot.push([A[0], a.y - BASE_D, A[2]], [Ob[0], o.y - BASE_D, Ob[2]]);
    }
    const strip = (pts, mat) => {
      if (pts.length < 4) return;
      const idx = []; for (let k = 0; k + 3 < pts.length; k += 2) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setIndex(idx); g.computeVertexNormals(); add(new THREE.Mesh(g, mat));
    };
    strip(top, woodMat()); strip(bot, stoneMat());
    { const a = S[B.i0 - 1], o = S[B.out], pa = sg * a.w, po = sg * o.w;   // 벽 앞 끝 마구리: 두 난간 끝을 한 판으로 막음 (속이 빈 난간 끝이 안 보이게)
      const q = [[a.x + a.nx * pa, a.y - 0.05, a.z + a.nz * pa], [o.x + o.nx * po, o.y - 0.05, o.z + o.nz * po], [o.x + o.nx * po, o.y + WALL_H, o.z + o.nz * po], [a.x + a.nx * pa, a.y + WALL_H, a.z + a.nz * pa]];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.flat(), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); add(new THREE.Mesh(g, woodMat())); }
  }
  for (const lat of [lo + 0.4, hi - 0.4]) {   // 받침 기둥 (호수 바닥에서 벽 꼭대기 밑까지)
    const r = rows[20], [x, top, z] = at(lat, r, -BASE_D), base = Math.min(E.y - BASE_D, LAKE_Y - 0.5);
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, Math.max(0.2, top - base), 10), toon(0xcdbda3)); pl.position.set(x, (top + base) / 2, z); pl.castShadow = true; add(pl);
  }
}
// 🌪️ 아주 작은 깔때기: 그릇 가장자리를 두른 나무 난간 고리 (미끄럼틀이 들어오는 자리만 비움) + 받침 기둥
function buildFunRing(add, F, E, base) {
  const at = (r, th) => [F.cx + (F.tx * Math.cos(th) + F.nx * Math.sin(th)) * r, F.cz + (F.tz * Math.cos(th) + F.nz * Math.sin(th)) * r];
  const gap = Math.asin(Math.min(0.95, E.w / F.rb)), th0 = Math.PI + gap, th1 = Math.PI * 3 - gap, K = 56;   // 들어오는 쪽(th = π) 비움
  const ring = (r0, y0, r1, y1, mat) => {
    const pos = [], idx = [];
    for (let k = 0; k <= K; k++) { const th = lerp(th0, th1, k / K), [xa, za] = at(r0, th), [xb, zb] = at(r1, th); pos.push(xa, y0, za, xb, y1, zb); if (k) { const q = (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); add(m); return m;
  };
  const r0 = F.rb, r1 = F.rb + WALL_T, yT = F.yRim + WALL_H;
  ring(r0, F.yRim - 0.05, r0, yT, woodMat());                        // 물 쪽 면
  ring(r0, yT, r1, yT, woodMat());                                    // 윗면
  ring(r1, F.yRim - BASE_D, r1, yT, toon(0xb47a48, { side: THREE.DoubleSide }));   // 바깥 면
  ring(r0, F.yRim - BASE_D, r1, F.yRim - BASE_D, stoneMat());         // 밑면
  { // 그릇 밑: 가장자리 밑면에서 구멍 쪽으로 비스듬한 돌 받침 (밑에서 봐도 속이 비어 보이지 않게)
    const pos = [], idx = [], K2 = 48;
    for (let k = 0; k <= K2; k++) { const th = k / K2 * Math.PI * 2, [xa, za] = at(r1, th), [xb, zb] = at(F.rh + 0.25, th); pos.push(xa, F.yRim - BASE_D, za, xb, F.yBot - 0.45, zb); if (k) { const q = (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); add(new THREE.Mesh(g, stoneMat()));
  }
  for (let k = 0; k < 7; k++) {   // 난간 기둥
    const th = lerp(th0 + 0.15, th1 - 0.15, k / 6), [x, z] = at(F.rb + WALL_T / 2, th), pm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.75, 8), toon(0xb47a48));
    pm.position.set(x, F.yRim + WALL_H - 0.3 + 0.375, z); pm.castShadow = true; add(pm);
  }
  for (const th of [Math.PI * 0.62, Math.PI * 1.38, Math.PI]) {   // 받침 기둥: 가장자리 밑 (구멍 밑 아래 물길을 비켜서)
    const [x, z] = at(F.rb + WALL_T / 2, th), top = F.yRim - BASE_D, h = Math.max(0.2, top - base);
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, h, 10), toon(0xcdbda3)); pl.position.set(x, base + h / 2, z); pl.castShadow = true; add(pl);
  }
}
// 🌪️ 아주 작은 깔때기: 들어오는 물길 끝(곧은 선)과 둥근 그릇 가장자리 사이 빈틈을 물·모래·돌 받침·난간으로 메워 한 물길처럼 이어 줌
function buildFunJoin(add, F, E, wMat) {
  const w = E.w, R = F.rb, R1 = F.rb + WALL_T, y = F.yRim;
  const P = (f, lat, dy) => [E.x + E.tx * f + E.nx * lat, y + dy, E.z + E.tz * f + E.nz * lat];
  const fc = (r, lat) => r - Math.sqrt(Math.max(0, r * r - lat * lat));   // 반지름 r 원이 옆 lat 에서 닿는 앞쪽 거리
  const C = 16, patch = (dy, mat, uvOn, wide, ext) => {   // f = 0 → 원(반지름 R + ext, ext < 0 이면 그릇 안쪽으로 조금 더) 까지, 옆으로 -wide ~ wide
    const pos = [], uv = [], idx = [];
    for (let c = 0; c <= C; c++) {
      const lat = lerp(wide, -wide, c / C), f1 = fc(R + ext, lat) + 0.03;
      pos.push(...P(-0.02, lat, dy), ...P(f1, lat, dy)); uv.push((w - lat) / (2 * w), (E.d - 0.02) / 4, (w - lat) / (2 * w), (E.d + f1) / 4);
      if (c) { const q = (c - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }   // (앞면이 위: 반대면 물빛이 어두워짐)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uvOn) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); add(m); return m;
  };
  { const m = flatUp(patch(0.025, wMat, true, w, -0.15)); m.renderOrder = 2; m.receiveShadow = false; }   // 물 (그릇 물과 살짝 겹치게)
  patch(-0.3, toon(0xf3e2b8, { side: THREE.DoubleSide }), false, w, -0.15);                             // 모래 바닥
  patch(-BASE_D, stoneMat(), false, w + WALL_T, 0);                                               // 돌 받침 밑면
  for (const sd of [1, -1]) {   // 물길 난간을 그릇 난간 고리까지 그대로 이어 붙임
    const a = sd * w, b = sd * (w + WALL_T), fa = fc(R, w) + 0.02, fb = fc(R1, w + WALL_T) + 0.02;
    const quad = (pts, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); add(new THREE.Mesh(g, mat)); };
    quad([P(-0.02, a, -0.05), P(fa, a, -0.05), P(fa, a, WALL_H), P(-0.02, a, WALL_H)], woodMat());                                 // 안쪽 면
    quad([P(-0.02, a, WALL_H), P(fa, a, WALL_H), P(fb, b, WALL_H), P(-0.02, b, WALL_H)], woodMat());                               // 윗면
    quad([P(-0.02, b, -BASE_D), P(fb, b, -BASE_D), P(fb, b, WALL_H), P(-0.02, b, WALL_H)], toon(0xb47a48, { side: THREE.DoubleSide }));   // 바깥 면
  }
}
// 🌪️ 아주 작은 깔때기: 구멍 바로 밑에서 시작하는 아래 오리길 (나오는 물길까지 모래 바닥 · 돌 받침 · 양쪽 나무 난간)
function buildFunOutPath(add, F, X) {
  const y = X.y, w = X.w, f0 = -(F.rh + 0.6), L = (X.x - F.cx) * F.tx + (X.z - F.cz) * F.tz;   // 구멍 중심 기준 앞뒤 거리
  const P = (f, lat, dy) => [F.cx + F.tx * f + F.nx * lat, y + dy, F.cz + F.tz * f + F.nz * lat];
  const quad = (pts, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); add(new THREE.Mesh(g, mat)); };
  quad([P(f0, w, -0.35), P(L, w, -0.35), P(L, -w, -0.35), P(f0, -w, -0.35)], toon(0xf3e2b8, { side: THREE.DoubleSide }));   // 모래 바닥
  quad([P(f0, w + WALL_T, -BASE_D), P(L, w + WALL_T, -BASE_D), P(L, -w - WALL_T, -BASE_D), P(f0, -w - WALL_T, -BASE_D)], stoneMat());
  for (const sd of [1, -1]) {
    const a = sd * w, b = sd * (w + WALL_T);
    quad([P(f0, a, -0.05), P(L, a, -0.05), P(L, a, WALL_H), P(f0, a, WALL_H)], woodMat());
    quad([P(f0, a, WALL_H), P(L, a, WALL_H), P(L, b, WALL_H), P(f0, b, WALL_H)], woodMat());
    quad([P(f0, b, -BASE_D), P(L, b, -BASE_D), P(L, b, WALL_H), P(f0, b, WALL_H)], toon(0xb47a48, { side: THREE.DoubleSide }));
  }
  quad([P(f0, w + WALL_T, -BASE_D), P(f0, -w - WALL_T, -BASE_D), P(f0, -w - WALL_T, WALL_H), P(f0, w + WALL_T, WALL_H)], woodMat());   // 뒤쪽 막음 (구멍 바로 뒤)
}
function boomPose(B, tau, h, lat0) {
  const RQ = B.rq || BOOM_RQ, pm = Math.acos(clamp(1 - h / RQ, -1, 1)), ph = pm * Math.sin(Math.PI * tau), e = smooth01(tau);
  const a = lerp(lat0, B.sg * B.L - lat0, e), f = RQ * Math.sin(ph), up = RQ * (1 - Math.cos(ph));
  const spin = smooth01((tau - 0.58) / 0.34);   // 내려오는 끝에 빙글 돌아 나가는 쪽을 봄
  return { x: B.x + B.nx * a + B.tx * f, y: B.y + up, z: B.z + B.nz * a + B.tz * f, ph, spin,
    yaw: Math.atan2(-B.tx, -B.tz) + B.sg * Math.PI * spin, pitch: ph * Math.cos(Math.PI * spin) * 0.85 };
}
// 🌪️ 깔때기: 깊이 · 가운데 구멍 반지름 · 빙글빙글 도는 시간 · 구멍으로 빠지는 시간 · 관을 지나 나오는 시간
const FUN_DEP = 2.6, FUN_RH = 0.85, FUN_T1 = 3.4, FUN_T2 = 0.55, FUN_T3 = 0.4;
function funSurfY(F, r) { return F.yBot + F.dep * Math.pow(clamp((r - F.rh) / (F.rb - F.rh), 0, 1), 1.7); }   // 가장자리는 가파르고 가운데로 갈수록 완만
function funPose(F, tau, dth = 0) {   // 빙글빙글 (tau 0 → 1): 가장자리 → 가운데 구멍. 벽을 오르내리며 출렁 · dth: 들어온 옆 위치만큼 시작 각도를 비켜 줌
  const th0 = Math.PI + dth, th = th0 + F.sg * Math.PI * 2 * 2.3 * Math.pow(tau, 1.35);
  const r = clamp(F.rh + 0.15 + (F.rb - F.rh - 0.55) * Math.pow(1 - tau, 1.15) + 0.55 * Math.sin(tau * Math.PI * 6) * (1 - tau) * tau * 2, F.rh + 0.1, F.rb - 0.3);
  const dir = [F.tx * Math.cos(th) + F.nx * Math.sin(th), F.tz * Math.cos(th) + F.nz * Math.sin(th)];
  return { x: F.cx + dir[0] * r, z: F.cz + dir[1] * r, y: funSurfY(F, r) + 0.04, r };
}
const DIP_UP = 1.6, DIP_UPD = 1.1, DIP_DOWN = 0.6;   // (깊이를 두 배로 해서 경사도 두 배 → 세기는 반으로: 느려지는 정도는 예전과 비슷)   // ⤵️ 오르막에서 물살이 약해지는 정도 · 붙잡히는 정도 · 내리막에서 빨라지는 정도
const DIP_LEN = 30, DIP_PAD = 2, DIP_DEPTH = 1.2;   // (깊이 0.6 → 1.2: 두 배로 쑥)   // ⤵️ 한쪽만 쑥 꺼지는 짧은 구간: 길이(샘플 · 약 7.5) · 앞뒤 평평한 칸 · 깊이
// 꺼지는 쪽(sd)의 물 높이 비율: 가운데 근처는 0 → 물길 반쯤부터 1 (벽 없이 물 표면이 부드럽게 기울어 내려감)
const dipW = (s, lat) => s.sd ? smooth01((lat * s.sd - 0.04 * s.w) / (0.46 * s.w)) : 0;
const dipY = (s, lat) => (s.sdz || 0) * dipW(s, lat);
const dipShadeMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide });   // ⤵️ 꺼진 쪽 물빛을 깊이만큼 살짝 짙게
const stoneMat = () => toon(0xd9cbb4, { side: THREE.DoubleSide });
const woodMat = () => toon(0xc98f5a, { side: THREE.DoubleSide });

function buildLevelWorld(def) {
  const levelNo = def.no, RACE = def.race || 0;   // 🏁 RACE = 레이스 스테이지 번호 (0 = 보통 레벨)
  const COINR = !!def.coinRace;   // 🛝🪙 코인 슬라이드 레이스 (도착 순서 대신 모은 코인 수로 순위)
  const WAVR = !!def.waveRace;    // 🏄🦅 파도타기 + 독수리 추격 레이스 (뒤에서 큰 파도, 거대 독수리가 꼴찌를 잡아감)
  const SLED = !!def.sled;        // ❄️🛷 눈썰매 레이스 (겨울 한정 레이스 7): 물 대신 눈길, 모두 썰매를 타고 내려감
  const FROZEN = !RACE && isWinter() && FROZEN_LEVELS.includes(levelNo);   // ❄️ 겨울 한정 '꽁꽁 언 물길': 코스 모양은 그대로, 물길만 눈길 + 썰매 (물에만 맞는 장치는 끔)
  LAKE_Y = def.lakeY ?? lakeYFor(levelNo);
  const theme = def.theme || themeFor(levelNo), biome = biomeFor(levelNo);
  autumn = biome.id === 'mountain' && !def.race;   // 🍁 21~30: 단풍
  applyTheme(theme, biome);
  const rainy = !RACE && isRainy(levelNo);
  if (rainy) applyRainTint(theme);
  setWeather(rainy ? 'rain' : biome.id === 'snow' ? 'snow' : biome.id === 'mountain' ? 'leaves' : biome.id === 'meadow' ? 'petals' : 'none', theme === 'night');   // 설원 밤은 함박눈 · 🌸 11~20 꽃잎
  lake.position.y = LAKE_Y;
  // 🛝🪙 코인 슬라이드 레이스: 아주 높은 곳에서 내려가니 안개·보이는 거리를 멀리 → 저 아래 호수와 기둥이 보여서 높이·경사가 느껴짐
  if (COINR || WAVR || SLED) { scene.fog.near = 200; scene.fog.far = 900; lakeMat.color.multiplyScalar(0.55); }   // 호수는 진하게 → 저 아래 수평선이 또렷
  camera.far = COINR || WAVR || SLED ? 1100 : 300; camera.updateProjectionMatrix();
  lake.scale.setScalar(COINR || WAVR || SLED ? 4 : 1);   // 높은 곳에서 멀리 내려다보니 호수 끝이 보이지 않게 넓게
  const group = new THREE.Group();
  const samples = sampleTrack(def);
  // 🎈🧩 공터 입구·출구: 물길이 공터 틈(AR_CELL)보다 넓으면 공터 벽 끝이 물길 안으로 파고들어 길을 막음
  //    → 입구 앞 3칸·출구 뒤 3칸 동안 물길 폭을 틈 폭으로 깔때기처럼 부드럽게 맞춤 (난간도 공터 벽에 딱 이어짐)
  {
    const ar = runs(samples, 'arena')[0];
    if (ar && typeof AR_CELL !== 'undefined') {
      const half = AR_CELL / 2, L = 12, sm = x => x * x * (3 - 2 * x);
      for (let k = 1; k <= L; k++) {
        const f = sm(1 - (k - 1) / L);   // 공터에 붙은 곳 1 → 멀어질수록 0
        for (const j of [ar[0] - k, ar[1] + k]) { const q = samples[j]; if (q && !q.arena && q.w > half) q.w = q.w + (half - q.w) * f; }
      }
    }
  }
  const N = samples.length;
  if (!isHard() && !def.race) bankTrack(samples);   // 🙂 보통: 벽 없는 코너는 바깥쪽이 살짝 높게
  // 도착 섬(잔디) 위를 지나는 마지막 물길: 나무 난간 대신 돌로 된 물가로 자연스럽게 연못과 이어짐
  {
    const e = samples[N - 1], c = { x: e.x + e.tx * 4.8, z: e.z + e.tz * 4.8 };
    for (const sm of samples) sm.island = Math.hypot(sm.x - c.x, sm.z - c.z) < 4.8 + 3.4;
  }
  // 물길(물·바닥·돌 측면·난간)이 그림자를 드리우고 받음. 예전엔 castShadow 가 빠져서 기둥 그림자만 보였음
  const add = m => { m.receiveShadow = true; m.castShadow = true; group.add(m); return m; };

  // 물 표면 + 바닥 + 측면 (돌 수로). 점프대의 끊어진 구간(gap)은 비워 둠
  // ⤵️ 한쪽만 쑥 꺼지는 짧은 구간 자리 (레벨 7~58 중 3으로 나눠 1이 남는 레벨, 31~ 는 2곳): 장애물보다 먼저 골라 두고(장애물·코인·풍선·물새가 비켜 감), 모양은 아래에서 바꿔 끼움
  const dipPick = [];
  if (!RACE && levelNo >= 5 && levelNo % 3 !== 0 && levelNo < LEVELS.length) {   // (더 많이: 레벨 5~ 중 3의 배수가 아닌 레벨 = 세 레벨 중 둘)
    const drng = mulberry(levelNo * 389 + 23), cnt = levelNo >= 31 ? 2 : 1, LEN = DIP_LEN, N0 = samples.length, docc = new Uint8Array(N0);
    const bad = q => q.fall || q.ramp || q.gap || q.fork || q.lift || q.land || q.slide || q.stone || q.pool || q.loopZone || q.island || q.jet || q.rail || q.epi || q.race || q.cliff || q.hop || q.lf || q.ih > 0.02 || q.arena || q.dock || Math.abs(q.bank || 0) > 0.005 || q.w < 1.3;   // (난간 없는 길도 됨)
    for (let w = 0; w < cnt; w++) {
      const cands = [];
      for (let i = 100; i + LEN < N0 - 90; i += 2) {
        let ok = true;
        for (let k = i - 4; k <= i + LEN + 4 && ok; k++) if (docc[k] || bad(samples[k])) ok = false;
        if (!ok) continue;
        const a = samples[i], m = samples[i + LEN / 2], b = samples[i + LEN];
        if (a.tx * b.tx + a.tz * b.tz < 0.94 || a.tx * m.tx + a.tz * m.tz < 0.985) continue;   // 곧거나 아주 살짝 휜 길만 (20° 안쪽)
        cands.push(i);
      }
      if (!cands.length) break;
      let i0 = cands[Math.floor(drng() * cands.length)];
      // 난간이 끊긴 길에 놓이면 꺼지는 물이 둑 밖 땅속으로 빠졌다 나오는 것처럼 보여서, 그때만 양쪽 난간이 다 있는 가장 가까운 자리로 옮김 (다른 레벨의 자리는 그대로)
      const walled = i => { for (let k = i - 4; k <= i + LEN + 4; k++) if (!(samples[k].wl && samples[k].wr)) return false; return true; };
      if (!walled(i0)) { const alt = cands.filter(walled).sort((a, b) => Math.abs(a - i0) - Math.abs(b - i0))[0]; if (alt == null) { drng(); break; } i0 = alt; }
      const i1 = i0 + LEN, side = drng() < 0.5 ? 1 : -1;   // side: 내려가는 쪽 (+ = 왼쪽)
      for (let k = Math.max(0, i0 - 120); k <= Math.min(N0 - 1, i1 + 120); k++) docc[k] = 1;   // 두 곳이 붙지 않게
      for (let k = i0; k <= i1; k++) {
        const q = samples[k], uu = (k - i0 - DIP_PAD) / (LEN - 2 * DIP_PAD);
        q.sd = side;   // (가운데 칸막이 없음: 물 표면이 옆으로 부드럽게 기울어 내려감)
        q.sdz = uu > 0 && uu < 1 ? -DIP_DEPTH * Math.sin(Math.PI * uu) ** 2 : 0;           // 내려가는 쪽 물 높이 (0 → 쑥 → 0)
      }
      dipPick.push({ i0, i1, side });
    }
    dipPick.sort((p, q) => p.i0 - q.i0);
  }
  const solid = runs(samples.map(s => ({ x: !s.gap && !s.stone && !s.rail && !s.arena && !s.boom && !s.fun })), 'x');   // (🎈 공터는 buildArena 가 따로 그림)
  const deepWater = (levelNo >= 50 && !RACE) || WAVR;   // (🏄🦅 레이스 6도 짙은 물)   // 🌊 레벨 50~: 물이 너무 밝아 보여서 더 짙은 물 + 군데군데 짙은 얼룩
  const sandMat = toon(0xf3e2b8, { side: THREE.DoubleSide });
  const chanMat = () => FROZEN ? snowTrackMat : waterMatFor(theme, deepWater);   // 물길 바닥 (❄️ 언 물길이면 눈)
  const waterRuns = [];   // 🌊 파도 구간(아래)을 고르면 그 부분만 부풀어 오르는 물 표면으로 바꿔 끼움
  for (const [a, b] of solid) {
    if (WAVR) add(denseWater(samples, a, b, waterMatFor(theme, deepWater)));   // 🌊 레이스 6: 파도가 지나가면 물 표면 자체가 부풀어 오름
    else if (FROZEN) waterRuns.push({ a, b, m: add(flatUp(ribbon(samples, a, b, s => s.w, 0.02, s => -s.w, 0.02, snowTrackMat, 4))) });   // ❄️ 언 물길 (끝은 아래 물가 그라데이션이 눈 → 연못 물빛으로 덮음)   // ❄️ 언 물길 (높이는 물과 같음: 오리를 FROZEN_LIFT 만큼 올려 썰매가 눈 위에)
    else if (SLED) waterRuns.push({ a, b, m: add(flatUp(ribbon(samples, a, b, s => s.w, -0.2, s => -s.w, -0.2, snowTrackMat, 4))) });   // ❄️🛷 눈길 (썰매가 눈 위에 올라앉게 조금 낮게)
    else waterRuns.push({ a, b, m: add(flatUp(ribbon(samples, a, b, s => s.w, 0.02, s => -s.w, 0.02, waterMatFor(theme, deepWater), 4))) });
    const patch = deepWater && !WAVR && !FROZEN ? addWaterPatches(group, samples, a, b) : null;
    const sand = add(ribbon(samples, a, b, s => s.w, -0.35, s => -s.w, -0.35, sandMat));
    add(ribbon(samples, a, b, s => s.w, 0.0, s => s.w, -BASE_D, stoneMat()));
    add(ribbon(samples, a, b, s => -s.w, 0.0, s => -s.w, -BASE_D, stoneMat()));
    const base = add(ribbon(samples, a, b, s => s.w, -BASE_D, s => -s.w, -BASE_D, stoneMat()));
    if (!WAVR) Object.assign(waterRuns[waterRuns.length - 1], { sand, base, patch });   // (⤵️ 갈라진 직선이 이 구간을 바꿔 끼울 때 씀)
  }
  if (COINR || WAVR) {   // 🏁 출발선 뒤로도 물길이 화면 밖까지 이어져 보이게 (뒤에서 내려다보는 카메라라 물길이 뚝 끊겨 보였음)
    const s0 = samples[0], back = [];
    for (let k = 160; k >= 0; k--) back.push({ ...s0, x: s0.x - s0.tx * k * 0.25, z: s0.z - s0.tz * k * 0.25, d: -k * 0.25, bank: 0 });
    const n = back.length - 1;
    if (WAVR) add(denseWater(back, 0, n, waterMatFor(theme, deepWater)));   // 🏄 레이스 6: 물길과 같은 물 표면으로 (물색이 출발선 앞뒤로 달라 보였음)
    else add(flatUp(ribbon(back, 0, n, q => q.w, 0.02, q => -q.w, 0.02, waterMatFor(theme, deepWater), 4)));
    add(ribbon(back, 0, n, q => q.w, -BASE_D, q => -q.w, -BASE_D, stoneMat()));
    for (const sg of [1, -1]) {
      add(ribbon(back, 0, n, q => sg * q.w, WALL_H, q => sg * (q.w + WALL_T), WALL_H, woodMat()));
      add(ribbon(back, 0, n, q => sg * q.w, -0.05, q => sg * q.w, WALL_H, woodMat()));
      add(ribbon(back, 0, n, q => sg * (q.w + WALL_T), -BASE_D, q => sg * (q.w + WALL_T), WALL_H, toon(0xb47a48, { side: THREE.DoubleSide })));
      const grass = toon(0x7cc576, { side: THREE.DoubleSide });   // 양옆 산비탈도 이어서
      add(ribbon(back, 0, n, q => sg * (q.w + 0.5), -1.2, q => sg * (q.w + 9), -4.5, grass));
      add(ribbon(back, 0, n, q => sg * (q.w + 9), -4.5, q => sg * (q.w + 25), -13.5, grass));
      add(ribbon(back, 0, n, q => sg * (q.w + 25), -13.5, q => sg * (q.w + 60), -53.5, grass));
    }
  }
  for (const [a, b] of runs(samples, 'dock')) {   // 🎢 롤러코스터 승강장·내리는 곳: 레일 옆(오른쪽)으로 나란히 흐르는 물길 (옆에서 타고 옆으로 내림)
    const inner = s => s.dockOff - DOCK_IN;
    add(flatUp(ribbon(samples, a, b, inner, 0.02, s => -s.w, 0.02, chanMat(), 4)));
    add(ribbon(samples, a, b, inner, -0.35, s => -s.w, -0.35, toon(0xf3e2b8, { side: THREE.DoubleSide })));
    add(ribbon(samples, a, b, inner, 0.12, inner, -BASE_D, stoneMat()));   // 레일 쪽 낮은 돌턱
    add(ribbon(samples, a, b, s => -s.w, WALL_H, s => -s.w, -BASE_D, woodMat()));   // 바깥 난간
    add(ribbon(samples, a, b, inner, -BASE_D, s => -s.w, -BASE_D, stoneMat()));
  }
  const cliffSplash = [];   // ⛰️ 절벽 물줄기가 떨어지는 곳 (물보라)
  // 끊어진 곳의 앞뒤 단면 + 점프대 끝 나무 발판
  for (let i = 1; i < N; i++) {
    const enter = samples[i].gap && !samples[i - 1].gap, leave = !samples[i].gap && samples[i - 1].gap;
    if (!enter && !leave) continue;
    const sm = samples[enter ? i - 1 : i];
    if (sm.stone) continue;                          // 징검다리 돌은 따로 그림
    if (enter && samples[i].cliff) {                 // ⛰️ 절벽: 위 물길 끝에서 웅덩이 아래까지 바위 절벽 + 떨어지는 물줄기
      const low = samples[i].y, H = sm.y - low + BASE_D;
      const rock = new THREE.Mesh(new THREE.BoxGeometry(sm.w * 2 + WALL_T * 2 + 0.3, H, 0.7), toon(0x9c8f80));
      rock.position.set(sm.x + sm.tx * 0.2, sm.y - H / 2 + 0.02, sm.z + sm.tz * 0.2); rock.rotation.y = Math.atan2(-sm.tx, -sm.tz); add(rock);
      for (let k = 0; k < 4; k++) {   // 울퉁불퉁 바위
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35 + k * 0.08, 0), toon(0x8a7e70));
        const o = (k / 3 - 0.5) * sm.w * 1.6; b.position.set(sm.x + sm.nx * o + sm.tx * 0.5, sm.y - H * (0.3 + 0.15 * k), sm.z + sm.nz * o + sm.tz * 0.5); add(b);
      }
      // 💦 절벽 끝에서 쏟아지는 물줄기: 앞으로 살짝 휘어 나가며 아래 웅덩이까지 떨어짐 (하얀 줄무늬가 아래로 흐름)
      const drop = sm.y - low, arc = [];
      let dd = 0;
      // 바위 윗면(앞 끝 0.55)을 넘어 흐른 뒤 → 던진 물처럼 앞으로 곡선을 그리며 떨어짐 (앞으로 나간 거리 ∝ √떨어진 높이)
      //   (예전엔 바로 수직으로 떨어지며 회색 바위 속으로 파고드는 것처럼 보였음)
      const ROCK_FRONT = 0.55, THROW = 1.05, KN = 18;
      for (let k = -2; k <= KN; k++) {
        const u = Math.max(0, k) / KN, fall = drop * u * u;   // 위쪽을 촘촘하게 (부드러운 곡선)
        const out = k < 0 ? ROCK_FRONT * (k + 2) / 2 : ROCK_FRONT + THROW * Math.sqrt(fall) + 0.08 * Math.sin(Math.PI * Math.min(1, u * 3)), y = sm.y + 0.04 - fall;
        const q = { ...sm, x: sm.x + sm.tx * out, z: sm.z + sm.tz * out, y, w: sm.w * (0.92 + 0.12 * u) };
        if (arc.length) { const pq = arc[arc.length - 1]; dd += Math.hypot(q.x - pq.x, q.y - pq.y, q.z - pq.z); }
        q.d = dd; arc.push(q);
      }
      // 물줄기: 파란 물 막 + 뒤 겹 하얀 줄기(느리게) + 앞 겹 하얀 줄기(빠르게, 흘러내림) + 양쪽 가장자리 하얀 거품 + 바위 끝을 넘는 곳의 반짝이는 물 둔덕
      const sheet = ribbon(arc, 0, arc.length - 1, q => q.w, -0.03, q => -q.w, -0.03, cliffWaterMat); sheet.renderOrder = 1; group.add(sheet);
      const back = ribbon(arc, 0, arc.length - 1, q => q.w * 0.97, -0.015, q => -q.w * 0.97, -0.015, cascadeMat2, 2.6); back.renderOrder = 2; group.add(back);
      const streak = ribbon(arc, 0, arc.length - 1, q => q.w, 0.01, q => -q.w, 0.01, cascadeMat, 1.6); streak.renderOrder = 3; group.add(streak);
      for (const sg of [1, -1]) {   // 가장자리 거품 (위는 가늘게, 아래로 갈수록 넓게 흩어짐)
        const ed = ribbon(arc, 0, arc.length - 1, q => sg * q.w, 0.02, q => sg * (q.w - 0.12 - 0.25 * Math.max(0, (sm.y - q.y) / Math.max(0.5, sm.y - low))), 0.02, cliffEdgeMat);
        ed.renderOrder = 3; group.add(ed);
      }
      const lip = ribbon(arc, 0, 4, q => q.w * 1.01, 0.03, q => -q.w * 1.01, 0.03, new THREE.MeshBasicMaterial({ color: 0xeaf7ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
      lip.renderOrder = 3; group.add(lip);   // 바위 끝을 넘는 물 둔덕이 하얗게 반짝
      // 💦 떨어지는 곳: 빙글빙글 도는 거품 무늬 두 겹 (부글부글) + (실행 중) 튀어 오르는 물방울·피어오르는 물안개·퍼지는 물결
      const e = arc[arc.length - 1], blobs = [];
      for (let k = 0; k < 2; k++) {
        const f = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ map: churnTex, transparent: true, opacity: 0.9, depthWrite: false }));
        f.rotation.x = -Math.PI / 2; f.position.set(e.x + sm.tx * (0.3 + k * 0.3), low + 0.07 + k * 0.01, e.z + sm.tz * (0.3 + k * 0.3)); f.renderOrder = 3; group.add(f);
        blobs.push({ m: f, ph: k * 2.1, s: sm.w * (1.05 - k * 0.2), dir: k ? -1 : 1 });
      }
      const foamRing = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }));
      foamRing.rotation.x = -Math.PI / 2; foamRing.scale.set(sm.w * 1.15, 1.1, 1); foamRing.position.set(e.x + sm.tx * 0.5, low + 0.06, e.z + sm.tz * 0.5);
      foamRing.rotation.z = Math.atan2(sm.tx, sm.tz); group.add(foamRing);
      const rings = [];
      for (let k = 0; k < 3; k++) {   // 퍼져 나가는 물결 고리
        const r = new THREE.Mesh(rippleGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
        r.rotation.x = -Math.PI / 2; r.position.set(e.x + sm.tx * 0.6, low + 0.07, e.z + sm.tz * 0.6); group.add(r); rings.push({ m: r, t: k / 3 });
      }
      cliffSplash.push({ x: e.x, y: low, z: e.z, nx: sm.nx, nz: sm.nz, tx: sm.tx, tz: sm.tz, w: sm.w, blobs, ring: foamRing, rings });
      continue;
    }
    if (samples[enter ? i : i - 1].hop) {            // 징검다리 앞뒤 수로 끝: 단면만
      const f2 = new THREE.Mesh(new THREE.BoxGeometry(sm.w * 2 + WALL_T * 2, BASE_D + 0.02, 0.18), stoneMat());
      f2.position.set(sm.x, sm.y - BASE_D / 2, sm.z); f2.rotation.y = Math.atan2(-sm.tx, -sm.tz); add(f2);
      continue;
    }
    const face = new THREE.Mesh(new THREE.BoxGeometry(sm.w * 2 + WALL_T * 2, sm.y - (sm.y - BASE_D) + 0.02 + (enter ? 0 : 0), 0.18), stoneMat());
    face.position.set(sm.x, sm.y - BASE_D / 2, sm.z); face.rotation.y = Math.atan2(-sm.tx, -sm.tz); add(face);
    if (enter) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(sm.w * 2 + WALL_T * 2, 0.12, 0.35), woodMat());
      lip.position.set(sm.x - sm.tx * 0.1, sm.y + 0.04, sm.z - sm.tz * 0.1); lip.rotation.y = Math.atan2(-sm.tx, -sm.tz); add(lip);
      // (경사로 위 노란 삼각형 표시는 비탈진 물에 반쯤 잠겨 잘려 보여서 뺌)
    }
  }

  // 난간 (나무) / 위험 구간 거품 표시
  const posts = [], wallParts = [];   // wallParts: 난간 한 줄씩 (🛝 워터슬라이드가 옆에서 합류하는 자리는 나중에 잘라냄: cutWall)
  const drawWallRun = (sg, a, b) => {
    const inner = s => sg * s.w, outer = s => sg * (s.w + WALL_T);
    return [add(ribbon(samples, a, b, inner, WALL_H, outer, WALL_H, woodMat())),
      add(ribbon(samples, a, b, inner, -0.05, inner, WALL_H, woodMat())),
      add(ribbon(samples, a, b, outer, -BASE_D, outer, WALL_H, toon(0xb47a48, { side: THREE.DoubleSide }))),
      add(ribbon(samples, a, b, outer, -BASE_D, inner, -BASE_D, stoneMat()))];
  };
  for (const side of ['wl', 'wr']) {
    const sg = side === 'wl' ? 1 : -1;
    for (const [a, b] of runs(samples.map(s => ({ x: s[side] && !s.island && !s.gap && !s.arena && !s.rail && !s.boom && !s.fun })), 'x')) {   // (🚃🎢 레일 구간엔 난간 없음: 레일과 겹쳐 보였음. 승강장 옆 물길 바깥 난간은 dock 에서 따로)
      wallParts.push({ sg, a, b, ms: drawWallRun(sg, a, b) });
      for (let i = a; i <= b; i += 8) posts.push([samples[i], sg, i]);
      if ((b - a) % 8) posts.push([samples[b], sg, b]);
    }
    for (const [a, b] of runs(samples.map(s => ({ x: !s[side] && !s.island && !s.gap && !s.stone && !s.rail && !s.arena && !s.boom && !s.fun })), 'x')) {
      if (b - a < 2) continue;
      const foam = ribbon(samples, a, b, s => sg * (s.w - 0.18), 0.04, s => sg * s.w, 0.04,
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
      group.add(foam);
    }
  }
  // 섬 위 물가: 크기가 조금씩 다른 둥근 돌이 줄지어 있음
  for (let i = 0; i < N; i += 3) {
    const sm = samples[i];
    if (!sm.island) continue;
    for (const sg of [1, -1]) {
      const r = new THREE.Mesh(sphLow, toon((i / 3 + (sg > 0 ? 1 : 0)) % 2 ? 0xe8ddca : 0xd9ccb4));
      const sc = 0.3 + ((i * 7 + (sg > 0 ? 3 : 0)) % 5) * 0.035;
      r.scale.set(sc, 0.22, sc);
      const o = sg * (sm.w + 0.18);
      r.position.set(sm.x + sm.nx * o, sm.y + 0.04, sm.z + sm.nz * o);
      r.castShadow = true; add(r);
    }
  }
  let wallPostIM = null;
  const postAt = (s, sg) => { const o = sg * (s.w + WALL_T / 2); return new THREE.Matrix4().makeTranslation(s.x + s.nx * o, s.y + WALL_H - 0.3 + 0.375, s.z + s.nz * o); };
  if (posts.length) {
    const pg = new THREE.CylinderGeometry(0.2, 0.22, 0.75, 8);
    const im = new THREE.InstancedMesh(pg, toon(0xb47a48), posts.length);
    posts.forEach(([s, sg], i) => im.setMatrixAt(i, postAt(s, sg)));
    im.castShadow = true; group.add(im); wallPostIM = im;
  }
  // 🛝 난간 한쪽(sg)의 a~b 를 잘라 냄 (보이기만: 물리 벽은 그대로라 오리가 그 틈으로 빠져나가진 않음). 잘린 양 끝엔 기둥을 세움
  const cutWall = (sg, a, b) => {
    for (const P of wallParts.slice()) {
      if (P.sg !== sg || P.b < a || P.a > b) continue;
      for (const m of P.ms) { group.remove(m); m.geometry.dispose(); }
      wallParts.splice(wallParts.indexOf(P), 1);
      for (const [x, y] of [[P.a, a - 1], [b + 1, P.b]]) if (y - x >= 1) wallParts.push({ sg, a: x, b: y, ms: drawWallRun(sg, x, y) });
    }
    if (wallPostIM) posts.forEach(([, psg, i], k) => { if (psg === sg && i >= a - 2 && i <= b + 2) wallPostIM.setMatrixAt(k, new THREE.Matrix4().makeScale(0, 0, 0)); });
    if (wallPostIM) wallPostIM.instanceMatrix.needsUpdate = true;
    const pg = new THREE.CylinderGeometry(0.2, 0.22, 0.75, 8), pm = toon(0xb47a48);
    for (const i of [a - 1, b + 1]) if (samples[i]) { const m = new THREE.Mesh(pg, pm); m.applyMatrix4(postAt(samples[i], sg)); m.castShadow = true; add(m); }
  };

  const startPond = null;
  // 출발점 뒤: 막힌 벽 대신 뒤에서 물이 흘러 들어오는 물길을 길게 그려 둠 (보이기만, 들어갈 수는 없음)
  const s0 = samples[0];
  {
    let M = 120;   // 0.25 간격 → 30칸
    for (let k = 1; k <= 120 && M === 120; k++) {   // 다른 물길과 겹치기 전까지만
      const bx = s0.x - s0.tx * 0.25 * k, bz = s0.z - s0.tz * 0.25 * k;
      for (let j = 40; j < N; j += 2) { const q = samples[j]; if (Math.abs(q.y - s0.y) < 2.6 && (q.x - bx) ** 2 + (q.z - bz) ** 2 < (q.w + s0.w + 1.2) ** 2) { M = Math.max(0, k - 6); break; } }
    }
    if (M >= 4 && !startPond && !COINR && !WAVR) {   // (코인·파도 레이스는 위에서 더 길게 그려 둠: 겹치면 물이 얼룩져 보임)
      const back = [];
      for (let k = M; k >= 0; k--) back.push({ ...s0, x: s0.x - s0.tx * 0.25 * k, z: s0.z - s0.tz * 0.25 * k, d: s0.d - 0.25 * k, wl: true, wr: true });
      const e = back.length - 1;
      const backPostGeo = new THREE.CylinderGeometry(0.2, 0.22, 0.75, 8), backPostMat = toon(0xb47a48);
      add(flatUp(ribbon(back, 0, e, q => q.w, 0.02, q => -q.w, 0.02, chanMat(), 4)));   // 시작점 뒤 물길도 같은 물색 (❄️ 언 물길은 눈)
      if (deepWater && !FROZEN) addWaterPatches(group, back, 0, e);
      add(ribbon(back, 0, e, q => q.w, -0.35, q => -q.w, -0.35, toon(0xf3e2b8, { side: THREE.DoubleSide })));
      add(ribbon(back, 0, e, q => q.w, -BASE_D, q => -q.w, -BASE_D, stoneMat()));
      for (const sg of [1, -1]) {
        const inner = q => sg * q.w, outer = q => sg * (q.w + WALL_T);
        add(ribbon(back, 0, e, inner, WALL_H, outer, WALL_H, woodMat()));
        add(ribbon(back, 0, e, inner, -0.05, inner, WALL_H, woodMat()));
        add(ribbon(back, 0, e, outer, -BASE_D, outer, WALL_H, toon(0xb47a48, { side: THREE.DoubleSide })));
        add(ribbon(back, 0, e, outer, -BASE_D, inner, -BASE_D, stoneMat()));
        for (let i = 0; i < e; i += 8) {   // 난간 기둥
          const q = back[i], o = sg * (q.w + WALL_T / 2), pm = new THREE.Mesh(backPostGeo, backPostMat);
          pm.position.set(q.x + q.nx * o, q.y + WALL_H - 0.3 + 0.375, q.z + q.nz * o); pm.castShadow = true; add(pm);
        }
      }
      const backPillarGeo = new THREE.CylinderGeometry(0.55, 0.75, 1, 10);
      for (let i = 0; i < e - 6; i += 42) {   // 받침 기둥 (간격 42: 2/3로 줄임)
        const q = back[i], h = q.y - BASE_D - LAKE_Y;
        const pl = new THREE.Mesh(backPillarGeo, toon(0xcdbda3)); pl.scale.y = h; pl.position.set(q.x, LAKE_Y + h / 2, q.z); add(pl);
      }
    }
  }

  // 🎢 루프 입구 깔때기 둑: 난간과 같은 나무로, 물길 왼쪽에서 비스듬히 튀어나와 입구 관 폭까지 좁힘
  for (const [a, b] of runs(samples, 'lfv')) {
    const top = s => -0.05 + (WALL_H + 0.05) * Math.min(1, s.lfv * 1.6);
    add(ribbon(samples, a, b, s => funnelEdge(s), top, s => s.w, top, woodMat()));   // 윗면
    add(ribbon(samples, a, b, s => funnelEdge(s), -0.05, s => funnelEdge(s), top, woodMat()));   // 물 쪽 옆면
  }
  // 🎢 세로 루프: 들어가는 줄(왼쪽)에서 위로 한 바퀴 돌아 옆 줄(오른쪽)로 내려오는 초록 관 + 물
  const loops = [];
  samples.forEach((s, i) => {
    if (!s.loopIn) return;
    const L = { idx: i, x: s.x, y: s.y, z: s.z, tx: s.tx, tz: s.tz, nx: s.nx, nz: s.nz, R: 3.0, lat0: -0.5 * s.w, lat1: 0.5 * s.w, hw: Math.min(0.85, 0.5 * s.w - 0.04) };   // 들어가는 관·나오는 관이 물길 폭을 반씩 꽉 채움
    loops.push(L);
    const M = 72;
    const tealM = toon(0x2bb3a3, { side: THREE.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false }), railM = toon(0x1f8f83, { side: THREE.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false });   // 반투명 관 → 위에서도 안의 오리가 보임
    const strip = (fn, mat) => {   // fn(θ) → [왼쪽 점, 오른쪽 점]
      const pos = [], ix = [];
      for (let k = 0; k <= M; k++) { const [a, b] = fn(k / M * Math.PI * 2); pos.push(...a, ...b); if (k < M) { const q = k * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); add(m); return m;
    };
    const P3 = (th, side, inward, out) => {   // 루프 위 한 점: side = 옆으로(±hw), inward = 관 안쪽으로
      const p = loopPoint(L, th, null), ix = -Math.sin(th), iy = Math.cos(th);   // 안쪽(원 중심) 방향 (앞·위 평면)
      return [p.x + L.nx * side + L.tx * ix * (inward - out), p.y + iy * (inward - out), p.z + L.nz * side + L.tz * ix * (inward - out)];
    };
    strip(th => [P3(th, L.hw, 0.03, 0), P3(th, -L.hw, 0.03, 0)], new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));   // 물
    strip(th => [P3(th, L.hw + 0.12, 0, 0.12), P3(th, -L.hw - 0.12, 0, 0.12)], tealM);   // 관 바닥(바깥)
    for (const sg of [1, -1]) strip(th => [P3(th, sg * (L.hw + 0.06), 0, 0.12), P3(th, sg * (L.hw + 0.06), 0.5, 0)], railM);   // 양옆 벽
    for (const sg of [1, -1]) {   // 받침 다리: 물길 양옆 난간 위에서 루프 꼭대기까지
      const top = loopPoint(L, Math.PI, null), bx = s.x + s.nx * sg * (s.w + WALL_T / 2), bz = s.z + s.nz * sg * (s.w + WALL_T / 2);
      const h = top.y + 0.1 - s.y, leg = new THREE.Mesh(decoGeo.cyl, toon(0xd9534f)); leg.scale.set(0.12, h, 0.12); leg.position.set(bx, s.y + h / 2, bz); add(leg);
    }
    { const top = loopPoint(L, Math.PI, null), bar = new THREE.Mesh(decoGeo.cyl, toon(0xd9534f)); bar.scale.set(0.1, s.w * 2 + WALL_T, 0.1); bar.position.set(s.x, top.y + 0.1, s.z); bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(s.nx, 0, s.nz)); add(bar); }
  });

  // 작은 폭포: 하얀 물줄기 + 아래쪽 거품
  const falls = [];
  for (const [a, b] of runs(samples, 'fall')) {
    // 위·아래 끝은 그라데이션: 물줄기가 위에서 서서히 나타나고, 아래에선 거품 속으로 스르르 사라짐
    const TOP = 5, BOT = 10, i0 = Math.max(0, a - TOP), i1 = Math.min(N - 1, b + BOT);
    const streak = setFade(ribbon(samples, i0, i1, s => s.w, 0.05, s => -s.w, 0.05, fallFadeMat, 1.2), i0, i1,
      i => i < a ? smooth01((i - i0) / TOP) : i > b ? 1 - smooth01((i - b) / BOT) : 1);
    streak.renderOrder = 2; group.add(streak);
    const e = Math.min(N - 1, b + 2);
    const f0 = Math.max(0, b - 3), foamEnd = Math.min(N - 1, b + 22);   // 거품: 폭포 아래에서 진하게 생겼다가 물살 따라 옅어짐
    const foam = setFade(ribbon(samples, f0, foamEnd, s => s.w, 0.055, s => -s.w, 0.055, foamFadeMat, 2), f0, foamEnd,
      i => i < b + 2 ? smooth01((i - f0) / 5) : 1 - smooth01((i - b - 2) / (foamEnd - b - 2)));
    foam.renderOrder = 3; group.add(foam);
    falls.push({ x: samples[e].x, y: samples[e].y, z: samples[e].z, s: samples[e] });
  }

  // 🎯 멀리뛰기 가속 경사로: 노란 화살표 물살
  // (점프대 바로 앞 작은 화살표는 잘려 보여서 뺌. 가속 물살은 그대로)
  // 🎢 물 엘리베이터: 골짜기 오르막에 위로 흐르는 화살표 (물살이 오리를 밀어 올림)
  for (const [a, b] of runs(samples.map(q => ({ x: q.lift && !q.slide })), 'x')) group.add(setFade(ribbon(samples, a, b, s => s.w - 0.15, 0.05, s => -s.w + 0.15, 0.05, boostSparseFadeMat, 3.3), a, b, endFade(a, b, 6)));
  // ⛰️ 절벽 아래 깊은 웅덩이: 바닥을 짙은 파랑으로 (깊어 보이게) + 하얀 물거품 테
  for (const [a, b] of runs(samples, 'pool')) {
    // 웅덩이 끝쪽(물살 따라 아래쪽)으로 갈수록 짙은 파랑이 옅어져 보통 물길과 자연스럽게 이어짐
    const F = Math.max(8, Math.min(40, Math.floor((b - a) * 0.6))), fadeAt = i => 1 - smooth01((i - (b - F)) / F);
    const floor = ribbon(samples, a, b, s => s.w, -0.18, s => -s.w, -0.18, toon(0xffffff, { side: THREE.DoubleSide, vertexColors: true }));
    const cDeep = new THREE.Color(0x0f3f78), cSand = new THREE.Color(0xf3e2b8), cols = [];
    for (let i = a; i <= b; i++) { const c = cSand.clone().lerp(cDeep, fadeAt(i)); cols.push(c.r, c.g, c.b, c.r, c.g, c.b); }
    floor.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); add(floor);
    const deep = ribbon(samples, a, b, s => s.w, 0.03, s => -s.w, 0.03, poolTintMat, 1);   // 물 위로 짙은 파랑을 덧칠 (깊은 물)
    const al = []; for (let i = a; i <= b; i++) { const f = fadeAt(i); al.push(f, f); }
    deep.geometry.setAttribute('fade', new THREE.Float32BufferAttribute(al, 1));
    deep.renderOrder = 2; group.add(deep);
    group.add(ribbon(samples, a, Math.min(b, a + 6), s => s.w, 0.04, s => -s.w, 0.04, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }), 1));
  }
  // 🪨 징검다리 돌기둥: 호수에서 솟은 둥근 돌 위로 폴짝폴짝
  for (const [a, b] of runs(samples, 'stone')) {
    const sm = samples[(a + b) >> 1], r = Math.max((b - a) * 0.125 + 0.3, sm.w + 0.12), h = sm.y - LAKE_Y;
    const x = sm.x + sm.nx * sm.so, z = sm.z + sm.nz * sm.so;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.3, h, 11), toon(0xa59f95)); col.position.set(x, LAKE_Y + h / 2 - 0.03, z); add(col);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r, 0.1, 11), toon(0xc9c3b8)); top.position.set(x, sm.y - 0.06, z); add(top);
    const moss = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.06, 6, 22), toon(0x7cc46a)); moss.rotation.x = Math.PI / 2; moss.position.set(x, sm.y - 0.08, z); add(moss);
  }
  // 아치 다리 기둥 (아래로 다른 물길이 지나가는 곳은 비움: 나선 슬라이드)
  // 간격 42 (예전 28 → 2/3로 줄임) · 기둥 전부를 InstancedMesh 하나로 그려서 그리기 호출 1번
  const pillarGeo = new THREE.CylinderGeometry(0.55, 0.75, 1, 10), pillarAt = [];
  for (let i = 10; i < N - 10; i += 42) {
    const s = samples[i];
    if (s.gap || s.ramp || s.stone || s.rail || s.arena || s.boom || s.fun) continue;   // (🎈 공터 기둥은 buildArena 에서 · 🪃 부메랑 벽은 따로)
    if (samples.some(q => q.y < s.y - 1.5 && (q.x - s.x) ** 2 + (q.z - s.z) ** 2 < (s.w + q.w + 1) ** 2)) continue;
    const h = s.y - BASE_D - LAKE_Y;
    if (h > 0.05) pillarAt.push([s.x, LAKE_Y + h / 2, s.z, h]);
  }
  if (pillarAt.length) {
    const im = new THREE.InstancedMesh(pillarGeo, toon(0xcdbda3), pillarAt.length), m4 = new THREE.Matrix4();
    pillarAt.forEach(([x, y, z, h], k) => im.setMatrixAt(k, m4.makeScale(1, h, 1).setPosition(x, y, z)));
    im.frustumCulled = false;   // (r128 InstancedMesh 는 원본 지오메트리 크기로 잘라내서, 끄지 않으면 기둥이 사라질 수 있음)
    add(im);
  }

  // 도착지: 연못 + 잔디 섬 + 오리 가족
  const sE = samples[N - 1];
  const EY = sE.y;  // 도착지 높이 (폭포만큼 내려가 있음)
  const PR = 4.8;
  const pondC = { x: sE.x + sE.tx * PR, y: EY, z: sE.z + sE.tz * PR };
  const islandH = EY - LAKE_Y;
  const island = new THREE.Mesh(new THREE.CylinderGeometry(PR + 3.2, PR + 4.2, islandH, 28), toon(0x9ee08a));
  island.position.set(pondC.x, LAKE_Y + islandH / 2 - 0.03, pondC.z); add(island);
  const cliff = new THREE.Mesh(new THREE.CylinderGeometry(PR + 3.25, PR + 4.25, islandH - 0.6, 28, 1, true), toon(0xd9b98c));
  cliff.position.set(pondC.x, LAKE_Y + (islandH - 0.6) / 2 - 0.03, pondC.z); add(cliff);
  const pond = new THREE.Mesh(new THREE.CircleGeometry(PR, 64), makePondMat(theme));   // 💧 반짝이며 일렁이는 연못 물 (셰이더)
  pond.rotation.x = -Math.PI / 2; pond.position.set(pondC.x, EY, pondC.z); add(pond);
  // 물가 하얀 물결 테 + 연잎·꽃 + 부들 (연못이 더 살아 있게)
  const inA0 = Math.atan2(sE.z - pondC.z, sE.x - pondC.x), mouth = 2 * Math.asin(Math.min(0.9, (sE.w + 0.5) / PR));   // 물길이 들어오는 곳은 하얀 물가 테를 비움
  const shore = new THREE.Mesh(new THREE.RingGeometry(PR - 0.32, PR + 0.02, 64, 1, -inA0 + mouth / 2, Math.PI * 2 - mouth), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
  {   // 🌊 물길 끝 → 연못: 물길 물빛이 연못 물빛으로 길고 부드럽게 바뀜. 입구는 부채꼴로 퍼지며 연못 안쪽까지 스며들 듯 옅어짐 (옆 가장자리도 흐릿하게)
    const K = FROZEN ? FROZEN_END : Math.min(28, N - 2), E = 16, a0 = N - 1 - K, tint = new THREE.Color(THEME_WATER[theme] || 0xffffff);   // (❄️ 언 물길: 눈이 끝나는 곳부터 짧게)
    const cA = new THREE.Color(0.74, 0.93, 1.0).multiply(deepWater ? waterMatDeep.color : new THREE.Color(1, 1, 1)), cB = new THREE.Color(0.62, 0.89, 0.99), cC = new THREE.Color(0.36, 0.70, 0.94);   // 물길 → 연못 가장자리 → 연못 안쪽
    const rows = [];
    for (let j = 0; j <= K; j++) { const q = samples[a0 + j], u = j / K; rows.push({ x: q.x, y: q.y, z: q.z, nx: q.nx, nz: q.nz, w: q.w * (1 + 0.3 * smooth01((u - 0.5) / 0.5)), a: FROZEN ? 1 : smooth01(u), side: 0, c: (FROZEN ? new THREE.Color(1, 1, 1) : cA.clone()).lerp(cB, smooth01(u)) }); }   // ❄️ 하얀 눈 → 물빛으로 녹아드는 물가
    for (let k = 1; k <= E; k++) { const u = k / E; rows.push({ x: sE.x + sE.tx * 0.25 * k, y: EY, z: sE.z + sE.tz * 0.25 * k, nx: sE.nx, nz: sE.nz, w: sE.w * (1.3 + 0.6 * u), a: 1 - smooth01(u), side: smooth01(u), c: cB.clone().lerp(cC, u) }); }
    const C = 9, pos = [], fade = [], col = [], idx = [];
    rows.forEach((r, j) => {
      for (let c = 0; c < C; c++) {
        const u = c / (C - 1) * 2 - 1, edge = 1 - smooth01((Math.abs(u) - 0.3) / 0.7);
        pos.push(r.x + r.nx * u * r.w, r.y + 0.035, r.z + r.nz * u * r.w);
        fade.push(r.a * (1 - r.side + r.side * edge)); col.push(r.c.r * tint.r, r.c.g * tint.g, r.c.b * tint.b);
        if (j < rows.length - 1 && c < C - 1) { const q = j * C + c; idx.push(q, q + C, q + 1, q + 1, q + C, q + C + 1); }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('fade', new THREE.Float32BufferAttribute(fade, 1)); geo.setAttribute('mcol', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      vertexShader: 'attribute float fade; attribute vec3 mcol; varying float vF; varying vec3 vC; void main(){ vF = fade; vC = mcol; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vF; varying vec3 vC; void main(){ gl_FragColor = vec4(vC, vF); }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 2; group.add(mesh);
  }
  shore.rotation.x = -Math.PI / 2; shore.position.set(pondC.x, EY + 0.012, pondC.z); group.add(shore);
  const prng = mulberry(def.no * 3 + 11);
  const shopCtx0p = RACE || levelNo === 1 ? null : { c: pondC, PR, EY, momA: Math.atan2(sE.z - pondC.z, sE.x - pondC.x) + Math.PI, home: levelNo === LEVELS.length || null };
  const inA = Math.atan2(sE.z - pondC.z, sE.x - pondC.x);
  if (levelNo !== LEVELS.length) {
    for (let i = 0; i < 7; i++) {   // 연잎 (몇 개엔 분홍·흰 꽃)
      const a = inA + Math.PI * 0.35 + prng() * Math.PI * 1.3, r = 2.9 + prng() * 1.3;
      const lx = pondC.x + Math.cos(a) * r, lz = pondC.z + Math.sin(a) * r, sz = 0.3 + prng() * 0.22;
      if (shopCtx0p && shopBlocked(lx, lz, shopCtx0p)) continue;   // 🛍️ 백조·분수·선착장 자리엔 연잎 없음
      const pad = new THREE.Mesh(new THREE.CircleGeometry(sz, 16, 0.3, Math.PI * 2 - 0.55), toon(prng() < 0.5 ? 0x6fc46a : 0x5cb85c, { side: THREE.DoubleSide }));
      pad.rotation.x = -Math.PI / 2; pad.rotation.z = prng() * 6; pad.position.set(lx, EY + 0.025, lz); group.add(pad);
      if (i % 3 === 0) {
        const fc = i % 2 ? 0xffffff : 0xff9fb6;
        for (let k = 0; k < 5; k++) { const pet = new THREE.Mesh(sphLow, toon(fc)); const pa = k / 5 * Math.PI * 2; pet.scale.set(0.07, 0.04, 0.035); pet.position.set(lx + Math.cos(pa) * 0.06, EY + 0.09, lz + Math.sin(pa) * 0.06); pet.rotation.y = -pa; group.add(pet); }
        const core = new THREE.Mesh(sphLow, toon(0xffd84d)); core.scale.setScalar(0.04); core.position.set(lx, EY + 0.11, lz); group.add(core);
      }
    }
    for (let i = 0; i < 3; i++) {   // 부들 무리 (들어오는 물길과 가족 쪽은 피해서)
      const a = inA + Math.PI * [0.42, -0.42, 0.68][i] + (prng() - 0.5) * 0.2;   // 엄마 오리 쪽(반대편)은 비움
      add(makeReeds(pondC.x + Math.cos(a) * (PR + 0.25), EY, pondC.z + Math.sin(a) * (PR + 0.25), i + def.no));
    }
  }
  world0Shore = shore;
  let steam = null;
  if (biome.id === 'snow' && !RACE && levelNo !== LEVELS.length) {   // ♨️ 겨울(51~59): 도착 연못에서 따뜻한 김이 모락모락 (60 은 봄이 와서 김 없음)
    steam = [];
    for (let k = 0; k < 24; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false, fog: false }));
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (PR - 0.8);
      sp.userData = { x: pondC.x + Math.cos(a) * r, z: pondC.z + Math.sin(a) * r, ph: k / 24, sp: 0.16 + Math.random() * 0.08, dx: (Math.random() - 0.5) * 0.6 };
      group.add(sp); steam.push(sp);
    }
  }
  // 연못 테두리 돌
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * Math.PI * 2;
    const ix = pondC.x + Math.cos(a) * PR, iz = pondC.z + Math.sin(a) * PR;
    if ((ix - sE.x) ** 2 + (iz - sE.z) ** 2 < (sE.w + 0.9) ** 2) continue; // 물길 입구는 비움
    const r = new THREE.Mesh(bumpyRockGeo[i % bumpyRockGeo.length], toon([0x86817a, 0x938d85, 0x7a756e][i % 3]));   // 회색 울퉁불퉁 돌 (조금씩 다른 톤·모양, 낮에도 너무 하얗지 않게 진하게)
    r.scale.set(0.42 + Math.random() * 0.2, 0.3 + Math.random() * 0.14, 0.42 + Math.random() * 0.2);
    r.rotation.y = Math.random() * Math.PI * 2;
    r.position.set(ix, EY + 0.03, iz); r.castShadow = true; add(r);
    if (i % 3 === 1) {   // 큰 돌 옆에 작은 돌 하나씩 (자연스럽게 뭉쳐 있음)
      const r2 = new THREE.Mesh(bumpyRockGeo[(i + 2) % bumpyRockGeo.length], r.material); const s2 = 0.18 + Math.random() * 0.08;
      r2.scale.set(s2 * 1.2, s2, s2); r2.rotation.y = Math.random() * 6;
      r2.position.set(ix + Math.cos(a) * 0.42 - Math.sin(a) * 0.3, EY + 0.02, iz + Math.sin(a) * 0.42 + Math.cos(a) * 0.3); r2.castShadow = true; add(r2);
    }
    const sh = new THREE.Mesh(blobGeo, blobMat);   // 돌 밑 그림자 (바깥쪽으로 살짝 번짐)
    sh.rotation.x = -Math.PI / 2; sh.scale.set(r.scale.x * 3, r.scale.z * 3, 1);
    sh.position.set(ix + Math.cos(a) * 0.12, EY + 0.015, iz + Math.sin(a) * 0.12); sh.renderOrder = 1; group.add(sh);
  }
  // 꽃 & 나무
  const rng = mulberry(def.no + 7);
  const shopCtx0 = RACE || levelNo === 1 ? null : { c: pondC, PR, EY, momA: Math.atan2(sE.z - pondC.z, sE.x - pondC.x) + Math.PI, home: levelNo === LEVELS.length || null };
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2, rr = PR + 0.9 + rng() * 2.2;
    const fx = pondC.x + Math.cos(a) * rr, fz = pondC.z + Math.sin(a) * rr;
    if (shopCtx0 && shopBlocked(fx, fz, shopCtx0)) continue;   // 🛍️ 산 물건 자리엔 나무·꽃 없음
    if (samples.some(sm => sm.island && (sm.x - fx) ** 2 + (sm.z - fz) ** 2 < (sm.w + 1.2) ** 2)) continue;
    if (i < 4) { add(makeTree(fx, EY, fz, 0.8 + rng() * 0.4)); continue; }
    const f = new THREE.Mesh(sphLow, toon([0xff9fb6, 0xffffff, 0xffd84d, 0xc7a8ff][i % 4]));
    f.scale.setScalar(0.14); f.position.set(fx, EY + 0.12, fz); add(f);
  }
  // 풍경 장식: 바이옴마다 다름 (물길 아래·근처에는 안 놓음)
  if (!COINR && !WAVR) decorateBiome(biome.id, group, samples, rng, add);   // 🛝🪙 코인 슬라이드 레이스는 아주 높은 곳이라 바위기둥 등이 화면을 가림 → 산비탈·소나무로 대신

  // 오리 가족: 엄마 + 아기 4마리. 들어오는 물길 반대편에 반원으로
  // 마지막 레벨은 가족 대신, 다 자란 오리가 혼자 살아갈 새 보금자리(오리 집·부들·연잎)
  const family = [];
  const inAng = Math.atan2(sE.z - pondC.z, sE.x - pondC.x);
  const momA = inAng + Math.PI;
  const finalLevel = levelNo === LEVELS.length;
  let homeAt = null, homeCtx = null;
  if (finalLevel) {
    const HOME_R = PR + 1.25;  // 집 가운데 (1.4배 크기, 앞면이 연못가에 닿음)
    const hx = pondC.x + Math.cos(momA) * HOME_R, hz = pondC.z + Math.sin(momA) * HOME_R;
    const home = makeHome(); home.scale.setScalar(1.4); home.position.set(hx, EY, hz);
    home.rotation.y = Math.atan2(pondC.x - hx, pondC.z - hz);   // 문이 연못을 바라봄
    group.add(home); homeAt = { x: hx, z: hz }; homeCtx = { c: pondC, PR, EY, momA, home };
    {   // 🏡 마지막 레벨에 도착하면 언제나: 동화 같은 특별 보금자리 (예전엔 별 120개 꾸미기 보상)
      decorateDreamHome(group, home, pondC, PR, EY, momA, add);
    }
    for (let i = 0; i < 9; i++) {                                // 부들(갈대) 무리
      const a = momA + (i - 4) * 0.42 + (i % 2) * 0.1;
      if (Math.abs(i - 4) <= 1) continue;                        // 집 문 앞은 비워 둠
      if (Math.abs(Math.atan2(Math.sin(a - inAng), Math.cos(a - inAng))) < 0.9) continue;
      add(makeReeds(pondC.x + Math.cos(a) * (PR + 0.35), EY, pondC.z + Math.sin(a) * (PR + 0.35), i));
    }
    for (let i = 0; i < 6; i++) {                                // 연잎 + 분홍 꽃
      const a = i * 1.05 + 0.4, r = 1.6 + (i % 3) * 0.9;
      const lx = pondC.x + Math.cos(a) * r, lz = pondC.z + Math.sin(a) * r;
      const pad = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14, 0.3, Math.PI * 2 - 0.6), toon(0x6fc46a, { side: THREE.DoubleSide }));
      pad.rotation.x = -Math.PI / 2; pad.rotation.z = a; pad.position.set(lx, EY + 0.03, lz); group.add(pad);
      if (i % 2 === 0) { const fl = new THREE.Mesh(sphLow, toon(0xff9fb6)); fl.scale.set(0.13, 0.09, 0.13); fl.position.set(lx, EY + 0.1, lz); group.add(fl); }
    }
  }
  if (!finalLevel && !RACE) {   // (🏁 레이스 도착 연못엔 가족 없음: 경주한 오리들이 도착한 순서대로 줄 섬)
  const mom = makeDuck({ scale: 1.7, bow: true, body: 0xfff3c4, wing: 0xf5dc8c });
  mom.position.set(pondC.x + Math.cos(momA) * 2.2, EY, pondC.z + Math.sin(momA) * 2.2);
  group.add(mom); family.push({ duck: mom, phase: 0, baseY: EY, mom: true });
  for (let i = 0; i < 4; i++) {
    const a = momA + (i - 1.5) * 0.55;
    const r = i % 2 ? 3.3 : 2.9;
    const d = makeDuck({ scale: 0.62 });
    d.position.set(pondC.x + Math.cos(a) * r, EY, pondC.z + Math.sin(a) * r);
    group.add(d); family.push({ duck: d, phase: i * 0.9 + 0.5, baseY: EY });
  }
  }
  for (const f of family) { // 연못 중앙을 바라보게 + 물 위 그림자 (폴짝 뛰면 작고 옅어짐)
    const dx = pondC.x - f.duck.position.x, dz = pondC.z - f.duck.position.z;
    f.duck.rotation.y = Math.atan2(-dx, -dz);
    f.sh = new THREE.Mesh(blobGeo, waterShadowMat.clone()); f.sh.rotation.x = -Math.PI / 2; f.sh.renderOrder = 3;
    f.shS = f.mom ? 2.2 : 0.95; f.sh.scale.setScalar(f.shS);
    f.sh.position.set(f.duck.position.x, EY + 0.02, f.duck.position.z); group.add(f.sh);
    const d = f.duck, sh = f.sh; sh.frustumCulled = false;
    sh.onBeforeRender = () => {   // 그릴 때마다 오리 발밑으로 (타이틀 화면에선 가족이 연못을 돌아다님)
      const hk = 1 - Math.min(0.5, Math.max(0, d.position.y - f.baseY) * 0.8);
      sh.position.set(d.position.x, f.baseY + 0.04, d.position.z); sh.scale.setScalar(f.shS * hk); sh.material.opacity = hk;
      sh.updateMatrixWorld();
    };
  }
  if (!finalLevel && !RACE && levelNo !== 1) homeCtx = { c: pondC, PR, EY, momA, home: null };   // 🛍️ 가족 연못에도 상점 물건 (집 꾸미기는 빼고, 첫 화면·레벨 1 연못은 기본 호수 그대로)
  const arrive = finalLevel
    ? { x: pondC.x, z: pondC.z }   // 마지막: 호수(연못) 한가운데
    : { x: pondC.x + Math.cos(momA) * 0.4, z: pondC.z + Math.sin(momA) * 0.4 };

  // 타임어택 제한 시간: 코스 길이 ÷ 유속 × 배수 + 2초
  const n = def.no;
  const total = samples[N - 1].d;
  // 🏁 레벨 60: 결승선(epi 시작) 뒤의 넓은 물길은 혼자 헤엄쳐 가는 이야기 구간 → 제한 시간·아기 오리 배치에서 뺌
  const epiI = samples.findIndex(q => q.epi), NP = epiI > 0 ? epiI : N;
  if (epiI > 0) {   // 결승 아치: 빨간 기둥 두 개 + 체크무늬 현수막
    const sa = samples[epiI], W = sa.w + WALL_T + 0.25, H = 2.5;
    const chk = canvasTex(128, 32, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#2b2b2b' : '#ffffff'; g.fillRect(x * 8, y * 8, 8, 8); } });
    chk.wrapS = THREE.RepeatWrapping; chk.repeat.set(Math.max(1, Math.round(W)), 1);
    for (const sg of [1, -1]) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, H, 10), toon(0xff6b6b)); pl.position.set(sa.x + sa.nx * sg * W, sa.y + H / 2 - 0.3, sa.z + sa.nz * sg * W); add(pl); }
    const ban = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 0.3, 0.5, 0.08), new THREE.MeshBasicMaterial({ map: chk }));
    ban.position.set(sa.x, sa.y + H - 0.45, sa.z); ban.rotation.y = Math.atan2(-sa.nz, sa.nx); add(ban);
  }
  // 🌸 레벨 60 마지막 물길: 봄! 물가 연잎 위 개구리들이 폴짝폴짝, 물고기들이 물 위로 뛰어오름
  let spring = null;
  if (epiI > 0) {
    spring = { frogs: [], fish: [], i0: epiI, i1: N - 1 };
    const span = N - 1 - epiI;
    for (let k = 0; k < 6; k++) {
      const i = epiI + Math.round(span * (k + 0.6) / 6.4), sm = samples[i], sg = k % 2 ? 1 : -1, lat = sg * (sm.w - 0.5);
      const x = sm.x + sm.nx * lat, z = sm.z + sm.nz * lat;
      const pad = new THREE.Mesh(new THREE.CircleGeometry(0.45, 14, 0.3, Math.PI * 2 - 0.6), toon(0x6fc46a, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      pad.rotation.x = -Math.PI / 2; pad.rotation.z = k * 1.3; pad.position.set(x, sm.y + 0.08, z); pad.renderOrder = 2; group.add(pad);
      if (k % 2 === 0) { const fl = new THREE.Mesh(sphLow, toon(0xff9fb6)); fl.scale.set(0.12, 0.08, 0.12); fl.position.set(x + sm.tx * 0.25, sm.y + 0.14, z + sm.tz * 0.25); group.add(fl); }
      const g = makeFrog(); g.scale.setScalar(1.3); g.position.set(x, sm.y + 0.09, z); g.rotation.y = Math.atan2(-sg * sm.nx, -sg * sm.nz); group.add(g);
      spring.frogs.push({ g, x, y: sm.y + 0.09, z, t: 0.5 + k * 0.45, hop: 0, yaw: g.rotation.y });
    }
    const fishCols = [0xff9f43, 0xff6b81, 0xffd43b, 0x74c0fc, 0xff9f43];
    for (let k = 0; k < 0; k++) {   // (🐟 물 위로 뛰어오르는 물고기는 뺌)
      const g = new THREE.Group(), col = toon(fishCols[k]);
      addOutlined(g, sphLow, col, V(0, 0, 0), V(0.11, 0.13, 0.26), true, 0.015);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 4), col); tail.rotation.x = -Math.PI / 2; tail.position.z = 0.32; g.add(tail);
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(sphLow, toon(0x1a1a1a)); e.scale.setScalar(0.025); e.position.set(sx * 0.08, 0.04, -0.17); g.add(e); }
      g.visible = false; group.add(g);
      spring.fish.push({ g, t: 0.8 + k * 0.9, air: -1 });
    }
  }
  // 레벨 1~20: 1.25 → 0.95, 레벨 21~40: 0.95 → 0.9
  // 레벨 1~5: 0.95 → 0.75 (그냥 떠내려가면 아슬아슬), 6~60: 0.80 → 0.90 (앞으로 기울여 속도를 내야 함)
  // 뒤쪽 레벨일수록 코너가 많아 빨리 가기 어려워서 배수를 조금씩 올림
  const factor = n <= 5 ? 0.95 - 0.05 * (n - 1) : 0.8 + 0.1 * Math.min(1, (n - 6) / 54);
  let limit = Math.ceil(samples[NP - 1].d / (def.baseFlow || def.flow) * factor + 2);

  // 5의 배수 레벨: 코스 중간에 기다리는 아기 오리들 (닿으면 줄줄이 따라옴)
  const babies = [];
  if ((levelNo % 5 === 0 && levelNo !== LEVELS.length) || (RACE && !COINR && !WAVR && !SLED)) {   // 마지막 레벨은 혼자 떠나는 길이라 아기 오리 없음
    const count = RACE ? 2 + RACE : Math.min(10, levelNo / 5 + 2);   // 5:3, 10:4, ... 40~60: 10 / 레이스: 3~8
    for (let j = 0; j < count; j++) {
      let i = Math.round(30 + (NP - 60) * (j + 0.5) / count);
      while (samples[i].fall || samples[i].gap || samples[i].ramp || samples[i].fork || samples[i].stone || samples[i].rail || samples[i].arena || samples[i].sd || samples[Math.max(0, i - 10)].sd || (i > 0 && samples[i - 1].fall)) i += 6;   // (⤵️ 갈라진 직선도 비켜서)
      const sb = samples[i];
      const off = (rng() - 0.5) * 0.9 * sb.w;   // 가운데에서 살짝 비껴서
      const d = makeDuck({ scale: 0.55 });
      d.position.set(sb.x + sb.nx * off, sb.y + (sb.bank || 0) * off, sb.z + sb.nz * off);
      d.rotation.y = Math.atan2(sb.tx, sb.tz);   // 다가오는 오리를 바라봄
      group.add(d);
      const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false }));
      mark.scale.setScalar(0.45); mark.position.set(0, 1.9, 0); d.add(mark);
      babies.push({ duck: d, mark, state: 'wait', phase: j * 1.3, x: d.position.x, y: d.position.y, z: d.position.z, yaw: d.rotation.y, idx: i });
    }
  }

  // 방패 아이템: 레벨 3부터 조금씩 (3~14: 1개, 15~26: 2개, 27~38: 3개, 39~60: 4개)
  // 난간 없는 위험 구간 바로 앞에 놓임
  const items = [];
  const nItems = levelNo < 3 || RACE ? 0 : Math.min(4, 1 + Math.floor((levelNo - 3) / 12));   // 3:1, 15:2, 27:3, 39~60: 4
  if (nItems) {
    // 방패가 쓸모 있는 곳에만: 먹은 뒤 방패가 유지되는 동안(5초) 지나갈 거리 안에
    // 난간 없는 곳이 충분히(3칸 이상) 있어야 함. 그런 곳이 없으면 방패 수를 줄임 (빈 곳에 억지로 안 놓음)
    const openAt = sm => (!sm.wl || !sm.wr) && !sm.island && !sm.gap && !sm.ramp;
    const LEAD = 14;                                                       // 위험 구간 약 3.5 앞에 놓음
    const cover = Math.round(SHIELD_TIME * def.flow * 1.15 / 0.25);        // 방패 유지 동안 가는 샘플 수
    const cands = [];
    for (let i = 20 + LEAD; i < N - 20; i++) {
      if (!openAt(samples[i]) || openAt(samples[i - 1])) continue;         // 난간 없는 구간이 시작되는 곳
      let open = 0;
      for (let k = i; k < Math.min(N - 1, i - LEAD + cover); k++) if (openAt(samples[k])) open++;
      if (open >= 12) cands.push({ i, open });
    }
    cands.sort((a, b) => b.open - a.open);                                 // 위험한 곳부터, 서로 겹치지 않게
    const picks = [];
    for (const c of cands) {
      if (picks.length >= nItems) break;
      if (picks.every(p => Math.abs(p - (c.i - LEAD)) > cover)) picks.push(c.i - LEAD);
    }
    picks.sort((a, b) => a - b);
    for (let i of picks) {
      i = clamp(i, 10, N - 10);
      while ((samples[i].fall || samples[i].gap || samples[i].ramp || samples[i].fork || samples[i].stone || samples[i].rail || samples[i].arena || samples[i].sd || samples[Math.max(0, i - 10)].sd) && i < N - 10) i++;   // (⤵️ 갈라진 직선 칸막이 위는 안 됨)
      const si = samples[i];
      const m = new THREE.Group();
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), toon(0x6fd3ff));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.05, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      ring.rotation.x = Math.PI / 2;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false, opacity: 0.6 }));
      halo.scale.setScalar(1.3);
      m.add(gem, ring, halo);
      m.position.set(si.x, si.y + 0.6, si.z);
      group.add(m);
      items.push({ mesh: m, gem, ring, x: si.x, y: si.y, z: si.z, taken: false, idx: i });
    }
  }
  // 방패 벽: 물길 양쪽 전체에 투명한 하늘색 벽 (아이템 먹으면 보임)
  const shieldWalls = [];
  for (const [a, b] of solid) for (const sg of [1, -1]) {
    const m = ribbon(samples, a, b, s => sg * s.w, -0.05, s => sg * s.w, 0.95, shieldMat);
    m.visible = false; group.add(m); shieldWalls.push(m);
  }

  // 🔀 갈림길(레벨 16~): 가운데 잔디 섬. 한쪽은 ⚡빠른 물살(바깥 난간 없음), 반대쪽은 느리지만 안전
  for (const [a, b] of runs(samples.map(s => ({ x: s.ih > 0.01 })), 'x')) {
    const fs = samples[Math.floor((a + b) / 2)].fside;
    add(ribbon(samples, a, b, s => s.ic + s.ih, 0.32, s => s.ic - s.ih, 0.32, toon(0x8fd67a, { side: THREE.DoubleSide })));
    add(ribbon(samples, a, b, s => s.ic + s.ih, -0.05, s => s.ic + s.ih, 0.32, stoneMat()));
    add(ribbon(samples, a, b, s => s.ic - s.ih, -0.05, s => s.ic - s.ih, 0.32, stoneMat()));
    // ⚡ 화살표는 섬 중간(빠른 쪽이 좁아지는 곳)부터 → 입구에서는 어느 쪽이 빠른지 모름
    for (const [fa, fb] of runs(samples.map((q, k) => ({ x: k >= a && k <= b && q.fast })), 'x'))
      group.add(setFade(ribbon(samples, fa, fb, q => q.ic + fs * (q.ih + 0.1), 0.045, q => fs * (q.w - 0.1), 0.045, boostSparseFadeMat, 3.9), fa, fb,   // 화살표는 1/3 만 (듬성듬성)
        k => { const q = samples[k], laneW = Math.abs(fs * (q.w - 0.1) - (q.ic + fs * (q.ih + 0.1))); return Math.min(endFade(fa, fb, 8)(k), (laneW - 0.45) / 0.45); }));   // 빠른 길이 좁아지는 끝에선 화살표가 서서히 사라짐
    for (let i = a + 8, j = 0; i < b - 8; i += 7, j++) {   // 섬 위 덤불·꽃
      const sm = samples[i];
      if (sm.ih < 0.45) continue;
      if (j % 3 === 1) {
        const bush = new THREE.Mesh(sphLow, toon(0x5fbf5a)); bush.scale.set(0.42, 0.32, 0.42);
        bush.position.set(sm.x + sm.nx * sm.ic, sm.y + 0.4, sm.z + sm.nz * sm.ic); bush.castShadow = true; group.add(bush);
      } else for (const sg of [1, -1]) {
        const o = sm.ic + sg * sm.ih * 0.45, fl = new THREE.Mesh(sphLow, toon([0xff9fb6, 0xffffff, 0xffd84d][(j + (sg > 0 ? 1 : 0)) % 3]));
        fl.scale.setScalar(0.1); fl.position.set(sm.x + sm.nx * o, sm.y + 0.42, sm.z + sm.nz * o); group.add(fl);
      }
    }
    const sn = samples[Math.min(b, a + 13)];   // 섬 앞쪽 표지판: 빠른 길 방향으로 기울어진 ⚡
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.1, 6), toon(0x9b6a3c));
    post.position.set(sn.x, sn.y + 0.85, sn.z); post.castShadow = true; group.add(post);
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: forkSignTex, transparent: true, depthWrite: false }));
    sign.scale.setScalar(0.75); sign.position.set(sn.x, sn.y + 1.55, sn.z); group.add(sign);
  }

  // ---------- 장애물 ----------
  // 통나무(레벨 7~), 소용돌이(13~), 꽃게(30~). 레벨이 오를수록 개수 증가.
  // 아이템·아기 오리·폭포 근처와 코너는 피해서 직선 구간에 놓음
  const busy = [];
  items.forEach(it => busy.push(it.idx)); babies.forEach(b => busy.push(b.idx));
  samples.forEach((sm, i) => { if (sm.fall || sm.ramp || sm.gap || sm.fork || sm.lift || sm.land || sm.slide || sm.stone || sm.race || sm.pool || sm.loopZone || sm.rail || sm.epi || sm.sd) busy.push(i); });
  for (const [, b] of runs(samples, 'rail')) for (let k = b + 1; k <= b + 48 && k < N; k++) busy.push(k);   // 🚃 기차에서 내려 착지하는 곳 앞엔 장애물 없음
  const CLIFF_RUN = 100;   // ⛰️ 절벽 앞 도움닫기 구간(약 25칸)엔 장애물 없음 → 마음껏 가속
  for (const [a] of runs(samples.map(q => ({ x: q.gap && q.cliff })), 'x')) for (let k = Math.max(0, a - CLIFF_RUN); k < a; k++) busy.push(k);
  const straightAt = i => { const a = samples[Math.max(0, i - 10)], b = samples[Math.min(N - 1, i + 10)]; return a.tx * b.tx + a.tz * b.tz > 0.97; };
  // i 주변(±10)에 난간이 있는지: side = 1(왼쪽), -1(오른쪽), 0(양쪽)
  const walledAt = (i, side = 0) => {
    for (let k = i - 10; k <= i + 10; k++) {
      const sm = samples[clamp(k, 0, N - 1)];
      if ((side >= 0 && !sm.wl) || (side <= 0 && !sm.wr)) return false;
    }
    return true;
  };
  function pickSpots(count, gap, okAt, straight = straightAt) {
    const out = [];
    for (let j = 0; j < count; j++) {
      const base = Math.round(40 + (N - 100) * (j + 0.5) / count);
      for (let k = 0; k < 160; k++) {
        const i = clamp(base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3, 40, N - 60);
        if (busy.every(b => Math.abs(b - i) >= gap) && straight(i) && okAt(i)) { out.push(i); busy.push(i); break; }
      }
    }
    return out;
  }
  const nLogs = WAVR ? 0 : SLED ? 7 : RACE ? 1 + Math.floor(RACE / 2) : levelNo < 7 ? 0 : Math.min(6, 1 + Math.floor((levelNo - 7) / 6));       // 통나무 묶음 수: 7:1, 13:2 ... 37~: 6
  const nWhirls = WAVR || SLED ? 0 : RACE ? RACE : levelNo < 13 ? 0 : Math.min(5, 1 + Math.floor((levelNo - 13) / 8));   // 13:1, 21:2 ... 45~: 5
  const nCrabs = levelNo < 30 || RACE ? 0 : Math.min(5, 1 + Math.floor((levelNo - 30) / 6));    // 30:1, 36:2 ... 54~: 5
  const logs = [], whirls = [], crabs = [];
  // 통나무: 2~3개를 번갈아 좌우에 놓아 지그재그로 피해 가게. 양쪽 난간이 있는 직선에만 (피하다 바로 추락하지 않게)
  const LOG_GAP = levelNo < 30 ? 15 : 13;                  // 통나무 사이 간격 (샘플 수, 0.25 씩 → 약 3.3~3.8)
  // 통나무가 막는 쪽 = side, 지나가는 쪽(-side)에는 난간이 있어야 함 (피하다 바로 추락하지 않게)
  const nearCliff = k => { for (let j = k - 8; j <= k + CLIFF_RUN + 16; j++) { const q = samples[j]; if (q && (q.pool || q.loopZone || (q.gap && q.cliff))) return true; } return false; };   // 루프 구간도   // 절벽·웅덩이 근처엔 통나무 없음
  const logOk = (k, side) => { const sm = samples[k]; return sm && !sm.fall && !sm.ramp && !sm.gap && !sm.fork && (!sm.slide || SLED) && !sm.lift && !nearCliff(k) && walledAt(k, -side); };   // 미끄럼틀·나선·오르막 위엔 통나무 없음
  const logPlan = new Map();                               // 자리 → [통나무 수, 첫 통나무 쪽]
  const logRun = i => {
    const tries = RACE ? [1] : levelNo < 25 ? [2] : rng() < 0.6 ? [3, 2] : [2, 3];   // 레벨 25부터 3개 묶음도 (안 되면 2개) / 레이스는 하나씩
    for (const cnt of tries) {
      if (i + LOG_GAP * (cnt - 1) >= N - 40) continue;
      const a = samples[i], b = samples[i + LOG_GAP * (cnt - 1)];
      if (a.tx * b.tx + a.tz * b.tz < 0.6) continue;      // 너무 급하게 꺾이는 곳은 피함
      for (const first of rng() < 0.5 ? [1, -1] : [-1, 1]) {
        let ok = true;
        for (let j = 0, sd = first; j < cnt && ok; j++, sd = -sd) ok = logOk(i + j * LOG_GAP, sd);
        if (ok) { logPlan.set(i, [cnt, first]); return true; }
      }
    }
    return false;
  };
  // 🪵 낮은(반쯤 잠긴) 통나무 하나 놓기: 물길을 가로질러 낮게 누워 있음. off = 가운데에서 옆으로, W = 길이
  const bumpLogs = [];
  const addBumpLog = (i, off, W, phase) => {
    const sm = samples[i], r = 0.16, bk = sm.bank || 0;
    const g = new THREE.Group();
    g.position.set(sm.x + sm.nx * off, sm.y + bk * off + 0.04, sm.z + sm.nz * off);
    g.rotation.order = 'YXZ'; g.rotation.set(0, Math.atan2(-sm.tx, -sm.tz), Math.atan(-bk));   // 로컬 x = 물길 가로
    const log = addOutlined(g, new THREE.CylinderGeometry(1, 1, 1, 12), toon(0x9b6a3c), V(0, 0, 0), V(r, W, r), true, 0.035);
    log.rotation.z = Math.PI / 2;
    for (const e of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9, 12), toon(0xe8c38e, { side: THREE.DoubleSide })); cap.position.x = e * (W / 2 + 0.003); cap.rotation.y = Math.PI / 2; g.add(cap); }
    for (let k = 0; k < 2; k++) { const leaf = new THREE.Mesh(sphLow, toon(0x7fd17a)); leaf.scale.set(0.13, 0.04, 0.08); leaf.position.set((k ? 0.35 : -0.5) * W * 0.5, r * 0.95, 0); g.add(leaf); }   // 작은 풀잎
    group.add(g);
    bumpLogs.push({ g, idx: i, d: sm.d, y: sm.y, lo: off - W / 2, hi: off + W / 2, hit: false, phase, top: 0.24 });
  };
  let logCount = 0;
  const rockRng = mulberry(levelNo * 613 + 29);   // 🪨 바위 장애물 전용 (기존 배치 순서를 바꾸지 않게)
  // ⛄ 눈썰매: 미끄럼틀 구간은 이미 모두 busy 라서 눈사람 자리는 따로 고름 (점프대 앞뒤는 비우고 고르게)
  const sledSpots = () => {
    const out = [];
    for (let j = 0; j < nLogs; j++) {
      const base = Math.round(80 + (N - 160) * (j + 0.5) / nLogs);
      for (let k = 0; k < 160; k++) {
        const i = clamp(base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3, 60, N - 60);
        let clear = true; for (let q = i - 24; q <= i + 16 && clear; q++) { const sq = samples[q]; if (!sq || sq.gap || sq.ramp || sq.jet) clear = false; }
        if (clear && out.every(o => Math.abs(o - i) >= 40) && straightAt(i) && logRun(i)) { out.push(i); busy.push(i); break; }
      }
    }
    return out;
  };
  for (const i of SLED ? sledSpots() : pickSpots(nLogs, 20, logRun, () => true)) {
    let [cnt, side] = logPlan.get(i);
    for (let j = 0; j < cnt; j++, side = -side) {
      const li = i + j * LOG_GAP, sm = samples[li];
      if (j) busy.push(li);
      if (j && !RACE) {   // 연속 통나무의 두 번째·세 번째는 반쯤 잠긴 낮은 통나무 (막지 않고 넘어감). 같은 쪽에 놓음
        const W = Math.max(0.8, sm.w * 2 / 3);
        addBumpLog(li, side * (sm.w - W / 2 - 0.12), W, rng() * 6);   // rng 를 예전처럼 한 번 써서 뒤 배치가 바뀌지 않게
        continue;
      }
      const a = side * sm.w, full = side * sm.w * 0.08, b = a + (full - a) * (j === 1 || RACE ? 0.7 : 0.8) * 0.8;   // 첫 통나무는 80%, 연속 통나무의 두 번째·레이스 통나무는 70% 길이 → 모두 다시 80%로 줄임 (64% / 56%)
      const lr = SLED ? 0.3 : RACE ? 0.21 : 0.3;   // 통나무 굵기 (레이스는 70% · ⛄ 눈사람은 아랫몸 굵기)
      const L = Math.abs(a - b), mid = (a + b) / 2;
      const g = new THREE.Group();
      const bk = sm.bank || 0;   // 🛣️ 기울어진 물 위에서도 물에 떠 있게: 높이 + 기울기를 물 표면에 맞춤
      const isRock = !RACE && levelNo >= 3 && rockRng() < 0.4;   // 🪨 막는 장애물 중 약 40%는 통나무 대신 바위 줄 (따로 rng: 다른 배치는 그대로)
      g.position.set(sm.x + sm.nx * mid, sm.y + bk * mid + (SLED ? -0.2 : isRock ? 0 : 0.12), sm.z + sm.nz * mid);   // (⛄ 눈길은 0.2 낮음)
      g.rotation.order = 'YXZ'; g.rotation.set(0, Math.atan2(-sm.tx, -sm.tz), Math.atan(-bk));   // 로컬 x = 오른쪽(-n)
      if (SLED) {   // ⛄ 눈썰매 레이스: 통나무 자리(같은 길이·같은 충돌)에 눈사람이 나란히. 얼굴은 내려오는 오리 쪽(+z)
        const nS = Math.max(1, Math.round(L / 0.75)), snowM = toon(0xffffff), coal = toon(0x2b2b33), carrot = toon(0xff7a1a), stick = toon(0x7a4a24);
        const hatC = [0xe03131, 0x1c7ed6, 0x2f9e44];
        for (let k = 0; k < nS; k++) {
          const t = nS === 1 ? 0 : -L / 2 + 0.36 + (L - 0.72) * k / (nS - 1), sm1 = new THREE.Group();
          sm1.position.set(t, 0, 0); sm1.rotation.y = (k % 2 ? -1 : 1) * 0.15; g.add(sm1);
          addOutlined(sm1, sphLow, snowM, V(0, 0.2, 0), V(0.32, 0.3, 0.32), true, 0.03);
          addOutlined(sm1, sphLow, snowM, V(0, 0.58, 0), V(0.23, 0.22, 0.23), true, 0.03);
          addOutlined(sm1, sphLow, snowM, V(0, 0.88, 0), V(0.17, 0.16, 0.17), true, 0.03);
          for (const sx of [-1, 1]) { const e = new THREE.Mesh(sphLow, coal); e.scale.setScalar(0.028); e.position.set(sx * 0.06, 0.92, 0.15); sm1.add(e); }
          for (const yy of [0.5, 0.62]) { const b = new THREE.Mesh(sphLow, coal); b.scale.setScalar(0.03); b.position.set(0, yy, 0.22); sm1.add(b); }
          const nose = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 8), carrot); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.88, 0.22); sm1.add(nose);
          for (const sx of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 5), stick); a.position.set(sx * 0.32, 0.66, 0); a.rotation.z = sx * -1.0; sm1.add(a); }
          const hc = toon(hatC[(li + k) % 3]);
          addOutlined(sm1, new THREE.CylinderGeometry(1, 1, 1, 14), hc, V(0, 1.02, 0), V(0.14, 0.04, 0.14), true, 0.02);
          addOutlined(sm1, new THREE.CylinderGeometry(1, 1, 1, 14), hc, V(0, 1.1, 0), V(0.1, 0.14, 0.1), true, 0.02);
        }
      } else if (isRock) {   // 🪨 물에 박힌 둥근 바위들이 통나무 자리(같은 길이·같은 충돌)에 나란히
        const nR = Math.max(2, Math.round(L / 0.55)), rockC = [0x9a9186, 0x8d857b, 0xa79e92];
        for (let k = 0; k < nR; k++) {
          const t = nR === 1 ? 0 : -L / 2 + lr + (L - 2 * lr) * k / (nR - 1), rr = lr * (1.05 + 0.25 * rockRng());
          const rk = addOutlined(g, new THREE.DodecahedronGeometry(1, 0), toon(rockC[k % 3], { flatShading: true }), V(t, rr * 0.25, (rockRng() - 0.5) * 0.12), V(rr, rr * 0.9, rr), true, 0.03);
          rk.rotation.set(rockRng() * 3, rockRng() * 3, rockRng() * 3);
          if (k % 2 === 0) { const moss = new THREE.Mesh(sphLow, toon(0x7fbf6a)); moss.scale.set(rr * 0.55, rr * 0.18, rr * 0.5); moss.position.set(t, rr * 1.05, 0); g.add(moss); }   // 위에 이끼
        }
      } else {
        const log = addOutlined(g, new THREE.CylinderGeometry(1, 1, 1, 14), toon(0x9b6a3c), V(0, 0, 0), V(lr, L, lr));
        log.rotation.z = Math.PI / 2;
        for (const e of [-1, 1]) {
          const cap = new THREE.Mesh(new THREE.CircleGeometry(lr * 0.9, 14), toon(0xe8c38e, { side: THREE.DoubleSide }));
          cap.position.x = e * (L / 2 + 0.002); cap.rotation.y = Math.PI / 2; g.add(cap);
        }
        const leaf = new THREE.Mesh(sphLow, toon(0x7fd17a)); leaf.scale.set(0.18, 0.05, 0.11); leaf.position.set(L * 0.2, 0.3, 0); g.add(leaf);
      }
      group.add(g);
      logs.push({ g, ax: sm.x + sm.nx * a, az: sm.z + sm.nz * a, bx: sm.x + sm.nx * b, bz: sm.z + sm.nz * b, y: sm.y, idx: li, side, phase: rng() * 6, lo: Math.min(a, b), hi: Math.max(a, b), r: lr, rock: isRock || SLED, snowman: SLED, wob: 0, top: SLED ? 1.15 : isRock ? lr * 1.15 : lr + 0.12 });
      logCount++;
    }
  }
  tintWaterProps(waterMatFor(theme, deepWater));   // 소용돌이·분수를 이 레벨 물빛에 맞춤
  for (const i of pickSpots(nWhirls, 24, i => walledAt(i))) {   // 소용돌이: 양쪽 난간 있는 직선에만 (시간 손해용)
    // 한쪽으로 치우치게 놓아서 반대쪽으로 비켜 갈 수 있게 (가운데를 다 막지 않음)
    const sm = samples[i], R = Math.min(1.05, sm.w * 0.6), off = (rng() < 0.5 ? 1 : -1) * (sm.w - R - 0.05);
    const x = sm.x + sm.nx * off, z = sm.z + sm.nz * off, wy = sm.y + (sm.bank || 0) * off;
    const m = new THREE.Mesh(new THREE.CircleGeometry(R, 32), whirlMat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, wy + 0.045 + Math.abs(sm.bank || 0) * R, z); group.add(m);
    whirls.push({ m, x, z, y: wy, R, idx: i, lat: off, inside: false });
  }
  for (const i of pickSpots(nCrabs, 20, () => true)) {      // 꽃게: 물길을 가로질러 왔다 갔다
    const sm = samples[i], c = makeCrab();
    c.rotation.y = Math.atan2(sm.tx, sm.tz);               // 다가오는 오리를 바라봄
    group.add(c);
    crabs.push({ g: c, s: sm, amp: sm.w - 0.5, speed: 1.6 + rng() * 0.8, phase: rng() * 6, x: sm.x, y: sm.y, z: sm.z, lat: 0, idx: i, hitT: -9 });
  }
  // ⛲ 분수(레벨 25~): 물길 한쪽에서 가끔 물기둥이 솟음. 솟는 중에 지나가면 약 2초 동안 물기둥 위에 떠 있음
  const nFount = levelNo < 25 || RACE ? 0 : Math.min(4, 1 + Math.floor((levelNo - 25) / 8));   // 25:1, 33:2, 41:3, 49~: 4
  const fountains = [];
  for (const i of pickSpots(nFount, 22, () => true)) {
    const sm = samples[i], off = (rng() < 0.5 ? 1 : -1) * sm.w * (0.15 + rng() * 0.35);
    const x = sm.x + sm.nx * off, z = sm.z + sm.nz * off, g = new THREE.Group(), fy = sm.y + (sm.bank || 0) * off;   // 기울어진 코너면 그 자리 물 높이에
    g.position.set(x, fy, z); group.add(g);
    // 기울어진 코너: 물 웅덩이·물결·거품은 물 표면과 같이 기울임 (평평하면 반쪽이 물속에 묻혀 반만 보였음). 물기둥은 똑바로
    const pool = new THREE.Group(), bk = sm.bank || 0; pool.quaternion.setFromUnitVectors(V(0, 1, 0), V(-bk * sm.nx, 1, -bk * sm.nz).normalize()); g.add(pool);
    const FR = 0.6;   // 분수 크기 (구멍 반지름)
    // 테두리 없이: 물속 깊은 곳처럼 둥근 그라데이션 (예고 때 커졌다 작아졌다) + 바깥으로 퍼지는 물결 고리
    const ring = new THREE.Mesh(new THREE.CircleGeometry(FR + 0.45, 32), fountainPoolMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; pool.add(ring);
    const ripples = [0, 0.5].map(ph => {
      const m = new THREE.Mesh(fountainRippleGeo, new THREE.MeshBasicMaterial({ color: fountainTopMat.color.clone(), transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.055; pool.add(m); return { m, ph };
    });
    const boil = [];   // 구멍 안에서 끓듯이 부풀었다 톡 터지는 거품
    for (let k = 0; k < 10; k++) {
      const b = new THREE.Mesh(sphLow, fountainBoilMat); b.position.y = 0.07; pool.add(b);
      boil.push({ m: b, ph: rng(), sp: 0.8 + rng() * 0.8, r: 0 });
    }
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, FR - 0.02, 1, 20, 1, true), fountainMat); col.position.y = 0.5; col.scale.y = 0.001; col.visible = false; g.add(col);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1, 12, 1, true), fountainCoreMat); core.visible = false; g.add(core);
    const cap = new THREE.Group(); cap.visible = false; g.add(cap);   // 물기둥 꼭대기 물보라 (꿈틀꿈틀)
    for (let k = 0; k < 9; k++) { const b = new THREE.Mesh(sphLow, fountainTopMat); const a = k / 9 * Math.PI * 2, rr = k % 3 === 0 ? 0.12 : 0.42; b.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); b.userData.base = 0.22 + (k % 3) * 0.05; cap.add(b); }
    fountains.push({ g, col, core, cap, ring, ripples, boil, R: FR, x, z, y: fy, idx: i, H: 2.8, h: 0, phase: 'idle', t: 1.5 + rng() * 3 });
  }
  // 물레방아(레벨 20~): 커다란 나무 바퀴가 물길을 가로질러 돌고, 날개가 물에 잠길 때 지나가면 튕겨 나감
  const nMills = levelNo < 20 || RACE ? 0 : Math.min(4, 1 + Math.floor((levelNo - 20) / 10));   // 20:1, 30:2, 40:3, 50~: 4
  const mills = [];
  // 날개는 오리를 앞뒤로만 밀어서 떨어뜨리지 않음 → 난간 없이 짧은 직선이면 어디든
  const shortStraight = i => { const a = samples[Math.max(0, i - 6)], b = samples[Math.min(N - 1, i + 6)]; return a.tx * b.tx + a.tz * b.tz > 0.95; };
  for (const i of pickSpots(nMills, 20, () => true, shortStraight)) {
    const sm = samples[i], R = 1.5, H = 1.45;
    const g = new THREE.Group();
    g.position.set(sm.x, sm.y, sm.z); g.rotation.y = Math.atan2(-sm.tx, -sm.tz);   // 로컬 -z = 앞, x = 오른쪽
    const span = sm.w * 2 + 0.1;
    for (const sx of [-1, 1]) {   // 양쪽 난간 위 기둥
      const post = addOutlined(g, new THREE.BoxGeometry(1, 1, 1), toon(0x9b6a3c), V(sx * (sm.w + WALL_T / 2 + 0.05), (H + 0.2) / 2, 0), V(0.22, H + 0.2, 0.22));
      post.castShadow = true;
    }
    const wheel = new THREE.Group(); wheel.position.y = H; g.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, span + 0.5, 12), toon(0x8a5a32));
    hub.rotation.z = Math.PI / 2; wheel.add(hub);
    // 물길 폭을 3등분: 가운데는 비우고(늘 지나갈 수 있음), 양쪽 날개는 서로 직각(90°)으로 엇갈려 돎
    // 레벨 30~: 두 칸 중 한쪽은 날개 4개(90°마다, 4방향) → 그쪽은 지나갈 틈이 짧음 (어느 쪽인지는 물레방아마다 번갈아)
    const four = levelNo >= 30 ? (mills.length % 2 ? 1 : -1) : 0;
    const blades = [];   // { sd: 칸(-1 왼쪽 · +1 오른쪽), off: 날개 각도 }
    for (const sd of [-1, 1]) { const n = sd === four ? 4 : 2; for (let k = 0; k < n; k++) blades.push({ sd, off: k * Math.PI * 2 / n + (sd > 0 && n === 2 ? Math.PI / 2 : 0) }); }
    for (const { sd, off } of blades) {
      const arm = new THREE.Group(); arm.rotation.x = off; wheel.add(arm);
      const blade = addOutlined(arm, new THREE.BoxGeometry(1, 1, 1), toon(0xc98f5a), V(sd * span / 3, -R * 0.55, 0), V(span / 3 - 0.04, R * 0.9, 0.12));
      blade.castShadow = true;
      for (const x of [sd * (span / 2 + 0.12), sd * (span / 6 - 0.02)]) {   // 날개 양 끝 살
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, R, 0.08), toon(0x8a5a32));
        spoke.position.set(x, -R / 2, 0); arm.add(spoke);
      }
    }
    group.add(g);
    mills.push({ g, wheel, blades, s: sm, x: sm.x, y: sm.y, z: sm.z, R, H, w: sm.w, omega: 1.0 + rng() * 0.3, phase: rng() * 6, theta: 0, idx: i, hitT: -9 });
  }
  // 🔀 갈림길의 안전한(느린) 길에는 장애물을 더: 소용돌이 + 왔다 갔다 하는 꽃게
  let forkExtra = 0;
  for (const [a, b] of runs(samples.map(q => ({ x: q.fast })), 'x')) {
    const fs = samples[a].fside, sg = -fs;
    const laneW = q => q.w - q.ih - sg * q.ic, laneC = q => (q.ic + sg * q.ih + sg * q.w) / 2;
    const whirlAt = f => { // 소용돌이: 안전한 길 한쪽에 붙어서 (반대쪽으로 비켜 갈 수 있음)
      const i = a + Math.round((b - a) * f), sm = samples[i], R = Math.min(0.85, laneW(sm) * 0.3);
      const off = laneC(sm) + (rng() < 0.5 ? 1 : -1) * (laneW(sm) / 2 - R - 0.05);
      const x = sm.x + sm.nx * off, z = sm.z + sm.nz * off;
      const m = new THREE.Mesh(new THREE.CircleGeometry(R, 32), whirlMat);
      m.rotation.x = -Math.PI / 2; m.position.set(x, sm.y + 0.045, z); group.add(m);
      whirls.push({ m, x, z, y: sm.y, R, idx: i, lat: off, inside: false });
    };
    const crabAt = f => { // 꽃게: 안전한 길 안에서만 좌우로
      const i = a + Math.round((b - a) * f), sm = samples[i], c = makeCrab();
      c.rotation.y = Math.atan2(sm.tx, sm.tz); group.add(c);
      crabs.push({ g: c, s: sm, c: laneC(sm), amp: Math.max(0.2, laneW(sm) / 2 - 0.5), speed: 1.6 + rng() * 0.8, phase: rng() * 6, x: sm.x, y: sm.y, z: sm.z, lat: 0, idx: i, hitT: -9 });
    };
    const fv = samples[a].fv;
    if (fv === 'long') { whirlAt(0.15); crabAt(0.45); whirlAt(0.78); forkExtra += 4.5; }
    else if (fv === 'short') { crabAt(0.55); forkExtra += 1.5; }
    else if (fv === 'wide') { crabAt(0.3); crabAt(0.75); forkExtra += 3; }
    else { whirlAt(0.22); crabAt(0.72); forkExtra += 3; }
  }
  // ⚡ 가속 물살 패드(레벨 8~): 양쪽 난간 있는 직선에 화살표 물살. 지나가면 잠깐 쌩~
  const nBoost = SLED ? 0 : RACE ? 3 + 2 * RACE : levelNo < 8 ? 0 : Math.min(4, 1 + Math.floor((levelNo - 8) / 12));   // 레이스: 가속 패드 5~15개   // 8:1, 20:2, 32:3, 44~: 4
  const boosts = [];
  for (const i of pickSpots(nBoost, 14, i => walledAt(i, 1) || walledAt(i, -1), shortStraight)) {   // 패드가 붙는 쪽에 난간이 있으면 됨
    const L = walledAt(i, 1), R = walledAt(i, -1), sd = L && R ? (rng() < 0.5 ? 1 : -1) : L ? 1 : -1;
    const sm = samples[i], hw = Math.min(0.62, sm.w * 0.42), off = sd * (sm.w - hw - 0.12);   // 길 왼쪽이나 오른쪽 가장자리(난간 쪽)에 붙어서
    group.add(setFade(ribbon(samples, i - 5, i + 5, () => off + hw, 0.045, () => off - hw, 0.045, boostFadeMat, 1.3), i - 5, i + 5, endFade(i - 5, i + 5, 2.5)));
    boosts.push({ idx: i, off, hw, hitT: -9 });
  }
  // 🏁 라이벌 레이스: 출발·결승 아치 + 가장자리 가속 패드 3개 + 라이벌 오리 (레벨대마다 다른 라이벌)
  let race = null;
  {
    const rr = runs(samples, 'race')[0];
    if (rr) {
      const [a, b] = rr;
      for (const [f, sd] of [[0.28, 1], [0.52, -1], [0.76, 1]]) {   // 좌우 엇갈린 가속 패드: 잘 밟아야 이김
        const i = a + Math.round((b - a) * f), sm = samples[i], hw = Math.min(0.62, sm.w * 0.42), off = sd * (sm.w - hw - 0.12);
        group.add(setFade(ribbon(samples, i - 5, i + 5, () => off + hw, 0.045, () => off - hw, 0.045, boostFadeMat, 1.3), i - 5, i + 5, endFade(i - 5, i + 5, 2.5)));
        boosts.push({ idx: i, off, hw, hitT: -9 });
      }
      for (const [i, fin] of [[a, false], [b, true]]) {   // 아치: 기둥 2개 + 체크무늬 현수막
        const sm = samples[i], arch = new THREE.Group();
        arch.position.set(sm.x, sm.y, sm.z); arch.rotation.y = Math.atan2(-sm.tx, -sm.tz);
        for (const sx of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.3, 8), toon(0xffffff)); post.position.set(sx * (sm.w + 0.25), 1.15, 0); arch.add(post); }
        const banner = new THREE.Sprite(new THREE.SpriteMaterial({ map: fin ? finishTex : startTex, depthWrite: false }));   // 카메라를 향하는 현수막
        banner.scale.set(Math.min(3.2, sm.w * 2 + 0.6), 0.6, 1); banner.position.y = 2.3; arch.add(banner); group.add(arch);
        const line = ribbon(samples, i - 2, i + 2, s => s.w, 0.05, s => -s.w, 0.05, checkerMat, 1);   // 물 위 체크무늬 출발·결승선
        line.renderOrder = 3; group.add(line);
      }
      const kind = levelNo >= 45 ? 'champ' : levelNo >= 30 ? 'bolt' : 'kid';
      const rival = makeRival(kind); rival.scale.setScalar(growScale(levelNo));
      const s0 = samples[a - 4];
      rival.position.set(s0.x, s0.y, s0.z); rival.rotation.y = Math.atan2(-s0.tx, -s0.tz); group.add(rival);
      race = { a, b, kind, rival, st: 'wait', t: 0, d: s0.d, lane: 0.6 * s0.w, lat: 0.6 * s0.w, bumpT: -9, extra: { kid: 2.4, bolt: 3.0, champ: 3.4 }[kind], reward: { kid: 5, bolt: 7, champ: 10 }[kind] };
    }
  }
  // 🏁 레이스 스테이지 상대 오리들: 출발선에 나란히. 오리마다 속도가 달라 순위 다툼
  const racers = [], NRIV = def.rivals || RACE;   // 라이벌 수 (보통 레이스 번호만큼 · ❄️🛷 눈썰매는 4마리)
  if (RACE) {
    const s0 = samples[START_I], kinds = ['kid', 'bolt', 'champ', 'kid', 'bolt', 'champ'];
    const bodies = [0xffb35c, 0x7cc8ff, 0xc6a4ff, 0x8ce99a, 0xff9fc0, 0xffe066], icons = ['🐥', '😎', '👑', '🍀', '🌸', '⭐'];
    // 출발선에 나란히: 오리 크기만큼 간격을 두고 한 줄에 최대한, 넘치면 뒷줄로. 나(가운데 칸)도 같은 줄
    // 출발선에 모두 나란히: 물길 폭(양쪽 난간 안쪽)을 다 써서 한 줄에. 오리 사이가 너무 좁아질 때만 (오리 크기 0.8배 미만) 뒷줄로
    const sc = growScale(levelNo), lineD = samples[START_I + 4].d, gapX = 1.1 * sc, span = 2 * (s0.w - 0.45);
    const perRow = Math.max(2, Math.min(NRIV + 1, Math.floor(span / (0.8 * sc)) + 1));
    const slots = [];
    for (let k = 0; k < NRIV + 1; k++) {
      const row = Math.floor(k / perRow), inRow = Math.min(perRow, NRIV + 1 - row * perRow), c = k % perRow;
      const w = Math.min(span, gapX * (inRow - 1));
      slots.push({ lat: inRow === 1 ? 0 : -w / 2 + w * c / (inRow - 1), d: lineD - 0.8 * sc - row * 1.3 * sc, row });
    }
    const me = slots.filter(q => q.row === 0).reduce((a, q) => Math.abs(q.lat) < Math.abs(a.lat) ? q : a);   // 나는 맨 앞줄 가운데
    raceStart = { lat: me.lat, d: me.d };
    const others = slots.filter(q => q !== me);
    for (let j = 0; j < NRIV; j++) {   // (🏄🦅 레이스 6: 느린 오리는 독수리에게 잡히도록 빠르기 차이를 둠)
      const g = makeRival(kinds[j], bodies[j]); g.scale.setScalar(sc); group.add(g);
      if (SLED) g.add(makeSled(SLED_COLS[j % SLED_COLS.length]));   // ❄️🛷 라이벌도 썰매
      const q = others[j], f = NRIV === 1 ? 0.5 : j / (NRIV - 1);
      racers.push({ g, icon: icons[j], lane: q.lat, lat: q.lat, d: q.d, idx: START_I,
        extra: (WAVR ? 0.6 + 2.2 * f : 1.5 + f * (1.4 + 0.22 * NRIV)) + rng() * 0.2, ph: rng() * 6, done: false, coins: 0, skill: 0.3 + 0.25 * f, aim: -1 });
    }
  }
  const rings = [], raceObs = [];
  if (RACE) {
    {   // 🏁 출발선: 물길을 가로지르는 빨강·노랑 체크 띠
      const line = ribbon(samples, START_I + 3, START_I + 7, s => s.w, 0.06, s => -s.w, 0.06, startLineMat, 1);   // (두 줄 체크)
      line.renderOrder = 6; group.add(line);
    }
    {   // 결승선: 체크무늬
      const i = N - 12, line = ribbon(samples, i - 2, i + 2, s => s.w, 0.05, s => -s.w, 0.05, checkerMat, 1); line.renderOrder = 3; group.add(line);
    }
    for (const [a, b] of runs(samples, 'gap')) {   // 💫 점프 중 통과하는 큰 링 (가운데쯤, 좌우로 조금 비켜서)
      const top = samples[a - 1], m = samples[(a + b) >> 1], lat = (rng() * 2 - 1) * Math.min(1.1, m.w - 1.6);
      if (m.cliff) continue;   // ⛰️ 절벽엔 링 없음 (위로 뛰지 않고 바로 떨어져서 링을 먹기 어려웠음). rng 는 위에서 이미 뽑아서 다른 배치는 그대로
      const cx = m.x + m.nx * lat, cz = m.z + m.nz * lat, cy = top.y + (COINR || WAVR ? 0.2 : 0.75);   // 코인 레이스는 낮게 날아서
      const g = new THREE.Group(); g.position.set(cx, cy, cz); g.rotation.y = Math.atan2(-m.tx, -m.tz);
      const tor = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.11, 10, 36), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
      const glow = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.2, 8, 36), new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.35, depthWrite: false }));
      g.add(tor); g.add(glow); group.add(g);
      rings.push({ g, x: cx, y: cy, z: cz, tx: m.tx, tz: m.tz, nx: m.nx, nz: m.nz, idx: (a + b) >> 1, taken: false });
    }
  }
  const waves = [];
  if (RACE && !WAVR && !SLED) {   // (파도타기 레이스는 뒤에서 오는 큰 파도를 따로 · ❄️ 눈썰매엔 파도 없음)
    // 🌊 작은 파도: 물길 한쪽 절반의 물 표면이 부풀어 올라 앞에서 다가옴 (레이스 6 처럼 물 자체가 출렁. 예전엔 파란 덩어리 모형이 미끄러져 와서 어색했음)
    const spots = pickSpots(2 + RACE, 26, () => true, shortStraight);
    const idxAt = d => { let i = 0; while (i < N - 1 && samples[i + 1].d <= d) i++; return i; };
    const ranges = spots.map(i => [idxAt(samples[i].d - 4 - 2.5), Math.min(N - 1, idxAt(samples[i].d + 9 + 6.5))]).sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const r of ranges) { const m = merged[merged.length - 1]; if (m && r[0] <= m[1] + 2) m[1] = Math.max(m[1], r[1]); else merged.push([...r]); }
    const denseFor = [];   // [z0, z1, 물 표면]
    const wm = waterMatFor(theme, deepWater);
    for (const [z0, z1] of merged) {   // 그 구간의 물 표면을 [앞 평평 | 출렁이는 물 | 뒤 평평] 으로 나눔
      const k = waterRuns.findIndex(r => r.a <= z0 && r.b >= z1);
      if (k < 0) continue;
      const run = waterRuns[k];
      group.remove(run.m); run.m.geometry.dispose(); waterRuns.splice(k, 1);
      if (z0 > run.a) waterRuns.push({ a: run.a, b: z0, m: add(flatUp(ribbon(samples, run.a, z0, s => s.w, 0.02, s => -s.w, 0.02, wm, 4))) });
      denseFor.push([z0, z1, add(denseWater(samples, z0, z1, wm))]);
      if (z1 < run.b) waterRuns.push({ a: z1, b: run.b, m: add(flatUp(ribbon(samples, z1, run.b, s => s.w, 0.02, s => -s.w, 0.02, wm, 4))) });
    }
    for (const i of spots) {
      const sm = samples[i], side = rng() < 0.5 ? 1 : -1, d0 = sm.d + 9, d1 = sm.d - 4;
      const df = denseFor.find(q => samples[q[0]].d <= d1 - 2 && samples[q[1]].d >= d0 + 6);
      waves.push({ mesh: df ? df[2] : null, idx: i, side, d0, d1, d: 0, t: rng() * 2, on: false, hitT: -9, big: false, ph: rng() * 6, grow: 0 });
    }
  }
  const gapArcs = runs(samples, 'gap').map(([a, b]) => ({ a, b, y0: samples[Math.max(0, a - 1)].y, y1: samples[Math.min(N - 1, b + 1)].y, d0: samples[Math.max(0, a - 1)].d, d1: samples[Math.min(N - 1, b + 1)].d }));
  // 🐸 개구리(레벨 4~): 난간 옆 연잎 위에 앉아 있다가 오리가 다가오면 호수로 폴짝 (보는 재미, 부딪히지 않음)
  const frogs = [];
  // 🪨 자갈밭 (레벨 10~): 물길 폭의 절반쯤을 덮는 얕은 자갈. 지나가면 조금 느려짐 → 반대쪽으로 비켜 가면 됨
  const gravels = [];
  const nGravel = RACE || levelNo < 10 ? 0 : Math.min(4, 1 + Math.floor((levelNo - 10) / 12));   // 10:1, 22:2, 34:3, 46~: 4
  const GR = 11;   // 가운데에서 앞뒤로 11칸 (길이 약 5.5)
  const grng = mulberry(levelNo * 31 + 5);   // 다른 배치(rng)를 바꾸지 않게 따로
  const gravelOk = i => {
    for (let k = i - GR - 6; k <= i + GR + 6; k++) { const q = samples[k]; if (!q || q.fall || q.ramp || q.gap || q.fork || q.lift || q.land || q.slide || q.stone || q.pool || q.loopZone || q.island || q.jet || q.rail || q.epi || q.sd) return false; }
    return !nearCliff(i) && [...logs, ...whirls, ...crabs, ...mills, ...fountains, ...boosts].every(o => Math.abs(o.idx - i) > GR + 10);
  };
  const pebbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const pebCols = [0x9a9186, 0xb8ada0, 0x7d746b, 0xc9bfae, 0x8f8070, 0xa89c8e];
  const makeGravel = (i, side) => {
    for (let k = i - GR; k <= i + GR; k++) busy.push(k);
    const i0 = i - GR, i1 = i + GR;
    const inner = [];
    for (let k = i0; k <= i1; k++) {   // 바깥쪽은 물가까지, 안쪽 경계는 반타원 + 살짝 울퉁불퉁 (바닥판 없이 돌만)
      const q = samples[k], u = (k - i) / GR, e = Math.sqrt(Math.max(0, 1 - u * u));
      const inn = q.w * (1 - e * (0.98 + 0.06 * Math.sin(k * 0.9 + i)));
      inner.push(inn);
    }
    // 자갈 알갱이 (InstancedMesh 하나로)
    const cnt = Math.round(GR * 2 * samples[i].w * 3.4), im = new THREE.InstancedMesh(pebbleGeo, toon(0xffffff), cnt), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), col = new THREE.Color();
    let n = 0;
    for (let tries = 0; n < cnt && tries < cnt * 4; tries++) {
      const k = i0 + Math.floor(grng() * (i1 - i0 + 1)), q = samples[k], inn = inner[k - i0];
      if (q.w - inn < 0.15) continue;
      const r = 0.06 + grng() * 0.09, along = (grng() - 0.5) * 0.25;
      const lat = side * Math.min(q.w - r * 1.1 - 0.06, inn + 0.08 + grng() * (q.w - inn - 0.12));   // 돌이 물길 밖으로 삐져나오지 않게
      qt.setFromEuler(new THREE.Euler(grng() * 3, grng() * 3, grng() * 3));
      m4.compose(V(q.x + q.nx * lat + q.tx * along, q.y + (q.bank || 0) * lat + 0.03 + r * 0.25, q.z + q.nz * lat + q.tz * along), qt, V(r, r * (0.55 + grng() * 0.3), r * (0.8 + grng() * 0.4)));
      im.setMatrixAt(n, m4); im.setColorAt(n, col.setHex(pebCols[Math.floor(grng() * pebCols.length)])); n++;
    }
    im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    group.add(im);
    gravels.push({ i0, i1, side, inner, idx: i });
  };
  for (const i of pickSpots(nGravel, GR + 14, gravelOk, k => { const a = samples[k - GR - 4], b = samples[k + GR + 4]; return !!a && !!b && a.tx * b.tx + a.tz * b.tz > 0.9; }))   // 거의 곧은 길에만 (급한 커브 X)
    makeGravel(i, grng() < 0.5 ? 1 : -1);
  const nFrogs = levelNo < 4 ? 0 : Math.min(6, 2 + Math.floor(levelNo / 12));
  for (let j = 0; j < nFrogs; j++) {
    let i = Math.round(30 + (N - 80) * (j + 0.5) / nFrogs), tries = 0;
    const sg = rng() < 0.5 ? 1 : -1, side = sg > 0 ? 'wl' : 'wr';
    const bad = k => !samples[k][side] || samples[k].island || samples[k].fork || samples[k].epi || busy.some(b => Math.abs(b - k) < 8);
    while (tries++ < 40 && i < N - 20 && bad(i)) i += 3;
    if (i >= N - 20 || bad(i)) continue;
    const sm = samples[i], lat = sg * (sm.w - 0.42), x = sm.x + sm.nx * lat, z = sm.z + sm.nz * lat, fy = sm.y + (sm.bank || 0) * lat;
    // 연잎은 물(+0.02)보다 확실히 위에 + 물보다 앞에 그려지게 (멀리서 보면 물과 겹쳐 잠긴 것처럼 깜빡이던 것)
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14, 0.3, Math.PI * 2 - 0.6), toon(0x5cb85c, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    pad.rotation.x = -Math.PI / 2; pad.rotation.z = rng() * 6; pad.position.set(x, fy + 0.08, z); pad.renderOrder = 2; group.add(pad);
    const g = makeFrog(); g.scale.setScalar(1.4); g.position.set(x, fy + 0.09, z); g.rotation.y = Math.atan2(sm.tx, sm.tz); group.add(g);
    frogs.push({ g, pad, x, y: fy + 0.09, z, idx: i, s: sm, sg, state: 'sit', vx: 0, vy: 0, vz: 0, phase: rng() * 6 });
  }
  // 🪵 낮은 통나무(레벨 3~): 물길을 가로질러 물에 잠기듯 낮게 누워 있음. 막지 않고, 지나가면 엉덩방아 쿵 + 조금 느려짐
  //    다른 배치를 바꾸지 않게 따로 rng 를 쓰고, 다른 장애물을 다 놓은 뒤에 자리를 고름
  //    개수: 레벨 3~ 3~5개, 레벨이 오를수록 조금씩 더 (최대 8개)
  if (!RACE && levelNo >= 3) {
    const brng = mulberry(levelNo * 97 + 13), nBump = Math.min(8, 3 + Math.floor(brng() * 3) + Math.floor(levelNo / 20));
    const bumpOk = (i, sp) => {
      for (let k = i - 12; k <= i + 12; k++) { const q = samples[k]; if (!q || q.fall || q.ramp || q.gap || q.fork || q.lift || q.land || q.slide || q.stone || q.pool || q.loopZone || q.island || q.jet || q.rail || q.epi || q.race || q.sd) return false; }
      return !nearCliff(i) && [...logs, ...whirls, ...crabs, ...mills, ...fountains, ...boosts, ...frogs, ...bumpLogs].every(o => Math.abs(o.idx - i) > sp) && gravels.every(gv => i < gv.i0 - sp || i > gv.i1 + sp);
    };
    const spots = pickSpots(nBump, 30, i => bumpOk(i, 14));
    if (spots.length < nBump) spots.push(...pickSpots(nBump - spots.length, 14, i => bumpOk(i, 8), i => { const a = samples[i - 4], b = samples[i + 4]; return !!a && !!b && a.tx * b.tx + a.tz * b.tz > 0.9; }));   // 자리가 모자라면 조건을 조금 풀어서 한 번 더
    for (const i of spots) {
      // 길이는 물길 폭의 약 1/3 (다른 통나무처럼) → 왼쪽·가운데·오른쪽 중 한 곳에. 옆으로 비켜 가면 안 넘어도 됨
      const sm = samples[i], W = Math.max(0.8, sm.w * 2 / 3);
      const off = [-1, 0, 1][Math.floor(brng() * 3)] * (sm.w - W / 2 - 0.12);
      addBumpLog(i, off, W, brng() * 6);
    }
  }
  limit += Math.ceil((race ? 3 : 0) + forkExtra + nFount * 2.5 + logCount * 1.2 + nWhirls * 3 + nCrabs * 2 + nMills * 2.5 + gravels.length * 1 + bumpLogs.length * 0.6);   // 장애물 때문에 늦어지는 만큼 더
  const limit0 = Math.ceil(limit * 0.85 * (1 + 0.12 * clamp((levelNo - 6) / 30, 0, 1)));   // 예전 제한 시간 (⭐시간 미션 기준)
  limit = Math.ceil(limit * 0.85 * 0.8 * (1 + 0.12 * clamp((levelNo - 6) / 30, 0, 1)));   // 0.8: 전체 시간 20% 더 줄임
  // ⏱ 레벨 1~5는 손으로 맞춘 시간 (그냥 떠내려가기 기준: 1은 넉넉히 통과, 2부터 조금씩 앞으로 밀어야 함)
  //   (2026-11 새 입문 코스) 테스트 봇: 떠내려가기 26.1 / 41.7 / 29.7 / 42.8 / 37.5초, 힘껏 밀기 9.9 / 15.2 / 15.7 / 18.4 / 15.8초
  //   예전 코스와 같은 비율로 (예전 봇 밀기 6.8 / 11.6 / 13.6 / 19.1 / 15.0초 ↔ 예전 시간 20·26·22·33·23)
  if (!RACE && levelNo <= 5) limit = LIMIT_1_5[levelNo - 1];
  // 📏 한 판 길이 상한으로 30~ 코스가 짧아진 만큼 (장애물 수는 그대로라) 시간이 넉넉해짐 → 50~ 은 12%까지 줄임
  if (!RACE && levelNo > 30) limit = Math.ceil(limit * (1 - 0.12 * clamp((levelNo - 30) / 20, 0, 1)));
  if (RACE) limit = 99999;   // 레이스는 시간 제한 없음 (순위로 겨룸)   // 15% 줄임. 대신 길이 좁고 난간 없는 곳이 많아진 만큼 최대 12% 돌려줌

  // 🌙 밤: 호수 위에 반짝이는 별빛 (반사)
  let lakeStars = null;
  if (theme === 'night') {
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < N; i += 8) { const sm = samples[i]; minX = Math.min(minX, sm.x); maxX = Math.max(maxX, sm.x); minZ = Math.min(minZ, sm.z); maxZ = Math.max(maxZ, sm.z); }
    const pos = [];
    for (let i = 0; i < 260; i++) pos.push(lerp(minX - 30, maxX + 30, rng()), LAKE_Y + 0.05, lerp(minZ - 30, maxZ + 30, rng()));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    lakeStars = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex, size: 0.9, transparent: true, depthWrite: false, opacity: 0.8, color: 0xdfe6ff }));
    group.add(lakeStars);
  }

  // ⏰ 시계 아이템(레벨 21~): 코스 90% 쯤에 숨어 있다가, 80~88% 지점에서 남은 시간이 빠듯할 때만 나타남
  //    먹으면 제한 시간이 늘어남 (21~34: +5초, 35~49: +7초, 50~: +10초)
  let clock = null;
  if (levelNo >= 21 && !RACE) {
    const bonus = levelNo >= 50 ? 10 : levelNo >= 35 ? 7 : 5;
    const taken = [...logs, ...whirls, ...crabs, ...mills].map(o => o.idx);
    let i = Math.round(N * 0.9);
    const nearFork = i => { for (let k = i - 40; k <= i + 8; k++) if (samples[k] && (samples[k].fork || samples[k].island)) return true; return false; };   // (갈림길 끝 바로 뒤는 옆 물길에서 나오면 못 먹음)
    while (i < N - 30 && (samples[i].fall || samples[i].ramp || samples[i].gap || nearFork(i) || samples[i - 4].fall || taken.some(k => Math.abs(k - i) < 14))) i += 3;
    if (i < N - 30) {
      const sm = samples[i], g = new THREE.Group();
      g.visible = false;   // 시간이 빠듯할 때만 나타남
      const face = new THREE.Group(); face.position.y = 0.8; g.add(face);
      addOutlined(face, new THREE.CylinderGeometry(1, 1, 1, 24), toon(0xfffdf5), V(0, 0, 0), V(0.36, 0.1, 0.36), true, 0.03).rotation.x = Math.PI / 2;   // 시계 판
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.06, 8, 28), toon(0xff5a5f)); face.add(rim);                                        // 빨간 테
      for (const sx of [-1, 1]) addOutlined(face, sphLow, toon(0xff5a5f), V(sx * 0.24, 0.33, 0), V(0.11, 0.09, 0.09), true, 0.025);           // 위쪽 종 두 개
      const handM = new THREE.MeshBasicMaterial({ color: 0x3b2a1e });
      const hH = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.17, 0.02), handM); hH.position.set(0, 0.07, 0.065); face.add(hH);
      const hM = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.25, 0.02), handM); hM.geometry.translate(0, 0.11, 0); hM.position.set(0, 0, 0.07); face.add(hM);
      const dot = new THREE.Mesh(sphLow, handM); dot.scale.setScalar(0.04); dot.position.z = 0.07; face.add(dot);
      for (const sz of [1, -1]) { const back = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), toon(0xfffdf5)); back.position.z = sz * 0.052; if (sz < 0) back.rotation.y = Math.PI; face.add(back); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffd43b }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; g.add(ring);
      g.position.set(sm.x, sm.y, sm.z); group.add(g);
      clock = { g, face, hand: hM, ring, x: sm.x, y: sm.y, z: sm.z, idx: i, bonus, taken: false, shown: false, skip: false };
    }
  }
  // 🪙 코인: 코스 곳곳에 5개씩 줄지어 (레벨이 오를수록 줄 수 증가). 하트를 다 잃었을 때 모은 코인으로 이어하기
  const coins = [];
  const coinGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.06, 18); coinGeo.rotateX(Math.PI / 2);
  const coinMat = toon(0xffc83d, { emissive: 0x5a3c00 }), coinOutlineMat = new THREE.MeshBasicMaterial({ color: 0x6b3f00, side: THREE.BackSide });
  const objIdx = [...logs, ...whirls, ...crabs, ...mills, ...fountains, ...boosts, ...bumpLogs].map(o => o.idx);
  for (const gv of gravels) for (let k = gv.i0; k <= gv.i1; k += 4) objIdx.push(k);   // 자갈밭 위엔 코인 없음
  const coinFree = k => { const q = samples[k]; return !!q && k < N - 50 && !q.epi && !q.rail && !q.gap && !q.ramp && !q.fall && !q.lift && !q.fork && !q.land && !q.slide && !q.stone && !q.race && !q.pool && !q.loopZone && objIdx.every(o => Math.abs(o - k) > 7); };
  const addCoin = (k, off) => {
    const q = samples[k], m = new THREE.Mesh(coinGeo, coinMat), x = q.x + q.nx * off, z = q.z + q.nz * off;
    const cy = q.y + (q.bank || 0) * off;
    const ol = new THREE.Mesh(coinGeo, coinOutlineMat); ol.scale.set(1.1, 1.1, 1.45); m.add(ol);   // 짙은 갈색 테두리: 물 위에서도 또렷하게
    m.position.set(x, cy + 0.42, z); m.castShadow = true; group.add(m);
    coins.push({ m, x, y: cy, z, idx: k, lat: off, taken: false });
  };
  // 🛝🪙 코인 슬라이드 레이스: 코인 무리(줄·물결·대각선·두 줄) ↔ 느려지는 장애물(소용돌이·자갈·역류 물살·통나무 턱)을 번갈아
  // 장애물은 물길 한쪽만 막고, 반대쪽(안전한 쪽)에 코인 몇 개를 둬서 비켜 가는 쪽으로 이끔. 하트가 줄거나 떨어지는 것은 없음
  if (COINR || WAVR || SLED) {   // ⛰️ 산비탈 (아주 높은 슬라이드 레이스: 코인·파도 레이스 · ❄️ 눈썰매 레이스는 눈 덮인 비탈)
    {   // ⛰️ 산비탈: 미끄럼틀이 산등성이를 타고 내려가는 것처럼 양옆으로 흘러내리는 풀밭 + 똑바로 선 소나무들 (경사가 눈에 보이게)
      const gH = o => o < 9 ? -1.2 - (o / 9) * 3.3 : -4.5 - (o - 9) / 16 * 9;   // 물길 가장자리에서 o 만큼 떨어진 곳의 땅 높이
      const grass = toon(SLED ? 0xf6fbff : 0x7cc576, { side: THREE.DoubleSide }), grass2 = toon(SLED ? 0xe2eef8 : 0x69b563, { side: THREE.DoubleSide });
      // 땅은 물길을 그대로 따라가지 않음: ① 높이는 롤러코스터·기차 언덕·점프대를 무시하고 앞뒤를 곧게 이은 높이 (기차 구간은 레일 아래로 더 낮게)
      //   ② 급한 커브 안쪽은 땅 폭을 커브 반지름 안으로 줄임 → 땅이 접혀 겹치며 깨져 보이던 것 없앰
      const gs = samples.map(q => ({ ...q, bank: 0 })), odd = q => q.rail || q.coaster || q.gap || q.ramp;
      for (let i = 0; i < N; i++) {
        if (!odd(samples[i])) continue;
        let j = i; while (j < N - 1 && odd(samples[j + 1])) j++;
        const ya = samples[Math.max(0, i - 1)].y, yb = samples[Math.min(N - 1, j + 1)].y, rail = samples[i].rail;
        for (let k = i; k <= j; k++) {
          const u = (k - i + 1) / (j - i + 2), sink = rail ? 6 * Math.min(1, Math.min(u, 1 - u) * 6) : 0;
          gs[k].y = lerp(ya, yb, u) - sink;
        }
        i = j;
      }
      const kap = new Float32Array(N);   // 굽는 정도 (+ = 왼쪽으로 휨)
      for (let i = 0; i < N - 1; i++) { const a = samples[i], b = samples[i + 1]; kap[i] = ((b.tx - a.tx) * a.nx + (b.tz - a.tz) * a.nz) / Math.max(0.05, b.d - a.d); }
      for (let i = 0; i < N; i++) {
        let kl = 0, kr = 0;
        for (let j = Math.max(0, i - 24); j <= Math.min(N - 1, i + 24); j++) { kl = Math.max(kl, kap[j]); kr = Math.max(kr, -kap[j]); }
        gs[i].capL = kl > 1e-3 ? 0.8 / kl : 1e9; gs[i].capR = kr > 1e-3 ? 0.8 / kr : 1e9;
      }
      for (const [a, b] of runs(samples, 'boom')) {   // 🪃 부메랑: 안쪽(U턴 도는 쪽)은 미끄럼틀 시작부터 다음 U턴이 끝날 때까지 땅 없음
        const E = samples[a - 1], O = samples[Math.min(N - 1, b + 1)], sgB = Math.sign((O.x - E.x) * E.nx + (O.z - E.z) * E.nz) || 1;
        let a0 = a; while (a0 > 0 && samples[a0 - 1].bmIn) a0--;
        for (let k = Math.max(0, a0 - 60); k <= Math.min(N - 1, b + 150); k++) { gs[k].capL = gs[k].capR = gs[k].w + 1.5; if (k >= a0 - 8) { if (sgB > 0) gs[k].capL = 0; else gs[k].capR = 0; } }   // (U턴 둘레는 땅을 좁게: 넓은 땅이 옆 물길을 덮었음)
      }
      const off = (q, sg, o) => sg * Math.max(q.w + 0.5, Math.min(q.w + o, sg > 0 ? q.capL : q.capR));
      for (const sg of [1, -1]) {
        group.add(ribbon(gs, 0, N - 1, q => off(q, sg, 0.5), gH(0), q => off(q, sg, 9), gH(9), grass));
        group.add(ribbon(gs, 0, N - 1, q => off(q, sg, 9), gH(9), q => off(q, sg, 25), gH(25), grass2));
        group.add(ribbon(gs, 0, N - 1, q => off(q, sg, 25), gH(25), q => off(q, sg, 60), gH(25) - 40, grass2));   // 저 아래 골짜기까지 가파르게
      }
      const trng = mulberry(levelNo * 13 + 77), spots = [];
      for (let k = 0; k < N - 30; k += 5) for (const sg of [1, -1]) {
        if (trng() < 0.35) continue;
        const q = gs[k], o = 2.5 + trng() * 19, lat = sg * (q.w + o);
        if (q.w + o > (sg > 0 ? q.capL : q.capR)) continue;   // 커브 안쪽 좁아진 땅 밖엔 나무 없음
        spots.push([q.x + q.nx * lat, q.y + gH(o) - 0.1, q.z + q.nz * lat, 1.3 + trng() * 1.1]);
      }
      const n = spots.length, m4 = new THREE.Matrix4(), qI = new THREE.Quaternion();
      const parts = [[new THREE.CylinderGeometry(1, 1, 1, 7), toon(0x8a5a35), 0.16, 0.7, 0.35], [new THREE.ConeGeometry(1, 1, 7), toon(0x2f8a4c), 0.85, 1.0, 1.0],
        [new THREE.ConeGeometry(1, 1, 7), toon(0x3a9c58), 0.65, 0.85, 1.55], [new THREE.ConeGeometry(1, 1, 7), toon(SLED ? 0xf1f7fb : 0x4aae66), 0.45, 0.7, 2.1]];   // (❄️ 눈썰매: 꼭대기에 눈)
      for (const [geo, mat, r, h, y] of parts) {
        const im = new THREE.InstancedMesh(geo, mat, n);
        spots.forEach(([x, yy, z, sc], j) => im.setMatrixAt(j, m4.compose(V(x, yy + y * sc, z), qI, V(r * sc, h * sc, r * sc))));
        im.instanceMatrix.needsUpdate = true; group.add(im);
      }
    }
  }
  const backs = [], bumps = [], slowZones = [];
  if (COINR) {
    const crng = mulberry(levelNo * 71 + 3);
    const lim = k => samples[k].w - 0.5;
    const coinRun = (a, cnt, step, f) => { for (let c = 0; c < cnt; c++) { const k = a + c * step; addCoin(k, clamp(f(c / Math.max(1, cnt - 1)) * lim(k), -lim(k), lim(k))); } };
    const PATS = [
      (a, sg) => coinRun(a, 9, 6, () => sg * 0.6),                       // 한 줄
      (a, sg) => { const ph = crng() * 6; coinRun(a, 11, 5, u => Math.sin(u * Math.PI * 2 + ph) * 0.8); },   // 물결
      (a, sg) => coinRun(a, 10, 5, u => sg * (0.8 - 1.6 * u)),                                      // 대각선으로 가로지름
      (a, sg) => { coinRun(a, 6, 7, () => 0.62); coinRun(a, 6, 7, () => -0.62); },                    // 양쪽 두 줄 (한쪽만 먹을 수 있음)
      (a, sg) => coinRun(a, 9, 6, u => sg * 0.8 * Math.cos(u * Math.PI)),                          // 반원 (한쪽 → 반대쪽)
    ];
    const KINDS = ['whirl', 'gravel', 'back', 'bump'];
    const bumpMat = toon(0x9b6a3c), capMat = toon(0xe8c38e, { side: THREE.DoubleSide });
    let n = 0;
    for (const sr of runs(samples, 'slide')) {   // 점프대로 끊긴 슬라이드 구간마다 (점프대·착지 바로 앞뒤는 비움)
    let i = sr[0] + 14;
    const end = sr[1] - 16;
    while (i + 60 < end) {
      PATS[(n + Math.floor(crng() * PATS.length)) % PATS.length](i, crng() < 0.5 ? 1 : -1);
      i += 64;
      if (i + 40 >= end) break;
      const kind = KINDS[n % KINDS.length], sg = crng() < 0.5 ? 1 : -1, sm = samples[i];   // sg = 막는 쪽
      if (samples.slice(i - 30, i + 30).some(q => q.coaster)) { i += 40; continue; }   // 🎢 롤러코스터 언덕 위엔 장애물 없음
      n++;
      if (kind === 'whirl') {   // 🌀 소용돌이: 한쪽에 크게. 빨려 들면 빙글빙글 + 확 느려짐
        const R = Math.min(1.35, sm.w * 0.48), off = sg * (sm.w - R - 0.05);
        const x = sm.x + sm.nx * off, z = sm.z + sm.nz * off, wy = sm.y;
        const m = new THREE.Mesh(new THREE.CircleGeometry(R, 32), whirlMat);
        // 슬라이드 경사에 맞춰 물 표면과 같이 기울임 (평평하게 두면 내리막에서 한쪽은 물 위로 뜨고 한쪽은 물속에 묻힘)
        const tl = V(sm.tx, -(sm.slope || 0), sm.tz).normalize(), up = tl.clone().cross(V(sm.nx, 0, sm.nz)).normalize();
        m.quaternion.setFromUnitVectors(V(0, 0, 1), up);
        m.position.set(x + up.x * 0.06, wy + up.y * 0.06, z + up.z * 0.06); group.add(m);
        whirls.push({ m, x, z, y: wy, R, idx: i, lat: off, inside: false });
        slowZones.push({ i0: i - Math.round(R * 4), i1: i + Math.round(R * 4), lo: off - R, hi: off + R, mul: 0.4 });
      } else if (kind === 'gravel') {   // 🪨 자갈밭: 물길 한쪽 절반
        makeGravel(i, sg);
        slowZones.push({ i0: i - GR, i1: i + GR, lo: sg > 0 ? 0 : -sm.w, hi: sg > 0 ? sm.w : 0, mul: 0.65 });
      } else if (kind === 'back') {   // 🔺 역류 물살: 거꾸로 흐르는 빨간 화살표 띠. 위에 있으면 물살이 오리를 뒤로 붙잡음
        const a = i - 14, b = i + 14, lo = sg > 0 ? -0.05 : -1, hi = sg > 0 ? 1 : 0.05;
        const mesh = setFade(ribbon(samples, a, b, s => hi * s.w - (hi > 0.5 ? 0.15 : 0), 0.06, s => lo * s.w + (lo < -0.5 ? 0.15 : 0), 0.06, backFadeMat, 1.1), a, b, endFade(a, b, 4));
        mesh.renderOrder = 2; group.add(mesh);
        backs.push({ i0: a, i1: b, lo, hi, idx: i });
        slowZones.push({ i0: a, i1: b, lo: lo * sm.w, hi: hi * sm.w, mul: 0.45 });
      } else {   // 🪵 통나무 턱: 물길 한쪽에 낮게 걸쳐 있음. 넘으면 쿵! 속도가 반으로
        const lo = sg > 0 ? -0.1 * sm.w : -sm.w, hi = sg > 0 ? sm.w : 0.1 * sm.w, L = hi - lo, mid = (lo + hi) / 2, lr = 0.17;
        const g = new THREE.Group();
        g.position.set(sm.x + sm.nx * mid, sm.y + 0.08, sm.z + sm.nz * mid);
        g.rotation.set(0, Math.atan2(-sm.tx, -sm.tz), 0);
        const log = addOutlined(g, new THREE.CylinderGeometry(1, 1, 1, 12), bumpMat, V(0, 0, 0), V(lr, L, lr)); log.rotation.z = Math.PI / 2;
        for (const e of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CircleGeometry(lr * 0.9, 12), capMat); cap.position.x = e * (L / 2 + 0.002); cap.rotation.y = Math.PI / 2; g.add(cap); }
        group.add(g);
        bumps.push({ g, idx: i, lo, hi, y: sm.y, hitT: -9, ph: crng() * 6 });
        slowZones.push({ i0: i - 2, i1: i + 2, lo, hi, mul: 0.2 });
      }
      for (let c = 0; c < 4; c++) addCoin(i - 12 + c * 8, -sg * 0.6 * lim(i));   // 안전한 쪽 코인
      i += 40;
    }
    }
  }
  const nCoinRows = Math.min(8, 4 + Math.floor(levelNo / 12));
  for (let j = 0; j < nCoinRows; j++) {
    const per = j % 2 ? 2 : 3, rowOk = k => Array.from({ length: per }, (_, c) => c * 4).every(c => coinFree(k + c));   // 한 줄에 3개·2개 번갈아
    let i = Math.round(30 + (N - 90) * (j + 0.5) / nCoinRows), tries = 0;
    while (tries++ < 30 && !rowOk(i)) i += 3;
    if (!rowOk(i)) continue;
    const wave = rng() < 0.5, side = rng() * 2 - 1, ph = rng() * 6;
    for (let c = 0; c < per; c++) {
      const q = samples[i + c * 4], lim = q.w - 0.45;
      addCoin(i + c * 4, clamp(wave ? Math.sin(c * 0.9 + ph) * lim * 0.7 : side * lim * 0.6, -lim, lim));
    }
  }
  if (WAVR) {   // 🪨🪵 레이스 6: 느려지는 장애물 (자갈밭 · 얕게 잠긴 통나무) — 물길 한쪽만 막아서 반대쪽으로 비켜 가면 됨
    const orng = mulberry(levelNo * 41 + 9), logMat = toon(0x8a5a32), capM = toon(0xe8c38e, { side: THREE.DoubleSide });
    for (const sr of runs(samples, 'slide')) {
      let i = sr[0] + 28;
      while (i < sr[1] - 60) {   // (점프대 바로 앞 15칸은 비움: 느려진 채로 뛰면 못 건너니까)
        const sm = samples[i], sg = orng() < 0.5 ? 1 : -1;
        if (orng() < 0.45) {
          makeGravel(i, sg);
          slowZones.push({ i0: i - GR, i1: i + GR, lo: sg > 0 ? 0 : -sm.w, hi: sg > 0 ? sm.w : 0, mul: 0.65 });
        } else {   // 물에 얕게 잠긴 통나무: 위만 살짝 보임. 넘으면 쿵! 느려짐
          const lo = sg > 0 ? -0.15 * sm.w : -sm.w, hi = sg > 0 ? sm.w : 0.15 * sm.w, L = hi - lo, mid = (lo + hi) / 2, lr = 0.2;
          const g = new THREE.Group();
          g.position.set(sm.x + sm.nx * mid, sm.y - 0.1, sm.z + sm.nz * mid); g.rotation.set(0, Math.atan2(-sm.tx, -sm.tz), 0);
          const log = addOutlined(g, new THREE.CylinderGeometry(1, 1, 1, 12), logMat, V(0, 0, 0), V(lr, L, lr)); log.rotation.z = Math.PI / 2;
          for (const e of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CircleGeometry(lr * 0.9, 12), capM); cap.position.x = e * (L / 2 + 0.002); cap.rotation.y = Math.PI / 2; g.add(cap); }
          group.add(g);
          bumps.push({ g, idx: i, lo, hi, y: sm.y - 0.18, hitT: -9, ph: orng() * 6 });
          slowZones.push({ i0: i - 2, i1: i + 2, lo, hi, mul: 0.25 });
        }
        i += 34 + Math.floor(orng() * 26);
      }
    }
  }
  for (const [a, b] of runs(samples.map(q => ({ x: q.fast })), 'x')) {   // 긴 섬·짧은 섬 갈림길: 빠른 길에 코인 보상
    const fv = samples[a].fv, fs = samples[a].fside;
    if (fv !== 'long' && fv !== 'short') continue;
    for (let k = a + 3; k < b - 2; k += 8) { const q = samples[k]; addCoin(k, (q.ic + fs * q.ih + fs * q.w) / 2); }
  }
  // 🚃 광산 기차: 승강장 + 레일(침목·받침 다리) + 기차 1칸 + 갈림 레일 (한쪽 🪙 코인, 한쪽 ⚡ 빠른 길) + 끝 범퍼
  const carts = [], world_bulbs = [];
  for (const [a, b] of runs(samples, 'rail')) {
    const crng = mulberry(levelNo * 53 + a);
    const coinSide = crng() < 0.5 ? 1 : -1;   // 코인 레일 쪽 (1 = 왼쪽)
    // 🎢 코인 슬라이드 레이스: 놀이동산 롤러코스터 색 (빨간 레일 · 노란 침목 · 하얀 기둥)
    const iron = toon(COINR ? 0xff4d6d : 0x6c6f78), wood = toon(COINR ? 0xffd43b : 0x8a5a32), dark = toon(COINR ? 0xf1f3f5 : 0x5c3b1e);
    const laneOf = (s, side) => s.dockOff + side * (side === coinSide ? s.rlaneW : s.rlane);   // 갈림 구간에서 각 레일 가운데 (그 밖에선 0). 코인 레일은 바깥으로 크게 돎 · 🎢 승강장·내리는 곳에선 옆으로 비켜 있음(dockOff)
    const RY = 0.16;   // 레일 윗면 높이
    for (const side of [1, -1]) {
      for (const g of [-CART_GAUGE, CART_GAUGE]) {   // 레일 두 줄 (쇠)
        add(ribbon(samples, a, b, s => laneOf(s, side) + g + 0.035, RY, s => laneOf(s, side) + g - 0.035, RY, iron));
        add(ribbon(samples, a, b, s => laneOf(s, side) + g + 0.035, RY - 0.07, s => laneOf(s, side) + g + 0.035, RY, iron));
        add(ribbon(samples, a, b, s => laneOf(s, side) + g - 0.035, RY - 0.07, s => laneOf(s, side) + g - 0.035, RY, iron));
      }
    }
    const tieGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = a; i <= b; i += 2) {   // 침목: 갈림 구간에선 레일마다 하나씩
      const s = samples[i], yaw = Math.atan2(-s.tx, -s.tz);
      for (const side of s.rlane > 0.05 ? [1, -1] : [1]) {
        const lat = laneOf(s, side), t = new THREE.Mesh(tieGeo, wood);
        t.scale.set(CART_GAUGE * 2 + 0.36, 0.08, 0.16); t.position.set(s.x + s.nx * lat, s.y + RY - 0.11, s.z + s.nz * lat); t.rotation.y = yaw; add(t);
      }
      if ((i - a) % (COINR ? 60 : 30) === 0) {   // 나무 받침 다리 (호수 쪽 아래로, 듬성듬성 · 예전 20/40 → 2/3로 줄임). 코인 레이스는 아주 높아서 다리가 길어 반만
        for (const side of s.rlane > 0.05 ? [1, -1] : [1]) for (const g of [-1, 1]) {
          const lat = laneOf(s, side) + g * (CART_GAUGE + 0.12), h = s.y - BASE_D - LAKE_Y + 0.6;
          if (h < 0.5) continue;
          const leg = new THREE.Mesh(tieGeo, dark); leg.scale.set(0.13, h, 0.13);
          leg.position.set(s.x + s.nx * lat, s.y + RY - 0.15 - h / 2, s.z + s.nz * lat); leg.rotation.y = yaw; add(leg);
        }
      }
    }
    // 승강장(나무 발판) + 기둥 + 등불, 물길 끝 단면
    const s0 = samples[a], yaw0 = Math.atan2(-s0.tx, -s0.tz), st = samples[Math.min(b, a + 10)];
    const deck = new THREE.Mesh(new THREE.BoxGeometry(s0.w * 2 + 0.6, 0.16, 2.8), toon(0xc98f5a));
    deck.position.set(s0.x + s0.tx * 1.2, s0.y + 0.02, s0.z + s0.tz * 1.2); deck.rotation.y = yaw0; add(deck);
    for (const sg of [1, -1]) {
      const px = s0.x + s0.tx * 1.2 + s0.nx * sg * (s0.w + 0.15), pz = s0.z + s0.tz * 1.2 + s0.nz * sg * (s0.w + 0.15);
      const post = new THREE.Mesh(tieGeo, dark); post.scale.set(0.16, 1.9, 0.16); post.position.set(px, s0.y + 0.95, pz); add(post);
      const lamp = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0xffd76a })); lamp.scale.setScalar(0.13); lamp.position.set(px, s0.y + 1.95, pz); group.add(lamp);
    }
    if (!COINR) {   // (🎢 레이스 4: 하얀 가로대가 물길 위 하얀 줄처럼 보여서 뺌 → 양옆 등불 기둥만)
      const beam = new THREE.Mesh(tieGeo, dark); beam.scale.set(s0.w * 2 + 0.6, 0.16, 0.2); beam.position.set(s0.x + s0.tx * 1.2, s0.y + 1.85, s0.z + s0.tz * 1.2); beam.rotation.y = yaw0; add(beam);
      const signT = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTex('⛏️🚃'), transparent: true, depthWrite: false }));
      signT.scale.set(1.3, 0.65, 1); signT.position.set(s0.x + s0.tx * 1.2, s0.y + 2.35, s0.z + s0.tz * 1.2); group.add(signT);
    }
    for (const [k, sg] of [[a, 1], [b, -1]]) {   // 물길이 끝나고 다시 시작하는 곳 단면
      const q = samples[k], face = new THREE.Mesh(new THREE.BoxGeometry(q.w * 2 + WALL_T * 2, BASE_D + 0.02, 0.18), stoneMat());
      face.position.set(q.x - q.tx * sg * 0.05, q.y - BASE_D / 2, q.z - q.tz * sg * 0.05); face.rotation.y = Math.atan2(-q.tx, -q.tz); add(face);
    }
    // 갈림 레일 표지판 (갈라지기 조금 앞): 코인 쪽 🪙, 빠른 쪽 ⚡
    let sp = a; while (sp < b && samples[sp].rlane < 0.05) sp++;
    let ep = sp; while (ep < b && samples[ep].rlane > 0.05) ep++;
    const sgn = samples[Math.max(a, sp - 14)];
    if (COINR) {   // 💡 놀이동산 전구: 레일 양옆에 알록달록 (깜빡임은 updateCarts 쪽에서)
      const cols = [0xff6b6b, 0xffd43b, 0x69db7c, 0x4dabf7, 0xda77f2], bulbs = [];
      for (let i = a + 2, n = 0; i <= b - 2; i += 6, n++) for (const g of [-1, 1]) {
        const q = samples[i], o = laneOf(q, 1) + g * (CART_GAUGE + 0.42), m = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: cols[(n + (g > 0 ? 2 : 0)) % cols.length] }));
        if (q.rlane > 0.05) continue;   // 갈림 구간엔 전구 없음
        m.scale.setScalar(0.09); m.position.set(q.x + q.nx * o, q.y + RY + 0.06, q.z + q.nz * o); group.add(m); bulbs.push(m);
      }
      world_bulbs.push(...bulbs);
    }
    for (const side of [1, -1]) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTex(side === coinSide ? '🪙' : '⚡'), transparent: true, depthWrite: false }));
      spr.scale.setScalar(0.8); spr.position.set(sgn.x + sgn.nx * side * 1.15, sgn.y + 1.3, sgn.z + sgn.nz * side * 1.15); group.add(spr);
    }
    // 🪙 코인 레일: 갈림 구간 내내 코인 줄 / ⚡ 빠른 레일: 화살표
    for (let i = sp + 8; i < ep - 6; i += 14) {   // 코인은 예전의 2/3
      const s = samples[i], lat = laneOf(s, coinSide), m = new THREE.Mesh(coinGeo, coinMat), x = s.x + s.nx * lat, z = s.z + s.nz * lat;
      const ol = new THREE.Mesh(coinGeo, coinOutlineMat); ol.scale.set(1.1, 1.1, 1.45); m.add(ol);
      m.position.set(x, s.y + 1.05, z); m.castShadow = true; group.add(m);
      coins.push({ m, x, y: s.y + 0.6, z, idx: i, taken: false });
    }
    if (ep - sp > 12) group.add(setFade(ribbon(samples, sp + 2, ep - 2, s => laneOf(s, -coinSide) + 0.28, RY + 0.01, s => laneOf(s, -coinSide) - 0.28, RY + 0.01, boostSparseFadeMat, 3.3), sp + 2, ep - 2, endFade(sp + 2, ep - 2, 6)));
    // 끝 범퍼 (빨강·흰 줄무늬)
    const se = samples[b - 2], bump = new THREE.Mesh(new THREE.BoxGeometry(CART_GAUGE * 2 + 0.5, 0.45, 0.3), toon(0xe03131));
    bump.position.set(se.x, se.y + RY + 0.2, se.z); bump.rotation.y = Math.atan2(-se.tx, -se.tz); add(bump);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(CART_GAUGE * 2 + 0.52, 0.12, 0.32), toon(0xffffff)); stripe.position.copy(bump.position); stripe.rotation.copy(bump.rotation); add(stripe);
    // 기차 1칸
    const cart = makeMineCart(COINR ? 0xff8fab : 0); group.add(cart);
    const k = { a, b, sp, ep, coinSide, cart, exitI: b - 7, samples };
    placeCartAt(k, a + 4, 0);
    if (COINR) {   // 🎢 오리 수만큼 기차가 승강장 옆에 줄지어 서 있음 → 도착한 오리가 맨 앞 빈 기차에 옆에서 폴짝 → 바로 출발 (한 대씩)
      const cols = [0xff8fab, 0x4dabf7, 0xffd43b, 0x69db7c, 0xda77f2, 0xff922b, 0x20c997];
      k.cars = [cart, ...racers.map((_, j) => { const c = makeMineCart(cols[(j + 1) % cols.length]); group.add(c); return c; })]
        .map((m, j) => ({ m, d: samples[a + 6].d + (racers.length - j) * TRAIN_GAP, st: 'park', who: null, side: 1, v: 0 }));
      // 기차는 승강장 옆에 멈춰 선 채로 기다림 (당기지 않음). 도착한 순서대로 맨 앞 빈 기차를 찜 → 그 옆까지 헤엄쳐 와서 달리던 속도 그대로 폴짝 → 바로 출발
      k.cars.forEach(c => placeTrainCar(k, c, 0));
      k.unloadN = 0;
    }
    carts.push(k);
  }
  // 🎯 멀리뛰기 과녁: 착지 수영장 위, 보통 속도로 날아오면 떨어질 자리 근처 (좌우는 랜덤)
  const targets = [];
  for (const [ga, gb] of runs(samples.map(q => ({ x: q.gap && q.big })), 'x')) {
    let la = gb + 1, lb = la; while (lb + 1 < N && samples[lb + 1].land) lb++;
    if (!samples[la] || !samples[la].land) continue;
    const top = samples[ga - 1], land = samples[la], h = top.y - land.y;
    // 과녁은 경사로를 향해 힘껏 가속해야 닿는 거리 (그냥 흘러가면 약 3.5~6, 끝까지 가속하면 약 10~14.5 → 과녁 약 8~11.5)
    const dist = clamp(3.3 * def.flow + 0.9, 10, 13);   // 예전보다 1.5칸 더 멀리 (뒤로): 끝까지 힘껏 가속해야 가운데에 닿음
    const i = clamp(ga + Math.round(dist / 0.25), la + 6, lb - 10), sm = samples[i];
    const off = (rng() * 2 - 1) * Math.max(0, sm.w - 1.75 * TG_SCALE - 0.35);   // 과녁이 커진 만큼 물가에서 떨어뜨림
    const x = sm.x + sm.nx * off, z = sm.z + sm.nz * off, tg = new THREE.Group();
    tg.position.set(x, sm.y + 0.06, z); tg.rotation.x = -Math.PI / 2;
    // 바깥부터 파랑 · 빨강 · 노랑 (띠 경계 = 점수 경계 1.2 · 0.6 → 노랑 5 · 빨강 3 · 파랑 1)
    const TG_BANDS = [[1.75, 1.15, 0x3a8fe8], [1.15, 0.55, 0xff5a5f], [0.55, 0, 0xffd43b]].map(([a, b, c]) => [a * TG_SCALE, b * TG_SCALE, c]);
    TG_BANDS.forEach(([r1, r0, col], k) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false }));
      m.position.z = k * 0.004; m.renderOrder = 3 + k; tg.add(m);   // 투명한 물보다 나중에 그려서 잘 보이게
    });
    const center = tg.children[TG_BANDS.length - 1]; tg.userData.center = center;
    // 색 띠마다 바깥 테두리를 진한 선으로 (파랑·빨강·노랑 경계가 물 위에서도 또렷하게). 가운데 테두리는 가운데와 함께 콩닥
    TG_BANDS.forEach(([r], k) => {
      const ln = new THREE.Mesh(new THREE.RingGeometry(r - 0.04, r + 0.01, 48), new THREE.MeshBasicMaterial({ color: 0x5a4632, transparent: true, opacity: 0.55, depthWrite: false }));   // (덜 진하게: 두께 0.09 → 0.05 · 불투명도 0.95 → 0.55)
      ln.renderOrder = 7;   // 반투명 과녁 띠보다 나중에 그려야 테두리가 위에 보임
      if (k === TG_BANDS.length - 1) { ln.position.z = 0.002; center.add(ln); } else { ln.position.z = 0.012; tg.add(ln); }
    });
    group.add(tg);
    targets.push({ g: tg, x, z, y: sm.y, idx: i, done: false });
  }
  for (const [a, b] of runs(samples, 'hop')) {   // 🪨 징검다리 틈마다 공중에 코인 1개
    const m = (a + b) >> 1, nx = samples[b + 1];
    if (nx && nx.stone) addCoin(m, nx.so * 0.6);
  }
  // 🛝 워터슬라이드: 가속 화살표 + 코인을 굽이굽이 줄지어
  for (const [a, b] of runs(samples, 'slide')) {
    if (SLED) break;   // ❄️🛷 눈썰매: 눈길엔 화살표·코인 대신 눈송이 (아래)
    group.add(setFade(ribbon(samples, a, b, s => s.w - 0.15, 0.05, s => -s.w + 0.15, 0.05, boostSparseFadeMat, 3.3), a, b, endFade(a, b, 6)));
    if (!COINR) for (let k = a + 6; k < b - 2; k += 7) { const q = samples[k]; addCoin(k, Math.sin((k - a) * 0.09) * (q.w - 0.55)); }
  }
  // 🌊 파도 구간 (레벨 8~ 모든 일반 레벨: 하나, 레벨 20~ 은 자리가 되면 둘): 레이스 6의 큰 파도를 조금 맛보기
  //    장애물 없는 물길 한 구간에서 뒤로부터 너울이 밀려옴 → 앞으로 힘껏 밀면 올라타 쌩~ / 그냥 있으면 덮쳐서 잠깐 느려짐 (하트는 안 잃음)
  //    다른 배치를 바꾸지 않게 따로 rng 를 쓰고, 다른 것들을 다 놓은 뒤 빈 곳을 고름 (구간 안 코인만 치움)
  //    (예전엔 11·14·17… 만, 그것도 장애물에서 넉넉히 떨어진 긴 빈 곳만 골라 17개 중 7개에만 나왔음 → 더 짧은 구간도 되게)
  const waveZones = [];
  if (!RACE && !FROZEN && levelNo >= 8 && levelNo < LEVELS.length) {   // (❄️ 언 물길엔 파도 없음)
    const wrng = mulberry(levelNo * 173 + 41), occ = new Uint8Array(N);
    const mark = (i, r) => { for (let k = i - r; k <= i + r; k++) if (k >= 0 && k < N) occ[k] = 1; };
    for (const o of [...logs, ...whirls, ...crabs, ...mills, ...fountains, ...boosts, ...bumpLogs, ...frogs, ...items, ...babies]) mark(o.idx, 5);
    if (clock) mark(clock.idx, 5);
    for (const gv of gravels) for (let k = gv.i0; k <= gv.i1; k++) mark(k, 5);
    const lastI = levelNo % 10 === 0 ? Math.floor(NP * 0.5) : N - 50;   // 보스 레벨: 보스가 나오는 뒤쪽은 비움 (보스가 그 물을 따로 부풀림)
    const wOk = k => {
      const q = samples[k];
      return !(occ[k] || q.fall || q.ramp || q.gap || q.fork || q.lift || q.land || q.slide || q.stone || q.pool || q.loopZone || q.island || q.jet || q.rail || q.epi || q.race || q.cliff || q.hop || q.lf || q.ih > 0.02 || q.sd || q.arena || q.boom || q.fun || q.cz || q.ice);
    };
    const ZMIN = 64, ZMAX = 200, cands = [];   // 16 ~ 50 길이
    const firstI = Math.max(100, Math.round(NP * 0.08));
    for (let i = firstI, r0 = -1; i < lastI; i++) {   // 출발하고 조금 간 뒤부터 (출발하자마자 파도가 몰려오지 않게)
      if (wOk(i) && i < lastI - 1) { if (r0 < 0) r0 = i; continue; }
      if (r0 >= 0 && i - r0 >= ZMIN + 8) cands.push([r0 + 4, i - 4]);
      r0 = -1;
    }
    // 코스를 개수만큼 나눈 기준점(조금씩 흔듦)에 가장 가까운 빈 구간에 놓음 (예전엔 빈 구간 중 아무거나 → 한 레벨 안에서 앞이나 뒤에 몰리곤 했음)
    const want = levelNo >= 20 ? 2 : 1, picks = [];
    for (let j = 0; j < want && cands.length; j++) {
      const T = firstI + (lastI - firstI) * (j + 0.5 + (wrng() - 0.5) * 0.4) / want;
      let best = null, bd = Infinity;
      for (const [a, b] of cands) {
        if (b - a < ZMIN) continue;
        const len = Math.min(b - a, ZMAX), s = clamp(Math.round(T - len / 2), a, b - len), dd = Math.abs(s + len / 2 - T);
        if (dd < bd) { bd = dd; best = [s, s + len]; }
      }
      if (!best) break;
      picks.push(best);
      for (let k = cands.length - 1; k >= 0; k--) {   // 고른 구간 앞뒤 120 은 비움 (두 구간은 서로 멀리, 약 30 떨어져서)
        const [a, b] = cands[k], c0 = best[0] - 120, c1 = best[1] + 120;
        if (b < c0 || a > c1) continue;
        cands.splice(k, 1, ...[[a, c0 - 1], [c1 + 1, b]].filter(r => r[1] - r[0] >= ZMIN));
      }
    }
    picks.sort((p, q) => p[0] - q[0]);
    const wm = waterMatFor(theme, deepWater);
    for (const [z0, z1] of picks) {
      const run = waterRuns.find(r => r.a <= z0 && r.b >= z1);
      if (!run) continue;
      // 그 물 표면을 [앞 평평 | 파도 구간 | 뒤 평평] 으로 나눔 (모래·돌 바닥도 같이 나눠, 나중에 꺼지는 구간(⤵️)이 앞·뒤 조각을 제대로 바꿔 끼우게)
      for (const o of [run.m, run.sand, run.base]) if (o) { group.remove(o); o.geometry.dispose(); }
      const piece = (a, b) => {
        const r = { a, b, m: add(flatUp(ribbon(samples, a, b, s => s.w, 0.02, s => -s.w, 0.02, wm, 4))), pa: run.pa ?? run.a, patch: run.patch };
        if (run.sand) { r.sand = add(ribbon(samples, a, b, s => s.w, -0.35, s => -s.w, -0.35, sandMat)); r.base = add(ribbon(samples, a, b, s => s.w, -BASE_D, s => -s.w, -BASE_D, stoneMat())); }
        return r;
      };
      const parts = [];
      if (z0 > run.a) parts.push(piece(run.a, z0));
      const dense = add(denseWater(samples, z0, z1, wm));
      if (run.sand) { add(ribbon(samples, z0, z1, s => s.w, -0.35, s => -s.w, -0.35, sandMat)); add(ribbon(samples, z0, z1, s => s.w, -BASE_D, s => -s.w, -BASE_D, stoneMat())); }
      if (z1 < run.b) parts.push(piece(z1, run.b));
      waterRuns.splice(waterRuns.indexOf(run), 1, ...parts);
      for (let k = z0; k <= z1; k++) samples[k].wz = true;   // 천적·떠내려오는 통나무가 파도 구간에선 시작하지 않게
      for (let k = coins.length - 1; k >= 0; k--) if (coins[k].idx >= z0 - 4 && coins[k].idx <= z1 + 4) { coins[k].m.parent.remove(coins[k].m); coins.splice(k, 1); }
      for (let k = z0; k <= z1; k += 6) busy.push(k);   // 물새도 비켜서
      waveZones.push({ i0: z0, i1: z1, d0: samples[z0].d, d1: samples[z1].d, count: z1 - z0 >= 160 && levelNo >= 26 ? 2 : 1, spawned: 0, gapT: 0,
        waves: [], waters: [dense], surfT: 0, crashT: 0 });
      limit += 1;   // 덮치면 잠깐 느려지는 만큼
    }
    waveZones.sort((p, q) => p.i0 - q.i0);
  }
  // ===== 레벨 42~ 새 장치 (3레벨마다 돌아가며: 42 🌬️ 바람 · 43 🚪 수문 · 44 없음 · 45 바람 …) =====
  //    다른 배치를 바꾸지 않게 따로 rng 를 쓰고, 다른 것들을 다 놓은 뒤 빈 곳을 고름
  const winds = [], gates = [];
  // 🌬️ 바람은 더 많이: 레벨 12~41 짝수 레벨에도, 42~ 는 빈 칸(44·47…)에도 (수문 칸은 그대로)
  if (!RACE && levelNo >= 12 && levelNo < LEVELS.length && (levelNo >= 42 || levelNo % 2 === 0)) {
    const focc = new Uint8Array(N);
    const fmark = (i, r) => { for (let k = i - r; k <= i + r; k++) if (k >= 0 && k < N) focc[k] = 1; };
    for (const o of [...logs, ...whirls, ...crabs, ...mills, ...fountains, ...boosts, ...bumpLogs, ...frogs, ...items, ...babies]) fmark(o.idx, 8);
    if (clock) fmark(clock.idx, 8);
    for (const gv of gravels) for (let k = gv.i0; k <= gv.i1; k++) fmark(k, 6);
    const special = q => q.fall || q.ramp || q.gap || q.fork || q.lift || q.land || q.slide || q.stone || q.pool || q.loopZone || q.island || q.jet || q.rail || q.epi || q.race || q.cliff || q.hop || q.lf || q.ih > 0.02 || q.wz || q.wd || q.gt || q.sd;
    const featRuns = (ok, minLen) => {   // ok(k) 가 이어지는 구간들 [a, b]
      const out = [];
      for (let i = 120, r0 = -1; i < N - 60; i++) {
        if (ok(i)) { if (r0 < 0) r0 = i; continue; }
        if (r0 >= 0 && i - r0 >= minLen) out.push([r0, i - 1]);
        r0 = -1;
      }
      return out;
    };
    const kind = levelNo < 42 ? 0 : (levelNo - 42) % 3 === 1 ? 1 : 0, cnt = levelNo >= 51 ? 2 : 1;
    // 이미 놓인 파도·바람·수문 사이에서 가장 넓게 빈 곳의 가운데(조금 흔듦)를 목표로 (예전엔 아무 데나 → 한쪽에 몰리거나 바로 붙어 나오곤 했음)
    const dynAt = [...waveZones.map(z => (z.i0 + z.i1) / 2)];
    const gapTarget = r => {
      const lo = 120, hi = NP - 60, pts = [lo, ...dynAt.filter(x => x > lo && x < hi).sort((p, q) => p - q), hi];
      let ga = pts[0], gb = pts[1];
      for (let k = 1; k < pts.length - 1; k++) if (pts[k + 1] - pts[k] > gb - ga) { ga = pts[k]; gb = pts[k + 1]; }
      return ga + (gb - ga) * (0.5 + (r() - 0.5) * 0.3);
    };
    if (kind === 0) {   // 🌬️ 옆바람 구역: 오리를 한쪽으로 밀어냄 (반대쪽으로 버텨야 함)
      const wr = mulberry(levelNo * 307 + 5);
      for (let w = 0; w < cnt; w++) {
        const runs2 = featRuns(k => !special(samples[k]), 76);   // (장애물이 있어도 됨: 바람 속에서 피하는 재미)
        if (!runs2.length) break;
        const T = gapTarget(wr), lenW = 64 + Math.floor(wr() * 20);
        let a = 0, b = 0, bd = Infinity;
        for (const [ra, rb] of runs2) { const c = clamp(T, ra + 4 + lenW / 2, rb - 4 - lenW / 2), dd = Math.abs(c - T); if (dd < bd) { bd = dd; a = ra; b = rb; } }
        const len = Math.min(b - a - 8, lenW);
        const i0 = clamp(Math.round(T - len / 2), a + 4, b - 4 - len), i1 = i0 + len;
        dynAt.push((i0 + i1) / 2);
        let openL = 0, openR = 0; for (let k = i0; k <= i1; k++) { if (!samples[k].wl) openL++; if (!samples[k].wr) openR++; }
        const sg = openL > openR ? 1 : openR > openL ? -1 : (wr() < 0.5 ? 1 : -1);   // 난간 없는 쪽으로 불어서 아슬아슬하게 (+ = 왼쪽)
        for (let k = i0; k <= i1; k++) samples[k].wd = sg * Math.min(1, (k - i0) / 10, (i1 - k) / 10);   // 앞뒤로 서서히 세짐·약해짐
        for (let k = i0 - 30; k <= i1 + 30; k++) fmark(k, 0);
        // 바람 자루: 구역 시작·가운데 바람 부는 쪽 물가에 (바람 부는 방향을 가리킴)
        const socks = [];
        for (const k of [i0 + 4, Math.round((i0 + i1) / 2)]) {
          const s = samples[k], lat = -sg * (s.w + WALL_T * 0.5), g = new THREE.Group();   // 물길 가장자리(난간 자리)에 붙여 세움 (예전엔 물길 바깥 허공에 떠 있었음)
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2 + BASE_D, 8), toon(0xdedede)); pole.position.y = (2.2 - BASE_D) / 2; g.add(pole);
          const foot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.36), toon(0x9a958c)); foot.position.y = WALL_H * 0.5; g.add(foot);   // 받침돌
          const sock = new THREE.Group(); sock.position.y = 2.05; g.add(sock);
          for (let j = 0; j < 4; j++) {   // 빨강·하양 줄무늬 바람 자루 (끝으로 갈수록 가늘게)
            const r0 = 0.2 - j * 0.035, seg = new THREE.Mesh(new THREE.CylinderGeometry(r0 - 0.035, r0, 0.32, 10, 1, true), toon(j % 2 ? 0xffffff : 0xff5a4a, { side: THREE.DoubleSide }));
            seg.rotation.z = -Math.PI / 2; seg.position.x = 0.16 + j * 0.32; sock.add(seg);
          }
          g.position.set(s.x + s.nx * lat, s.y, s.z + s.nz * lat);
          sock.rotation.y = Math.atan2(-(s.nz * sg), s.nx * sg);   // 자루의 +x 가 바람 부는 쪽 (물길 n * sg)
          group.add(g); socks.push(sock);
        }
        winds.push({ i0, i1, d0: samples[i0].d, d1: samples[i1].d, sg, socks, said: false });
      }
    } else if (kind === 1) {   // 🚪 수문: 물길을 가로지른 나무 문이 오르락내리락. 닫혀 있으면 막히고, 열렸을 때 지나가면 쏴~ 빨라짐
      const gr = mulberry(levelNo * 419 + 17);
      const straight = k => { const a = samples[k - 12], b = samples[k + 12]; return !!a && !!b && a.tx * b.tx + a.tz * b.tz > 0.97; };
      for (let w = 0; w < cnt; w++) {
        const runs2 = featRuns(k => !focc[k] && !special(samples[k]) && Math.abs(samples[k].bank || 0) < 0.02, 36);
        const cands = []; for (const [a, b] of runs2) for (let k = a + 16; k <= b - 16; k += 4) if (straight(k)) cands.push(k);
        if (!cands.length) break;
        const far = cands.filter(k => dynAt.every(x => Math.abs(k - x) > 160));   // 다른 파도·바람·수문에서 40 넘게 떨어진 자리 먼저
        const TG = gapTarget(gr), gi = (far.length ? far : cands).reduce((p, q) => Math.abs(q - TG) < Math.abs(p - TG) ? q : p), s = samples[gi];
        dynAt.push(gi);
        for (let k = gi - 24; k <= gi + 24; k++) { fmark(k, 0); if (samples[k]) samples[k].gt = true; }
        const g = new THREE.Group(), stone = toon(0x9a958c), wood = toon(0xa46a3c), woodD = toon(0x7a4a26), W2 = s.w + 0.05, PH = 3.3;
        for (const sd of [-1, 1]) {   // 양쪽 돌기둥
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, PH + BASE_D, 0.6), stone); p.position.set(sd * (s.w + 0.38), (PH - BASE_D) / 2, 0); g.add(p);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.72), toon(0x7d786f)); cap.position.set(sd * (s.w + 0.38), PH + 0.07, 0); g.add(cap);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(2 * s.w + 1.3, 0.3, 0.5), stone); beam.position.y = PH - 0.05; g.add(beam);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: 0x5be36b })); lamp.position.set(0, PH + 0.28, 0); g.add(lamp);   // 🟢 열림 / 🔴 닫힘
        const panel = new THREE.Group(); g.add(panel);   // 나무 문 (판자 + 가로 띠)
        const PANEL_H = 1.25;
        for (let j = 0; j < 5; j++) { const pl = new THREE.Mesh(new THREE.BoxGeometry(2 * W2 / 5 - 0.03, PANEL_H, 0.16), j % 2 ? wood : toon(0xb5784a)); pl.position.set(-W2 + W2 / 5 * (2 * j + 1), PANEL_H / 2, 0); panel.add(pl); }
        for (const yy of [0.22, PANEL_H - 0.22]) { const bd = new THREE.Mesh(new THREE.BoxGeometry(2 * W2, 0.12, 0.2), woodD); bd.position.y = yy; panel.add(bd); }
        g.position.set(s.x, s.y, s.z); g.rotation.y = Math.atan2(s.tx, s.tz);
        g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        group.add(g);
        const T = { open: 2.7, close: 0.45, shut: 1.5, rise: 0.6 };
        gates.push({ g, panel, lamp, idx: gi, d: s.d, x: s.x, y: s.y, z: s.z, tx: s.tx, tz: s.tz, nx: s.nx, nz: s.nz, w: s.w, T, per: T.open + T.close + T.shut + T.rise, off: gr() * 5, u: 1, PANEL_H, passed: false });
      }
    }
    for (const wd of winds) for (let k = wd.i0; k <= wd.i1; k += 6) busy.push(k);   // 물새도 비켜서
    for (const gt of gates) for (let k = gt.idx - 24; k <= gt.idx + 24; k += 6) busy.push(k);
    limit += Math.ceil(winds.length * 1 + gates.length * 1.5);   // 버티고·기다리는 만큼
  }
  // 🪿 물길 중간에 물새 무리가 천천히 헤엄침 (레벨 2~ 모든 일반 레벨, 장식: 막지 않고, 오리가 다가오면 옆으로 비켜 줌)
  //    기러기(2~3마리 줄지어)·원앙(수컷+암컷 한 쌍)·백조(1~2마리)·논병아리(1~3마리, 새끼 포함). 레벨마다 다른 종이 섞여 나옴
  //    다른 배치를 바꾸지 않게 따로 rng 를 쓰고, 모든 배치가 끝난 뒤 빈 곳을 고름 (busy 에도 안 넣음)
  const swimBirds = [];
  if (!RACE && levelNo >= 2) {
    const srng = mulberry(levelNo * 131 + 29), nGroups = Math.min(3 + Math.floor(srng() * 2), Math.max(1, Math.floor(total / 80)));   // 짧은 코스엔 적게: 길이 80마다 한 무리 (레벨 2~9는 1무리, 10~11은 2무리, 12~13은 3무리 …)
    const taken = [...objIdx, ...coins.map(c => c.idx), ...busy];
    const SWIM_A = 2.6, RANGE = 16 + Math.ceil(SWIM_A / 0.25) + 6;   // 앞뒤로 헤엄치는 폭만큼 물길이 평범해야 함
    const birdOk = i => {
      for (let k = i - RANGE; k <= i + RANGE; k++) { const q = samples[k]; if (!q || q.fall || q.ramp || q.gap || q.fork || q.lift || q.land || q.slide || q.stone || q.pool || q.loopZone || q.island || q.jet || q.rail || q.epi || q.race || q.lf || q.ih > 0.02 || q.sd) return false; }
      return samples[i].w > 1.1 && taken.every(o => Math.abs(o - i) > 14);
    };
    const kinds = SWIM_KINDS.filter(k => levelNo >= SWIM_FROM[k]), kind0 = Math.floor(srng() * kinds.length);   // (아직 안 나오는 새는 빼고)
    for (let gI = 0; gI < nGroups; gI++) {
      const base = Math.round(60 + (N - 160) * (gI + 0.3 + srng() * 0.4) / nGroups);
      let at = -1;
      for (let k = 0; k < 140 && at < 0; k++) { const i = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3; if (i > 40 && i < N - 80 && birdOk(i)) at = i; }
      if (at < 0) continue;
      taken.push(at);
      const kind = kinds[(kind0 + gI) % kinds.length], sm = samples[at];   // 무리마다 다른 종
      const members = kind === 'goose' ? Array(2 + Math.floor(srng() * 2)).fill('goose')
        : kind === 'mandarin' ? ['mandarin', 'mandarinF']
        : kind === 'swan' ? Array(1 + Math.floor(srng() * 2)).fill('swan')
        : Array(1 + Math.floor(srng() * 3)).fill('grebe');
      srng(); srng(); const lat0 = (srng() - 0.5) * sm.w * 0.6;   // (앞의 두 값은 예전 배치와 같은 순서를 지키려고 버림) 무리가 모여 있는 옆 자리
      members.forEach((kd, k) => {
        const baby = (kd === 'grebe' || kd === 'swan') && k > 0 && srng() < 0.6;   // 논병아리·백조는 새끼가 엄마 뒤를 졸졸
        const g = makeSwimBird(kd, baby); group.add(g);
        const al = -k * 0.9, lt = clamp(lat0 + (k % 2 ? 0.3 : -0.2) * Math.min(1, k), -sm.w + 0.45, sm.w - 0.45), h = srng() < 0.5 ? 0 : Math.PI;
        const b = { g, kind: kd, baby, i: at, k, A: SWIM_A, ph: srng() * 6.28, al, lt, h, v: 0, pad: srng() * 6, act: 'float', at: 0, dur: 0.5 + srng() * 2, tal: al, tlt: lt, flee: 0,
          pitch: 0, roll: 0, rise: 0, hy: 0, hx: 0, wing: 0, spread: 0, ps: 1, yaw: Math.atan2(-sm.tx, -sm.tz) + h, x: sm.x + sm.nx * lt, z: sm.z + sm.nz * lt };
        b.lead = k ? swimBirds[swimBirds.length - k] : null;   // 무리의 첫 새가 대장 (새끼는 대장=엄마를 졸졸)
        swimBirds.push(b);
      });
    }
  }
  const arena = buildArena(def, samples, group, theme, deepWater, levelNo, FROZEN);
  if (arena && FROZEN) { for (const W0 of arena.wh || []) if (W0.m) W0.m.visible = false; for (const f of arena.foam) f.m.visible = false; arena.foam.length = 0; }   // ❄️ 물살 무늬·거품은 눈밭에 안 맞음   // 🎈🧩 공터 (풍선 / 미로)
  if (arena) limit += arena.kind === 'maze' ? 32 : Math.ceil(8 + arena.balloons.length * 1.6);   // 풍선 모으기·미로 찾는 만큼
  // 🎈 물길 풍선: 레벨 3~59 중 4의 배수가 아닌 레벨. 물 위에 떠 있는 풍선을 건드리면 하늘로 날아가고 🪙+1
  //    다른 배치를 바꾸지 않게 따로 rng · 모든 배치가 끝난 뒤 빈 곳에 (물새·코인·장애물과 떨어지게)
  const trackBalloons = [];
  if ((!RACE && levelNo >= 3 && levelNo % 3 === 0 && !babies.length && levelNo < LEVELS.length) || (RACE && !COINR && !WAVR && !SLED && RACE > 1)) {   // 🪷 연꽃 미션이 있는 레벨에만 (3의 배수 · 아기 오리 없는 레벨) + 🏁 레이스 3·5
    const trng = mulberry(levelNo * 271 + 59 + RACE * 7), cnt = RACE ? 6 + RACE / 2 | 0 : 5 + Math.floor(levelNo / 15);   // 3~14: 5개 … 45~59: 8개 · 레이스 3: 7개 · 5: 8개
    const taken = [...objIdx, ...coins.map(c => c.idx), ...busy, ...swimBirds.map(b => b.i)];
    const okB = i => {
      for (let k = i - 10; k <= i + 10; k++) { const q = samples[k]; if (!q || q.fall || q.ramp || q.gap || q.fork || q.lift || q.land || q.slide || q.stone || q.pool || q.loopZone || q.island || q.jet || q.rail || q.epi || q.race || q.cliff || q.hop || q.lf || q.ih > 0.02 || q.wz || q.wd || q.gt || q.sd) return false; }
      return samples[i].w > 1.0 && taken.every(o => Math.abs(o - i) > 9);
    };
    for (let j = 0; j < cnt; j++) {
      const base = Math.round(50 + (NP - 130) * (j + 0.2 + trng() * 0.6) / cnt);
      let at = -1;
      for (let k = 0; k < 120 && at < 0; k++) { const i = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3; if (i > 30 && i < NP - 60 && okB(i)) at = i; }
      if (at < 0) continue;
      taken.push(at);
      const s = samples[at], lat = (trng() - 0.5) * 2 * Math.max(0, s.w - 0.55);
      let { g: bg, buoy, petals, core } = makeLotus(biome.id === 'snow', trng);
      if (FROZEN) ({ g: bg, core } = makeBudSnowman()), petals = null, buoy = null;   // ⛄ 언 물길: 연꽃 대신 꾸며 줄 꼬마 눈사람 (연꽃은 rng 순서 때문에 만들고 버림)
      const x = s.x + s.nx * lat, z = s.z + s.nz * lat, y = s.y + (s.bank || 0) * lat;
      bg.position.set(x, y, z); group.add(bg);
      bg.rotation.y = trng() * 6.28; trackBalloons.push({ g: bg, buoy, petals, core, idx: at, x, y, z, ph: trng() * 6.28, up: false, t: 0 });
      if (!RACE && !FROZEN && levelNo >= BUG_FROM && theme !== 'night') {   // 🦋 봉오리 위에 앉은 나비: 피우면 팔랑팔랑 날아감 (도감 '나비')
        const bf = makeButterfly(j + levelNo); bf.position.set(0, 0.62, 0); bg.add(bf); trackBalloons[trackBalloons.length - 1].bf = bf;   // (makeButterfly 는 rng 를 안 씀: 다른 배치 그대로)
      }
    }
  }
  // 🪃 부메랑 미끄럼틀: U턴 구간(boom) 자리에 크게 휜 벽 + 벽 위 코인 (레이스는 놀이공원 미끄럼틀, 일반 레벨은 자연 바위 파도 벽)
  const booms = [], boomKs = def.pieces.filter(p => p.boom).map(p => p.bk || 1);   // bk: 크기 (1 = 보통, 레벨 10~30 은 작은 부메랑)
  for (const [a, b] of runs(samples, 'boom')) {
    const E = samples[a - 1], O = samples[Math.min(N - 1, b + 1)];
    const al = (O.x - E.x) * E.nx + (O.z - E.z) * E.nz, sg = Math.sign(al) || 1, Lw = Math.abs(al);
    const bk = boomKs[booms.length] || 1;
    const B = { i0: a, i1: b, out: Math.min(N - 1, b + 1), x: E.x, y: E.y, z: E.z, tx: E.tx, tz: E.tz, nx: E.nx, nz: E.nz, sg, L: Lw, w: E.w, k: bk, rq: BOOM_RQ * bk, hm: BOOM_H * bk, ur: 0 };   // (🪃 양 끝을 U자로 말아 올린 옆 벽은 어색해서 없앰: 큰·작은·레이스 부메랑 모두)
    booms.push(B);
    const latA = -sg * (E.w + WALL_T + 0.2), latB = sg * (Lw + O.w + WALL_T + 0.2), lo0 = Math.min(latA, latB), hi0 = Math.max(latA, latB);
    const UXT = B.ur * Math.PI / 2 * 0.96, lo = lo0 - UXT, hi = hi0 + UXT;   // 양 끝을 U자로 둥글게 말아 올릴 만큼 더 넓게
    const prof = [];   // 단면: 앞 바닥(평평) → 사분원 벽
    for (let k = 0; k <= 3; k++) prof.push([-1.6 + k * 1.6 / 3, 0]);
    for (let k = 1; k <= 26; k++) { const ph = BOOM_TOP * k / 26; prof.push([B.rq * Math.sin(ph), B.rq * (1 - Math.cos(ph))]); }
    // 🪃 양 끝은 U자: 물길 바깥쪽부터 반지름 BOOM_UR 의 사분원으로 둥글게 솟아오름 (옆에서 보면 U 모양 골)
    const midU = (lo0 + hi0) / 2, innerU = (hi0 - lo0) / 2;
    const P3 = (lat, f, up, dy = 0) => {
      const dd = Math.abs(lat - midU) - innerU; let L2 = lat, U2 = 0;
      if (dd > 0 && B.ur > 0) { const aa = dd / B.ur; L2 = midU + Math.sign(lat - midU) * (innerU + B.ur * Math.sin(aa)); U2 = B.ur * (1 - Math.cos(aa)); }
      return [E.x + E.nx * L2 + E.tx * f, E.y + up + U2 + dy, E.z + E.nz * L2 + E.tz * f];
    };
    if (WAVR) {   // 🛝 (예전엔 코인 레이스도 놀이공원 미끄럼틀 → 이제 레이스 2·4 도 일반 레벨처럼 자연 바위 벽) 놀이공원 미끄럼틀 (줄무늬 벽 · 테두리 · 기둥 · 받침)
    { // 미끄럼 면 (줄무늬는 옆 방향으로 번갈아 → 길이 방향 띠)
      const C = 28, pos = [], uv = [], idx = [];
      prof.forEach(([f, up], r) => { for (let c = 0; c <= C; c++) { const lat = hi - (hi - lo) * c / C; pos.push(...P3(lat, f, up, -0.02)); uv.push((lat - lo) / 2.2, r / prof.length); }
        if (r) { const r0 = (r - 1) * (C + 1), r1 = r * (C + 1); for (let c = 0; c < C; c++) idx.push(r0 + c, r0 + c + 1, r1 + c, r0 + c + 1, r1 + c + 1, r1 + c); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, boomMat); m.receiveShadow = true; add(m);
      // 물이 살짝 흐르는 반짝이는 막 (아래쪽은 진하게, 위로 갈수록 옅게)
      const pos2 = pos.map((v, j) => j % 3 === 1 ? v + 0.025 : v), g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g2.setIndex(idx); g2.computeVertexNormals();
      const film = new THREE.Mesh(g2, boomFilmMat); film.renderOrder = 2; add(film);
    }
    for (const lat of [lo, hi]) {   // 양옆 막이 (단면 모양 판) + 노란 테두리 관
      const pos = [], idx = [];
      prof.forEach(([f, up], r) => { pos.push(...P3(lat, f, up + 0.25), ...P3(lat, f, -BASE_D - 0.4)); if (r) { const k = (r - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); add(new THREE.Mesh(g, boomSideMat));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(prof.map(([f, up]) => new THREE.Vector3(...P3(lat, f, up + 0.25)))), 40, 0.09, 6), boomRimMat); add(tube);
    }
    { const [f, up] = prof[prof.length - 1];   // 꼭대기 테두리
      add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...P3(lo, f, up + 0.05)), new THREE.Vector3(...P3(hi, f, up + 0.05))), 4, 0.11, 6), boomRimMat)); }
    { // 두 물길 사이 빈 곳을 막는 받침 (미끄럼틀 옆면부터 나오는 물길 옆면까지, 앞 바닥 뒤로 7만큼): 윗면은 나오는 물길 높이
      const la = sg * (E.w + WALL_T), lb = sg * (Lw - O.w - WALL_T), f0 = -7.5, f1 = -1.55, top = 0.32;
      const q4 = [P3(la, f0, top), P3(lb, f0, top), P3(lb, f1, top), P3(la, f1, top)], bot = q4.map(([x, y, z]) => [x, y - top - BASE_D, z]);
      const pos = [...q4.flat(), ...bot.flat()], idx = [0, 1, 2, 0, 2, 3, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      add(new THREE.Mesh(g, boomDeckMat));
      for (let k = 0; k < 3; k++) {   // 받침 위 화분 (빈 데크가 심심하지 않게)
        const [x, y, z] = P3(lerp(la, lb, 0.5), f0 + 1.2 + k * 2.1, top), pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.36, 10), toon(0xe9a26b)); pot.position.set(x, y + 0.18, z); add(pot);
        const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), toon(0x5fbf6a)); bush.position.set(x, y + 0.58, z); add(bush);
      }
    }
    for (let c = 0; c <= 3; c++) {   // 뒤쪽 기둥 (호수 바닥에서 벽 뒤까지)
      const lat = lo + (hi - lo) * c / 3, top = E.y + B.rq * (1 - Math.cos(BOOM_TOP * 0.8)), base = Math.min(E.y - BASE_D, LAKE_Y - 0.5);
      const [x, , z] = P3(lat, B.rq * Math.sin(BOOM_TOP * 0.8) + 0.35, 0);
      const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, top - base, 8), toon(0xe9e2d4)); pl.position.set(x, (top + base) / 2, z); pl.castShadow = true; add(pl);
    }
    { const base = Math.min(E.y - BASE_D, LAKE_Y - 0.5);   // 앞 바닥 밑 기둥
      for (const lat of [lo + 0.4, hi - 0.4]) { const [x, , z] = P3(lat, -0.8, 0); const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, E.y - BASE_D - base, 8), toon(0xe9e2d4)); pl.position.set(x, (E.y - BASE_D + base) / 2, z); add(pl); } }
    } else if (B.k < 0.5) buildTinyBoomPath(add, B, E, O, P3, chanMat(), samples);   // 🪃🪃 아주 작은 부메랑: 오리길 그대로
    else buildRockWave(add, B, E, O, prof, P3, lo, hi, biome.id);   // 🌊🪨 일반 레벨: 레벨 지형에 맞춘 자연 바위 파도 벽 + 흘러내리는 물
    // 🪙 벽 위 코인: 가운데 줄 높이 2.4 · 3.6 · 4.4 (빨리 들어가 높이 올라가야 위쪽 코인까지 먹음)
    for (const hh of [2.4, 3.6, 4.4].map(v => v * B.k)) {   // (작은 부메랑은 크기만큼 낮게)
      const p = boomPose(B, 0.5, hh, 0), m = new THREE.Mesh(coinGeo, coinMat), ol = new THREE.Mesh(coinGeo, coinOutlineMat); ol.scale.set(1.1, 1.1, 1.45); m.add(ol);
      m.position.set(p.x - B.tx * 0.35, p.y + 0.42, p.z - B.tz * 0.35); group.add(m);
      coins.push({ m, x: p.x, y: p.y, z: p.z, idx: a, lat: undefined, taken: false, boom: true });
    }
  }
  if (!RACE) limit += booms.filter(B => B.k < 0.5).length * 1.5;   // 🪃🪃 아주 작은 부메랑 줄줄이: 엘리베이터·벽 타는 만큼
  for (const [a, b] of [...runs(samples, 'bmIn'), ...runs(samples, 'fnIn')]) {   // 🪃🌪️ 들어가는 미끄럼틀
    if (WAVR) { add(ribbon(samples, a, b, s => s.w, -0.33, s => -s.w, -0.33, boomMat)); continue; }   // 🛝 레이스 6: 줄무늬 바닥 (코인 레이스 부메랑은 이제 자연 급류)
    // 🌊 일반 레벨: 바위 사이 가파른 급류 (하얀 물살 줄무늬가 쏟아져 내려감 + 양쪽 물가에 바위)
    { const st = ribbon(samples, a, b, s => s.w - 0.1, 0.05, s => -s.w + 0.1, 0.05, rapidMat, 1.4); st.renderOrder = 2; group.add(st); }   // (옅게: 진하면 물색이 하얗게 달라 보였음)
    const rr = mulberry(a * 7 + 3), col = (ROCK_PAL[biome.id] || ROCK_PAL.mountain).boulder;
    if (((booms.find(B => B.i0 === b + 1) || {}).k || 1) < 1) continue;   // 🪃 작은 부메랑: 옆 바위 없이 간소하게
    if (samples[b + 1] && samples[b + 1].fun && (samples[b + 1].fnRb || 9) < 3) continue;   // 🌪️ 아주 작은 깔때기도 바위 없이
    for (let k = a; k <= b; k += 5) for (const sg of [1, -1]) {
      const q = samples[k], lat = sg * (q.w + WALL_T + 0.25 + rr() * 0.3), m = new THREE.Mesh(bumpyRockGeo[(k + (sg > 0 ? 1 : 2)) % 4], toon(col));
      const sc = 0.35 + rr() * 0.3; m.scale.set(sc * 1.2, sc, sc); m.rotation.y = rr() * 6; m.position.set(q.x + q.nx * lat, q.y + WALL_H * 0.6, q.z + q.nz * lat); m.castShadow = true; add(m);
    }
  }
  // 🌪️ 깔때기 미끄럼틀: 가장자리에서 가운데 구멍으로 깊어지는 큰 그릇(파랑·연두 체크) + 흰 테두리 + 아래 관(구멍 → 나오는 물길) + 흰 기둥
  const funnels = [];
  for (const [a, b] of runs(samples, 'fun')) {
    const E = samples[a - 1], X = samples[Math.min(N - 1, b + 1)], rb = samples[a].fnRb, sg = samples[a].fnSg || 1;
    const F = { i0: a, i1: b, out: Math.min(N - 1, b + 1), cx: E.x + E.tx * rb, cz: E.z + E.tz * rb, yRim: E.y, yBot: E.y - FUN_DEP * Math.min(1, rb / 5.2), dep: FUN_DEP * Math.min(1, rb / 5.2), t1: FUN_T1 * (0.55 + 0.45 * Math.min(1, rb / 5.2)), rb, rh: FUN_RH, sg, tx: E.tx, tz: E.tz, nx: E.nx, nz: E.nz, yOut: X.y };
    funnels.push(F);
    const tiny = rb < 3;   // 🌪️ 아주 작은 깔때기: 바위 없이 오리길 그대로 (물 · 모래 · 나무 난간 고리 · 받침 기둥)
    const at = (r, th) => [F.cx + (F.tx * Math.cos(th) + F.nx * Math.sin(th)) * r, F.cz + (F.tz * Math.cos(th) + F.nz * Math.sin(th)) * r];
    // 🌊🪨 레벨 지형 색의 바위를 물이 깎아 만든 듯한 큰 소용돌이 웅덩이 (안쪽은 매끈, 가장자리는 울퉁불퉁) + 빙글빙글 흐르는 물 + 바깥은 땅까지 이어진 바위 둔덕
    const pal = ROCK_PAL[biome.id] || ROCK_PAL.mountain, rockMat = new THREE.MeshToonMaterial({ map: rockTex(biome.id), gradientMap: gradTex, side: THREE.DoubleSide });
    const rn = (r, th) => Math.sin(th * 5 + r * 1.3) * Math.cos(th * 3 - r * 0.7) + 0.5 * Math.sin(th * 11 + r * 2.1);
    const M = 24, K = 72, idx = [];
    for (let i = 1; i <= M; i++) { const r0 = (i - 1) * (K + 1), r1 = i * (K + 1); for (let k = 0; k < K; k++) idx.push(r0 + k, r1 + k, r0 + k + 1, r0 + k + 1, r1 + k, r1 + k + 1); }
    const bowlGeo = (lift, uvf) => {
      const pos = [], uv = [];
      for (let i = 0; i <= M; i++) { const r = F.rh + (F.rb - F.rh) * i / M;
        for (let k = 0; k <= K; k++) { const th = k / K * Math.PI * 2, [x, z] = at(r, th), rim = Math.max(0, (r / F.rb - 0.82) / 0.18);
          const y = funSurfY(F, r) + lift + (lift ? 0 : rn(r, th) * (0.025 + 0.22 * rim * rim));
          pos.push(x, y, z); uv.push(...uvf(r, th, y)); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    if (!tiny) { const m = new THREE.Mesh(bowlGeo(0, (r, th, y) => [th / (Math.PI * 2) * 9, (y - F.yBot) * 0.55]), rockMat); m.receiveShadow = true; add(m); }
    else { const m = new THREE.Mesh(bowlGeo(-0.3, () => [0, 0]), toon(0xf3e2b8, { side: THREE.DoubleSide })); m.receiveShadow = true; add(m); }   // 모래 바닥 (물길 바닥과 같은 색)   // 바위 그릇 (켜켜이 쌓인 결이 둥근 고리처럼)
    // 💧 물: 옅은 물빛 바탕 + 둘레로 돌며 가운데로 감기는 하얀 물결 (가장자리 바로 안쪽부터)
    { const w = tiny ? flatUp(new THREE.Mesh(bowlGeo(0.03, (r, th) => [0.3 + 0.4 * (r - F.rh) / (F.rb - F.rh), th / (Math.PI * 2) * 4]), chanMat()))   // (작은 깔때기: 물길과 같은 물빛)
        : new THREE.Mesh(bowlGeo(0.03, (r, th) => [0, 0]), FROZEN ? snowTrackMat : funWaterMat); w.renderOrder = 2; add(w); }
    { const f = new THREE.Mesh(bowlGeo(0.05, (r, th) => [th / (Math.PI * 2) * 6 - sg * r * 0.32, r * 0.42]), funFlowMat); f.renderOrder = 3; add(f); }
    F.churn = new THREE.Mesh(new THREE.CircleGeometry(F.rh + 0.45, 28), new THREE.MeshBasicMaterial({ map: churnTex, transparent: true, opacity: 0.9, depthWrite: false }));   // 구멍으로 빨려 드는 하얀 거품
    F.churn.rotation.x = -Math.PI / 2; F.churn.position.set(F.cx, F.yBot + 0.07, F.cz); F.churn.renderOrder = 4; add(F.churn);
    { const hole = new THREE.Mesh(new THREE.CylinderGeometry(F.rh, F.rh * 0.92, 0.4, 18, 1, true), toon(0x2c3a44, { side: THREE.DoubleSide })); hole.position.set(F.cx, F.yBot - 0.2, F.cz); add(hole); }   // 구멍 테두리 (짧은 바위 고리: 예전 긴 관은 아래 물줄기를 가렸음)
    { // 💧 구멍 아래 굴 안: 구멍에서 물줄기가 쏟아져 아래 물길로 이어짐 (예전엔 구멍 관만 허공에 떠 있고 굴 안이 비어 보였음)
      const top = F.yBot - 0.05, bot = X.y + 0.02, fh = Math.max(0.3, top - bot);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(F.rh * 0.7, F.rh * 0.95, fh, 18, 1, true), fallMat); col.position.set(F.cx, bot + fh / 2, F.cz); col.renderOrder = 3; group.add(col);
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(F.rh * 0.45, F.rh * 0.6, fh, 14, 1, true), cascadeMat2); inner.position.copy(col.position); inner.renderOrder = 3; group.add(inner);
      const dx = X.x - F.cx, dz = X.z - F.cz, L = Math.hypot(dx, dz) + 0.6, W2 = X.w * 2 + 0.3;   // 물줄기 밑 → 나오는 물길까지 물 바닥
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(W2, L), chanMat()); pool.rotation.order = 'YXZ'; pool.rotation.set(-Math.PI / 2, Math.atan2(dx, dz), 0);
      pool.position.set(F.cx + dx / 2 - F.tx * 0.3, bot, F.cz + dz / 2 - F.tz * 0.3); pool.renderOrder = 1; group.add(pool);
      if (tiny) buildFunOutPath(add, F, X);   // 🌪️ 아주 작은 깔때기: 떨어진 곳부터 바로 오리길 (모래 바닥 · 돌 받침 · 나무 난간)
      const foam = new THREE.Mesh(new THREE.CircleGeometry(F.rh * 1.5, 24), new THREE.MeshBasicMaterial({ map: churnTex, transparent: true, opacity: 0.85, depthWrite: false })); foam.rotation.x = -Math.PI / 2; foam.position.set(F.cx, bot + 0.03, F.cz); foam.renderOrder = 4; group.add(foam);   // 떨어지는 곳 하얀 물보라
    }
    const base = Math.min(F.yOut - BASE_D, LAKE_Y - 0.5);
    if (tiny) { buildFunRing(add, F, E, base); buildFunJoin(add, F, E, chanMat()); continue; }   // 🌪️ 아주 작은 깔때기: 나무 난간 고리 + 받침 기둥만 (바위 둔덕·돌·덤불 없음)
    // 바깥 바위 둔덕: 가장자리에서 땅까지. 물길이 나오는 쪽은 굴 입구처럼 물길 위로 높게 남겨 둠
    { const RR = [0, 0.45, 1.3, 2.4, 3.8], pos = [], uv = [], id2 = [], K2 = 72;
      RR.forEach((dr, i) => { for (let k = 0; k <= K2; k++) {
        const th = k / K2 * Math.PI * 2, ex = Math.max(0, (Math.cos(th) - 0.72) / 0.28), r = F.rb + 0.02 + dr * (1 - 0.55 * ex);
        let y = i === 0 ? F.yRim + 0.12 : i === 1 ? F.yRim + 0.02 : lerp(F.yRim - 0.6, base, (i - 1) / (RR.length - 2)) ** 1;
        if (i >= 2) y = Math.max(y, lerp(y, F.yOut + 1.55, Math.min(1, ex * 1.6)));   // 물길이 나오는 쪽: 굴 천장
        y += i > 0 && i < RR.length - 1 ? rn(r, th * 1.3) * 0.25 : 0;
        const [x, z] = at(r, th); pos.push(x, y, z); uv.push(th / (Math.PI * 2) * 10, (F.yRim - y) * 0.45); }
        if (i) { const r0 = (i - 1) * (K2 + 1), r1 = i * (K2 + 1); for (let k = 0; k < K2; k++) id2.push(r0 + k, r0 + k + 1, r1 + k, r0 + k + 1, r1 + k + 1, r1 + k); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id2); g.computeVertexNormals();
      const m = new THREE.Mesh(g, rockMat); m.receiveShadow = true; m.castShadow = true; add(m);
    }
    // 🪨🌿 가장자리 큰 돌·덤불 (미끄럼틀이 들어오는 자리는 비움) + 굴 입구 양옆·위 바위
    const rr = mulberry(a * 13 + 7), boulder = toon(pal.boulder), bushM = toon(pal.bush), dk = rb < 3 ? 0.7 : 1;   // dk: 가장자리 돌·덤불 크기 (아주 작은 깔때기는 작게)
    const stone = (x, y, z, sc) => { sc *= dk; const m = new THREE.Mesh(bumpyRockGeo[(rr() * 4) | 0], boulder); m.scale.set(sc * (1 + rr() * 0.4), sc * (0.75 + rr() * 0.3), sc * (1 + rr() * 0.3)); m.rotation.y = rr() * 6; m.position.set(x, y, z); m.castShadow = true; add(m); };
    const bush = (x, y, z, sc) => { sc *= dk; const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), bushM); m.scale.set(sc, sc * 0.8, sc); m.position.set(x, y + sc * 0.45, z); add(m); };
    for (let k = 0; k < 16; k++) {
      const th = Math.PI + 0.55 + k / 15 * (Math.PI * 2 - 1.1) + (rr() - 0.5) * 0.15, [x, z] = at(F.rb + 0.55 * dk + rr() * 0.4 * dk, th);
      if (k % 3 === 1) bush(x, F.yRim - 0.05, z, 0.45 + rr() * 0.3); else stone(x, F.yRim + 0.05, z, 0.45 + rr() * 0.4);
    }
    for (let k = 0; k < 7; k++) { const th = rr() * Math.PI * 2; if (Math.cos(th) > 0.6) continue; const [x, z] = at(F.rb + 1.6 + rr() * 1.4, th); if (rr() < 0.5) bush(x, lerp(F.yRim - 0.6, base, 0.3), z, 0.5 + rr() * 0.3); }
    { const ox = X.x - F.tx * 0.6, oz = X.z - F.tz * 0.6;   // 굴 입구: 물길 양옆 큰 돌 + 위 돌
      for (const sd of [-1, 1]) for (let j = 0; j < 2; j++) stone(ox + X.nx * sd * (X.w + 0.55 + j * 0.5), X.y + 0.3 + j * 0.6, oz + X.nz * sd * (X.w + 0.55 + j * 0.5), 0.6 + rr() * 0.3);
    }
  }
  // ⤵️ 한쪽만 쑥 꺼지는 짧은 구간 (레벨 7~58 중 3으로 나눠 1이 남는 레벨, 31~ 는 2곳): 곧은 물길의 한쪽 반이 아주 짧게 쑥 내려갔다가 다시 올라옴
  //    (가운데 벽 없이 물 표면이 옆으로 부드럽게 기울어 내려감. 내려갈 땐 살짝 빨라도 올라올 때 물살이 약해 조금 느려짐 → 반대쪽으로 비켜 가면 손해 없음)
  //    자리는 위(dipPick)에서 장애물보다 먼저 골라 둠. 여기선 물·모래·바닥을 꺼진 모양으로 바꿔 끼움 (구간 안 코인만 치움)
  const dips = [];
  if (dipPick.length) {
    for (const { i0, i1, side } of dipPick) {
      for (let k = coins.length - 1; k >= 0; k--) if (coins[k].idx >= i0 - 3 && coins[k].idx <= i1 + 3) { coins[k].m.parent.remove(coins[k].m); coins.splice(k, 1); }
      const run = waterRuns.find(r => r.sand && r.a <= i0 && r.b >= i1), wm = run.m.material;
      for (const o of [run.m, run.sand, run.base]) { group.remove(o); o.geometry.dispose(); }
      const strip = (yOff, mat, isW) => {   // 옆으로 여러 칸 나눈 띠 (꺼지는 쪽은 dipY 만큼 내려감) · 감김 순서는 ribbon 과 같게 (왼쪽 → 오른쪽)
        const C = 12, pos = [], uv = [], idx = [];
        for (let k = i0; k <= i1; k++) {
          const q = samples[k];
          for (let c = 0; c <= C; c++) { const lat = q.w * (1 - 2 * c / C); pos.push(q.x + q.nx * lat, q.y + yOff + dipY(q, lat), q.z + q.nz * lat); uv.push(c / C, q.d / 4); }
          if (k > i0) { const r0 = (k - 1 - i0) * (C + 1), r1 = r0 + C + 1; for (let c = 0; c < C; c++) idx.push(r0 + c, r0 + c + 1, r1 + c, r0 + c + 1, r1 + c + 1, r1 + c); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat); return add(isW ? flatUp(m) : m);   // (물은 다른 물길과 같은 색으로: 기울기대로 음영을 주면 꺼진 곳만 얼룩처럼 어두웠음)
      };
      const pre = { a: run.a, b: i0, pa: run.pa ?? run.a, patch: run.patch }, post = { a: i1, b: run.b, pa: run.pa ?? run.a, patch: run.patch };   // 앞·뒤 남은 구간 (같은 구간에 두 곳이 오면 다음 것이 이어서 씀)
      for (const [y, mat, isW, key] of [[0.02, wm, true, 'm'], [-0.35, sandMat, false, 'sand'], [-BASE_D, stoneMat(), false, 'base']]) {
        const put = m => add(isW ? flatUp(m) : m);
        if (i0 > run.a) pre[key] = put(ribbon(samples, run.a, i0, q => q.w, y, q => -q.w, y, mat, isW ? 4 : undefined));
        if (i1 < run.b) post[key] = put(ribbon(samples, i1, run.b, q => q.w, y, q => -q.w, y, mat, isW ? 4 : undefined));
        strip(y, mat, isW);
      }
      waterRuns.splice(waterRuns.indexOf(run), 1, ...[pre, post].filter(r => r.b > r.a));
      add(ribbon(samples, i0, i1, q => side * q.w, -BASE_D, q => side * q.w, q => -BASE_D + q.sdz, stoneMat()));   // 내려간 만큼 바깥 돌벽도 아래로
      if (run.patch) {   // 짙은 물 얼룩도 같이 내림
        const pp = run.patch.geometry.attributes.position;
        for (let k = i0; k <= i1; k++) for (let c = 0; c <= 8; c++) { const r = (k - (run.pa ?? run.a)) * 9 + c; pp.setY(r, pp.getY(r) + dipY(samples[k], (c / 8 * 2 - 1) * samples[k].w)); }
        pp.needsUpdate = true;
        // 꺼진 구간에선 얼룩을 서서히 지움: 얼룩(8칸)과 꺼진 물(12칸)의 기울어진 면이 서로 어긋나 얼룩이 물 위아래로 들락날락하며 톱니 모양 짙은 띠로 보였음
        const fa = run.patch.geometry.attributes.fade, pa0 = run.pa ?? run.a, R = 10;
        for (let k = i0 - R; k <= i1 + R; k++) {
          const row = k - pa0; if (row < 0 || (row + 1) * 9 > fa.count) continue;
          const f = k < i0 ? (i0 - k) / R : k > i1 ? (k - i1) / R : 0;
          for (let c = 0; c <= 8; c++) fa.setX(row * 9 + c, fa.getX(row * 9 + c) * smooth01(f));
        }
        fa.needsUpdate = true;
      }
      // 💦 꺼지는 쪽 물살: 하얀 물결 줄무늬 (쑥 미끄러지는 느낌)
      const dS = samples.map((q, k) => k >= i0 && k <= i1 ? Object.assign({}, q, { y: q.y + (q.sdz || 0) }) : q);
      { const st = ribbon(dS, i0 + 2, i1 - 2, q => side * (q.w - 0.12), 0.05, q => side * q.w * 0.45, 0.05, cascadeMat2, 1.2); st.renderOrder = 3; add(st); }   // (하얀 물살 줄무늬: 예전엔 빠른 길 화살표 무늬라 화살표 옆 얼룩처럼 보였음)
      { // 🌊 꺼진 쪽 물빛: 깊이만큼 살짝 짙게 (곱하기 섞기 → 하양 = 그대로, 가장 깊은 곳 = 조금 짙은 파랑)
        const C = 12, pos = [], col = [], idx = [], deep = new THREE.Color(0.8, 0.86, 0.93);
        for (let k = i0; k <= i1; k++) {
          const q = samples[k];
          for (let c = 0; c <= C; c++) { const lat = q.w * (1 - 2 * c / C), dy = dipY(q, lat), f = clamp(-dy / DIP_DEPTH, 0, 1); pos.push(q.x + q.nx * lat, q.y + 0.035 + dy, q.z + q.nz * lat); const cc = new THREE.Color(1, 1, 1).lerp(deep, f); col.push(cc.r, cc.g, cc.b); }
          if (k > i0) { const r0 = (k - 1 - i0) * (C + 1), r1 = r0 + C + 1; for (let c = 0; c < C; c++) idx.push(r0 + c, r0 + c + 1, r1 + c, r0 + c + 1, r1 + c + 1, r1 + c); }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
        const m = new THREE.Mesh(g, dipShadeMat); m.renderOrder = 2; group.add(m);
      }
      for (let k = i0; k <= i1; k += 6) busy.push(k);
      dips.push({ i0, i1, side, d0: samples[i0].d, d1: samples[i1].d });
    }
    limit += dips.length * 0.5;   // 꺼지는 쪽으로 가면 조금 늦는 만큼
  }
  if (!RACE && levelNo >= 30) limit = Math.ceil(limit * 0.85 * 0.85);   // ⏱ 30~: 시간이 너무 많이 남아서 15% 줄이고 또 15% 더 줄임 (⭐시간 미션도 이 값 기준)
  // 🎯 새총 출발 (몇몇 레벨): 출발점 옆 아래 받침대에서 고무줄을 당겨 물길 위로 쏘아 올림
  const sling = !RACE && slingLevel(levelNo) ? buildSling(samples, add, biome.id === 'snow') : null;
  // 🎢 코스 중간 롤러코스터 (몇몇 레벨): 곧은 물길의 정거장 수레에 타면 옆으로 크게 돌아 앞쪽 물길에 내려 줌 (자동)
  const coaster = !RACE && (coasterLevel(levelNo) || tubeSlideLevel(levelNo)) ? buildCoaster(samples, add, levelNo, def, [...babies.map(b => b.idx), ...items.map(it => it.idx)], objIdx, (x, y, z, idx) => {   // 🪙 레일 위 코인 (타는 쪽 보상)
    const m = new THREE.Mesh(coinGeo, coinMat), ol = new THREE.Mesh(coinGeo, coinOutlineMat); ol.scale.set(1.1, 1.1, 1.45); m.add(ol);
    m.position.set(x, y + 0.6, z); m.castShadow = true; group.add(m); coins.push({ m, x, y, z, idx, taken: false });
  }) : null;
  if (coaster) {
    limit += coaster.extraT;
    if (coaster.merge) cutWall(coaster.merge.sg, coaster.merge.a, coaster.merge.b);   // 🛝 워터슬라이드가 옆에서 합류하는 자리의 난간을 엶
  }
  // 🧩 환경별 고유 장치 (11~59): 🌸초원 꽃 트램펄린 · ⛰️산 굴러오는 바위 · 🏜️협곡 낙석 · 🌲숲 거미줄 · ❄️눈 빙판
  //    다른 배치가 다 끝난 뒤, 따로 rng 로 자리를 고름 (기존 장애물·코인 자리는 그대로)
  const gim = { kind: null, list: [] };
  if (!RACE && levelNo >= 11 && levelNo < 60) {
    const gr = mulberry(levelNo * 1291 + 7), kind = { meadow: 'tramp', mountain: 'boulder', canyon: 'rockfall', forest: 'web', snow: 'ice' }[biome.id];
    if (kind) {
      gim.kind = kind;
      const nG = 2 + Math.floor(((levelNo - 1) % 10) / 3);   // 환경 안에서 2 → 5개로 늘어남
      const objs = [...logs, ...whirls, ...crabs, ...mills, ...fountains, ...boosts, ...frogs, ...bumpLogs];
      const plainG = q => q && !(q.fall || q.ramp || q.gap || q.fork || q.lift || q.land || q.slide || q.stone || q.pool || q.loopZone || q.island || q.jet || q.rail || q.epi || q.race || q.sd || q.cz || q.arena || q.fun || q.boom || q.wz || q.gt || q.cliff || q.ice);
      const gOk = (i, ahead, sp, walls) => {   // walls: 그 앞뒤 몇 칸(숫자)이 양쪽 난간이어야 함
        if (i < 60 || i + ahead > NP - 60) return false;
        for (let k = i - 14; k <= i + ahead; k++) { const q = samples[k]; if (!plainG(q) || (walls && k >= i - walls && k <= i + walls && !(q.wl && q.wr))) return false; }
        return objs.every(o => Math.abs(o.idx - i) > sp) && gravels.every(gv => i < gv.i0 - sp || i > gv.i1 + sp) && !nearCliff(i);
      };
      const others = [...babies.map(o => o.idx), ...items.map(o => o.idx), ...trackBalloons.map(o => o.idx)];
      const pickG = (count, gap, ok, straight = true) => {   // 코스에 고르게: 기준점 근처에서 조건 맞는 곳 (서로 gap 이상 떨어짐)
        const out = [];
        for (let j = 0; j < count; j++) {
          const base = Math.round(70 + (NP - 200) * (j + 0.5) / count);
          for (let k = 0; k < 240; k++) {
            const i = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2;
            if (out.every(o => Math.abs(o - i) >= gap) && others.every(o => Math.abs(o - i) > 10) && (!straight || straightAt(i)) && ok(i)) { out.push(i); busy.push(i); break; }
          }
        }
        return out;
      };
      const P3 = (q, lat, h) => new THREE.Vector3(q.x + q.nx * lat, q.y + (q.bank || 0) * lat + h, q.z + q.nz * lat);
      if (kind === 'tramp') {   // 🌸 물 위의 커다란 꽃: 밟으면 통~ 튀어 오름 (튀는 길에 코인 3개)
        const petalGeo = new THREE.SphereGeometry(0.3, 10, 6), petalA = toon(0xff9fc6), petalB = toon(0xffffff), mid = toon(0xffd84d), leaf = toon(0x5cb85c, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
        for (const i of pickG(nG, 50, i => gOk(i, 44, 10, false))) {
          const q = samples[i], lat = [-1, 0, 1][Math.floor(gr() * 3)] * Math.max(0, q.w - 0.95), c = P3(q, lat, 0);
          const g = new THREE.Group(); g.position.copy(c); g.rotation.y = gr() * 6.28;
          const lf = new THREE.Mesh(new THREE.CircleGeometry(0.9, 18), leaf); lf.rotation.x = -Math.PI / 2; lf.position.y = 0.05; lf.renderOrder = 2; g.add(lf);
          const top = new THREE.Group(); g.add(top);
          for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, pm = new THREE.Mesh(petalGeo, k % 2 ? petalB : petalA); pm.scale.set(0.62, 0.22, 1); pm.position.set(Math.sin(a) * 0.45, 0.14, Math.cos(a) * 0.45); pm.rotation.y = a; top.add(pm); }
          const ctr = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.14, 14), mid); ctr.position.y = 0.2; top.add(ctr);
          g.traverse(m => { if (m.isMesh) m.castShadow = true; }); group.add(g);
          const vF = Math.max(4.4, def.flow * 1.9), VY = 5.8;   // 튀어 오르는 빠르기 (코인 길도 이걸로)
          for (const tt of [0.22, 0.4, 0.58]) {
            const ah = vF * tt, hh = VY * tt - JUMP_G / 2 * tt * tt; let k = i; while (k < N - 1 && samples[k].d < q.d + ah) k++;
            const qq = samples[k], cp = P3(qq, lat, hh), m = new THREE.Mesh(coinGeo, coinMat), ol = new THREE.Mesh(coinGeo, coinOutlineMat);
            ol.scale.set(1.1, 1.1, 1.45); m.add(ol); m.position.set(cp.x, cp.y + 0.6, cp.z); m.castShadow = true; group.add(m);
            coins.push({ m, x: cp.x, y: cp.y, z: cp.z, idx: k, lat, taken: false });
          }
          gim.list.push({ g, top, idx: i, d: q.d, lat, x: c.x, y: c.y, z: c.z, R: 0.8, sq: 0, vF, VY });
        }
      } else if (kind === 'boulder') {   // ⛰️ 물길 옆 바위 산비탈(아래 호수까지 이어짐) 꼭대기에서 바위가 흔들흔들 → 비탈을 굴러 내려와 물길을 가로지름
        const rockMat = toon(0x9c948a), slopeMat = toon(0x8f8577), topMat = toon(0x7fa860), rockGeo = new THREE.DodecahedronGeometry(0.46, 1), pileGeo = new THREE.DodecahedronGeometry(0.4, 0);
        const SL = { in: 0.3, out: 4.0, hIn: WALL_H + 0.06, hOut: 3.0, len: 3.4 };   // 비탈: 난간 바로 바깥 ~ 바깥 4칸, 높이 난간 위 → 3
        const slopeFree = (i, side) => {   // 비탈 자리(바깥쪽 4칸, 아래로 호수까지)에 다른 물길이 지나가면 안 됨
          const q = samples[i];
          for (let j = 0; j < N; j += 2) {
            if (Math.abs(j - i) < 40) continue;
            const o = samples[j]; if (o.y > q.y + SL.hOut + 2) continue;
            for (const u of [1.2, 2.4, 3.6]) { const c = P3(q, side * (q.w + u), 0); if (Math.hypot(o.x - c.x, o.z - c.z) < o.w + 1.6) return false; }
          }
          return true;
        };
        for (const i of pickG(nG, 50, i => gOk(i, 12, 9, 6) && (slopeFree(i, 1) || slopeFree(i, -1)))) {
          const q = samples[i], side = slopeFree(i, 1) && (gr() < 0.5 || !slopeFree(i, -1)) ? 1 : -1, per = 3.4 + gr() * 1.4;
          // 비탈 덩어리: 상자의 8 꼭짓점을 (바깥 u, 높이, 앞뒤 a)로 옮겨 만듦 (윗면은 물길 쪽으로 기울어짐)
          const geo = new THREE.BoxGeometry(1, 1, 1, 4, 1, 3), pa = geo.attributes.position, T = new THREE.Vector3(q.tx, 0, q.tz).normalize();
          for (let k = 0; k < pa.count; k++) {
            const fx = pa.getX(k) + 0.5, top = pa.getY(k) > 0, fz = pa.getZ(k);
            const u = q.w + SL.in + (SL.out - SL.in) * fx, bulge = 1 + 0.12 * Math.sin(fx * 3.1) * (top ? 0 : 1);
            const h = top ? SL.hIn + (SL.hOut - SL.hIn) * fx + Math.sin(fx * 7 + fz * 5) * 0.08 * fx : LAKE_Y - q.y - 0.3;
            const c = P3(q, side * u * (top ? 1 : bulge), 0); c.y = q.y + h; c.addScaledVector(T, fz * SL.len * (top ? 1 : 1.25));
            pa.setXYZ(k, c.x, c.y, c.z);
          }
          { // 상자를 한쪽으로 뒤집어 옮기면(왼쪽 비탈) 면이 안쪽을 보게 돼 속이 비쳐 보였음 → 윗면이 위를 보도록 감김 순서를 맞춤
            const ix = geo.index, p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
            let up = 0;
            for (let t = 0; t < ix.count; t += 3) {
              p0.fromBufferAttribute(pa, ix.getX(t)); p1.fromBufferAttribute(pa, ix.getX(t + 1)); p2.fromBufferAttribute(pa, ix.getX(t + 2));
              const cy = (p0.y + p1.y + p2.y) / 3, n = p1.sub(p0).cross(p2.sub(p0));   // 면 가운데 높이 (빼기 전에 잼)
              if (cy > q.y + SL.hIn - 0.2) up += n.y;   // 윗면(높은 곳) 면들의 법선 합
            }
            if (up < 0) { for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t + 1); ix.setX(t + 1, ix.getX(t + 2)); ix.setX(t + 2, a); } ix.needsUpdate = true; }
          }
          geo.computeVertexNormals();
          const slope = new THREE.Mesh(geo, slopeMat); slope.castShadow = true; slope.receiveShadow = true; group.add(slope);
          const lip = new THREE.Mesh(new THREE.BoxGeometry(SL.len + 0.2, 0.18, 0.9), topMat);   // 꼭대기 풀 덮인 턱
          lip.position.copy(P3(q, side * (q.w + SL.out - 0.35), SL.hOut + 0.05)); lip.rotation.y = Math.atan2(q.tx, q.tz) + Math.PI / 2; group.add(lip);
          for (let k = 0; k < 4; k++) {   // 꼭대기에 기다리는 돌들
            const pm = new THREE.Mesh(pileGeo, rockMat), u = SL.out - 0.3 - gr() * 0.5, a2 = (k - 1.5) * 0.8;
            pm.position.copy(P3(q, side * (q.w + u), SL.hOut + 0.25)).addScaledVector(T, a2); pm.scale.setScalar(0.55 + gr() * 0.5); pm.rotation.set(gr() * 3, gr() * 3, gr() * 3); pm.castShadow = true; group.add(pm);
          }
          const nb = gr() < 0.5 ? 3 : 2, ms = [];   // 2~3개가 나란히 대기하다 0.55초 간격으로 연달아 굴러 내려옴
          for (let j = 0; j < nb; j++) { const m = new THREE.Mesh(rockGeo, rockMat); m.castShadow = true; m.visible = false; m.scale.setScalar(0.85 + gr() * 0.3); group.add(m); ms.push({ m, a: (j - (nb - 1) / 2) * 1.0, dl: j * 0.55, hitT: -9 }); }
          gim.list.push({ ms, idx: i, d: q.d, q, side, per: per + (nb - 1) * 0.55, off: gr() * per, R: 0.46, ph: -1, SL });
        }
        limit += gim.list.length * 0.8;
      } else if (kind === 'rockfall') {   // 🏜️ 떨어지는 것 구간: 💨 바람에 쓰러지는 버섯바위 기둥 · 🪨 절벽 낙석 · 🦅 대머리수리 뼈다귀를 구간마다 번갈아 (buildFallZone)
        const nZ = Math.max(2, nG - 1);
        pickG(nZ, 120, i => gOk(i, 90, 0, false), false).forEach((i, zi) => {
          gim.list.push(buildFallZone(samples, group, gr, P3, i, i + 84, ['spire', 'cliff', 'bird'][(levelNo + zi) % 3]));
          for (let k = i; k <= i + 84; k++) busy.push(k);
        });
        limit += gim.list.length * 2;
      } else if (kind === 'web') {   // 🌲 물길 일부(2/3)를 막은 거미줄: 걸리면 조이스틱을 좌우로 흔들어 끊음
        // 진짜 거미줄처럼: 삐뚤빼뚤한 틀 + 가운데(조금 위)에서 뻗은 방사줄 + 줄 사이를 잇는 나선줄(살짝 처짐) + 가지·난간에 붙은 고정줄 + 이슬
        const WEB_W = 512, WEB_H = 288;
        const webDraw = torn => canvasTex(WEB_W, WEB_H, (g2, w, h) => {
          g2.clearRect(0, 0, w, h);
          const rr = mulberry(torn ? 9137 : 4211), hub = { x: w * 0.5, y: h * 0.4 };
          const F = [];   // 틀: 9각형을 삐뚤게
          for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + k / 9 * Math.PI * 2 + (rr() - 0.5) * 0.35; F.push({ x: hub.x + Math.cos(a) * w * 0.39 * (0.86 + rr() * 0.2), y: hub.y + Math.sin(a) * h * 0.4 * (0.86 + rr() * 0.22) }); }
          const onFrame = t => { const n = F.length, f = t * n, k = Math.floor(f) % n, u = f - Math.floor(f), A = F[k], B = F[(k + 1) % n]; return { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u }; };
          const NR = 19, rad = []; for (let k = 0; k < NR; k++) rad.push(onFrame((k + rr() * 0.4) / NR));
          const anchors = [];   // 고정줄: 틀 → 가장자리 (위는 나뭇가지, 옆·아래는 난간·물)
          F.forEach(pt => { const dx = pt.x - hub.x, dy = pt.y - hub.y; let ex, ey; if (Math.abs(dy) * w > Math.abs(dx) * h) { ey = dy < 0 ? 0 : h; ex = pt.x + dx * 0.25; } else { ex = dx < 0 ? 0 : w; ey = pt.y + dy * 0.3; } anchors.push([pt, { x: clamp(ex, 0, w), y: clamp(ey, 0, h) }]); });
          const line = (a2, b2) => { g2.beginPath(); g2.moveTo(a2.x, a2.y); g2.lineTo(b2.x, b2.y); g2.stroke(); };
          const sag = (a2, b2, s2) => { const mx = (a2.x + b2.x) / 2, my = (a2.y + b2.y) / 2; g2.beginPath(); g2.moveTo(a2.x, a2.y); g2.quadraticCurveTo(mx + (hub.x - mx) * s2, my + (hub.y - my) * s2 + 3, b2.x, b2.y); g2.stroke(); };
          const pass = (wid, col) => {
            g2.lineWidth = wid; g2.strokeStyle = col; g2.lineCap = 'round';
            if (!torn) {
              anchors.forEach(([a2, b2]) => line(a2, b2));
              for (let k = 0; k < F.length; k++) line(F[k], F[(k + 1) % F.length]);
              rad.forEach(e => line(hub, e));
              for (let f = 0.16; f < 0.97; f += 0.052 + f * 0.012) {   // 나선(사실은 고리를 조금씩 키워 가며 이음)
                for (let k = 0; k < NR; k++) {
                  const f1 = f + 0.052 * k / NR, f2 = f + 0.052 * (k + 1) / NR, A = rad[k], B = rad[(k + 1) % NR];
                  if (f2 > 0.98) continue;
                  sag({ x: hub.x + (A.x - hub.x) * f1, y: hub.y + (A.y - hub.y) * f1 }, { x: hub.x + (B.x - hub.x) * f2, y: hub.y + (B.y - hub.y) * f2 }, 0.06);
                }
              }
            } else {   // 찢어진 뒤: 위(가지)에 남은 고정줄 몇 가닥 + 축 늘어진 조각들
              anchors.filter(([a2, b2]) => b2.y === 0).forEach(([a2, b2]) => { g2.beginPath(); g2.moveTo(b2.x, 0); g2.quadraticCurveTo(a2.x, a2.y * 0.6, a2.x + (rr() - 0.5) * 30, a2.y * 0.9 + 20); g2.stroke(); });
              for (let k = 0; k < 7; k++) { const x = w * (0.15 + 0.7 * rr()), L = h * (0.25 + rr() * 0.45); g2.beginPath(); g2.moveTo(x, 0); g2.bezierCurveTo(x + 18, L * 0.3, x - 18, L * 0.7, x + (rr() - 0.5) * 24, L); g2.stroke(); }
              for (let k = 0; k < 4; k++) { const x = w * (0.2 + 0.6 * rr()), y = h * (0.12 + rr() * 0.2); sag({ x, y }, { x: x + 40 + rr() * 40, y: y + 10 }, 0.1); }
            }
          };
          pass(4.2, 'rgba(25,30,40,0.30)');     // 그늘 (밝은 물 위에서도 보이게)
          pass(1.7, 'rgba(255,255,255,0.95)');  // 실
          if (!torn) {   // 이슬 방울 + 가운데 촘촘한 부분
            for (let k = 0; k < 34; k++) { const e = rad[Math.floor(rr() * NR)], f = 0.2 + rr() * 0.75, x = hub.x + (e.x - hub.x) * f, y = hub.y + (e.y - hub.y) * f; g2.fillStyle = 'rgba(255,255,255,0.95)'; g2.beginPath(); g2.arc(x, y, 1.6 + rr() * 1.8, 0, Math.PI * 2); g2.fill(); g2.fillStyle = 'rgba(160,210,255,0.8)'; g2.beginPath(); g2.arc(x - 0.6, y - 0.6, 0.8, 0, Math.PI * 2); g2.fill(); }
            g2.fillStyle = 'rgba(255,255,255,0.55)'; g2.beginPath(); g2.arc(hub.x, hub.y, 9, 0, Math.PI * 2); g2.fill();
          }
        });
        const webMat = new THREE.MeshBasicMaterial({ map: webDraw(false), transparent: true, side: THREE.DoubleSide, depthWrite: false });
        const tornMat = new THREE.MeshBasicMaterial({ map: webDraw(true), transparent: true, side: THREE.DoubleSide, depthWrite: false });
        const branchMat = toon(0x6b4423), leafMat = toon(0x4f8f3a), spBody = toon(0x2b2420), spLeg = toon(0x1c1714), threadMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
        for (const i of pickG(nG, 50, i => gOk(i, 20, 10, 0))) {
          const q = samples[i], W = q.w * 0.95, off = (gr() < 0.5 ? -1 : 1) * (q.w - W / 2), H = 1.42;   // 한쪽 절반만 막음 → 반대쪽으로 피해 갈 수 있음
          const g = new THREE.Group(); g.position.copy(P3(q, off, 0)); g.rotation.y = Math.atan2(q.tx, q.tz);
          const plane = new THREE.PlaneGeometry(W, H), web = new THREE.Mesh(plane, webMat); web.position.y = H / 2 - 0.02; web.renderOrder = 4; g.add(web);
          const torn = new THREE.Mesh(plane, tornMat); torn.position.y = H / 2 - 0.02; torn.renderOrder = 4; torn.visible = false; g.add(torn);
          // 🪵 벽 쪽 물길 바닥에 박힌 나무 말뚝 하나 + 거기서 물길 가운데 쪽으로 뻗은 나뭇가지 (거미줄은 가지에 매달림; 물 가운데 말뚝은 없음)
          const sw = Math.sign(off) || 1, top = H + 0.12, bot = -0.95;
          const xs = [clamp(off + sw * (W / 2 + 0.3), -q.w + 0.16, q.w - 0.16) - off, -sw * (W / 2 + 0.12)].sort((a, b) => a - b);   // [말뚝 자리, 가지 끝] (작은 쪽부터)
          for (const x of [xs[sw > 0 ? 1 : 0]]) {
            const st = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, top - bot, 8), branchMat); st.position.set(x, (top + bot) / 2, 0); st.rotation.z = -Math.sign(x) * 0.05; st.castShadow = true; g.add(st);
            const knot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 5), branchMat); knot.position.set(x, top, 0); g.add(knot);
            const moss = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), leafMat); moss.scale.set(1.3, 0.5, 1.3); moss.position.set(x, 0.3, 0.04); g.add(moss);
            const rip = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.24, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false })); rip.rotation.x = -Math.PI / 2; rip.position.set(x, 0.05, 0); g.add(rip);   // 말뚝 둘레 물결
          }
          const span = xs[1] - xs[0] + 0.5;
          const br = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, span, 7), branchMat); br.rotation.z = Math.PI / 2 + sw * 0.04; br.position.set((xs[0] + xs[1]) / 2, top + 0.02, 0); br.castShadow = true; g.add(br);   // 말뚝에서 가운데 쪽으로 뻗은 나뭇가지 (끝이 살짝 처짐)
          const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.45, 6), branchMat); twig.position.set(-sw * (W / 2 - 0.05), top + 0.12, 0.02); twig.rotation.z = -sw * 0.7; g.add(twig);   // 가지 끝 잔가지
          for (let k = 0; k < 5; k++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), leafMat); lf.scale.set(1.3, 0.45, 0.8); lf.position.set((xs[0] + xs[1]) / 2 + (k / 4 - 0.5) * span * 0.9, H + 0.22 + (k % 2) * 0.05, (k % 2 ? 0.08 : -0.08)); lf.rotation.y = k; g.add(lf); }
          // 🕷️ 거미: 몸통 + 머리 + 다리 8개, 가지에서 내려온 실에 매달림
          const spider = new THREE.Group(), ab = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), spBody); ab.scale.set(1, 0.9, 1.2); ab.position.y = 0.02; spider.add(ab);
          const hd = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), spBody); hd.position.set(0, -0.06, 0.13); spider.add(hd);
          for (let k = 0; k < 2; k++) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff })); e.position.set((k ? 1 : -1) * 0.03, -0.03, 0.19); spider.add(e); }
          const legGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4);
          for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) { const lg = new THREE.Mesh(legGeo, spLeg); lg.position.set(sd * 0.13, -0.02, 0.08 - k * 0.07); lg.rotation.z = sd * (1.0 + k * 0.08); lg.rotation.x = (k - 1.5) * 0.35; spider.add(lg); }
          const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 4), threadMat); g.add(thread);
          const sx = W * (0.18 + gr() * 0.2) * (gr() < 0.5 ? 1 : -1); spider.position.set(sx, 0.95, 0.03); g.add(spider);
          group.add(g);
          gim.list.push({ g, web, torn, spider, thread, sx, H, idx: i, d: q.d, lo: off - W / 2, hi: off + W / 2, isTorn: false });
        }
        limit += gim.list.length * 3;
      } else if (kind === 'ice') {   // ❄️ 얼어붙은 물: 미끄러워서 방향을 틀기 어렵고, 빠르기가 그대로 유지됨
        const iceTex = canvasTex(128, 256, (g2, w, h) => {
          const gr2 = g2.createLinearGradient(0, 0, w, 0); gr2.addColorStop(0, '#ffffff'); gr2.addColorStop(0.12, '#bfe3ff'); gr2.addColorStop(0.5, '#9fd2f7'); gr2.addColorStop(0.88, '#bfe3ff'); gr2.addColorStop(1, '#ffffff');
          g2.fillStyle = gr2; g2.fillRect(0, 0, w, h);   // 가장자리는 하얀 서리, 가운데는 파란 얼음
          for (let k = 0; k < 14; k++) { g2.strokeStyle = k % 3 ? 'rgba(255,255,255,0.95)' : 'rgba(70,130,190,0.7)'; g2.lineWidth = 1 + (k % 3); g2.beginPath(); let x = Math.random() * w, y = Math.random() * h; g2.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 50; g2.lineTo(x, y); } g2.stroke(); }
          for (let k = 0; k < 20; k++) { g2.fillStyle = 'rgba(255,255,255,0.7)'; g2.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
        });
        iceTex.wrapS = iceTex.wrapT = THREE.RepeatWrapping;
        const iceMat = new THREE.MeshBasicMaterial({ map: iceTex, transparent: true, opacity: 0.96, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
        const nI = Math.max(2, nG - 1), ice = pickG(nI, 90, i => gOk(i, 66, 0, 66), false);   // 난간 있는 곳 먼저, 모자라면 난간 없는 곳도 (더 아슬아슬)
        if (ice.length < nI) ice.push(...pickG(nI - ice.length, 90, i => gOk(i, 66, 0, 0) && ice.every(o => Math.abs(o - i) > 90), false));
        for (const i of ice) {
          const i1 = i + 60, E = 7;   // 본체는 양 끝 E칸 안쪽까지만 → 끝은 깨진 얼음 조각들로 덮음
          for (let k = i + E - 3; k <= i1 - E + 3; k++) samples[k].ice = true;   // (미끄러운 곳 = 보이는 빙판 본체)
          const m = flatUp(ribbon(samples, i + E, i1 - E, q => q.w, 0.04, q => -q.w, 0.04, iceMat, 3)); m.renderOrder = 2; group.add(m);
          // 🧊 깨진 얼음 조각(유빙): 본체 끝선을 큰 조각들이 겹쳐 가리고, 바깥(물 쪽)으로 갈수록 작고 드문드문
          const pos = [], uv = [], idx = [], floes = [];
          const floe = (q, lat, along, r, rot, y) => {
            const n = 5 + Math.floor(gr() * 3), base = pos.length / 3, cx = q.x + q.nx * lat + q.tx * along, cz = q.z + q.nz * lat + q.tz * along, cy = q.y + (q.bank || 0) * lat + y;
            pos.push(cx, cy, cz); uv.push(cx * 0.4, cz * 0.4);
            for (let k = 0; k < n; k++) { const a = rot + k / n * Math.PI * 2, rr = r * (0.7 + gr() * 0.45), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr; pos.push(x, cy, z); uv.push(x * 0.4, z * 0.4); idx.push(base, base + 1 + (k + 1) % n, base + 1 + k); }   // (위에서 보이게 감는 방향)
            floes.push({ base, n: n + 1, y: cy, ph: gr() * 6.28 });
          };
          for (const [edge, dir] of [[i + E, -1], [i1 - E, 1]]) {   // dir: 물 쪽 (본체 바깥)
            for (let k = 0; k < 26; k++) {
              const f = gr(), out = Math.pow(f, 1.4) * 4.2 - 0.9;   // 본체 안쪽 0.9 ~ 바깥 3.3 (안쪽에 많이)
              const j = clamp(edge + Math.round(dir * out / 0.25), 0, N - 1), q = samples[j];
              const r = Math.max(0.18, 0.75 - Math.max(0, out) * 0.16) * (0.7 + gr() * 0.5);
              if (out > 0.5 && gr() < out / 4.5) continue;   // 멀수록 드문드문
              const lat = (gr() * 2 - 1) * Math.max(0, q.w - r * 0.7);
              floe(q, lat, 0, r, gr() * 6.28, 0.045 + gr() * 0.006);
            }
          }
          const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fg.setIndex(idx);
          const fm = new THREE.Mesh(fg, iceMat); fm.renderOrder = 2; group.add(fm);
          gim.list.push({ i0: i, i1, d0: samples[i].d, d1: samples[i1].d, fm, floes, m });
          for (let k = i; k <= i1; k++) busy.push(k);
        }
      }
    }
  }
  if (FROZEN) {   // ❄️ 언 물길: 옆바람 구역·빙판(전부 눈이라 겹침)은 만든 뒤 뺌 (rng 순서는 그대로)
    for (const w of winds) { for (let k = w.i0; k <= w.i1; k++) samples[k].wd = 0; for (const sk of w.socks) group.remove(sk.parent); }
    winds.length = 0;
    if (gim.kind === 'ice') { for (const it of gim.list) { group.remove(it.m); group.remove(it.fm); for (let k = it.i0; k <= it.i1; k++) samples[k].ice = false; } gim.list.length = 0; gim.kind = null; }
  }
  // 👹 10단위 보스 레벨: 코스 뒷부분에서 보스가 오리 바로 뒤에서 나타나 쫓아옴
  //    시작 자리는 평범한 곧은 물길 (갈림길·루프·공터·깔때기·절벽 등은 다 지난 뒤가 좋음)
  let boss = null;
  if (!RACE && levelNo % 10 === 0) {
    const kind = { 10: 'catfish', 20: 'flood', 30: 'boulder', 40: 'eagle', 50: 'croc', 60: 'glacier' }[levelNo];   // (60: 예전 눈사태 → 굴러오는 거대 빙하 덩어리)
    const tricky = q => q.fork || q.island || q.loopZone || q.arena || q.fun || q.boom || q.cliff || q.pool || q.rail || q.cz || q.stone || q.hop;
    const calm = (a, b) => { for (let k = a; k <= b; k++) { const q = samples[k]; if (!q || tricky(q) || q.fall || q.gap || q.ramp || q.lift || q.slide) return false; } return true; };
    let lastT = 0; for (let k = 0; k < NP; k++) if (tricky(samples[k])) lastT = k;
    let i0 = Math.max(Math.floor(NP * 0.55), lastT + 40);
    if (i0 > NP - 150) i0 = Math.floor(NP * 0.55);   // (뒤쪽이 너무 짧으면 원래 자리에서)
    let tries = 0; while (tries++ < 200 && i0 < NP - 150 && !calm(i0 - 30, i0 + 12)) i0 += 2;   // 나타나는 곳은 평범한 물길
    if (kind && i0 < NP - 140) {
      boss = { kind, i0, d0: samples[i0].d, dEnd: samples[NP - 1].d, g: makeBossVisual(kind, samples[i0].w), knocked: [] };
      group.add(boss.g); boss.g.visible = false;
      {   // 🌊❄️🐟🐊 보스 구간의 물을 부풀 수 있는 물로 바꿔 끼움 (홍수·눈사태는 큰 파도, 물속 보스는 몸 둘레가 불룩 + 거품): 보스 구간의 물을 부풀 수 있는 물로 바꿔 끼움 (레이스 6 파도와 같은 방식)
        const z0 = Math.max(0, i0 - 70), z1 = Math.min(N - 1, NP + 6);
        boss.dense = [];
        for (const run of [...waterRuns]) {
          if (run.b < z0 || run.a > z1) continue;
          const a = Math.max(run.a, z0), b = Math.min(run.b, z1); if (b - a < 2) continue;
          const wm = run.m.material;
          group.remove(run.m); run.m.geometry.dispose(); waterRuns.splice(waterRuns.indexOf(run), 1);
          if (a > run.a) waterRuns.push({ a: run.a, b: a, m: add(flatUp(ribbon(samples, run.a, a, s => s.w, 0.02, s => -s.w, 0.02, wm, 4))) });
          const dm = add(denseWater(samples, a, b, wm)); dm.receiveShadow = true; boss.dense.push(dm);
          if (b < run.b) waterRuns.push({ a: b, b: run.b, m: add(flatUp(ribbon(samples, b, run.b, s => s.w, 0.02, s => -s.w, 0.02, wm, 4))) });
        }
      }
      // 🚪 결승 수문: 결승선 바로 앞. 오리가 지나가 들어가면 뒤에서 쾅 닫혀 보스가 부딪힘
      {
        const gi = Math.max(i0 + 20, NP - 9), q = samples[gi], gg = new THREE.Group(), wood = toon(0x8a5a32), dark = toon(0x3b3f46), red = toon(0xd9453a), W2 = q.w * 2 + 0.1;
        gg.position.set(q.x, q.y, q.z); gg.rotation.y = Math.atan2(q.tx, q.tz);
        for (const sd of [-1, 1]) { const po = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 3.1, 8), wood); po.position.set(sd * (q.w + 0.24), 0.65, 0); po.castShadow = true; gg.add(po); const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.3, 8), red); cap.position.set(sd * (q.w + 0.24), 2.35, 0); gg.add(cap); }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(W2 + 0.8, 0.24, 0.28), wood); beam.position.y = 2.1; beam.castShadow = true; gg.add(beam);
        const panel = new THREE.Group(); gg.add(panel);
        for (let k = 0; k < 5; k++) { const pl = new THREE.Mesh(new THREE.BoxGeometry(W2, 0.3, 0.16), wood); pl.position.y = -0.6 + k * 0.31; pl.castShadow = true; panel.add(pl); }
        for (const yy of [-0.45, 0.45]) { const band = new THREE.Mesh(new THREE.BoxGeometry(W2 + 0.02, 0.08, 0.2), dark); band.position.y = yy; panel.add(band); }
        for (let k = 0; k < 6; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(W2 / 6 - 0.02, 0.1, 0.18), k % 2 ? red : toon(0xffffff)); st.position.set(-W2 / 2 + (k + 0.5) * W2 / 6, 0.62, 0); panel.add(st); }   // 빨강·하양 경고 줄
        panel.position.y = 3.0;   // 평소엔 들어 올려져 있음
        group.add(gg);
        boss.gate = { gg, panel, d: q.d, x: q.x, y: q.y, z: q.z, tx: q.tx, tz: q.tz, w: q.w };
      }
      // 보스가 휩쓸 수 있는 장애물 (벽 보스는 날려 버리고, 물속 보스는 그 밑으로 잠수)
      boss.obs = [...logs, ...bumpLogs, ...crabs, ...fountains, ...mills, ...frogs, ...gates].filter(o => o.g && o.idx >= i0 - 60).map(o => ({ g: o.g, pad: o.pad, d: samples[Math.min(N - 1, o.idx)].d }));
      for (const it of gim.list) if (it.g && it.idx >= i0 - 60) boss.obs.push({ g: it.g, d: samples[it.idx].d });
      for (const o of boss.obs) { const bb = new THREE.Box3().setFromObject(o.g); o.top = bb.isEmpty() ? 0 : bb.max.y - o.g.position.y; }   // 장애물 높이 (매가 넘어갈 높이)
    }
  }
  if (sling) limit += 3;   // 🎯 새총을 5바퀴 돌리는 동안에도 시간이 흐르니 그만큼
  // 🎁 크리스마스 시즌: 코스 위에 선물 상자 3개 (닿으면 코인 +3). 따로 rng 를 쓰고 맨 마지막에 놓아서 다른 배치는 그대로
  const gifts = [];
  if (isXmas() && !RACE && levelNo >= 2) {
    const xr = mulberry(levelNo * 1777 + 13);
    const taken = [...objIdx, ...coins.map(c => c.idx), ...busy, ...swimBirds.map(b => b.i), ...trackBalloons.map(b => b.idx), ...babies.map(b => b.idx), ...items.map(it => it.idx), ...gim.list.map(it => it.idx)];
    if (clock) taken.push(clock.idx);
    if (boss) taken.push(boss.i0);
    for (let k = taken.length - 1; k >= 0; k--) if (!Number.isFinite(taken[k])) taken.splice(k, 1);   // (자리 번호가 없는 것은 빼기: 있으면 모든 자리가 막힘)
    const okG = i => {
      for (let k = i - 8; k <= i + 8; k++) { const q = samples[k]; if (!q || q.fall || q.ramp || q.gap || q.fork || q.lift || q.land || q.slide || q.stone || q.pool || q.loopZone || q.island || q.jet || q.rail || q.epi || q.race || q.cliff || q.hop || q.lf || q.ih > 0.02 || q.wz || q.gt || q.sd || q.arena || q.cz || q.boom || q.fun) return false; }
      return samples[i].w > 0.9 && taken.every(o => Math.abs(o - i) > 8);
    };
    const GIFT_COL = [[0xe8323c, 0xffe066], [0x2f9e5a, 0xe8323c], [0x4dabf7, 0xffffff]];
    for (let j = 0; j < 3; j++) {
      const base = Math.round(40 + (NP - 120) * (j + 0.25 + xr() * 0.5) / 3);
      let at = -1;
      for (let k = 0; k < 120 && at < 0; k++) { const i = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3; if (i > 30 && i < NP - 50 && okG(i)) at = i; }
      if (at < 0) continue;
      taken.push(at);
      const s = samples[at], lat = (xr() - 0.5) * 2 * Math.max(0, s.w - 0.6);
      const x = s.x + s.nx * lat, z = s.z + s.nz * lat, y = s.y + (s.bank || 0) * lat;
      const g = makePresent(...GIFT_COL[j], 1.15); g.position.set(x, y, z); group.add(g);
      gifts.push({ g, x, y, z, idx: at, ph: xr() * 6.28, got: false, t: 0 });
    }
  }
  // ❄️ 겨울(12~2월): 코스 위 눈송이 (모아서 겨울 한정 꾸미기로 바꿈). 따로 rng · 맨 마지막에 놓아서 다른 배치는 그대로
  //   보통 레벨 5개 · 눈썰매 레이스는 길을 따라 줄지어 많이
  const snowflakes = [];
  if (isWinter() && (!RACE || SLED) && levelNo >= 1) {
    const fr = mulberry(levelNo * 2203 + 17 + (SLED ? 991 : 0));
    const taken = [...objIdx, ...coins.map(c => c.idx), ...busy, ...gifts.map(g => g.idx), ...swimBirds.map(b => b.i), ...trackBalloons.map(b => b.idx), ...babies.map(b => b.idx), ...items.map(it => it.idx), ...gim.list.map(it => it.idx)].filter(Number.isFinite);
    if (clock) taken.push(clock.idx);
    if (boss) taken.push(boss.i0);
    const bad = q => !q || q.fall || q.gap || q.ramp || q.fork || q.lift || q.land || q.stone || q.pool || q.loopZone || q.island || q.rail || q.epi || q.cliff || q.hop || q.lf || q.ih > 0.02 || q.wz || q.gt || q.arena || q.cz || q.boom || q.fun;
    const put = (at, lat) => {
      const s = samples[at], x = s.x + s.nx * lat, z = s.z + s.nz * lat, y = s.y + (s.bank || 0) * lat + (SLED ? 0.25 : 0.45);
      const g = makeSnowflake(); g.position.set(x, y, z); group.add(g);
      snowflakes.push({ g, x, y, z, idx: at, ph: fr() * 6.28, got: false, t: 0 });
    };
    if (SLED) {   // 굽이마다 한 줄씩 (좌우로 살랑)
      for (let i = START_I + 40; i < N - 30; i += 52) {
        if ([0, 1, 2, 3].some(k => bad(samples[i + k * 4]))) continue;
        const sg = fr() < 0.5 ? 1 : -1;
        for (let k = 0; k < 3; k++) { const q = samples[i + k * 4]; put(i + k * 4, sg * (0.15 + 0.3 * k) * (q.w - 0.6)); }
      }
    } else {
      const okS = i => { for (let k = i - 6; k <= i + 6; k++) if (bad(samples[k])) return false; return samples[i].w > 0.9 && taken.every(o => Math.abs(o - i) > 6); };
      for (let j = 0; j < 5; j++) {
        const base = Math.round(40 + (NP - 110) * (j + 0.2 + fr() * 0.6) / 5);
        let at = -1;
        for (let k = 0; k < 120 && at < 0; k++) { const i = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3; if (i > 30 && i < NP - 40 && okS(i)) at = i; }
        if (at < 0) continue;
        taken.push(at);
        const s = samples[at]; put(at, (fr() - 0.5) * 2 * Math.max(0, s.w - 0.6));
      }
    }
  }
  // ❄️ 언 물길: 물에서만 말이 되는 것은 만든 뒤에 숨기고 뺌 (배치 순서·rng 는 그대로라 다른 배치가 안 바뀜)
  //   소용돌이·분수·꽃게·개구리(연잎)·헤엄치는 새는 없앰, 통나무는 눈 위에 가만히 (둥실 안 함)
  if (FROZEN) {
    for (const w of whirls) group.remove(w.m);
    for (const f of fountains) group.remove(f.g);
    for (const c of crabs) group.remove(c.g);
    for (const f of frogs) { group.remove(f.g); group.remove(f.pad); }
    for (const b of swimBirds) group.remove(b.g);
    whirls.length = 0; fountains.length = 0; crabs.length = 0; frogs.length = 0; swimBirds.length = 0;
    for (const L of logs) L.rock = true;
  }
  // 💧 물 위에 얹는 반투명 무늬(화살표·소용돌이·분수 물기둥)는 물보다 나중에 그림
  // (투명한 물길 덩어리와 거리 순서로 섞여 그려지면 물에 덮여 안 보이던 곳이 있었음)
  const overWater = new Set([boostMat, boostMatSparse, boostFadeMat, boostSparseFadeMat, whirlMat, fountainMat, fountainCoreMat, fountainBoilMat, fountainTopMat, fountainPoolMat]);
  for (const f of fountains) for (const r of f.ripples) overWater.add(r.m.material);
  group.traverse(o => { if (o.isMesh && overWater.has(o.material)) o.renderOrder = Math.max(o.renderOrder, 2); });
  return { epiD: epiI > 0 ? samples[epiI].d : null, sling, coaster, gim, boss, spring, startPond, carts, cliffSplash, gravels, loops, steam, theme, biome: biome.id, lakeStars, group, samples, total, family, homeAt, homeCtx, pondC, pond, arrive, falls, limit, babies, items, shieldWalls, logs, whirls, crabs, mills, bumpLogs, lakeY: LAKE_Y, clock, fountains, boosts, frogs, coins, limit0, targets, race, raceK: RACE, racers, gapArcs, rings, waves,
    coinRace: COINR, waveRace: WAVR, waveZones, winds, gates, dips, booms, funnels, arena, trackBalloons, backs, bumps, slowZones, bulbs: world_bulbs, swimBirds, gifts, snowflakes, sled: SLED, frozen: FROZEN,
    raceObs: RACE ? [...logs.map(L => ({ idx: L.idx, lo: L.lo, hi: L.hi })), ...(COINR || WAVR ? slowZones.map(z => ({ idx: z.i0, lo: z.lo, hi: z.hi })) : whirls.map(w => ({ idx: w.idx, lo: w.lat - w.R, hi: w.lat + w.R })))] : [] };
}

// =====================================================================
// 🎈🧩 공터 (levels.js 의 AR 조각): 길을 지나면 화면을 가득 채우는 넓은 네모 공터. 화면은 멈추고 오리만 자유롭게 움직임
//   공터 좌표: u = 입구에서 앞으로 (0 ~ A.D), v = 왼쪽이 + (입구 가운데 v = 0, 출구 가운데 v = sh)
//   balloon: 흐르는 물(lr 좌우로 번갈아 흐르는 띠 물살 / whirl 큰 회오리) 위 풍선을 모두 건드려 하늘로 날려 보내면 출구 문이 열림
//   maze   : 작은 미로 (출구는 처음부터 열려 있음, 막다른 길엔 코인)
// =====================================================================
const WHIRL_E = 1.9;   // 🌀 풍선 공터 회오리: 앞뒤(세로)로 이만큼 늘린 타원 → 길쭉한 공터를 거의 다 덮음
// 회오리 개수별 모양 (fk 'whirl' = 1개 · 'whirl2' · 'whirl3'): rv = 옆(가로) 반지름, E = 세로로 늘린 배수. 2개 이상이면 위아래로 나란히, 이웃끼리 반대로 돎(톱니처럼 맞물림)
const WHIRL_DIP = 0.5, WHIRL_DIP_R = 0.6;   // 🌀 회오리 가운데가 쑥 꺼진 깔때기: 깊이 · 꺼지는 범위(옆 반지름의 60%)
// 공터 물 표면 높이 (공터 바닥 기준). 회오리 가운데로 갈수록 깔때기처럼 내려감
function arenaSurfY(A, u, v) {
  let y = 0;
  if (A.wh) for (const W0 of A.wh) {
    const r = Math.hypot((u - W0.u) / W0.E, v - W0.v) / (W0.rv * WHIRL_DIP_R);
    if (r < 1) y = Math.min(y, -WHIRL_DIP * (1 - r) * (1 - r));
  }
  return y;
}
const WHIRL_SETS = { 1: { rv: 4.5, E: WHIRL_E }, 2: { rv: 4.2, E: 1.1 }, 3: { rv: 3.7, E: 0.88 } };
const MAZE_SPEED = 1.45;   // 🧩 미로 안에선 오리가 이만큼 더 힘차게 헤엄침 (미로가 커서 너무 오래 걸리지 않게)
const AR_WT = 0.3, HEDGE_T = 0.34, BALLOON_R = 0.95, BALLOON_S = 1.35;   // 풍선은 넓은 화면에서도 잘 보이게 크게
const BALLOON_COLS = [0xff6b81, 0xffc93c, 0x6bc5ff, 0x9b7bff, 0x6fdc8c, 0xff9f43, 0xff8fd8];
// 🎈 풍선 하나 (물 위에 떠 있는 작은 부표에 끈으로 묶임). 공터·물길 풍선이 같이 씀
// 🌬️ 바람에 흔들리는 풍선: 부표(물 위)를 축으로 좌우·앞뒤로 기우뚱 + 가끔 휙 부는 바람
function balloonSway(g, ph) {
  const t = elapsed, gust = 0.6 + 0.4 * Math.sin(t * 0.7 + ph * 0.5) * Math.sin(t * 0.31 + ph);
  g.rotation.z = (0.16 * Math.sin(t * 1.3 + ph) + 0.06 * Math.sin(t * 3.4 + ph * 2)) * (0.7 + gust * 0.6);
  g.rotation.x = 0.1 * Math.sin(t * 1.05 + ph + 1.3) + 0.04 * Math.sin(t * 2.9 + ph);
  g.rotation.y = 0.25 * Math.sin(t * 0.5 + ph);
}
// 🪷 물 위 연꽃 봉오리: 연잎 위에 꽃잎이 오므린 봉오리 → 오리가 닿으면 활짝 핌 (눈 레벨은 하얀 눈꽃 연꽃)
function makeLotus(snow, rr) {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20, 0.35, Math.PI * 2 - 0.7), toon(snow ? 0x7fb8a0 : 0x4fae5a, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  pad.rotation.x = -Math.PI / 2; pad.position.y = 0.05; pad.renderOrder = 2; g.add(pad);
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.62, 20, 1, 0.35, Math.PI * 2 - 0.7), toon(snow ? 0x5f9a84 : 0x3b8c46, { side: THREE.DoubleSide })); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.055; g.add(rim);
  const outer = toon(snow ? 0xf4f8ff : 0xff9fc3), inner = toon(snow ? 0xdcecff : 0xffc9dc), tip = toon(snow ? 0xbfd8ff : 0xff6fa3);
  const petalGeo = new THREE.SphereGeometry(0.15, 10, 8); petalGeo.translate(0, 0.15, 0);   // 밑동이 회전축 (위로 길쭉)
  const petals = [];
  for (let k = 0; k < 12; k++) {   // 바깥 6장 + 안쪽 6장
    const out = k < 6, a = (k + (out ? 0 : 0.5)) / 6 * Math.PI * 2;
    const pv = new THREE.Group(); pv.position.set(0, 0.08, 0); pv.rotation.order = 'YXZ'; pv.rotation.y = a; g.add(pv);   // (돌린 다음 바깥으로 젖힘)
    const pm = new THREE.Mesh(petalGeo, out ? outer : inner); pm.scale.set(out ? 0.95 : 0.8, out ? 2.2 : 1.9, 0.4); pm.position.z = out ? 0.05 : 0.03; pm.castShadow = true; pv.add(pm);
    const tp = new THREE.Mesh(sphLow, tip); tp.scale.set(0.05, 0.06, 0.03); tp.position.set(0, (out ? 0.66 : 0.56), out ? 0.07 : 0.05); pv.add(tp);   // 꽃잎 끝 진한 색
    petals.push({ pv, out, jit: (rr() - 0.5) * 0.12 });
  }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.08, 12), toon(0xffd84d)); core.position.y = 0.16; core.visible = false; g.add(core);   // 노란 꽃술 (피면 보임)
  for (let k = 0; k < 7; k++) { const d = new THREE.Mesh(sphLow, toon(0xf2a900)); d.scale.setScalar(0.022); const a = k / 7 * Math.PI * 2; d.position.set(Math.cos(a) * 0.07, 0.04, Math.sin(a) * 0.07); core.add(d); }
  setLotusOpen(petals, 0);
  g.scale.setScalar(1.15);
  return { g, buoy: pad, petals, core };
}
// ✨ 반딧불이: 동글동글 까만 머리 + 노랗게 빛나는 꽁무니(깜빡깜빡) + 작고 투명한 날개 · 둘레에 은은한 빛
function makeFirefly() {
  const g = new THREE.Group();
  const head = new THREE.Mesh(sphLow, toon(0x2b2420)); head.scale.setScalar(0.07); head.position.set(0, 0.02, -0.09); g.add(head);
  const red = new THREE.Mesh(sphLow, toon(0xe0563a)); red.scale.set(0.075, 0.05, 0.06); red.position.set(0, 0.05, -0.04); g.add(red);   // 빨간 목덜미
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0xffffff })); e.scale.setScalar(0.022); e.position.set(sx * 0.035, 0.04, -0.15); g.add(e); const pu = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0x111111 })); pu.scale.setScalar(0.012); pu.position.set(sx * 0.037, 0.042, -0.168); g.add(pu); }   // 반짝 눈
  const tail = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0xeaff5a })); tail.scale.set(0.08, 0.075, 0.11); tail.position.set(0, 0.01, 0.07); g.add(tail);   // 빛나는 꽁무니
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xd8ff6a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.setScalar(0.75); glow.position.set(0, 0.02, 0.07); g.add(glow);
  const wingMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }), wings = [];
  for (const sx of [-1, 1]) { const pv = new THREE.Group(); pv.position.set(sx * 0.02, 0.07, -0.02); g.add(pv); const w = new THREE.Mesh(new THREE.CircleGeometry(0.085, 10), wingMat); w.scale.set(0.7, 1.3, 1); w.rotation.x = -Math.PI / 2; w.position.set(sx * 0.07, 0, 0.03); pv.add(w); wings.push({ pv, sx }); }
  g.userData = { wings, tail, glow };
  return g;
}
// 🦋 나비 (낮 공터): 몸통 + 날개 두 쌍 (윗날개 크게, 아랫날개 작게). 날개는 경첩(pv)을 중심으로 접었다 폈다
const BUTTERFLY_COLS = [[0xffb703, 0xfb8500], [0x8ecae6, 0x219ebc], [0xff8fab, 0xfb6f92], [0xc77dff, 0x7b2cbf], [0xffffff, 0xffd166]];
function makeButterfly(k) {
  const [c1, c2] = BUTTERFLY_COLS[k % BUTTERFLY_COLS.length], g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.28, 8), toon(0x2b2420)); body.rotation.x = Math.PI / 2; g.add(body);
  for (const sx of [-1, 1]) { const an = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 4), toon(0x2b2420)); an.position.set(sx * 0.03, 0.06, -0.17); an.rotation.set(-0.7, 0, -sx * 0.4); g.add(an); }   // 더듬이
  const wingMat = c => toon(c, { side: THREE.DoubleSide }), wings = [];
  for (const sx of [-1, 1]) {
    const pv = new THREE.Group(); g.add(pv);
    const up = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14), wingMat(c1)); up.scale.set(1, 0.85, 1); up.rotation.x = -Math.PI / 2; up.position.set(sx * 0.19, 0, -0.05); pv.add(up);
    const lo = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), wingMat(c2)); lo.rotation.x = -Math.PI / 2; lo.position.set(sx * 0.13, 0.002, 0.1); pv.add(lo);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 10), wingMat(0x2b2420)); dot.rotation.x = -Math.PI / 2; dot.position.set(sx * 0.24, 0.004, -0.06); pv.add(dot);
    wings.push({ pv, sx });
  }
  g.userData = { wings, butterfly: true };
  return g;
}
function animBug(f, t, flying, ph) {   // 나비면 날개 접었다 폈다, 반딧불이면 꽁무니 깜빡 + 날개 파닥
  if (!f.userData.butterfly) return animFirefly(f, t, flying, ph);
  const a = flying ? 0.2 + (Math.sin(t * 30) * 0.5 + 0.5) * 1.1 : (Math.sin(t * 2.2 + ph) > 0.6 ? 1.2 : 0.35 + Math.sin(t * 2.2 + ph) * 0.3);
  for (const w of f.userData.wings) w.pv.rotation.z = w.sx * a;
}
function animFirefly(f, t, flying, ph) {   // 꽁무니 깜빡 + 날개 파닥 (날 때 빠르게)
  const ud = f.userData, bl = 0.55 + 0.45 * Math.max(0, Math.sin(t * (flying ? 7 : 2.6) + ph));
  ud.glow.material.opacity = 0.35 + 0.6 * bl; ud.glow.scale.setScalar(0.55 + 0.4 * bl); ud.tail.material.color.setRGB(0.75 + 0.2 * bl, 1, 0.25 + 0.2 * bl);
  for (const w of ud.wings) w.pv.rotation.z = w.sx * (flying ? 0.2 + (Math.sin(t * 40) * 0.5 + 0.5) * 0.9 : 0.15 + Math.sin(t * 3 + ph) * 0.08);
}
function setLotusOpen(petals, k) {   // k: 0 오므린 봉오리 → 1 활짝
  for (const p of petals) p.pv.rotation.x = (p.out ? lerp(0.12, 1.15, k) : lerp(0.05, 0.75, k)) + p.jit * (1 - k * 0.5);
}
function makeBalloon(col) {
  const g = new THREE.Group(), mat = toon(col);
  addOutlined(g, sphMid, mat, V(0, 1.5, 0), V(0.38, 0.46, 0.38), true, 0.025);   // (윤곽선 얇게 0.05 → 0.025) 끈이 잘 보이게 높이 떠 있음
  const shine = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })); shine.scale.set(0.07, 0.11, 0.05); shine.position.set(-0.13, 1.65, 0.3); g.add(shine);
  const knot = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.1, 8), mat); knot.position.y = 1.02; knot.rotation.x = Math.PI; g.add(knot);
  addOutlined(g, new THREE.CylinderGeometry(1, 1, 1, 6), toon(0x98a4b4), V(0, 0.52, 0), V(0.022, 0.98, 0.022), true, 0.012);   // 끈: 회색 + 짙은 윤곽 (하얀 끈은 물 위에서 잘 안 보였음)
  const buoy = new THREE.Mesh(sphLow, toon(0xffffff)); buoy.scale.set(0.11, 0.06, 0.11); buoy.position.y = 0.03; g.add(buoy);
  g.scale.setScalar(BALLOON_S);
  return { g, buoy };
}
function arenaLocal(A, x, z) { const dx = x - A.ox, dz = z - A.oz; return { u: dx * A.fx + dz * A.fz, v: dx * A.nx + dz * A.nz }; }
function arenaWorld(A, u, v) { return { x: A.ox + A.fx * u + A.nx * v, z: A.oz + A.fz * u + A.nz * v }; }
// 작은 미로 (R줄 × Cn칸, 깊이 우선으로 판 완전 미로). 입구 (0,0) → 출구 (R-1, Cn-1)
function makeMaze(R, Cn, rng) {
  const key = (r, c, r2, c2) => (r * Cn + c) < (r2 * Cn + c2) ? r + ',' + c + ',' + r2 + ',' + c2 : r2 + ',' + c2 + ',' + r + ',' + c;
  const pass = new Set(), seen = new Set(['0,0']), stack = [[0, 0]];
  while (stack.length) {
    const [r, c] = stack[stack.length - 1];
    const nb = [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]].filter(([a, b]) => a >= 0 && a < R && b >= 0 && b < Cn && !seen.has(a + ',' + b));
    if (!nb.length) { stack.pop(); continue; }
    const [a, b] = nb[Math.floor(rng() * nb.length)];
    pass.add(key(r, c, a, b)); seen.add(a + ',' + b); stack.push([a, b]);
  }
  const open = (r, c, r2, c2) => pass.has(key(r, c, r2, c2));
  const dist = new Map([['0,0', 0]]), q = [[0, 0]];   // 입구에서 각 칸까지 거리
  while (q.length) {
    const [r, c] = q.shift();
    for (const [a, b] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]])
      if (a >= 0 && a < R && b >= 0 && b < Cn && !dist.has(a + ',' + b) && open(r, c, a, b)) { dist.set(a + ',' + b, dist.get(r + ',' + c) + 1); q.push([a, b]); }
  }
  return { open, len: dist.get((R - 1) + ',' + (Cn - 1)) };
}
function arenaSign(A) {   // 출구 문 위 표지판: 🎈 날려 보낸 수 / 전체
  const cv = A.signCv, g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath();
  if (g.roundRect) g.roundRect(6, 6, 244, 116, 34); else g.rect(6, 6, 244, 116);
  g.fill(); g.lineWidth = 6; g.strokeStyle = A.open ? '#3cb371' : '#e8590c'; g.stroke();
  g.fillStyle = A.open ? '#2f9e5b' : '#c2410c'; g.font = 'bold 60px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(A.open ? '🎉 OK' : (A.frozen ? '⛄' : '🪷') + A.got + '/' + A.balloons.length, 128, 68);
  A.signTex.needsUpdate = true;
  const h = $('#hudBalloons');   // 화면 위 큰 풍선 수 (멀리서 보는 공터라 표지판만으론 작아서)
  h.textContent = A.open ? `🎉 ${A.got}/${A.balloons.length}` : `${A.frozen ? '⛄' : '🪷'} ${A.got}/${A.balloons.length}`; h.classList.toggle('done', A.open);
}
function buildArena(def, samples, group, theme, deep, levelNo, frozen) {
  const r = runs(samples, 'arena')[0], p = def.pieces.find(q => q.t === 'AR');
  if (!r || !p) return null;
  const [i0, i1] = r, o = samples[i0 - 1], sg = p.sg, C = AR_CELL, D = p.ad, W = p.aw, T = AR_WT;
  const A = { kind: p.arena, fk: p.fk, W, D, i0, i1, ox: o.x, oy: o.y, oz: o.z, fx: o.tx, fz: o.tz, nx: o.nx, nz: o.nz, sg, flow: def.flow,
    frozen: !!frozen, sh: -sg * (W - C), segs: [], balloons: [], coins: [], foam: [], open: p.arena === 'maze', gateK: 0, inside: false, got: 0, said: false, whirl: null, gate: null };
  const vA = sg * C / 2, vB = -sg * (W - C / 2);
  A.vlo = Math.min(vA, vB); A.vhi = Math.max(vA, vB); A.uc = D / 2; A.vc = (A.vlo + A.vhi) / 2;
  if (A.kind === 'balloon' && A.fk.startsWith('whirl')) {   // 🌀 회오리들 (가운데·크기·도는 방향)
    const nw = +A.fk.slice(5) || 1, ws = WHIRL_SETS[nw];
    A.wh = Array.from({ length: nw }, (_, j) => ({ u: D * (j + 0.5) / nw, v: A.vc, rv: ws.rv, E: ws.E, dir: j % 2 ? -1 : 1 }));
  }
  // 공터 전체를 담는 그룹: 로컬 x = -(v - vc) (화면 오른쪽 +), 로컬 z = -(u - uc) (앞 = -z)
  const g = new THREE.Group(), c0 = arenaWorld(A, A.uc, A.vc);
  g.position.set(c0.x, A.oy, c0.z); g.rotation.y = Math.atan2(-A.fx, -A.fz); group.add(g); A.g = g;
  A.LX = v => -(v - A.vc); A.LZ = u => -(u - A.uc);
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // 바닥: 돌 바닥판 + 모래 + 물 (물길과 같은 높이·재질)
  box(W + 2 * T, 0.12, D + 2 * T, stoneMat(), 0, -BASE_D, 0);
  // (회오리 공터는 촘촘한 격자로 만들어 가운데를 깔때기처럼 꺼뜨림: 물은 가운데로 갈수록 짙게, 모래 바닥도 같이 내려감)
  const fine = !!A.wh, sx = fine ? 40 : 1, sz = fine ? 80 : 1;
  const sandG = new THREE.PlaneGeometry(W, D, sx, sz); sandG.rotateX(-Math.PI / 2);
  const wg = new THREE.PlaneGeometry(W, D, sx, sz); wg.rotateX(-Math.PI / 2);
  { const uv = wg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * W / 3, uv.getY(k) * D / 4); }
  let wMat = frozen ? snowTrackMat : waterMatFor(theme, deep);   // (❄️ 언 물길: 눈밭 · 회오리 자리는 움푹 꺼진 눈 구덩이)
  if (fine) {
    const wp = wg.attributes.position, sp = sandG.attributes.position, col = new Float32Array(wp.count * 3), base = wMat.color;
    for (let k = 0; k < wp.count; k++) {
      const v = A.vc - wp.getX(k), u = A.uc - wp.getZ(k), dy = arenaSurfY(A, u, v), dk = 1 - 0.52 * Math.sqrt(-dy / WHIRL_DIP);   // 깊을수록 짙은 물빛 (가장자리부터 서서히)
      wp.setY(k, dy); sp.setY(k, dy * 0.9);
      col[k * 3] = base.r * dk; col[k * 3 + 1] = base.g * dk; col[k * 3 + 2] = base.b * dk;
    }
    wg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    wMat = wMat.clone(); wMat.color.set(0xffffff); wMat.vertexColors = true;
  }
  const sand = new THREE.Mesh(sandG, toon(0xf3e2b8, { side: THREE.DoubleSide })); sand.position.y = -0.35; sand.receiveShadow = true; g.add(sand);
  const water = new THREE.Mesh(wg, wMat); water.position.y = 0.02; water.receiveShadow = true; g.add(water);   // (법선은 모두 위로: 꺼진 곳도 같은 밝기, 짙기는 꼭짓점 색으로)
  // 받침 기둥 (네 귀퉁이 + 가운데)
  const ph = A.oy - BASE_D - LAKE_Y;
  if (ph > 0.3) for (const [x, z] of [[-W / 2 + 0.8, -D / 2 + 0.8], [W / 2 - 0.8, -D / 2 + 0.8], [-W / 2 + 0.8, D / 2 - 0.8], [W / 2 - 0.8, D / 2 - 0.8], [0, 0]]) {
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 1, 10), toon(0xcdbda3)); pl.scale.y = ph; pl.position.set(x, -BASE_D - ph / 2, z); pl.castShadow = true; g.add(pl);
  }
  const wood = woodMat(), hedge = toon(0x5bb35a), hedgeTop = toon(0x86d673);
  const wall = (u0, v0, u1, v1, kind) => {   // 벽 하나 = 물리(선분 + 두께) + 그림
    const rr = kind === 'hedge' ? HEDGE_T / 2 : T / 2;
    A.segs.push({ u0, v0, u1, v1, r: rr });
    const alongU = Math.abs(u1 - u0) > Math.abs(v1 - v0), len = Math.hypot(u1 - u0, v1 - v0) + rr * 2;
    const x = A.LX((v0 + v1) / 2), z = A.LZ((u0 + u1) / 2), bw = alongU ? rr * 2 : len, bd = alongU ? len : rr * 2;
    if (kind === 'hedge') {   // 🌿 미로 울타리: 덤불 벽
      box(bw, 0.62, bd, hedge, x, 0.05, z);
      box(bw + 0.06, 0.12, bd + 0.06, hedgeTop, x, 0.4, z);
    } else box(bw, WALL_H + BASE_D, bd, wood, x, (WALL_H - BASE_D) / 2, z);
  };
  // 바깥 벽 (입구·출구 자리는 비움). 입구는 아래 한쪽 구석 칸, 출구는 대각선 반대편 위 구석 칸
  wall(-T / 2, A.vlo - T / 2, D + T / 2, A.vlo - T / 2);
  wall(-T / 2, A.vhi + T / 2, D + T / 2, A.vhi + T / 2);
  wall(-T / 2, -sg * C / 2, -T / 2, vB - sg * T / 2);
  wall(D + T / 2, vA + sg * T / 2, D + T / 2, A.sh + sg * C / 2);
  A.inSeg = { u0: -T / 2, v0: -C / 2, u1: -T / 2, v1: C / 2, r: T / 2 };   // 들어온 뒤엔 입구로 되돌아가지 못함 (입구 물살이 안으로 밀어 줌)
  A.gateSeg = { u0: D + T / 2, v0: A.sh - C / 2, u1: D + T / 2, v1: A.sh + C / 2, r: T / 2 };
  if (A.kind === 'maze') {
    const R = Math.round(D / C), Cn = Math.round(W / C), mrng = mulberry(levelNo * 389 + 7);
    let mz = null;
    for (let k = 0; k < 12; k++) { const m = makeMaze(R, Cn, mrng); if (!mz || m.len > mz.len) mz = m; }   // 여러 개 중 길이 가장 긴 미로
    const vOf = c => -sg * c * C;
    for (let rr = 0; rr < R; rr++) for (let c = 0; c < Cn; c++) {
      if (c < Cn - 1 && !mz.open(rr, c, rr, c + 1)) wall(rr * C, -sg * (c + 0.5) * C, (rr + 1) * C, -sg * (c + 0.5) * C, 'hedge');
      if (rr < R - 1 && !mz.open(rr, c, rr + 1, c)) wall((rr + 1) * C, vOf(c) + sg * C / 2, (rr + 1) * C, vOf(c) - sg * C / 2, 'hedge');
    }
    // 💧 미로 물살: 입구로 들어온 물이 길을 따라 퍼져 흐름 (갈림길에선 나뉘고, 막다른 길 끝에선 잦아듦, 출구 칸에선 출구로)
    //    입구에서 칸까지 이어지는 길(나무 모양)로: 칸마다 들어오는 방향(mzIn) · 나가는 방향들(mzOut)
    const par = new Map([['0,0', [-1, 0]]]), kids = new Map(), q = [[0, 0]];
    while (q.length) {
      const [r0, c] = q.shift();
      for (const [a, b] of [[r0 + 1, c], [r0 - 1, c], [r0, c + 1], [r0, c - 1]])
        if (a >= 0 && a < R && b >= 0 && b < Cn && !par.has(a + ',' + b) && mz.open(r0, c, a, b)) {
          par.set(a + ',' + b, [r0, c]);
          if (!kids.has(r0 + ',' + c)) kids.set(r0 + ',' + c, []);
          kids.get(r0 + ',' + c).push([a, b]); q.push([a, b]);
        }
    }
    { const ek = (R - 1) + ',' + (Cn - 1); kids.set(ek, [...(kids.get(ek) || []), [R, Cn - 1]]); }   // 출구 칸 → 바깥(출구)으로
    const dirTo = (r0, c, r2, c2) => { const du = r2 - r0, dv = -sg * (c2 - c), l = Math.hypot(du, dv) || 1; return [du / l, dv / l]; };
    A.mzR = R; A.mzC = Cn; A.mzIn = {}; A.mzOut = {}; A.mzAdj = {};
    for (let r0 = 0; r0 < R; r0++) for (let c = 0; c < Cn; c++)   // 칸끼리 이어진 곳 (물속 천적이 미로 길을 따라 헤엄칠 때)
      A.mzAdj[r0 + ',' + c] = [[r0 + 1, c], [r0 - 1, c], [r0, c + 1], [r0, c - 1]].filter(([a, b]) => a >= 0 && a < R && b >= 0 && b < Cn && mz.open(r0, c, a, b));
    for (let r0 = 0; r0 < R; r0++) for (let c = 0; c < Cn; c++) {
      const k = r0 + ',' + c, pr = par.get(k) || [r0 - 1, c];
      A.mzIn[k] = dirTo(pr[0], pr[1], r0, c);
      A.mzOut[k] = (kids.get(k) || []).map(([a, b]) => dirTo(r0, c, a, b));
    }
    // 🪙 막다른 길마다 코인 (입구·출구 칸 빼고, 최대 4개)
    const coinGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.06, 18); coinGeo.rotateX(Math.PI / 2);
    const coinMat = toon(0xffc83d, { emissive: 0x5a3c00 }), olMat = new THREE.MeshBasicMaterial({ color: 0x6b3f00, side: THREE.BackSide });
    const ends = [];
    for (let rr = 0; rr < R; rr++) for (let c = 0; c < Cn; c++) {
      if ((rr === 0 && c === 0) || (rr === R - 1 && c === Cn - 1)) continue;
      const deg = [[rr + 1, c], [rr - 1, c], [rr, c + 1], [rr, c - 1]].filter(([a, b]) => a >= 0 && a < R && b >= 0 && b < Cn && mz.open(rr, c, a, b)).length;
      if (deg === 1) ends.push([rr, c]);
    }
    for (const [rr, c] of ends.filter((_, k) => k % 2 === 0).slice(0, 6)) {   // 큰 미로라 막다른 길이 많아서 하나 걸러 (최대 6개)
      const m = new THREE.Mesh(coinGeo, coinMat), ol = new THREE.Mesh(coinGeo, olMat); ol.scale.set(1.1, 1.1, 1.45); m.add(ol);
      const u = (rr + 0.5) * C, v = vOf(c); m.position.set(A.LX(v), 0.6, A.LZ(u)); g.add(m);
      A.coins.push({ m, u, v, taken: false });
    }
  } else {
    // 🎈 풍선: 회오리 공터는 가운데를 빙 두른 두 겹 고리 위에 (같이 빙글빙글 떠돎), 좌우 물살 공터는 여기저기
    const brng = mulberry(levelNo * 733 + 17), n = 8 + Math.round((levelNo - 40) / 8);   // 40: 8개 · 45·50: 9개 · 55: 10개
    const spots = [];
    if (A.wh && A.wh.length === 1) {
      const a0 = brng() * 6.28;
      for (let k = 0; k < n; k++) spots.push({ w: 0, a: a0 + k / n * Math.PI * 2 * 2 + (k % 3) * 0.7 + (brng() - 0.5) * 0.4, rr: [1.6, 2.8, 3.95][k % 3] + brng() * 0.15 });   // 세 겹 타원 고리 (세로로 WHIRL_E 배)
    } else if (A.wh) {   // 회오리 여러 개: 풍선을 돌아가며 나눠 줌. 회오리마다 두 겹 고리
      const nw = A.wh.length, per = Math.ceil(n / nw), a0 = brng() * 6.28;
      for (let k = 0; k < n; k++) {
        const j = k % nw, m = Math.floor(k / nw), W0 = A.wh[j];
        spots.push({ w: j, a: a0 + j * 1.3 + m / per * Math.PI * 2 + (m % 2) * 0.5 + (brng() - 0.5) * 0.4, rr: W0.rv * (m % 2 ? 0.85 : 0.45) + brng() * 0.15 });
      }
    } else {
      for (let tries = 0; tries < 400 && spots.length < n; tries++) {
        const u = 1.5 + brng() * (D - 3), v = A.vlo + 1.1 + brng() * (W - 2.2);
        if (Math.hypot(u, v) < 3.4 || Math.hypot(u - D, v - A.sh) < 2.8 || spots.some(q => Math.hypot(q.u - u, q.v - v) < 2.3)) continue;
        spots.push({ u, v });
      }
    }
    spots.forEach((sp, k) => {
      let { g: bg, buoy, petals, core } = makeLotus(levelNo > 50, brng); bg.scale.setScalar(1.55);   // 🪷 (넓은 공터라 크게)
      if (frozen) { ({ g: bg, core } = makeBudSnowman()); bg.scale.setScalar(1.9); petals = null; buoy = null; }   // ⛄ 언 물길: 꼬마 눈사람 (연꽃은 rng 순서 때문에 만들고 버림)
      const bf = theme === 'night' ? makeFirefly() : makeButterfly(k + levelNo); bf.position.set(0, 0.62, 0); bf.scale.setScalar(1.25); bg.add(bf);
      if (frozen) bf.visible = false;   // 봉오리 위에 앉은 ✨ 반딧불이 (밤) / 🦋 나비 (낮·노을)
      g.add(bg);
      A.balloons.push({ g: bg, buoy, petals, core, bf, w: sp.w || 0, a0: sp.a || 0, a: sp.a || 0, rr: sp.rr || 0, u0: sp.u || 0, v0: sp.v || 0, u: sp.u || 0, v: sp.v || 0, ph: brng() * 6.28, up: false, t: 0 });
    });
    // 🚪 출구 문: 빨강·하양 기둥 (풍선을 다 날리면 물속으로 쑥 내려감) + 위에 표지판
    const gg = new THREE.Group(); gg.position.set(A.LX(A.sh), 0, A.LZ(D + T / 2)); g.add(gg);
    for (let k = 0; k < 5; k++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.3, 8), toon(k % 2 ? 0xffffff : 0xf04a4a)); post.position.set((k / 4 - 0.5) * (C - 0.25), 0.3, 0); post.castShadow = true; gg.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(C, 0.14, 0.14), toon(0xf04a4a)); bar.position.y = 0.85; gg.add(bar);
    A.gate = gg;
    A.signCv = document.createElement('canvas'); A.signCv.width = 256; A.signCv.height = 128;
    A.signTex = new THREE.CanvasTexture(A.signCv);
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: A.signTex, transparent: true, depthWrite: false }));
    sign.scale.set(3.0, 1.5, 1); sign.position.set(A.LX(A.sh), 2.4, A.LZ(D + T / 2));   // 멀리서도 보이게 크게 g.add(sign); A.sign = sign;
    arenaSign(A);
    for (const W0 of A.wh || []) {   // 🌀 회오리 무늬
      const wp = new THREE.Group(); wp.rotation.x = -Math.PI / 2; wp.scale.set(1, W0.E, 1); wp.position.set(A.LX(W0.v), 0.045, A.LZ(W0.u)); g.add(wp);   // 타원으로 늘림 (부모) → 무늬만 빙글 (자식)
      const wgeo = new THREE.RingGeometry(0.02, W0.rv, 48, 18), rp = wgeo.attributes.position;   // 소용돌이 무늬도 깔때기 모양으로 (반지름만 보므로 빙글 돌아도 그대로)
      for (let k = 0; k < rp.count; k++) { const r = Math.hypot(rp.getX(k), rp.getY(k)) / (W0.rv * WHIRL_DIP_R); rp.setZ(k, r < 1 ? -WHIRL_DIP * (1 - r) * (1 - r) : 0); }
      const wm = new THREE.Mesh(wgeo, whirlMat); wm.renderOrder = 2; wp.add(wm);
      W0.m = wm;
    }
  }
  // 물살을 보여 주는 거품 조각 (물살을 따라 흘러감)
  const fg = new THREE.CircleGeometry(1, 8); fg.rotateX(-Math.PI / 2);
  const fm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false });
  for (let k = 0, nF = Math.round(44 * A.W * A.D / 200); k < nF; k++) {   // 넓은 미로는 거품도 더 많이
    const m = new THREE.Mesh(fg, fm); m.position.y = 0.05; m.renderOrder = 2; g.add(m);
    const f = { m, u: 0, v: 0, life: 0, L: 1 }; arenaFoamSpawn(A, f, Math.random()); A.foam.push(f);
  }
  return A;
}
function arenaFoamSpawn(A, f, age = 0) {
  f.u = 0.4 + Math.random() * (A.D - 0.8); f.v = A.vlo + 0.4 + Math.random() * (A.W - 0.8);
  f.L = 1.6 + Math.random() * 1.8; f.life = f.L * (1 - age);
}
// 공터 물살 (공터 좌표 u·v 방향 속도)
function arenaFlow(A, u, v) {
  let fu = 0, fv = 0;
  if (A.kind === 'balloon') {
    const sp = A.flow * 0.55;
    if (A.wh) for (const W0 of A.wh) {   // 🌀 빙글빙글 도는 회오리 (가운데로 살짝 끌려 들어감). 여러 개면 물살을 더함
      const du = u - W0.u, dv = v - W0.v, r = Math.hypot(du / W0.E, dv) || 1, k = sp * Math.min(1, r / 1.4) * clamp((W0.rv * 1.25 - r) / 1.4, 0, 1);   // r: 타원 반지름
      if (k <= 0) continue;
      const tu = -W0.E * dv * W0.dir, tv = du / W0.E * W0.dir, tl = Math.hypot(tu, tv) || 1, rl = Math.hypot(du, dv) || 1;   // 타원을 따라 도는 방향
      fu += (tu / tl - du / rl * 0.12) * k; fv += (tv / tl - dv / rl * 0.12) * k;
    } else fv = sp * Math.sin(Math.PI * u / AR_CELL) * clamp(u / 1.2, 0, 1);   // ↔ 띠마다 왼쪽·오른쪽으로 번갈아 흐르는 물살
  } else if (A.mzIn) {   // 🧩 미로: 칸 안에서 들어온 쪽 방향 → 나가는 쪽 방향으로 부드럽게 꺾여 길을 따라 흐름
    const C = AR_CELL, r = clamp(Math.floor(u / C), 0, A.mzR - 1), c = clamp(Math.round(-v * A.sg / C), 0, A.mzC - 1), key = r + ',' + c;
    const ou = u - (r + 0.5) * C, ov = v + A.sg * c * C;   // 칸 가운데에서 떨어진 정도
    const a = A.mzIn[key], outs = A.mzOut[key], da = a[0] * ou + a[1] * ov;
    let b = a, fade = 1;
    if (outs.length) { let best = -9; for (const o of outs) { const d = o[0] * ou + o[1] * ov; if (d > best) { best = d; b = o; } } }
    else fade = clamp((C * 0.5 - da) / (C * 0.5), 0.15, 1);   // 막다른 길: 끝 벽 쪽으로 갈수록 잦아듦
    const tt = clamp(0.5 + (b[0] * ou + b[1] * ov + da) / C, 0, 1);
    const du = a[0] * (1 - tt) + b[0] * tt, dv = a[1] * (1 - tt) + b[1] * tt, l = Math.hypot(du, dv) || 1, sp = A.flow * 0.4 * fade;
    fu = du / l * sp; fv = dv / l * sp;
  }
  if (u < 1.6) fu += A.flow * 0.5 * (1 - Math.max(0, u) / 1.6);   // 입구 물살: 안으로 들어오게
  return { fu, fv };
}
function enterArena() {
  const A = world.arena;
  P.arena = true; A.inside = true; P.inFall = false; P.onSlide = false; P.boostT = 0;
  if (!A.said) { A.said = true; showToast(A.kind === 'maze' ? t('arenaMaze') : t(A.frozen ? 'arenaSnowman' : 'arenaBalloon', A.balloons.length), 2600); }
  if (A.kind === 'balloon' && A.balloons.length && !A.frozen) meet(world.theme === 'night' ? 'firefly' : 'butterfly', 2.8);
  Sfx.whoosh();
  if (!A.lz && !A.frozen && (A.kind === 'maze' || A.wh)) {   // 🐊 미로·회오리 공터: 물속 천적이 따라다님 (❄️ 언 물길엔 없음)
    let kinds = Object.keys(LURK).filter(k => levelIdx + 1 >= LURK[k].from);
    if (world.biome === 'snow') kinds = kinds.filter(k => k === 'catfish');
    if (kinds.length) {
      const kind = kinds[Math.floor(Math.random() * kinds.length)], g = makeLurker(kind);
      g.visible = false; world.group.add(g); g.userData.shadow.visible = false; world.group.add(g.userData.shadow);
      A.lz = { kind, cfg: LURK[kind], g, phase: 'hide', t: 0, u: 0, v: 0, hu: 1, hv: 0, yaw: 0, swim: 0, alpha: 0, hit: false };
    }
  }
}
// 🐊 공터 물속 천적: 멀리서 나타나 오리 쪽으로 헤엄쳐 옴 (미로에선 길을 따라). 가까이 오면 튀어올라 한 대 (-½ 하트) → 물속으로 → 잠시 뒤 다시
const ALZ = { delay: 2.2, rest: 5.5, maze: 2.7, open: 2.5, reach: 1.1, aim: 1.1, keep: 1.7, hitR: 1.3 };   // (aim 0.6 → 1.1, 맞는 거리 2.2 → 1.3: 예전엔 거의 못 피했음)   // aim: 가까이 붙어서 노리는 시간 (스쳐 지나가면 그사이 멀어져서 안 튀어나옴), keep: 노리는 동안 이 거리 안에 있어야 함
const azCell = (A, u, v) => [clamp(Math.floor(u / AR_CELL), 0, A.mzR - 1), clamp(Math.round(-v * A.sg / AR_CELL), 0, A.mzC - 1)];
const azKey = c => c[0] + ',' + c[1];
function arenaLurkSpawn(A, Z, pu, pv) {   // 오리에게서 먼 자리
  if (A.mzAdj) {
    const me = azCell(A, pu, pv), dist = new Map([[azKey(me), 0]]), q = [me];
    while (q.length) { const c = q.shift(); for (const nb of A.mzAdj[azKey(c)]) if (!dist.has(azKey(nb))) { dist.set(azKey(nb), dist.get(azKey(c)) + 1); q.push(nb); } }
    const all = [...dist], far = all.filter(e => e[1] >= 6), pick = far.length ? far[Math.floor(Math.random() * far.length)] : all.sort((a, b) => b[1] - a[1])[0];
    const rc = pick[0].split(',').map(Number); Z.u = (rc[0] + 0.5) * AR_CELL; Z.v = -A.sg * rc[1] * AR_CELL;
  } else {
    let best = null;
    for (let k = 0; k < 20; k++) { const u = 1.5 + Math.random() * (A.D - 3), v = A.vlo + 1 + Math.random() * (A.W - 2), d = Math.hypot(u - pu, v - pv); if (!best || d > best.d) best = { u, v, d }; }
    Z.u = best.u; Z.v = best.v;
  }
}
function arenaLurkStep(A, Z, pu, pv, dt) {   // 오리 쪽으로 한 걸음 (미로: 칸 가운데를 이어 가는 길)
  let tu = pu, tv = pv;
  if (A.mzAdj) {
    const me = azCell(A, Z.u, Z.v), duck = azCell(A, pu, pv);
    if (azKey(me) !== azKey(duck)) {
      const prev = new Map([[azKey(me), null]]), q = [me];
      while (q.length && !prev.has(azKey(duck))) { const c = q.shift(); for (const nb of A.mzAdj[azKey(c)]) if (!prev.has(azKey(nb))) { prev.set(azKey(nb), c); q.push(nb); } }
      let step = duck;
      while (prev.get(azKey(step)) && azKey(prev.get(azKey(step))) !== azKey(me)) step = prev.get(azKey(step));
      const cu = (me[0] + 0.5) * AR_CELL, cv = -A.sg * me[1] * AR_CELL, nu = (step[0] + 0.5) * AR_CELL, nv = -A.sg * step[1] * AR_CELL;
      // 지금 칸 가운데 줄에 먼저 맞춘 뒤 다음 칸으로 (모퉁이에서 벽을 뚫고 지나가지 않게)
      const alongU = step[0] !== me[0];
      if (alongU ? Math.abs(Z.v - cv) > 0.25 : Math.abs(Z.u - cu) > 0.25) { tu = alongU ? Z.u : cu; tv = alongU ? cv : Z.v; }
      else { tu = nu; tv = nv; }
    }
  }
  const du = tu - Z.u, dv = tv - Z.v, l = Math.hypot(du, dv), sp = (A.mzAdj ? ALZ.maze : ALZ.open) * dt;
  if (l > 1e-4) { const k = Math.min(1, sp / l); Z.u += du * k; Z.v += dv * k; Z.hu = du / l; Z.hv = dv / l; }
}
function updateArenaLurk(A, dt) {
  const Z = A.lz; if (!Z || state === 'paused' || Z.phase === 'gone') return;
  const g = Z.g, ud = g.userData, sh = ud.shadow, cfg = Z.cfg;
  Z.swim += dt;
  const l = arenaLocal(A, P.x, P.z);
  if (!P.arena && (Z.phase === 'hide' || Z.phase === 'stalk')) Z.phase = 'sink';   // 공터를 나가면 가라앉아 사라짐
  if (Z.phase === 'hide') {
    if (state !== 'playing') return;
    Z.t += dt;
    if (Z.t >= ALZ.delay) { arenaLurkSpawn(A, Z, l.u, l.v); Z.phase = 'stalk'; Z.t = 0; Z.alpha = 0; Sfx.lurk(); showToast(t('lurkWarn'), 1600); }
    return;
  }
  if (Z.phase === 'stalk' || Z.phase === 'sink') {
    if (Z.phase === 'stalk' && state === 'playing') {
      const dNow = Math.hypot(l.u - Z.u, l.v - Z.v);
      if (Z.aimT > 0 || dNow < ALZ.reach) Z.aimT = (Z.aimT || 0) + dt; else Z.aimT = 0;   // 가까이 붙으면 잠깐 노림 (보글보글 더 많이)
      if (dNow > ALZ.keep) Z.aimT = 0;   // 그사이 멀어지면 다시 쫓아감
      if (Z.aimT > 0 && Math.random() < dt * 25) { const w0 = arenaWorld(A, Z.u, Z.v); spawnDrop(w0.x + (Math.random() - 0.5) * 0.6, A.oy + 0.08, w0.z + (Math.random() - 0.5) * 0.6, 0, 0.8 + Math.random() * 0.6, 0, 0.045, 0.3); }
      arenaLurkStep(A, Z, l.u, l.v, dt * (Z.aimT > 0 ? 0.6 : 1));
      if (Z.aimT >= ALZ.aim) {   // 🐊 튀어오름!
        Z.aimT = 0;
        const w = arenaWorld(A, Z.u, Z.v);
        Z.phase = 'leap'; Z.t = 0; Z.hit = false; Z.from = new THREE.Vector3(w.x, A.oy + arenaSurfY(A, Z.u, Z.v) - 0.55, w.z);
        Z.to = new THREE.Vector3(P.x, P.y, P.z);   // 튀어 오를 때 오리가 있던 자리로 날아감 (예전엔 날아가는 내내 오리를 따라가서 옆으로 비켜도 맞았음)
        g.visible = true; Sfx.chomp(); Sfx.splash(0.5); burst(w.x, A.oy + 0.1, w.z, 24, 3.2, 0.1, 0.7);
      }
      Z.alpha += (0.8 - Z.alpha) * damp(2.5, dt);
    } else if (Z.phase === 'sink') {
      Z.alpha = Math.max(0, Z.alpha - dt * 1.5);
      if (Z.alpha <= 0.01) { sh.visible = false; Z.phase = P.arena ? 'hide' : 'gone'; Z.t = -ALZ.rest; }
    }
    if (Z.phase === 'stalk' || Z.phase === 'sink') {
      const w = arenaWorld(A, Z.u, Z.v), hx = A.fx * Z.hu + A.nx * Z.hv, hz = A.fz * Z.hu + A.nz * Z.hv;
      let dy = Math.atan2(-hx, -hz) - Z.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); Z.yaw += dy * damp(6, dt);
      sh.visible = true; sh.position.set(w.x, A.oy + arenaSurfY(A, Z.u, Z.v) + 0.06, w.z);
      lurkZ.set(0, 1, 0); lurkX.set(Math.cos(Z.yaw), 0, -Math.sin(Z.yaw)); lurkY.crossVectors(lurkZ, lurkX);
      sh.quaternion.setFromRotationMatrix(lurkM4.makeBasis(lurkX, lurkY, lurkZ));
      lurkSwimBend(sh, Z.swim, Z.kind === 'croc' ? 0.13 : 0.17);
      const len = cfg.len * ud.sc * 1.3;
      sh.scale.set(len * 0.5 * (LURK_TW / 64) * (1 + Math.sin(Z.swim * 6.4) * 0.04), len * (LURK_TH / 128), 1);
      sh.material.opacity = Z.alpha * (0.85 + Math.sin(Z.swim * 5) * 0.15);
      if (Z.phase === 'stalk' && Math.random() < dt * 6) spawnDrop(w.x + (Math.random() - 0.5) * 0.4, sh.position.y, w.z + (Math.random() - 0.5) * 0.4, 0, 0.5 + Math.random() * 0.4, 0, 0.035, 0.3);   // 보글보글
    }
    return;
  }
  if (Z.phase === 'leap') {   // 오리를 향해 솟았다가 → 오리 너머 물속으로
    Z.t += dt;
    const u = Math.min(1, Z.t / LURK_LEAP_T), aim = Z.to || P, hx = aim.x - Z.from.x, hz = aim.z - Z.from.z, hl = Math.hypot(hx, hz) || 1;
    const to = eagleTmp.set(aim.x + hx / hl * 1.4, aim.y - 0.4, aim.z + hz / hl * 1.4);
    const x = Z.from.x + (to.x - Z.from.x) * u, z = Z.from.z + (to.z - Z.from.z) * u, y = Z.from.y + (to.y - Z.from.y) * u + Math.sin(Math.PI * u) * 1.75;
    g.position.set(x, y, z); g.rotation.y = Math.atan2(-(to.x - Z.from.x), -(to.z - Z.from.z));
    ud.body.rotation.x = 0.9 * (0.5 - u) * 2; if (ud.tail) ud.tail.rotation.y = Math.sin(Z.swim * 14) * 0.5;
    sh.material.opacity = Math.max(0, Z.alpha * (1 - u * 2));
    if (!Z.hit && u >= 0.55) { Z.hit = true; if (state === 'playing' && Math.hypot(P.x - x, P.z - z) < ALZ.hitR) lurkerHit(Z); }   // (0.45 → 0.55: 튀어 오른 걸 보고 헤엄쳐 비킬 틈)
    if (u >= 1) { Z.phase = 'dive'; Z.t = 0; Sfx.splash(0.55); burst(x, A.oy + 0.1, z, 20, 2.6, 0.1, 0.6); }
    return;
  }
  if (Z.phase === 'dive') {
    Z.t += dt; g.position.y -= (1.6 + Z.t * 4) * dt; ud.body.rotation.x += (-1.1 - ud.body.rotation.x) * damp(6, dt);
    if (Z.t > 0.55) { g.visible = false; sh.visible = false; Z.phase = 'hide'; Z.t = -ALZ.rest; }   // 잠시 쉬었다가 다시 나타남
  }
}
function leaveArena() {
  const A = world.arena, S = world.samples, i = Math.min(S.length - 1, A.i1 + 1), s = S[i];
  P.arena = false; A.inside = false;
  const dx = P.x - s.x, dz = P.z - s.z;
  P.idx = i; P.lat = dx * s.nx + dz * s.nz; P.prog = s.d + dx * s.tx + dz * s.tz; P.y = s.y;
}
function popBalloon(A, b) {   // 🪷 연꽃이 활짝 + 🦋 나비가 날아오름
  b.up = true; b.t = 0;
  Sfx.bloom(A.got); A.got++;
  const w = arenaWorld(A, b.u, b.v);
  burst(w.x, A.oy + 0.9, w.z, 12, 2.2, 0.08, 0.5);
  for (let k = 0; k < 4; k++) spawnSprite(starTex, w.x, A.oy + 1.1, w.z, (Math.random() - 0.5) * 2, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 2, 0.22, 0.6);
  if (A.got >= A.balloons.length) { A.open = true; Sfx.gate(); showToast(t('arenaOpen'), 2000); }
  arenaSign(A);
  const hb = $('#hudBalloons'); hb.classList.remove('bump'); void hb.offsetWidth; hb.classList.add('bump');   // 콩!
}
// 공터 안: 물살 + 조작으로 자유롭게 헤엄침. 벽(선분)에 부딪히면 튕김
function arenaStep(dt, ax, az) {
  const A = world.arena, S = world.samples;
  const l0 = arenaLocal(A, P.x, P.z), f = arenaFlow(A, l0.u, l0.v);
  const wx = A.fx * f.fu + A.nx * f.fv, wz = A.fz * f.fu + A.nz * f.fv;
  const kick = A.kind === 'maze' ? MAZE_SPEED : 1;
  P.vx += (wx - P.vx) * WATER_DRAG * dt + ax * kick * dt;
  P.vz += (wz - P.vz) * WATER_DRAG * dt + az * kick * dt;
  P.x += P.vx * dt; P.z += P.vz * dt;
  let { u, v } = arenaLocal(A, P.x, P.z);
  if (A.open && u > A.D + 0.05 && Math.abs(v - A.sh) < AR_CELL / 2 + 0.3) { leaveArena(); checkEnd(); return; }   // 출구로 나감 → 다시 물길
  const segs = A.open ? [...A.segs, A.inSeg] : [...A.segs, A.inSeg, A.gateSeg];
  for (const sm of segs) {
    const eu = sm.u1 - sm.u0, ev = sm.v1 - sm.v0, L2 = eu * eu + ev * ev || 1;
    const k = clamp(((u - sm.u0) * eu + (v - sm.v0) * ev) / L2, 0, 1), cu = sm.u0 + eu * k, cv = sm.v0 + ev * k;
    let du = u - cu, dv = v - cv; const d = Math.hypot(du, dv), minD = sm.r + DUCK_R;
    if (d >= minD) continue;
    if (d < 1e-5) { du = 1; dv = 0; } else { du /= d; dv /= d; }
    u = cu + du * minD; v = cv + dv * minD;
    const nx = A.fx * du + A.nx * dv, nz = A.fz * du + A.nz * dv, vn = P.vx * nx + P.vz * nz;
    if (vn < 0) {
      P.vx -= nx * vn * (1 + WALL_REST * 0.6); P.vz -= nz * vn * (1 + WALL_REST * 0.6);
      if (-vn > 1.2 && elapsed - lastBump > 0.25) { lastBump = elapsed; Sfx.bump(); buzz(30, 120); stats.bumps++; }
    }
  }
  const exitZone = A.open && Math.abs(v - A.sh) < AR_CELL / 2;
  v = clamp(v, A.vlo + DUCK_R * 0.8, A.vhi - DUCK_R * 0.8);
  u = Math.max(u, -0.2); if (!exitZone) u = Math.min(u, A.D - DUCK_R * 0.8);
  const w = arenaWorld(A, u, v); P.x = w.x; P.z = w.z; P.y = A.oy + arenaSurfY(A, u, v);   // 🌀 회오리 가운데에선 쑥 내려감
  // 진행도: 입구 → 출구 대각선 위로 얼마나 왔는지 (진행 막대·아기 오리용)
  const tt = clamp((u * A.D + v * A.sh) / (A.D * A.D + A.sh * A.sh), 0, 1);
  P.idx = A.i0 + Math.round(tt * (A.i1 - A.i0)); P.prog = S[A.i0 - 1].d + tt * (S[A.i1].d - S[A.i0 - 1].d); P.lat = 0; P.slope = 0;
  for (const b of A.balloons) if (!b.up && (b.u - u) ** 2 + (b.v - v) ** 2 < BALLOON_R ** 2) popBalloon(A, b);
  for (const c of A.coins) if (!c.taken && (c.u - u) ** 2 + (c.v - v) ** 2 < 0.7 * 0.7) {
    c.taken = true; c.m.visible = false;
    save.coins = (save.coins || 0) + 1; stats.coins++; stats.coinPick = (stats.coinPick || 0) + 1; updateCoinsHud(true); Sfx.coin();
    const cw = arenaWorld(A, c.u, c.v);
    for (let k = 0; k < 3; k++) spawnSprite(starTex, cw.x, A.oy + 0.6, cw.z, (Math.random() - 0.5) * 2, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 2, 0.22, 0.5);
  }
  checkEnd();
}
// 📷 공터 안: 공터 전체가 화면에 들어오는 자리에 카메라를 멈춰 둠 (미로 53° · 풍선 48° 로 내려다봄)
//    위쪽은 HUD(시간·하트)를, 아래쪽은 조이스틱을 피해서 맞춤
const ARENA_PITCH = 53 * Math.PI / 180, ARENA_PITCH_B = 48 * Math.PI / 180, ARENA_TOP = 0.62, ARENA_BOT = 0.86;   // 🎈 풍선 공터는 조금 낮게 (풍선 끈이 보이게)
function arenaCamGoal(A) {
  const pitch = A.kind === 'balloon' ? ARENA_PITCH_B : ARENA_PITCH, key = camera.aspect.toFixed(3) + ':' + baseFov, sp = Math.sin(pitch), cp = Math.cos(pitch);
  if (A.camKey !== key) {
    A.camKey = key;
    const tn = Math.tan(baseFov * Math.PI / 360), asp = camera.aspect, c = arenaWorld(A, A.uc, A.vc);
    let need = 0;
    const pts = [];
    for (const [u, v] of [[-0.4, A.vlo - 0.4], [-0.4, A.vhi + 0.4], [A.D + 0.4, A.vlo - 0.4], [A.D + 0.4, A.vhi + 0.4]]) for (const dy of [-0.4, A.kind === 'balloon' ? 2.4 : 1.0]) {   // (풍선 높이까지)
      const w = arenaWorld(A, u, v), dx = w.x - c.x, dz = w.z - c.z;
      const depth0 = dy * sp + dz * cp, y = dy * cp - dz * sp;   // 카메라 쪽으로 가까운 정도 · 화면 위아래 (위 +)
      pts.push([depth0, y]);
      need = Math.max(need, Math.abs(dx) / (tn * asp * 0.97) + depth0, Math.abs(y) / (tn * (ARENA_TOP + ARENA_BOT) / 2) + depth0);
    }
    // 위아래 여백이 달라서(위 HUD · 아래 조이스틱) 공터 위아래 끝의 가운데가 두 여백 사이 가운데에 오게 보는 점을 앞뒤(z)로 옮김
    let ymax = -9, ymin = 9;
    for (const [d0, y] of pts) { const ny = y / (tn * (need - d0)); ymax = Math.max(ymax, ny); ymin = Math.min(ymin, ny); }
    const shift = (ARENA_TOP - ARENA_BOT) / 2 - (ymax + ymin) / 2;   // 화면 위아래로 옮길 양 (NDC, - = 아래로)
    A.camD = need; A.cx = c.x; A.cz = c.z + shift * tn * need / sp;
  }
  camTarget.set(A.cx, A.oy + A.camD * sp, A.cz + A.camD * cp);
  lookTarget.set(A.cx, A.oy, A.cz);
}
function resetArena(A) {
  if (!A) return;
  A.open = A.kind === 'maze'; A.got = 0; A.inside = false; A.gateK = 0;
  for (const b of A.balloons) { b.up = false; b.t = 0; b.a = b.a0; b.g.visible = true; if (b.buoy) b.buoy.visible = true; b.g.rotation.z = 0; if (!b.petals) b.core.scale.setScalar(0.01); if (b.petals) { setLotusOpen(b.petals, 0); b.core.visible = false; b.bf.visible = true; b.bf.position.set(0, 0.62, 0); b.bf.rotation.set(0, 0, 0); } }
  for (const c of A.coins) { c.taken = false; c.m.visible = true; }
  if (A.signCv) arenaSign(A);
  if (A.lz) { world.group.remove(A.lz.g); world.group.remove(A.lz.g.userData.shadow); A.lz = null; }   // 🐊 다시 들어가면 새로
}
// 🎈 물길 풍선: 둥실둥실 · 오리가 닿으면 하늘로 (🪙+1)
function updateTrackBalloons(dt) {   // 🪷 연꽃 봉오리: 오리가 닿으면 활짝 핌 (반짝 + 코인 1)
  const L = world && world.trackBalloons;
  if (!L || !L.length) return;
  for (const b of L) {
    if (Math.abs(b.idx - P.idx) > 140) continue;
    if (!b.petals) {   // ⛄ 꼬마 눈사람: 닿으면 모자·목도리·당근 코가 뿅 + 폴짝
      if (b.up) {
        b.t += dt;
        const k = Math.min(1, b.t / 0.4), e = 1 - Math.pow(1 - k, 3);
        b.core.scale.setScalar(Math.max(0.01, e * (1 + Math.sin(k * Math.PI) * 0.25)));
        b.g.position.y = b.y + Math.abs(Math.sin(Math.min(b.t, 1.2) * Math.PI * 2.5)) * 0.25 * Math.max(0, 1 - b.t / 1.2);
        b.g.rotation.z = Math.sin(b.t * 14) * 0.12 * Math.max(0, 1 - b.t / 1.2);
        if (b.t < 1.2 && Math.random() < dt * 10) spawnSprite(starTex, b.x + (Math.random() - 0.5) * 0.6, b.y + 0.6 + Math.random() * 0.4, b.z + (Math.random() - 0.5) * 0.6, 0, 0.8, 0, 0.14, 0.6);
        continue;
      }
      b.g.position.y = b.y; b.g.rotation.z = Math.sin(elapsed * 1.6 + b.ph) * 0.03;
    } else {
    b.g.position.y = b.y + Math.sin(elapsed * 1.8 + b.ph) * 0.025;   // 물 위에서 살랑
    b.g.rotation.z = Math.sin(elapsed * 1.3 + b.ph) * 0.03;
    }
    if (b.up) {
      b.t += dt;
      const k = Math.min(1, b.t / 0.55), e = 1 - Math.pow(1 - k, 3);
      setLotusOpen(b.petals, e * (1 + Math.sin(k * Math.PI) * 0.08)); b.core.visible = k > 0.25;
      if (b.t < 1.4 && Math.random() < dt * 10) spawnSprite(starTex, b.x + (Math.random() - 0.5) * 0.6, b.y + 0.5 + Math.random() * 0.4, b.z + (Math.random() - 0.5) * 0.6, 0, 0.8, 0, 0.14, 0.6);
      if (b.bf && b.bf.visible) {   // 🦋 놀란 나비가 빙글빙글 팔랑팔랑 하늘로
        const tt = b.t, r = 0.3 + tt * 0.45;
        b.bf.position.set(Math.sin(tt * 3.4 + b.ph) * r, 0.62 + tt * 1.2 + Math.sin(tt * 7) * 0.15, Math.cos(tt * 3.4 + b.ph) * r);
        b.bf.rotation.y = -(tt * 3.4 + b.ph) + Math.PI; animBug(b.bf, tt, true, b.ph);
        if (tt > 4.5) b.bf.visible = false;
      }
      continue;
    }
    if (b.bf) animBug(b.bf, elapsed, false, b.ph);   // 봉오리 위에서 날개 접었다 폈다
    if (state === 'playing' && !P.cart && Math.abs(b.idx - P.idx) < 12 && (b.x - P.x) ** 2 + (b.z - P.z) ** 2 < BALLOON_R * BALLOON_R && Math.abs(b.y - P.y) < 1.2) {
      b.up = true; b.t = 0;
      stats.balloons = (stats.balloons || 0) + 1;
      save.coins = (save.coins || 0) + 1; stats.coins++; updateCoinsHud(true); updateLotusHud(true);
      Sfx.bloom(stats.balloons - 1); buzz(20, 80);
      if (!b.petals) { burst(b.x, b.y + 0.5, b.z, 10, 1.8, 0.08, 0.5); if (!world.balloonHint) { world.balloonHint = true; quietToast(t('snowmanToast'), 1300); } }
      if (b.bf) meet('butterfly', 0.6);   // 📒 나비를 날려 보내면 도감에
      for (let k = 0; k < 6; k++) spawnSprite(starTex, b.x, b.y + 0.6, b.z, (Math.random() - 0.5) * 2, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 2, 0.2, 0.7);
      if (!world.balloonHint) { world.balloonHint = true; quietToast(t('balloonToast'), 1300); }
    }
  }
}
function updateGifts(dt) {   // 🎁 크리스마스 선물 상자: 물 위에서 빙글빙글 둥실, 닿으면 뚜껑이 펑! 코인 +3
  const G = world && world.gifts;
  if (!G || !G.length) return;
  for (const b of G) {
    if (Math.abs(b.idx - P.idx) > 140) continue;
    if (b.got) {
      if (!b.g.visible) continue;
      b.t += dt; const k = b.t / 0.45;
      b.g.position.y = b.y + 0.1 + k * 0.9; b.g.scale.setScalar(Math.max(0.01, 1.15 * (1 - k))); b.g.rotation.y += dt * 14;
      if (k >= 1) b.g.visible = false;
      continue;
    }
    b.g.position.y = b.y + 0.08 + Math.sin(elapsed * 2.2 + b.ph) * 0.06;
    b.g.rotation.y = elapsed * 1.1 + b.ph;
    if (state === 'playing' && !P.cart && Math.abs(b.idx - P.idx) < 12 && (b.x - P.x) ** 2 + (b.z - P.z) ** 2 < 0.85 * 0.85 && Math.abs(b.y - P.y) < 1.2) {
      b.got = true; b.t = 0;
      save.coins = (save.coins || 0) + 3; stats.coins += 3; updateCoinsHud(true);
      Sfx.coin(); setTimeout(() => Sfx.coin(), 90); setTimeout(() => Sfx.power(), 180); buzz(30, 120);
      burst(b.x, b.y + 0.5, b.z, 18, 2.6, 0.09, 0.7);
      for (let k = 0; k < 10; k++) spawnSprite(starTex, b.x, b.y + 0.6, b.z, (Math.random() - 0.5) * 3, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 3, 0.22, 0.8);
      if (!world.giftHint) { world.giftHint = true; showToast(t('giftToast'), 1500); }
    }
  }
}
function updateArena(dt) {
  const A = world && world.arena;
  const showB = !!(A && A.kind === 'balloon' && P.arena && (state === 'playing' || state === 'countdown'));
  if ($('#hudBalloons').classList.contains('hidden') === showB) $('#hudBalloons').classList.toggle('hidden', !showB);   // 🎈 공터 안에서만 풍선 수
  if (!A) return;
  updateArenaLurk(A, dt);
  const on = Math.abs(P.idx - A.i0) < 260;   // 멀리 있을 땐 움직임 생략
  for (const b of A.balloons) {
    // 🪷 피었든 안 피었든 물살을 따라 계속 떠다님
    if (on || b.up) {
      if (A.wh) { const W0 = A.wh[b.w]; b.a += W0.dir * dt * A.flow * 0.55 / Math.max(2, b.rr) * 0.4; b.u = W0.u + Math.cos(b.a) * b.rr * W0.E; b.v = W0.v + Math.sin(b.a) * b.rr; }   // 자기 회오리를 따라 천천히
      else { b.u = b.u0; b.v = b.v0 + Math.sin(elapsed * 0.7 + b.ph) * 0.45; }
      b.g.position.set(A.LX(b.v), arenaSurfY(A, b.u, b.v) + Math.sin(elapsed * 1.8 + b.ph) * 0.03, A.LZ(b.u));
      b.g.rotation.z = Math.sin(elapsed * 1.3 + b.ph) * 0.03;
    }
    if (b.up) {   // 🪷 활짝 핌 · ✨ 반딧불이는 반짝반짝 빙글빙글 하늘로
      b.t += dt;
      const k = Math.min(1, b.t / 0.55);
      if (!b.petals) { const e = 1 - Math.pow(1 - Math.min(1, b.t / 0.4), 3); b.core.scale.setScalar(Math.max(0.01, e)); b.g.position.y += Math.abs(Math.sin(Math.min(b.t, 1.2) * Math.PI * 2.5)) * 0.3 * Math.max(0, 1 - b.t / 1.2); }   // ⛄ 모자·목도리 뿅 + 폴짝
      else { setLotusOpen(b.petals, (1 - Math.pow(1 - k, 3)) * (1 + Math.sin(k * Math.PI) * 0.08)); b.core.visible = k > 0.25; }
      if (b.bf.visible) {
        const tt = b.t, r = 0.3 + tt * 0.45;
        b.bf.position.set(Math.sin(tt * 3.4 + b.ph) * r, 0.62 + tt * 1.2 + Math.sin(tt * 7) * 0.15, Math.cos(tt * 3.4 + b.ph) * r);
        b.bf.rotation.y = -(tt * 3.4 + b.ph) + Math.PI; animBug(b.bf, tt, true, b.ph);
        if (!b.bf.userData.butterfly && Math.random() < dt * 14) { const wp = b.bf.getWorldPosition(new THREE.Vector3()); spawnSprite(starTex, wp.x, wp.y, wp.z, 0, -0.3, 0, 0.1, 0.5); }   // 반딧불이는 반짝 꼬리
        if (tt > 4.5) b.bf.visible = false;
      }
      continue;
    }
    if (on) animBug(b.bf, elapsed, false, b.ph);   // 앉아서 깜빡깜빡 / 날개 접었다 폈다
  }
  for (const c of A.coins) if (!c.taken) c.m.rotation.y = elapsed * 3 + c.u;
  for (const W0 of A.wh || []) W0.m.rotation.z -= W0.dir * dt * 1.2;
  if (A.gate) {
    A.gateK += ((A.open ? 1 : 0) - A.gateK) * damp(2.5, dt);
    A.gate.position.y = -1.45 * A.gateK; A.gate.visible = A.gateK < 0.98;
  }
  if (on) for (const f of A.foam) {   // 거품 조각: 물살을 따라 흘러가다 사라지고 다른 자리에서 다시
    const fl = arenaFlow(A, f.u, f.v);
    f.u += fl.fu * dt; f.v += fl.fv * dt; f.life -= dt;
    if (f.life <= 0 || f.u < 0.2 || f.u > A.D - 0.2 || f.v < A.vlo + 0.2 || f.v > A.vhi - 0.2) arenaFoamSpawn(A, f);
    const sp = Math.hypot(fl.fu, fl.fv), s = Math.sin(Math.PI * clamp(f.life / f.L, 0, 1));
    f.m.position.set(A.LX(f.v), 0.05 + arenaSurfY(A, f.u, f.v), A.LZ(f.u));
    f.m.scale.set((0.16 + sp * 0.1) * s + 0.001, 1, 0.07 * s + 0.001);
    f.m.rotation.y = Math.atan2(fl.fu, -fl.fv);   // 흐르는 방향으로 길쭉하게
  }
}

// 다 자란 오리의 새 보금자리: 작은 나무 오리 집
// 꽃 한 송이 (꽃잎 5장 + 노란 가운데 + 줄기)
function makeFlower(col, s = 1) {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(decoGeo.cyl, toon(0x5fae4e)); stem.scale.set(0.018, 0.22, 0.018); stem.position.y = 0.11; g.add(stem);
  const head = new THREE.Group(); head.position.y = 0.23; g.add(head);
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * Math.PI * 2, p = new THREE.Mesh(sphLow, toon(col));
    p.scale.set(0.065, 0.022, 0.045); p.position.set(Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06); p.rotation.y = -a; head.add(p);
  }
  const c = new THREE.Mesh(sphLow, toon(0xffc93c)); c.scale.setScalar(0.035); c.position.y = 0.012; head.add(c);
  g.scale.setScalar(s);
  return g;
}
// 튤립 (줄기 + 잎 + 컵 모양 꽃)
function makeTulip(col, s = 1) {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(decoGeo.cyl, toon(0x5fae4e)); stem.scale.set(0.02, 0.3, 0.02); stem.position.y = 0.15; g.add(stem);
  const leaf = new THREE.Mesh(sphLow, toon(0x6cc46d)); leaf.scale.set(0.03, 0.13, 0.06); leaf.position.set(0.035, 0.1, 0); leaf.rotation.z = -0.4; g.add(leaf);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.045, 0.13, 7), toon(col)); cup.position.y = 0.34; g.add(cup);
  for (let k = 0; k < 3; k++) { const tip = new THREE.Mesh(decoGeo.cone, toon(col)); tip.scale.set(0.035, 0.06, 0.035); tip.position.set(Math.cos(k * 2.1) * 0.045, 0.42, Math.sin(k * 2.1) * 0.045); g.add(tip); }
  g.scale.setScalar(s);
  return g;
}
// 🏡 별 120개 보상: 흰 울타리 · 튤립 꽃밭 · 꽃 넝쿨 아치 · 반짝이 전구 · 가랜드 · 랜턴 · 우체통 · 풍선 · 연못가 꽃
function decorateDreamHome(group, home, c, PR, EY, momA, add) {
  const pol = (da, r, y = 0) => V(c.x + Math.cos(momA + da) * r, EY + y, c.z + Math.sin(momA + da) * r);
  const put = (m, da, r, y = 0) => { m.position.copy(pol(da, r, y)); m.rotation.y = Math.atan2(c.x - m.position.x, c.z - m.position.z); group.add(m); return m; };
  const pastel = [0xff8fb1, 0xffffff, 0xffd84d, 0xc7a8ff, 0xff9f6b, 0x8fdcc0];
  const bulbs = [0xfff1a8, 0xffb3c7, 0xb5e8ff, 0xd7c2ff, 0xffd59e].map(cl => new THREE.MeshBasicMaterial({ color: cl }));
  // 집: 창문에 따뜻한 불 + 문 앞을 비추는 작은 불빛
  if (home.userData.win) home.userData.win.material = new THREE.MeshBasicMaterial({ color: 0xffe28a });
  const lamp = new THREE.PointLight(0xffc874, 1.1, 10, 1.6); lamp.position.copy(pol(0, PR + 0.2, 2.0)); group.add(lamp);
  // 흰 나무 울타리 (집 뒤쪽을 감싸는 반원) + 기둥마다 반짝이 전구
  const R = PR + 3.0, white = toon(0xfffaf0);
  for (let da = -0.78; da <= 0.781; da += 0.09) {
    const post = put(new THREE.Mesh(decoGeo.cyl7, white), da, R, 0.32); post.scale.set(0.055, 0.64, 0.055);
    const tip = put(new THREE.Mesh(decoGeo.cone, white), da, R, 0.7); tip.scale.set(0.07, 0.12, 0.07);
    if (da < 0.77) {
      const a = pol(da, R), b = pol(da + 0.09, R), mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
      for (const y of [0.2, 0.48]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.03), white);
        rail.position.set(mid.x, EY + y, mid.z); rail.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x); group.add(rail);
      }
    }
    const bulb = new THREE.Mesh(sphLow, bulbs[Math.round((da + 1) * 11) % bulbs.length]); bulb.scale.setScalar(0.06); bulb.position.copy(pol(da, R, 0.82)); group.add(bulb);
  }
  // 튤립 꽃밭: 집 양옆, 울타리 안쪽에 세 줄
  const tulipCols = [0xff5d7a, 0xff9fb6, 0xffd84d, 0xffffff, 0xb28dff];
  let n = 0;
  for (const side of [-1, 1]) for (let row = 0; row < 3; row++) for (let k = 0; k < 7; k++) {
    const da = side * (0.27 + k * 0.065 + (row % 2) * 0.03), r = R - 0.4 - row * 0.32;
    put(makeTulip(tulipCols[(n++) % tulipCols.length], 1.15 + ((k + row) % 3) * 0.12), da, r);
  }
  // 연못 쪽 양옆 랜턴 기둥 + 둘 사이에 알록달록 가랜드(삼각 깃발)
  const poles = [];
  for (const sx of [-1, 1]) {
    const da = sx * 0.62, r = PR + 0.6;   // 집(1.4배) 높이에 맞춘 랜턴 기둥. 가랜드 줄이 집 앞(연못 위)으로 지나가게 양옆으로 넓게
    const pole = put(new THREE.Mesh(decoGeo.cyl, toon(0x8a5a35)), da, r, 1.26); pole.scale.set(0.065, 2.52, 0.065);
    put(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.26), new THREE.MeshBasicMaterial({ color: 0xffe9a8 })), da, r, 2.66);
    const cap = put(new THREE.Mesh(decoGeo.cone, toon(0x6b4a2e)), da, r, 2.88); cap.scale.set(0.24, 0.19, 0.24);
    poles.push(pol(da, r, 2.4));
  }
  const flagCols = [0xff6b8b, 0xffd84d, 0x74c0fc, 0x8ce99a, 0xc7a8ff];
  const lineAng = Math.atan2(poles[1].x - poles[0].x, poles[1].z - poles[0].z);
  for (let k = 0; k <= 10; k++) {
    const u = k / 10, p = poles[0].clone().lerp(poles[1], u); p.y -= Math.sin(u * Math.PI) * 0.45;   // 아래로 살짝 처진 줄
    if (k < 10) {
      const q = poles[0].clone().lerp(poles[1], u + 0.05); q.y -= Math.sin((u + 0.05) * Math.PI) * 0.45;
      const fl = new THREE.Mesh(decoGeo.cone, toon(flagCols[k % flagCols.length], { side: THREE.DoubleSide }));
      fl.scale.set(0.16, 0.29, 0.025); fl.rotation.set(Math.PI, lineAng + Math.PI / 2, 0);
      fl.position.set(q.x, q.y - 0.16, q.z); group.add(fl);
    }
    const bb = new THREE.Mesh(sphLow, bulbs[k % bulbs.length]); bb.scale.setScalar(0.055); bb.position.copy(p); group.add(bb);
  }
  // 우체통 (빨간 우편함 + 노란 깃발)
  const mail = new THREE.Group();
  const mp = new THREE.Mesh(decoGeo.cyl, toon(0x8a5a35)); mp.scale.set(0.04, 0.6, 0.04); mp.position.y = 0.3; mail.add(mp);
  addOutlined(mail, new THREE.BoxGeometry(1, 1, 1), toon(0xff5a5f), V(0, 0.68, 0), V(0.22, 0.18, 0.32), true, 0.03);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.08), toon(0xffd84d)); flag.position.set(0.13, 0.78, 0.05); mail.add(flag);
  put(mail, 0.85, PR + 0.9);
  // 풍선 세 개 (집 옆 울타리에 묶임)
  const balloons = new THREE.Group();
  [[0xff6b8b, -0.18, 1.55], [0x74c0fc, 0.05, 1.75], [0xffd84d, 0.22, 1.5]].forEach(([cl, x, y]) => {
    addOutlined(balloons, sph, toon(cl), V(x, y, 0), V(0.17, 0.21, 0.17), true, 0.025);
    const str = new THREE.Mesh(decoGeo.cyl, new THREE.MeshBasicMaterial({ color: 0xffffff })); str.scale.set(0.006, y - 0.2, 0.006); str.position.set(x / 2, (y - 0.2) / 2 + 0.2, 0); str.rotation.z = -x * 0.4; balloons.add(str);
  });
  put(balloons, -0.62, R - 0.05, 0.5);
  // 연못가를 따라 꽃 (집 쪽 반원)
  for (let k = 0; k < 30; k++) {
    const da = (k / 29 - 0.5) * 2.4;
    if (Math.abs(da) < 0.26) continue;   // 집 자리 비움
    put(makeFlower(pastel[k % pastel.length], 1.3 + (k % 3) * 0.15), da, PR + 0.45 + (k % 2) * 0.25);
  }
  // 집 양옆 분홍 꽃 핀 나무
  for (const da of [-0.95, 0.95]) {
    const tr = add(makeTree(c.x + Math.cos(momA + da) * (PR + 2.2), EY, c.z + Math.sin(momA + da) * (PR + 2.2), 0.85));
    for (let k = 0; k < 6; k++) { const bl = new THREE.Mesh(sphLow, toon(0xffb3c7)); bl.scale.setScalar(0.12); bl.position.set(Math.cos(k) * 0.55, 1.5 + (k % 3) * 0.25, Math.sin(k) * 0.55); tr.add(bl); }
  }
}
function makeHome() {
  const g = new THREE.Group();
  const wood = toon(0xe0aa6a), roofC = toon(0xe8735a), dark = toon(0x6b4a2e);
  g.userData.roofMat = roofC;   // 🛍️ 상점에서 지붕 색을 바꿈
  const body = addOutlined(g, new THREE.BoxGeometry(1, 1, 1), wood, V(0, 0.6, 0), V(1.7, 1.2, 1.5));
  body.castShadow = true;
  for (const sx of [-1, 1]) {                                     // 박공 지붕
    const r = addOutlined(g, new THREE.BoxGeometry(1, 1, 1), roofC, V(sx * 0.48, 1.5, 0), V(1.18, 0.14, 1.75));
    r.rotation.z = -sx * 0.62; r.castShadow = true;
  }
  const tri = new THREE.Shape(); tri.moveTo(-0.85, 0); tri.lineTo(0.85, 0); tri.lineTo(0, 0.62); tri.lineTo(-0.85, 0);
  const gableGeo = new THREE.ExtrudeGeometry(tri, { depth: 1.5, bevelEnabled: false }); gableGeo.translate(0, 0, -0.75);
  const gable = new THREE.Mesh(gableGeo, wood); gable.position.set(0, 1.2, 0); g.add(gable);   // 지붕 아래 삼각벽 (앞뒤 박공)
  const door = new THREE.Mesh(new THREE.CircleGeometry(0.33, 18), dark);   // 둥근 문 (앞 = +z)
  door.position.set(0, 0.55, 0.756); g.add(door);
  const win = new THREE.Mesh(new THREE.CircleGeometry(0.14, 14), toon(0xfff3b0));
  win.position.set(0, 1.0, 0.757); g.add(win); g.userData.win = win;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.4, 0.22), toon(0xc2b294));
  chimney.position.set(0.45, 1.85, -0.3); g.add(chimney);
  const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false }));
  heart.scale.setScalar(0.5); heart.position.set(0, 2.35, 0); g.add(heart);
  return g;
}
// 부들(갈대) 한 무리
function makeReeds(x, y, z, seed) {
  const g = new THREE.Group();
  for (let k = 0; k < 3; k++) {
    const h = 0.9 + ((seed * 3 + k) % 4) * 0.15;
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, h, 5), toon(0x6fb85a));
    st.position.set((k - 1) * 0.14, h / 2, (k % 2) * 0.1); st.rotation.z = (k - 1) * 0.12; g.add(st);
    const top = new THREE.Mesh(sphLow, toon(0x8b5a35));
    top.scale.set(0.06, 0.16, 0.06); top.position.set((k - 1) * 0.14 + (k - 1) * 0.12 * -h / 2 * 0.1, h - 0.05, (k % 2) * 0.1); g.add(top);
  }
  g.position.set(x, y, z);
  return g;
}

// ---------- 바이옴 풍경 만들기 ----------
const decoGeo = {
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14), cyl7: new THREE.CylinderGeometry(1, 1.12, 1, 7), cone: new THREE.ConeGeometry(1, 1, 7),
  ico: new THREE.IcosahedronGeometry(1, 0),
  frust: new THREE.CylinderGeometry(0.45 * 1.015, 1.015, 1, 7, 1, true),   // 원뿔 아랫부분을 살짝 덮는 띠
};
for (const g of Object.values(decoGeo)) g.userData.keep = true;   // 레벨 바뀔 때 지우지 않는 공용 모양
// ---------- 🛍️ 오리 상점: 코인으로 물건을 사서 마지막 레벨 내 집 연못가를 꾸밈 ----------
// da = 집 방향(momA)에서 벌어진 각도, r = 연못 가운데에서 거리 (PR 기준 +/-), pond = 연못 위에 둥실
const SHOP = [
  { id: 'parasol', cat: 'yard', icon: '⛱️', price: 30, da: 1.5, r: 1.95, ko: '파라솔', en: 'Parasol' },
  { id: 'chairs', cat: 'yard', icon: '🏖️', price: 25, da: 1.5, r: 1.2, ko: '비치 의자', en: 'Beach Chairs' },
  { id: 'bbq', cat: 'yard', icon: '🍖', price: 40, da: -1.4, r: 1.9, clear: 2.0, ko: '바베큐 그릴', en: 'BBQ Grill' },
  { id: 'picnic', cat: 'yard', icon: '🧺', price: 35, da: -1.88, r: 2.0, clear: 2.2, ko: '피크닉 테이블', en: 'Picnic Table' },
  { id: 'bonfire', cat: 'yard', icon: '🔥', price: 45, da: -2.4, r: 1.9, clear: 2.6, ko: '모닥불', en: 'Campfire' },
  { id: 'swing', cat: 'yard', icon: '🎠', price: 50, da: 2.05, r: 2.0, ko: '그네', en: 'Swing' },
  { id: 'slide', cat: 'yard', icon: '🛝', price: 60, da: 2.55, r: 1.8, ko: '미끄럼틀', en: 'Slide' },
  { id: 'pots', cat: 'yard', icon: '🌻', price: 15, da: -1.1, r: 1.5, ko: '해바라기 화분', en: 'Sunflower Pots' },
  { id: 'dock', cat: 'pond', icon: '🪵', price: 40, da: -0.8, r: 0, fda: -1.5, ko: '나무 선착장', en: 'Wooden Dock' },
  { id: 'swan', cat: 'pond', icon: '🦢', price: 55, da: -1.15, r: -1.7, fda: -2.05, fr: -1.8, ko: '백조 보트', en: 'Swan Boat' },
  { id: 'fountain', cat: 'pond', icon: '⛲', price: 50, da: 0.9, r: -1.9, fda: 2.0, fr: -2.6, ko: '연못 분수', en: 'Pond Fountain' },
  { id: 'lamps', cat: 'house', icon: '🏮', price: 30, ko: '현관 등불', en: 'Porch Lamps' },
  { id: 'flowerbox', cat: 'house', icon: '🌷', price: 20, ko: '창문 꽃상자', en: 'Window Flowers' },
  { id: 'smoke', cat: 'house', icon: '💨', price: 15, ko: '굴뚝 연기', en: 'Chimney Smoke' },
  { id: 'roof_blue', cat: 'roof', icon: '🟦', price: 20, color: 0x5b9bf0, ko: '파란 지붕', en: 'Blue Roof' },
  { id: 'roof_green', cat: 'roof', icon: '🟩', price: 20, color: 0x5cbf6a, ko: '초록 지붕', en: 'Green Roof' },
  { id: 'roof_purple', cat: 'roof', icon: '🟪', price: 25, color: 0xa47be0, ko: '보라 지붕', en: 'Purple Roof' },
  { id: 'roof_pink', cat: 'roof', icon: '🩷', price: 25, color: 0xff8fb8, ko: '분홍 지붕', en: 'Pink Roof' },
  // 🎄 크리스마스 시즌에만 살 수 있음 (산 건 계속 남음)
  { id: 'xtree', cat: 'xmas', icon: '🎄', price: 40, da: 0.62, r: 1.85, clear: 1.4, xmas: true, ko: '크리스마스 트리', en: 'Christmas Tree' },
  { id: 'snowman', cat: 'xmas', icon: '⛄', price: 30, da: -0.66, r: 1.45, clear: 1.2, xmas: true, ko: '눈사람', en: 'Snowman' },
  { id: 'xlights', cat: 'xmas', icon: '💡', price: 25, xmas: true, ko: '반짝이 전구 (집)', en: 'Twinkle Lights (House)' },
];
const SHOP_CATS = ['xmas', 'yard', 'pond', 'house', 'roof'];
// 🎄 크리스마스 시즌 (12월 1일 ~ 1월 6일): 산타 모자 선물 · 상점 크리스마스 물건 · 코스 위 🎁 선물 상자 · 첫 화면 트리
//    개발용 미리보기에선 주소 뒤 ?xmas=1 / ?xmas=0 으로 켜고 끔 (이 브라우저에 저장)
let XMAS_FORCE = null;
try {
  if (DEV_BUILD) {
    const q = new URLSearchParams(location.search).get('xmas');
    if (q === '1' || q === '0') localStorage.setItem('duckwaterway.xmas', q);
    const v = localStorage.getItem('duckwaterway.xmas'); if (v === '1' || v === '0') XMAS_FORCE = v === '1';
  }
} catch (e) {}
function isXmas() {
  if (XMAS_FORCE !== null) return XMAS_FORCE;
  const d = new Date(), m = d.getMonth();
  return m === 11 || (m === 0 && d.getDate() <= 6);
}
// ❄️ 겨울 시즌 (12월 1일 ~ 2월 말): 눈송이 모으기 · 겨울 한정 꾸미기 · 눈썰매 레이스. 개발 미리보기에선 ?winter=1 / ?winter=0
let WINTER_FORCE = null;
try {
  if (DEV_BUILD) {
    const q = new URLSearchParams(location.search).get('winter');
    if (q === '1' || q === '0') localStorage.setItem('duckwaterway.winter', q);
    const v = localStorage.getItem('duckwaterway.winter'); if (v === '1' || v === '0') WINTER_FORCE = v === '1';
  }
} catch (e) {}
function isWinter() {
  if (WINTER_FORCE !== null) return WINTER_FORCE;
  const m = new Date().getMonth();
  return m === 11 || m === 0 || m === 1;
}
function updateSnowHud(bump) {
  const el = $('#hudSnow'), on = isWinter() || (save.snow || 0) > 0;
  el.classList.toggle('hidden', !on);
  el.textContent = `❄️ ${save.snow || 0}`;
  if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
}
function updateSnowflakes(dt) {   // ❄️ 눈송이: 빙글빙글 둥실, 닿으면 반짝 (눈송이 +1)
  const F = world && world.snowflakes;
  if (!F || !F.length) return;
  for (const b of F) {
    if (Math.abs(b.idx - P.idx) > 140) continue;
    if (b.got) {
      if (!b.g.visible) continue;
      b.t += dt; const k = b.t / 0.4;
      b.g.position.y = b.y + k * 0.8; b.g.scale.setScalar(Math.max(0.01, 1 - k)); b.g.userData.arm.rotation.z += dt * 18;
      if (k >= 1) b.g.visible = false;
      continue;
    }
    b.g.position.y = b.y + Math.sin(elapsed * 2.4 + b.ph) * 0.07;
    b.g.rotation.y = elapsed * 1.4 + b.ph;
    b.g.userData.arm.rotation.z = elapsed * 0.8 + b.ph;
    if ((state === 'playing' || state === 'outro') && !P.cart && Math.abs(b.idx - P.idx) < 12 && (b.x - P.x) ** 2 + (b.z - P.z) ** 2 < 0.8 * 0.8 && Math.abs(b.y - P.y) < 1.2) {
      b.got = true; b.t = 0;
      save.snow = (save.snow || 0) + 1; stats.snow++; updateSnowHud(true);
      Sfx.coin(); setTimeout(() => Sfx.bloom(), 80); buzz(20, 90);
      for (let k = 0; k < 6; k++) spawnSprite(starTex, b.x, b.y + 0.3, b.z, (Math.random() - 0.5) * 2.4, 1 + Math.random() * 1.4, (Math.random() - 0.5) * 2.4, 0.18, 0.6);
      if (!save.snowHint) { save.snowHint = true; showToast(t('snowToast'), 2200); }
    }
  }
}
// 🎅 시즌마다 한 번: 산타 모자를 선물로 줌 (한 번 받으면 계속 내 것)
function xmasGreet() {
  if (!isXmas()) return;
  const d = new Date(), key = d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
  if (save.xmasGift === key) return;
  save.xmasGift = key; (save.looksBought = save.looksBought || {}).santa = true; persist();
  const santa = LOOKS.find(l => l.id === 'santa');
  cardToast(() => lookThumb(santa), t('xmasTitle'), t('xmasGift'), 0, 4);   // (첫 화면엔 HUD 안내가 안 보여서 카드로)
  setTimeout(() => Sfx.quack(1.3), 300);
}
// 🎁 선물 상자 (코스 위 · 트리 밑)
function makePresent(col, rib, s = 1) {
  const g = new THREE.Group();
  addOutlined(g, BOX, toon(col), V(0, 0.2 * s, 0), V(0.4 * s, 0.4 * s, 0.4 * s), true, 0.025);
  const rm = toon(rib);
  sm(g, BOX, rib, 0, 0.2 * s, 0, 0.09 * s, 0.415 * s, 0.415 * s); sm(g, BOX, rib, 0, 0.2 * s, 0, 0.415 * s, 0.415 * s, 0.09 * s);   // 리본 띠 (열십자)
  for (const sx of [-1, 1]) { const b = new THREE.Mesh(sphLow, rm); b.scale.set(0.1 * s, 0.07 * s, 0.05 * s); b.position.set(sx * 0.07 * s, 0.44 * s, 0); b.rotation.z = sx * 0.5; g.add(b); }   // 위 나비 리본
  return g;
}
const shopName = it => (LANG === 'en' ? it.en : it.ko);
function shopSave() {
  if (!save.shop) save.shop = { owned: {}, off: {}, roof: '' };
  return save.shop;
}
const shopOn = id => { const s = shopSave(); return !!s.owned[id] && !s.off[id]; };
// 집 둘레 자리 (월드 좌표)
function shopSpot(it, ctx) {   // 가족 연못(ctx.home 없음)에선 가족과 겹치지 않는 자리(fda·fr)로
  const fam = !ctx.home, a = ctx.momA + (fam && it.fda !== undefined ? it.fda : it.da), r = ctx.PR + (fam && it.fr !== undefined ? it.fr : it.r);
  return { x: ctx.c.x + Math.cos(a) * r, z: ctx.c.z + Math.sin(a) * r };
}
// 산 물건이 놓일 자리 근처엔 나무를 심지 않음
function shopBlocked(x, z, ctx) {
  return SHOP.some(it => it.da !== undefined && shopOn(it.id) && (p => (p.x - x) ** 2 + (p.z - z) ** 2 < (it.clear || 1.6) ** 2)(shopSpot(it, ctx)));
}
function sm(g, geo, col, x, y, z, sx, sy, sz, basic) {   // 작은 부품 하나
  const m = new THREE.Mesh(geo, basic ? new THREE.MeshBasicMaterial({ color: col }) : toon(col));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = !basic; g.add(m); return m;
}
const BOX = new THREE.BoxGeometry(1, 1, 1); BOX.userData.keep = true;
const FOUNTAIN_S = 0.62;   // ⛲ 연못 분수 크기 (예전 0.95 는 호수에 너무 커서 줄임) (오리가 피해 가는 둘레도 이 값으로)
const SHOP_BUILD = {
  parasol(g) {
    sm(g, decoGeo.cyl, 0xffffff, 0, 0.85, 0, 0.035, 1.7, 0.035);
    const cols = [0xff5d7a, 0xffffff];
    for (let k = 0; k < 8; k++) {   // 빨강·하양 줄무늬 우산
      const seg = new THREE.Mesh(new THREE.ConeGeometry(1, 0.38, 3, 1, true, k * Math.PI / 4, Math.PI / 4), toon(cols[k % 2], { side: THREE.DoubleSide }));
      seg.position.y = 1.7; seg.scale.setScalar(1.05); g.add(seg);
    }
    sm(g, sphLow, 0xffffff, 0, 1.9, 0, 0.06, 0.06, 0.06);
  },
  chairs(g) {
    for (const sx of [-0.45, 0.45]) {
      const c = new THREE.Group(); c.position.x = sx; g.add(c);
      sm(c, BOX, 0x74c0fc, 0, 0.22, 0.12, 0.42, 0.05, 0.75);                                  // 앉는 판
      const back = sm(c, BOX, 0xffffff, 0, 0.42, -0.36, 0.42, 0.05, 0.5); back.rotation.x = 1.0;   // 등받이
      for (const lx of [-0.18, 0.18]) for (const lz of [-0.2, 0.42]) sm(c, BOX, 0xd9d2c3, lx, 0.1, lz, 0.04, 0.2, 0.04);
      sm(c, BOX, 0xffd84d, 0, 0.255, 0.1, 0.36, 0.02, 0.6);                                   // 노란 수건
    }
  },
  bbq(g) {
    for (let k = 0; k < 3; k++) { const a = k * 2.1; const leg = sm(g, decoGeo.cyl, 0x444444, Math.cos(a) * 0.18, 0.25, Math.sin(a) * 0.18, 0.025, 0.5, 0.025); leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); }
    const kettle = toon(0x2f2f35, { side: THREE.DoubleSide }), steel = toon(0x9aa0a6), wood = toon(0xa8743f);
    sm(g, decoGeo.cyl, 0x55555c, 0, 0.2, 0, 0.2, 0.015, 0.2);                                 // 다리를 잇는 받침판
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 9, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), kettle); bowl.position.y = 0.6; bowl.castShadow = true; g.add(bowl);   // (안쪽 면도 그려서 어느 쪽에서 봐도 속이 비어 보이지 않게)
    const rimGeo = new THREE.TorusGeometry(0.32, 0.018, 6, 28);
    const rim = new THREE.Mesh(rimGeo, steel); rim.rotation.x = Math.PI / 2; rim.position.y = 0.6; g.add(rim);   // 그릇 테두리
    for (const sx of [-1, 1]) { const hd = new THREE.Mesh(BOX, wood); hd.scale.set(0.05, 0.04, 0.14); hd.position.set(sx * 0.37, 0.56, 0); g.add(hd); }   // 양옆 나무 손잡이
    sm(g, decoGeo.cyl, 0x9aa0a6, 0, 0.6, 0, 0.31, 0.015, 0.31);                               // 석쇠
    for (let k = 0; k < 3; k++) sm(g, sphLow, 0xb5532f, -0.12 + k * 0.12, 0.64, 0.02 * k, 0.09, 0.04, 0.05);   // 소시지
    // 뚜껑: 뒤쪽 경첩에 달려 활짝 열린 채 그릇 뒤에 서 있음 (뚜껑 테두리 아래 끝 = 그릇 뒤 테두리, 경첩 쇠로 이어 붙임)
    const lid = new THREE.Group(), LA = -1.75, LR = 0.32;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(LR, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), kettle); dome.castShadow = true; lid.add(dome);
    const lrim = new THREE.Mesh(rimGeo, steel); lrim.rotation.x = Math.PI / 2; lid.add(lrim);
    const knob = new THREE.Mesh(BOX, wood); knob.scale.set(0.16, 0.04, 0.05); knob.position.y = LR + 0.04; lid.add(knob);   // 뚜껑 꼭대기 손잡이
    for (const sx of [-0.06, 0.06]) { const post = new THREE.Mesh(BOX, steel); post.scale.set(0.015, 0.05, 0.015); post.position.set(sx, LR + 0.01, 0); lid.add(post); }
    const vent = new THREE.Mesh(decoGeo.cyl, steel); vent.scale.set(0.06, 0.01, 0.06); vent.position.set(0.12, LR * 0.92, 0.08); vent.rotation.set(0.3, 0, -0.35); lid.add(vent);   // 공기 구멍
    lid.rotation.x = LA; lid.position.set(0, 0.6 - LR * Math.sin(LA), -0.32 + LR * Math.cos(LA)); g.add(lid);
    const hinge = new THREE.Mesh(BOX, steel); hinge.scale.set(0.12, 0.07, 0.05); hinge.position.set(0, 0.62, -0.34); g.add(hinge);   // 경첩
    const puffs = [];
    for (let k = 0; k < 3; k++) { const p = sm(g, sphLow, 0xeeeeee, 0, 0.8, 0, 0.08, 0.08, 0.08); p.material.transparent = true; puffs.push(p); }
    g.userData.anim = t => puffs.forEach((p, k) => { const u = (t * 0.5 + k / 3) % 1; p.position.set(Math.sin(u * 6 + k) * 0.06, 0.75 + u * 0.9, 0); p.scale.setScalar(0.06 + u * 0.12); p.material.opacity = 0.8 * (1 - u); });
    g.scale.setScalar(1.9);   // 🍖 크게 (오리 키에 맞게)
  },
  picnic(g) {
    sm(g, BOX, 0xc98f5a, 0, 0.48, 0, 1.1, 0.06, 0.62);                                         // 탁자
    sm(g, BOX, 0xff6b6b, 0, 0.515, 0, 0.9, 0.012, 0.5);                                       // 빨간 식탁보
    for (const sx of [-0.45, 0.45]) for (const sz of [-0.22, 0.22]) sm(g, BOX, 0xa87444, sx, 0.23, sz, 0.06, 0.46, 0.06);
    for (const sz of [-0.55, 0.55]) { sm(g, BOX, 0xc98f5a, 0, 0.27, sz, 1.1, 0.05, 0.22); for (const sx of [-0.45, 0.45]) sm(g, BOX, 0xa87444, sx, 0.13, sz, 0.05, 0.26, 0.05); }
    const melon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 6, 0, Math.PI), toon(0xff5d6c, { side: THREE.DoubleSide })); melon.position.set(-0.2, 0.53, 0); melon.rotation.x = -Math.PI / 2; g.add(melon);
    sm(g, decoGeo.cyl, 0xd9a35a, 0.25, 0.6, 0, 0.13, 0.17, 0.13);                              // 바구니
    sm(g, BOX, 0x8a5a35, 0.25, 0.75, 0, 0.02, 0.02, 0.24).rotation.x = 0;
    g.scale.setScalar(1.8);   // 🧺 크게 (오리 가족이 둘러앉을 만하게)
  },
  bonfire(g) {
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; sm(g, sphLow, 0x77736c, Math.cos(a) * 0.38, 0.06, Math.sin(a) * 0.38, 0.12, 0.08, 0.12); }
    // 🪵 장작: 바닥에 엇갈려 놓은 굵은 통나무 2개 + 그 위로 원뿔처럼 기대 세운 장작 5개 (나뭇결 갈색 + 밝은 단면)
    const log = (len, r, col) => { const L = new THREE.Group(); const body = new THREE.Mesh(decoGeo.cyl, toon(col)); body.scale.set(r, len, r); L.add(body); body.castShadow = true;
      for (const e of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CircleGeometry(r * 0.92, 10), toon(0xc9955a, { side: THREE.DoubleSide })); cap.rotation.x = Math.PI / 2; cap.position.y = e * (len / 2 + 0.002); L.add(cap); }
      g.add(L); return L; };
    for (const [ry, col] of [[0.5, 0x4a2a14], [-0.6, 0x3f2410]]) { const L = log(0.72, 0.06, col); L.position.y = 0.06; L.rotation.order = 'YXZ'; L.rotation.set(Math.PI / 2, ry, 0); }
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2 + 0.3, L = log(0.5, 0.045, k % 2 ? 0x55301a : 0x432612);
      L.rotation.order = 'YXZ'; L.rotation.set(-0.55, a, 0);   // 가운데로 기울어진 장작 (윗끝이 모임)
      L.position.set(Math.sin(a) * 0.14, 0.24, Math.cos(a) * 0.14);
    }
    const f0 = sm(g, decoGeo.cone, 0xff5a2a, 0, 0.42, 0, 0.15, 0.5, 0.15, true), f1 = sm(g, decoGeo.cone, 0xff8a2a, 0, 0.42, 0, 0.12, 0.45, 0.12, true), f2 = sm(g, decoGeo.cone, 0xffe066, 0, 0.36, 0, 0.07, 0.3, 0.07, true);
    // 따뜻한 빛: 주황 불빛 + 둥근 빛 번짐 + 위로 튀는 불티
    const light = new THREE.PointLight(0xff9a40, 1.0, 9, 1.6); light.position.y = 1.1; g.add(light);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa040, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.setScalar(1.6); glow.position.y = 0.4; g.add(glow);
    const sparks = [];
    for (let k = 0; k < 6; k++) { const p = sm(g, sphLow, k % 2 ? 0xffd04a : 0xff7a2a, 0, 0.5, 0, 0.025, 0.025, 0.025, true); p.material.transparent = true; sparks.push(p); }
    g.scale.setScalar(3);   // 🔥 크게 (예전의 3배)
    g.userData.anim = t => {
      f0.scale.y = 0.5 + Math.sin(t * 9) * 0.07; f1.scale.y = 0.45 + Math.sin(t * 11) * 0.06; f2.scale.y = 0.3 + Math.sin(t * 15 + 1) * 0.05; f1.rotation.y = t * 2; f0.rotation.y = -t * 1.3;
      light.intensity = 0.9 + Math.sin(t * 13) * 0.12 + Math.sin(t * 7.3) * 0.08; glow.material.opacity = 0.5 + Math.sin(t * 9) * 0.08;
      sparks.forEach((p, k) => { const u = (t * 0.6 + k / 6) % 1; p.position.set(Math.sin(k * 2.3 + u * 4) * 0.12, 0.45 + u * 0.8, Math.cos(k * 1.7 + u * 3) * 0.12); p.material.opacity = 1 - u; });
    };
  },
  swing(g) {
    for (const sx of [-0.65, 0.65]) for (const sz of [-1, 1]) { const p = sm(g, decoGeo.cyl, 0xe8735a, sx, 0.65, sz * 0.22, 0.04, 1.35, 0.04); p.rotation.x = sz * 0.3; }
    const bar = sm(g, decoGeo.cyl, 0xe8735a, 0, 1.3, 0, 0.04, 1.4, 0.04); bar.rotation.z = Math.PI / 2;
    const seat = new THREE.Group(); seat.position.y = 1.3; g.add(seat);
    for (const sx of [-0.18, 0.18]) sm(seat, decoGeo.cyl, 0xffffff, sx, -0.45, 0, 0.01, 0.9, 0.01, true);
    sm(seat, BOX, 0x74c0fc, 0, -0.9, 0, 0.45, 0.05, 0.22);
    g.userData.anim = t => { seat.rotation.x = Math.sin(t * 1.6) * 0.35; };
  },
  slide(g) {
    sm(g, BOX, 0xffd84d, 0, 0.9, -0.55, 0.6, 0.06, 0.5);                                      // 꼭대기 발판
    for (const sx of [-0.27, 0.27]) for (const sz of [-0.78, -0.32]) sm(g, decoGeo.cyl, 0x74c0fc, sx, 0.45, sz, 0.035, 0.9, 0.035);
    for (let k = 0; k < 4; k++) sm(g, BOX, 0x74c0fc, 0, 0.18 + k * 0.2, -0.82, 0.5, 0.03, 0.04);   // 사다리
    const sl = sm(g, BOX, 0xff6b8b, 0, 0.47, 0.3, 0.5, 0.05, 1.35); sl.rotation.x = 0.72;          // 미끄럼판
    for (const sx of [-0.26, 0.26]) { const rail = sm(g, BOX, 0xff4f78, sx, 0.53, 0.3, 0.04, 0.1, 1.35); rail.rotation.x = 0.72; }
  },
  pots(g) {
    for (const [x, z, h] of [[-0.35, 0, 0.9], [0, 0.15, 1.1], [0.35, 0, 0.8]]) {
      sm(g, decoGeo.cyl7, 0xd9824a, x, 0.13, z, 0.15, 0.26, 0.15);
      sm(g, decoGeo.cyl, 0x6fb85a, x, 0.26 + h / 2, z, 0.02, h, 0.02);
      const head = new THREE.Group(); head.position.set(x, 0.26 + h, z + 0.03); head.rotation.x = -0.3; g.add(head);
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; sm(head, sphLow, 0xffd23f, Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0, 0.07, 0.07, 0.03); }
      sm(head, sphLow, 0x7a4a26, 0, 0, 0.01, 0.09, 0.09, 0.04);
    }
  },
  dock(g, ctx) {   // 연못가에서 연못 안쪽으로 뻗은 나무 판자 (+z = 연못 쪽)
    for (let k = 0; k < 9; k++) sm(g, BOX, k % 2 ? 0xc98f5a : 0xb57d4c, 0, 0.1, -0.2 + k * 0.28, 0.9, 0.06, 0.25);
    for (const sx of [-0.45, 0.45]) for (const z of [0.4, 1.3, 2.1]) sm(g, decoGeo.cyl, 0x8a5a35, sx, 0.05, z, 0.05, 0.4, 0.05);
  },
  swan(g) {
    const b = new THREE.Group(); g.add(b);
    sm(b, sph, 0xffffff, 0, 0.18, 0, 0.42, 0.22, 0.6);
    sm(b, sph, 0xffffff, 0, 0.3, -0.3, 0.3, 0.2, 0.3);                                         // 꼬리 쪽 깃
    const n1 = sm(b, decoGeo.cyl, 0xffffff, 0, 0.55, 0.38, 0.07, 0.6, 0.07); n1.rotation.x = 0.25;
    sm(b, sph, 0xffffff, 0, 0.9, 0.48, 0.12, 0.11, 0.15);
    sm(b, decoGeo.cone, 0xff9f43, 0, 0.88, 0.66, 0.05, 0.16, 0.05).rotation.x = Math.PI / 2;
    for (const sx of [-0.06, 0.06]) sm(b, sphLow, 0x222222, sx * 1.6, 0.94, 0.56, 0.02, 0.02, 0.02);
    sm(b, sph, 0xffd0de, 0, 0.32, 0.02, 0.3, 0.06, 0.38);                                      // 분홍 자리
    g.userData.anim = t => { b.position.y = Math.sin(t * 1.8) * 0.04; b.rotation.z = Math.sin(t * 1.3) * 0.05; };
    g.userData.spin = true;
  },
  fountain(g) {   // ⛲ 3단 분수: 돌 수반 + 2단 물그릇(가장자리로 물 커튼이 흘러내림) + 금빛 꼭대기 물줄기 + 수반 둘레 8개 물줄기가 연못으로 포물선 + 알록달록 물속 조명 + 반짝이
    const stone = toon(0xf3ede0, { side: THREE.DoubleSide }), stone2 = toon(0xe2d6c1, { side: THREE.DoubleSide }), gold = toon(0xffcf40), WY = 0.22;
    const lathe = (pts, mat) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 32), mat); m.castShadow = true; g.add(m); return m; };
    lathe([[1.0, -0.05], [1.02, 0.1], [0.98, 0.3], [0.86, 0.3], [0.86, 0.18]], stone2);   // 바깥 수반 벽
    const rim0 = new THREE.Mesh(new THREE.TorusGeometry(0.93, 0.075, 8, 40), stone); rim0.rotation.x = Math.PI / 2; rim0.position.y = 0.31; g.add(rim0);
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.025, 0.022, 6, 40), gold); band.rotation.x = Math.PI / 2; band.position.y = 0.13; g.add(band);   // 금빛 띠
    const waterM = new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.88 });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.88, 36), waterM); pool.rotation.x = -Math.PI / 2; pool.position.y = WY; g.add(pool);
    lathe([[0.24, 0.2], [0.17, 0.32], [0.14, 0.5], [0.17, 0.66], [0.13, 0.72], [0.1, 0.8]], stone);   // 받침 기둥 (배불뚝 꽃병 모양)
    lathe([[0.1, 0.78], [0.3, 0.8], [0.52, 0.86], [0.64, 0.95], [0.6, 0.97], [0.5, 0.92]], stone);   // 1단 물그릇
    lathe([[0.08, 0.96], [0.06, 1.15], [0.09, 1.25], [0.06, 1.38]], stone2);   // 2단 기둥
    lathe([[0.06, 1.36], [0.2, 1.38], [0.33, 1.45], [0.37, 1.52], [0.33, 1.53], [0.26, 1.49]], stone);   // 2단 물그릇
    const bw1 = new THREE.Mesh(new THREE.CircleGeometry(0.59, 28), waterM); bw1.rotation.x = -Math.PI / 2; bw1.position.y = 0.945; g.add(bw1);
    const bw2 = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), waterM); bw2.rotation.x = -Math.PI / 2; bw2.position.y = 1.505; g.add(bw2);
    for (const [r, y] of [[0.63, 0.955], [0.36, 1.525]]) { const gr = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 5, 32), gold); gr.rotation.x = Math.PI / 2; gr.position.y = y; g.add(gr); }   // 그릇 가장자리 금테
    sm(g, sphLow, 0xffcf40, 0, 1.6, 0, 0.09, 0.09, 0.09); sm(g, decoGeo.cone, 0xffcf40, 0, 1.72, 0, 0.05, 0.14, 0.05);   // 금빛 꼭대기 장식
    // 💧 흘러내리는 물 커튼 (무늬가 아래로 흐름)
    const ft = fountainTex.clone(); ft.needsUpdate = true; ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(6, 1);
    const curtM = new THREE.MeshBasicMaterial({ map: ft, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const curtain = (rt, rb, y0, y1) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, y0 - y1, 32, 1, true), curtM); m.position.y = (y0 + y1) / 2; g.add(m); };
    curtain(0.65, 0.72, 0.95, WY); curtain(0.38, 0.43, 1.52, 0.95);
    // ⛲ 꼭대기 물줄기 + 우산처럼 퍼져 떨어지는 물방울
    const jetM = new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.75, depthWrite: false });
    const topJet = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.06, 1, 10, 1, true), jetM); topJet.position.y = 2.0; topJet.scale.y = 0.55; g.add(topJet);
    const dropM = new THREE.MeshBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.9 });
    const drops = [];
    const addDrop = (fn, s) => { const m = new THREE.Mesh(sphLow, dropM); m.scale.setScalar(s); g.add(m); drops.push({ m, fn }); };
    for (let a = 0; a < 10; a++) for (let k = 0; k < 4; k++) addDrop(t => { const u = (t * 0.9 + k / 4 + a * 0.07) % 1, an = a / 10 * Math.PI * 2, r = 0.04 + u * 0.32; return [Math.cos(an) * r, 2.28 + 0.9 * u * (1 - u) - u * 0.78, Math.sin(an) * r]; }, 0.035);
    // 🌈 수반 둘레에서 연못 쪽으로 포물선을 그리는 물줄기 8개
    const lands = [];
    for (let a = 0; a < 8; a++) {
      const an = a / 8 * Math.PI * 2 + Math.PI / 8;
      for (let k = 0; k < 7; k++) addDrop(t => { const u = (t * 0.75 + k / 7) % 1, r = 0.95 + u * 0.55; return [Math.cos(an) * r, 0.34 + 2.4 * u * (1 - u) - u * 0.34, Math.sin(an) * r]; }, 0.045);
      const sp = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.1, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false })); sp.rotation.x = -Math.PI / 2; sp.position.set(Math.cos(an) * 1.5, 0.01, Math.sin(an) * 1.5); g.add(sp); lands.push(sp);
    }
    const ripples = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 36), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = WY + 0.005; g.add(m); return m; });   // 수반 물결
    // 💡 물속 조명 (색이 천천히 바뀜) + ✨ 반짝이
    const glows = [0, 1, 2].map(k => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); const an = k / 3 * Math.PI * 2; s.position.set(Math.cos(an) * 0.55, WY + 0.08, Math.sin(an) * 0.55); s.scale.setScalar(0.9); g.add(s); return s; });
    const sparks = Array.from({ length: 7 }, (_, k) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, opacity: 0, depthWrite: false })); const an = k * 2.4; s.position.set(Math.cos(an) * (0.4 + (k % 3) * 0.2), 0.6 + (k % 4) * 0.4, Math.sin(an) * (0.4 + (k % 3) * 0.2)); s.scale.setScalar(0.16); g.add(s); return s; });
    g.scale.setScalar(FOUNTAIN_S);   // ⛲ (연못에 쏙 들어가는 크기: 물줄기 끝도 연못 안)
    g.userData.anim = t => {
      ft.offset.y = (t * 1.4) % 1;
      topJet.scale.y = 0.55 + Math.sin(t * 9) * 0.05; topJet.position.y = 1.72 + topJet.scale.y / 2;
      for (const d of drops) { const p = d.fn(t); d.m.position.set(p[0], p[1], p[2]); }
      lands.forEach((l, k) => { const u = (t * 1.5 + k * 0.37) % 1; l.scale.setScalar(0.6 + u * 1.6); l.material.opacity = 0.6 * (1 - u); });
      ripples.forEach((m, k) => { const u = (t * 0.45 + k / 3) % 1; m.scale.setScalar(0.25 + u * 0.68); m.material.opacity = 0.45 * (1 - u); });
      glows.forEach((s, k) => s.material.color.setHSL((t * 0.08 + k / 3) % 1, 0.85, 0.62));
      sparks.forEach((s, k) => { const v = Math.sin(t * 3.1 + k * 1.9); s.material.opacity = v > 0.6 ? (v - 0.6) * 2.4 : 0; s.material.rotation = t + k; });
    };
  },
};
// 🎄 크리스마스 트리: 초록 원뿔 3단 + 반짝이는 꼬마전구 + 동그란 장식 + 꼭대기 별 + 밑에 선물 상자
SHOP_BUILD.xtree = g => {
  sm(g, decoGeo.cyl, 0x7a4a26, 0, 0.16, 0, 0.09, 0.32, 0.09);
  const greens = [0x2f8a4c, 0x37985a, 0x45a868];
  [[0.62, 0.7, 0.62], [0.47, 0.6, 1.04], [0.31, 0.5, 1.4]].forEach(([r, h, y], k) => sm(g, decoGeo.cone, greens[k], 0, y, 0, r, h, r));
  const star = sm(g, new THREE.OctahedronGeometry(1, 0), 0xffd43b, 0, 1.76, 0, 0.13, 0.15, 0.05, true);
  const bulbs = [], cols = [0xff4f5e, 0xffd43b, 0x4dabf7, 0xffffff, 0xff8fd0];
  for (let k = 0; k < 22; k++) {   // 나선으로 감은 꼬마전구
    const u = k / 22, y = 0.32 + u * 1.25, r = 0.6 * (1 - u * 0.78) + 0.03, a = u * Math.PI * 7;
    bulbs.push(sm(g, sphLow, cols[k % cols.length], Math.cos(a) * r, y, Math.sin(a) * r, 0.04, 0.04, 0.04, true));
  }
  for (let k = 0; k < 8; k++) {   // 큰 장식 공
    const y = 0.4 + (k % 4) * 0.27, r = 0.58 * (1 - (y - 0.3) / 1.3 * 0.8), a = k * 2.3 + 0.5;
    sm(g, sphLow, [0xe8323c, 0xffc94d, 0x7fc8ff, 0xc77dff][k % 4], Math.cos(a) * r, y, Math.sin(a) * r, 0.065, 0.065, 0.065);
  }
  [[0xe8323c, 0xffe066, 0.42, 0.28, 0.6], [0x4dabf7, 0xffffff, -0.4, 0.32, 0.5], [0x69db7c, 0xe8323c, 0.05, 0.55, 0.45]].forEach(([c, rb, x, z, s]) => { const p = makePresent(c, rb, s); p.position.set(x, 0, z); p.rotation.y = x * 1.5; g.add(p); });
  g.userData.anim = t => {
    bulbs.forEach((b, k) => b.material.color.setHex(cols[(k + Math.floor(t * 2.2)) % cols.length]));   // 색이 돌아가며 반짝반짝
    const k = 1 + Math.sin(t * 4) * 0.08; star.rotation.y = t * 1.2; star.scale.set(0.13 * k, 0.15 * k, 0.05 * k);
  };
};
// ⛄ 눈사람: 눈덩이 3개 + 당근 코 + 빨간 목도리 + 검은 모자 + 나뭇가지 팔
SHOP_BUILD.snowman = g => {
  const snow = 0xfbfdff;
  addOutlined(g, sph, toon(snow), V(0, 0.32, 0), V(0.34, 0.32, 0.34), true, 0.02);
  addOutlined(g, sph, toon(snow), V(0, 0.8, 0), V(0.25, 0.24, 0.25), true, 0.02);
  addOutlined(g, sph, toon(snow), V(0, 1.15, 0), V(0.18, 0.17, 0.18), true, 0.02);
  for (const sx of [-1, 1]) sm(g, sphLow, 0x222222, sx * 0.065, 1.2, 0.155, 0.025, 0.025, 0.02, true);   // 눈
  const nose = sm(g, decoGeo.cone, 0xff8a2a, 0, 1.15, 0.24, 0.035, 0.16, 0.035); nose.rotation.x = Math.PI / 2;   // 당근 코 (연못 쪽 +z)
  for (let k = 0; k < 3; k++) sm(g, sphLow, 0x333333, 0, 0.66 + k * 0.12, 0.235 - Math.abs(k - 1) * 0.015, 0.025, 0.025, 0.02, true);   // 단추
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.045, 8, 20), toon(0xe8323c)); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.0; g.add(scarf);
  sm(g, BOX, 0xe8323c, 0.12, 0.9, 0.15, 0.07, 0.2, 0.04);   // 목도리 끝자락
  sm(g, decoGeo.cyl, 0x222222, 0, 1.31, 0, 0.21, 0.03, 0.21); sm(g, decoGeo.cyl, 0x222222, 0, 1.42, 0, 0.13, 0.2, 0.13);   // 모자 챙 + 몸통
  sm(g, decoGeo.cyl, 0xe8323c, 0, 1.35, 0, 0.135, 0.04, 0.135);
  for (const sx of [-1, 1]) { const arm = sm(g, decoGeo.cyl, 0x6b4a2e, sx * 0.4, 0.88, 0, 0.018, 0.4, 0.018); arm.rotation.z = sx * 1.0; }
};
// 집 꾸미기: 지붕 색 / 현관 등불 / 창문 꽃상자 / 굴뚝 연기
function decorateShopHouse(home, out) {
  const s = shopSave(), u = home.userData;
  const roof = SHOP.find(it => it.id === s.roof && s.owned[it.id]);
  if (u.roofMat) u.roofMat.color.setHex(roof ? roof.color : 0xe8735a);
  if (shopOn('lamps')) for (const sx of [-0.62, 0.62]) {
    const g = new THREE.Group(); g.position.set(sx, 0, 0.95); home.add(g); out.push(g);
    sm(g, decoGeo.cyl, 0x4a3a2e, 0, 0.45, 0, 0.03, 0.9, 0.03);
    sm(g, BOX, 0xffe9a8, 0, 0.98, 0, 0.14, 0.18, 0.14, true);
    sm(g, decoGeo.cone, 0x4a3a2e, 0, 1.12, 0, 0.12, 0.1, 0.12);
  }
  if (shopOn('flowerbox')) {
    const g = new THREE.Group(); home.add(g); out.push(g);
    for (const sx of [-0.55, 0.55]) {
      sm(g, BOX, 0xffffff, sx, 0.88, 0.8, 0.42, 0.12, 0.12);
      for (let k = 0; k < 4; k++) sm(g, sphLow, [0xff5d7a, 0xffd84d, 0xff9fb6, 0xc7a8ff][k], sx - 0.15 + k * 0.1, 0.98, 0.8, 0.05, 0.05, 0.05);
    }
  }
  if (shopOn('smoke')) {
    const g = new THREE.Group(); g.position.set(0.45, 2.05, -0.3); home.add(g); out.push(g);
    const puffs = [];
    for (let k = 0; k < 4; k++) { const p = sm(g, sphLow, 0xf2f2f2, 0, 0, 0, 0.1, 0.1, 0.1); p.material.transparent = true; puffs.push(p); }
    g.userData.anim = t => puffs.forEach((p, k) => { const u = (t * 0.35 + k / 4) % 1; p.position.set(Math.sin(u * 5 + k) * 0.08 + u * 0.25, u * 1.1, 0); p.scale.setScalar(0.07 + u * 0.16); p.material.opacity = 0.85 * (1 - u); });
  }
  if (shopOn('xlights')) {   // 💡 지붕 테두리를 따라 반짝이 전구 (앞 박공 ㅅ자 + 양쪽 처마)
    const g = new THREE.Group(); home.add(g); out.push(g);
    const cols = [0xff4f5e, 0xffd43b, 0x4dabf7, 0x69db7c, 0xff8fd0], bulbs = [];
    const add = (x, y, z) => bulbs.push(sm(g, sphLow, cols[bulbs.length % cols.length], x, y, z, 0.065, 0.065, 0.065, true));
    for (let k = 0; k <= 12; k++) { const u = k / 12, x = -0.98 + u * 1.96; add(x, 1.84 - Math.abs(x) * 0.71 - 0.02, 0.92); }
    for (const sx of [-1, 1]) for (let k = 1; k < 8; k++) add(sx * 1.0, 1.1, 0.88 - k * 0.22);
    g.userData.anim = t => bulbs.forEach((b, k) => b.material.color.setHex(cols[(k + Math.floor(t * 2.5)) % cols.length]));
  }
}
// 산 물건들을 집 둘레에 놓음 (살 때마다 다시 그림)
function placeShopDecor(w) {
  if (!w || !w.homeCtx) return;
  if (w.shopGroup) { w.group.remove(w.shopGroup); }
  for (const o of w.shopHouseParts || []) o.parent && o.parent.remove(o);
  const ctx = w.homeCtx, grp = new THREE.Group(), anims = [];
  w.shopGroup = grp; w.shopHouseParts = []; w.group.add(grp); w.pondObs = [];
  for (const it of SHOP) {
    if (it.da === undefined || !shopOn(it.id)) continue;
    const g = new THREE.Group(), p = shopSpot(it, ctx);
    SHOP_BUILD[it.id](g, ctx);
    g.position.set(p.x, ctx.EY + (it.cat === 'pond' ? 0.02 : 0), p.z);
    g.rotation.y = Math.atan2(ctx.c.x - p.x, ctx.c.z - p.z);   // 연못 쪽을 바라봄
    if (it.id === 'dock') { const a = ctx.momA + (!ctx.home && it.fda !== undefined ? it.fda : it.da); g.position.set(ctx.c.x + Math.cos(a) * (ctx.PR + 0.2), ctx.EY + 0.02, ctx.c.z + Math.sin(a) * (ctx.PR + 0.2)); }
    if (it.id === 'swan') g.rotation.y += Math.PI / 2;
    grp.add(g);
    // 🛟 연못 위 물건은 오리들이 뚫고 지나가지 않게 둥근 막는 자리로 (pondAvoid)
    if (it.id === 'fountain') w.pondObs.push({ x: g.position.x, z: g.position.z, r: 1.1 * FOUNTAIN_S });
    else if (it.id === 'swan') w.pondObs.push({ x: g.position.x, z: g.position.z, r: 0.72 });
    else if (it.id === 'dock') for (let z = 0.2; z <= 2.25; z += 0.4) { const s = Math.sin(g.rotation.y), c = Math.cos(g.rotation.y); w.pondObs.push({ x: g.position.x + s * z, z: g.position.z + c * z, r: 0.52 }); }
    if (g.userData.anim) anims.push(g);
  }
  if (ctx.home) decorateShopHouse(ctx.home, w.shopHouseParts);
  for (const g of w.shopHouseParts) if (g.userData.anim) anims.push(g);
  w.shopAnims = anims;
}
// 🛟 연못 위 꾸미기 물건(분수·백조 보트·선착장)을 오리가 뚫고 지나가지 않게: 원 안에 들어오면 가장자리 밖으로 밀어냄 (반지름 r = 오리 몸 크기)
function pondAvoid(p, r) {
  for (const o of (world && world.pondObs) || []) {
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), R = o.r + r;
    if (d < R) { const k = d > 1e-4 ? R / d : 0; p.x = o.x + (k ? dx * k : R); p.z = o.z + (k ? dz * k : 0); }
  }
  return p;
}
function updateShopDecor() {
  if (world && world.steam) for (const sp of world.steam) {   // ♨️ 김: 수면에서 피어올라 커지며 옅어짐
    const u = sp.userData, k = (elapsed * u.sp + u.ph) % 1;
    sp.position.set(u.x + u.dx * k, world.pondC.y + 0.15 + k * 2.2, u.z);
    sp.scale.setScalar(1.3 + k * 2.8); sp.material.opacity = 0.75 * Math.sin(k * Math.PI);
  }
  if (!world || !world.shopAnims) return;
  for (const g of world.shopAnims) g.userData.anim(elapsed);
}

// ---------- 상점 화면 ----------
let shopFromTitle = false, shopPrev = null;
function openShop() {
  shopFromTitle = titleScene; shopPrev = levelIdx;
  loadLevel(LEVELS.length - 1);   // 마지막 레벨 내 집 연못가에서 보며 고르기
  const c = world.pondC;
  Object.assign(P, { x: c.x, y: c.y, z: c.z, vx: 0, vz: 0, vy: 0 });
  P.yaw = Math.atan2(-(world.homeAt.x - c.x), -(world.homeAt.z - c.z)) + Math.PI;
  if (world.homeCtx && world.homeCtx.home) world.homeCtx.home.visible = true;   // 🏡 지붕 색·집 꾸미기를 고르며 바로 볼 수 있게 상점에서도 집을 보여 줌
  state = 'shop'; shopT0 = elapsed;
  renderShop();
  show('#shop');
}
let shopT0 = 0;
function renderShop() {
  const s = shopSave();
  $('#shopCoins').textContent = `🪙 ${save.coins || 0}`;
  const box = $('#shopList'); box.innerHTML = '';
  for (const cat of SHOP_CATS) {
    const list = SHOP.filter(x => x.cat === cat && (!x.xmas || isXmas() || s.owned[x.id]));   // 🎄 크리스마스 물건은 시즌에만 (산 건 언제나)
    if (!list.length) continue;
    const h = document.createElement('div'); h.className = 'shop-cat'; h.textContent = t('shopCat_' + cat) + (cat === 'xmas' && isXmas() ? ' ' + t('shopXmasOnly') : ''); box.appendChild(h);
    const grid = document.createElement('div'); grid.className = 'look-grid shop-grid'; box.appendChild(grid);
    for (const it of list) {
      const own = !!s.owned[it.id], on = it.cat === 'roof' ? s.roof === it.id : own && !s.off[it.id];
      const b = document.createElement('button');
      b.className = 'look-btn' + (on ? ' on' : '') + (!own && (save.coins || 0) < it.price ? ' poor' : '');
      b.innerHTML = `<span class="look-icon">${it.icon}</span><span class="look-name">${shopName(it)}</span>` +
        `<span class="look-sub">${own ? (on ? t('shopPlaced') : t('shopStored')) : '🪙 ' + it.price}</span>`;
      b.onclick = () => shopTap(it);
      grid.appendChild(b);
    }
  }
}
function shopTap(it) {
  const s = shopSave();
  if (!s.owned[it.id]) {
    if (it.xmas && !isXmas()) return;
    if ((save.coins || 0) < it.price) { Sfx.bump(); showToast(t('shopPoor', it.price - (save.coins || 0)), 1400); return; }
    save.coins -= it.price; s.owned[it.id] = true; delete s.off[it.id];
    if (it.cat === 'roof') s.roof = it.id;
    Sfx.coin(); setTimeout(() => Sfx.power(), 120);
    showToast(t('shopBought', it.icon, shopName(it)), 1400);
  } else {
    Sfx.click();
    if (it.cat === 'roof') s.roof = s.roof === it.id ? '' : it.id;   // 다시 누르면 원래 빨간 지붕
    else if (s.off[it.id]) delete s.off[it.id]; else s.off[it.id] = true;
  }
  persist(); updateCoinsHud(true);
  placeShopDecor(world); renderShop();
  if (shopOn(it.id) || s.roof === it.id) {   // 놓인 자리에 반짝
    const ctx = world.homeCtx, p = it.da !== undefined ? shopSpot(it, ctx) : world.homeAt || ctx.c;
    for (let k = 0; k < 12; k++) spawnSprite(starTex, p.x, ctx.EY + 1, p.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.25, 0.8);
  }
}
function closeShop() {
  Sfx.click();
  if (shopFromTitle) { state = 'levels'; showTitleScene(); }
  else loadLevel(Math.min(shopPrev ?? save.unlocked - 1, save.unlocked - 1));
  openLevels();
}
function shopTopFrac() {
  const sh = document.querySelector('#shop .panel'), a = appEl.getBoundingClientRect();
  if (!sh || !a.height || $('#shop').classList.contains('hidden')) return 1;
  return Math.min(1, Math.max(0, (sh.getBoundingClientRect().top - a.top) / a.height));
}
function shopCam() {   // 집과 연못 둘레를 천천히 돌며 보여 줌
  const c = world.pondC, h = world.homeAt;
  const mx = c.x + (h.x - c.x) * 0.3, mz = c.z + (h.z - c.z) * 0.3;
  const a0 = Math.atan2(c.x - h.x, c.z - h.z), a = a0 + (elapsed - shopT0) * 0.12;
  camTarget.set(mx + Math.sin(a) * 16, c.y + 11, mz + Math.cos(a) * 16);
  lookTarget.set(mx, c.y + 0.6, mz);
}

function makePine(x, y, z, s, snowy) {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(decoGeo.cyl, toon(0x8a5a35)); trunk.scale.set(0.16, 0.7, 0.16); trunk.position.y = 0.35; trunk.castShadow = true; t.add(trunk);
  const k0 = Math.floor(Math.abs(x * 5 + z * 11)) % 4;   // 단풍철엔 넷 중 셋은 붉고 노랗게 (하나는 늘 푸른 소나무)
  const greens = snowy ? [0x4f8f6a, 0x5a9e76, 0x67ad83] : autumn && k0 < 3 ? AUTUMN[k0] : [0x2f8a4c, 0x3a9c58, 0x4aae66];
  for (let k = 0; k < 3; k++) {
    const c = new THREE.Mesh(decoGeo.cone, toon(greens[k])); c.scale.set(0.85 - k * 0.2, 1.0 - k * 0.15, 0.85 - k * 0.2); c.position.y = 1.0 + k * 0.55; c.castShadow = true; t.add(c);
    if (snowy) { const sn = new THREE.Mesh(decoGeo.cone, snowCapMat); sn.scale.set(0.42 - k * 0.1, 0.35, 0.42 - k * 0.1); sn.position.y = 1.36 + k * 0.55; t.add(sn); }
  }
  t.position.set(x, y, z); t.scale.setScalar(s);
  return t;
}
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const snowCapMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
function decorateBiome(id, group, samples, rng, add) {
  const N = samples.length;
  // 물길에서 충분히 떨어진 자리만 (r = 장식 반지름)
  // 도착 섬(연못 + 가족)과 도착 후 빙 도는 카메라 길에도 안 겹치게: 섬 반지름 약 9 + 카메라 거리 여유
  const eS = samples[N - 1], pcx = eS.x + eS.tx * 4.8, pcz = eS.z + eS.tz * 4.8;
  const farFromTrack = (x, z, r) => { if ((x - pcx) ** 2 + (z - pcz) ** 2 < (r + 11.5) ** 2) return false; for (let j = 0; j < N; j += 4) { const sm = samples[j]; if ((sm.x - x) ** 2 + (sm.z - z) ** 2 < (r + sm.w + 2) ** 2) return false; } return true; };
  const trackDist = (x, z) => { let d = 1e9; for (let j = 0; j < N; j += 4) d = Math.min(d, Math.hypot(samples[j].x - x, samples[j].z - z)); return d; };
  // 물길 가까이 있는 큰 장식은 물길보다 낮게 (앞길을 가리지 않게). 멀리 있는 것만 높게 솟을 수 있음
  const maxTop = (x, z, r, want) => { const d = trackDist(x, z) - r; const trackH = -W - 1.2; return d < 16 ? Math.min(want, Math.max(1.5, trackH)) : want; };
  const spot = (minOff, maxOff, r) => {
    for (let tries = 0; tries < 12; tries++) {
      const sm = samples[Math.floor(rng() * N)], side = rng() < 0.5 ? 1 : -1, off = minOff + rng() * (maxOff - minOff);
      const x = sm.x + sm.nx * off * side, z = sm.z + sm.nz * off * side;
      if (farFromTrack(x, z, r)) return { x, z };
    }
    return null;
  };
  const W = LAKE_Y;   // 호수 수면 높이
  const count = n => Math.round(n * Math.max(1, N / 500));
  if (id === 'lake') {                     // 🏞️ 잔디 섬 + 나무 + 연잎
    for (let i = 0; i < count(14); i++) {
      const p = spot(9, 23, 4); if (!p) continue;
      add(at(new THREE.Mesh(new THREE.CylinderGeometry(2 + rng() * 2, 2.6 + rng() * 2, 0.8, 14), toon(0xa8e494)), p.x, W + 0.2, p.z));
      add(makeTree(p.x, W + 0.6, p.z, 0.9 + rng() * 0.6));
      if (rng() < 0.6) { const lily = new THREE.Mesh(new THREE.CircleGeometry(0.7, 12), toon(0x7ccf7a, { side: THREE.DoubleSide })); lily.rotation.x = -Math.PI / 2; lily.position.set(p.x + 4, W + 0.02, p.z + 2); add(lily); }
    }
  } else if (id === 'meadow') {            // 🌼 꽃이 핀 둥근 언덕 + 동글 덤불
    const flowerCols = [0xff9fb6, 0xffffff, 0xffd84d, 0xc7a8ff, 0xff8a65];
    for (let i = 0; i < count(24); i++) {
      const r = 2.2 + rng() * 2.4, p = spot(5, 18, r + 0.5); if (!p) continue;
      const hill = new THREE.Mesh(sphLow, toon(0x9fdc7c)); hill.scale.set(r, 1.2 + rng() * 1.2, r); hill.position.set(p.x, W, p.z); add(hill);
      for (let k = 0; k < 9; k++) {
        const a = rng() * Math.PI * 2, rr = rng() * r * 0.75;
        const f = new THREE.Mesh(sphLow, toon(flowerCols[k % flowerCols.length])); f.scale.setScalar(0.2);
        f.position.set(p.x + Math.cos(a) * rr, W + hill.scale.y * Math.sqrt(Math.max(0, 1 - (rr / r) ** 2)) + 0.05, p.z + Math.sin(a) * rr); group.add(f);
      }
      if (rng() < 0.6) { const bush = new THREE.Mesh(sphLow, toon(0x6cc46d)); bush.scale.set(0.9, 0.7, 0.9); bush.position.set(p.x + r * 0.6, W + 0.6, p.z - r * 0.3); add(bush); }
    }
  } else if (id === 'mountain') {          // ⛰️ 눈 덮인 큰 산 + 소나무
    for (let i = 0; i < count(10); i++) {
      const r = 4.5 + rng() * 5.5, p = spot(9, 30, r); if (!p) continue;
      const h = maxTop(p.x, p.z, r, 9 + rng() * 13);
      const m = new THREE.Mesh(decoGeo.cone, toon([0xc9673d, 0xd98a40, 0xb85a3a, 0xc98a4a][i % 4])); m.scale.set(r, h, r); m.position.set(p.x, W + h / 2, p.z); m.rotation.y = rng() * 3; add(m);   // 🍁 단풍 든 산
      const band = new THREE.Mesh(decoGeo.frust, toon([0xe8a33c, 0xd9482f, 0xf0b545, 0xe0703a][i % 4], { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));   // 산허리 단풍 띠 (색이 다른 숲)
      band.scale.set(r, h * 0.55, r); band.position.set(p.x, W + h * 0.275, p.z); band.rotation.y = m.rotation.y; add(band); band.castShadow = band.receiveShadow = false;
      m.castShadow = m.receiveShadow = false;   // 큰 산은 그림자 X (오리를 따라 움직이는 그림자 범위 때문에 깜빡임)
      // 눈 모자: 산 표면과 딱 겹치면 멀리서 깜빡여서(z-fighting) 살짝 더 두껍게 + 앞에 그리도록 오프셋
      const cap = new THREE.Mesh(decoGeo.cone, snowCapMat); cap.scale.set(r * 0.4, h * 0.37, r * 0.4); cap.position.set(p.x, W + h * 0.82 + h * 0.006, p.z); cap.rotation.y = m.rotation.y; add(cap); cap.castShadow = cap.receiveShadow = false;
    }
    for (let i = 0; i < count(26); i++) { const p = spot(5, 16, 1.2); if (p) add(makePine(p.x, W, p.z, 1.4 + rng() * 0.8, false)); }
  } else if (id === 'canyon') {            // 🏜️ 층층이 붉은 바위 기둥 (메사)
    const reds = [0xd9774a, 0xe8935c, 0xc8653f, 0xf0a56c];
    for (let i = 0; i < count(26); i++) {
      const r = 1.8 + rng() * 3, p = spot(5, 20, r); if (!p) continue;
      const total = maxTop(p.x, p.z, r, -W + 1 + rng() * 6) - ((i * 7) % 11) * 0.06;   // 멀리 있는 바위만 물길보다 높게 (겹쳐 놓인 메사끼리 꼭대기·층 높이가 똑같으면 면이 겹쳐 깜빡여서 메사마다 조금씩 다르게)
      let y = W; const layers = 3 + Math.floor(rng() * 2);
      for (let k = 0; k < layers; k++) {
        const h = total / layers, rr = r * (1 - k * 0.12);
        const m = new THREE.Mesh(decoGeo.cyl7, toon(reds[(i + k) % reds.length])); m.scale.set(rr, h, rr); m.position.set(p.x, y + h / 2, p.z); m.rotation.y = rng() * 3; add(m);
        y += h;
      }
      if (rng() < 0.5) { const cactus = new THREE.Mesh(decoGeo.cyl, toon(0x5a9e5a)); cactus.scale.set(0.18, 0.8, 0.18); cactus.position.set(p.x, y + 0.4, p.z); add(cactus); }
    }
  } else if (id === 'forest') {            // 🌲 소나무가 빽빽한 섬
    for (let i = 0; i < count(20); i++) {
      const r = 2.2 + rng() * 2.4, p = spot(5, 18, r + 0.5); if (!p) continue;
      add(at(new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.6, 0.8, 14), toon(0x5fae62)), p.x, W + 0.2, p.z));
      for (let k = 0; k < 5; k++) { const a = rng() * Math.PI * 2, rr = rng() * r * 0.75; add(makePine(p.x + Math.cos(a) * rr, W + 0.6, p.z + Math.sin(a) * rr, 1.1 + rng() * 0.9, false)); }
    }
  } else if (id === 'snow') {              // ❄️ 눈 덮인 섬 + 눈 맞은 소나무 + 빙산
    for (let i = 0; i < count(18); i++) {
      const r = 2 + rng() * 2.2, p = spot(5, 18, r + 0.5); if (!p) continue;
      add(at(new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.6, 0.8, 14), toon(0xf4f9ff)), p.x, W + 0.2, p.z));
      for (let k = 0; k < 3; k++) { const a = rng() * Math.PI * 2, rr = rng() * r * 0.7; add(makePine(p.x + Math.cos(a) * rr, W + 0.6, p.z + Math.sin(a) * rr, 1.0 + rng() * 0.7, true)); }
    }
    for (let i = 0; i < count(16); i++) {
      const r = 1.1 + rng() * 1.8, p = spot(5, 20, r); if (!p) continue;
      const ice = new THREE.Mesh(decoGeo.ico, toon(i % 2 ? 0xe8f6ff : 0xc9e8fb)); ice.scale.set(r, r * (0.8 + rng() * 0.8), r); ice.position.set(p.x, W + r * 0.3, p.z); ice.rotation.set(rng(), rng() * 3, rng()); add(ice);
    }
  }
}

let autumn = false;   // 🍁 산(21~30) 레벨: 나무·산이 단풍 색
const AUTUMN = [[0xe8603c, 0xf08a3e, 0xd9482f], [0xf2b33d, 0xf5c84f, 0xe89a2c], [0xe07a35, 0xd9532e, 0xf0a33f]];
function makeTree(x, y, z, s) {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.2, 7), toon(0xb07a4a));
  trunk.position.y = 0.6; trunk.castShadow = true; t.add(trunk);   // 줄기도 그림자 → 그림자가 나무 밑동부터 이어짐
  const cols = autumn ? AUTUMN[Math.floor(Math.abs(x * 7 + z * 13)) % 3] : [0x7fd17a, 0x92dc84, 0x6cc46d];
  for (let k = 0; k < 3; k++) {
    const b = new THREE.Mesh(sphLow, toon(cols[k]));
    b.scale.setScalar(0.85 - k * 0.15); b.position.set((k - 1) * 0.35, 1.5 + k * 0.45, (k % 2) * 0.2);
    b.castShadow = true; t.add(b);
  }
  t.position.set(x, y, z); t.scale.setScalar(s);
  return t;
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- 입력: 자이로 / 조이스틱 / 키보드 ----------
const input = { x: 0, y: 0 };
let controlMode = 'joy';      // 'gyro' | 'joy'
let gyroAvailable = false;
const tilt = { beta: null, gamma: null, b0: 0, g0: 0 };
window.addEventListener('deviceorientation', e => {
  if (e.beta == null || e.gamma == null) return;
  tilt.beta = e.beta; tilt.gamma = e.gamma;
});
function calibrate() { if (tilt.beta != null) { tilt.b0 = tilt.beta; tilt.g0 = tilt.gamma; } }

async function detectGyro() {
  if (typeof DeviceOrientationEvent === 'undefined') return false;
  if (typeof DeviceOrientationEvent.requestPermission === 'function') { // iOS 13+
    try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') return false; }
    catch (e) { return false; }
  }
  if (tilt.beta != null) return true;
  return new Promise(res => {
    const h = e => { if (e.beta != null && e.gamma != null) { cleanup(); res(true); } };
    const cleanup = () => window.removeEventListener('deviceorientation', h);
    window.addEventListener('deviceorientation', h);
    setTimeout(() => { cleanup(); res(tilt.beta != null); }, 900);
  });
}

function gyroInput() {
  if (tilt.beta == null) return [0, 0];
  let db = tilt.beta - tilt.b0, dg = tilt.gamma - tilt.g0;
  const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  let x, y;
  if (ang === 90) { x = db; y = dg; }
  else if (ang === -90 || ang === 270) { x = -db; y = -dg; }
  else { x = dg; y = -db; }
  const f = v => { const a = Math.abs(v); return a < GYRO_DEAD_DEG ? 0 : Math.sign(v) * Math.min(1, (a - GYRO_DEAD_DEG) / GYRO_FULL_DEG); };
  return [f(x), f(y)];
}

// 조이스틱
const joyZone = $('#joyZone'), joy = $('#joy'), knob = $('#joyKnob');
const joyVec = { x: 0, y: 0 }; let joyId = null;
function joyMove(e) {
  const r = joy.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2 - 10;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const L = Math.hypot(dx, dy); if (L > R) { dx *= R / L; dy *= R / L; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  joyVec.x = dx / R; joyVec.y = -dy / R;
}
joyZone.addEventListener('pointerdown', e => { joyId = e.pointerId; joyZone.setPointerCapture(e.pointerId); joyMove(e); e.preventDefault(); });
joyZone.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
function joyReset() { joyId = null; joyVec.x = joyVec.y = 0; knob.style.transform = ''; }
const joyEnd = e => { if (e.pointerId === joyId) joyReset(); };
joyZone.addEventListener('pointerup', joyEnd); joyZone.addEventListener('pointercancel', joyEnd);
// 조이스틱을 누른 채로 팝업이 뜨거나 화면이 바뀌면 손 뗀 신호가 안 와서 계속 기울어진 채로 남던 문제 방지
joyZone.addEventListener('lostpointercapture', joyEnd);
window.addEventListener('blur', joyReset);

const keys = {};
window.addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Escape' && state === 'playing') pauseGame(); });
window.addEventListener('keyup', e => { keys[e.code] = false; });

function readInput() {
  let x = 0, y = 0;
  if (controlMode === 'gyro' && !slingAiming()) [x, y] = gyroInput();   // (🎯 새총 당길 땐 기울이기 모드여도 조이스틱)
  else { x = joyVec.x; y = joyVec.y; }
  x += (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  y += (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
  const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; }
  input.x = x; input.y = y;
}

function setControlMode(m) {
  controlMode = m;
  joyReset();
  joyZone.classList.toggle('hidden', !(inGame() && (m === 'joy' || slingAiming())));
  $('#btnControl').textContent = m === 'joy' ? (gyroAvailable ? t('ctrlToTilt') : t('ctrlJoy')) : t('ctrlToJoy');
  $('#btnControl').disabled = !gyroAvailable;
  $('#btnControl').style.opacity = gyroAvailable ? 1 : 0.6;
  $('#btnCalib').classList.toggle('hidden', m !== 'gyro');
  if (m === 'gyro') calibrate();
}

// ---------- 게임 상태 ----------
let state = 'title';   // title | levels | countdown | playing | paused | falling | win | failed
let levelIdx = 0, world = null;
let duck = makeDuck({ scale: 1.25 }); scene.add(duck);

// ---------- 오리 꾸미기: 별을 모으면 하나씩 열림 ----------
// slot 이 같은 것끼리는 하나만 (모자류는 head). home 은 입는 게 아니라 120★ 엔딩 보상
const LOOKS = [
  // cat: 꾸미기 화면에서 묶어 보여 주는 줄 (분류마다 6가지). hue: 같은 이모지를 색만 바꿔 보여 줄 때
  // need: 열리는 별 개수 (전체 최대 198개). 원래 있던 꾸미기는 예전보다 높아지지 않게 (이미 연 걸 잃지 않게). 아직 안 열린 건 코인으로 바로 살 수도 있음 (lookPrice)
  { id: 'bow',      slot: 'head',  cat: 'bow',     need: 5,   icon: '🎀' },
  { id: 'flower',   slot: 'head',  cat: 'bow',     need: 12,  icon: '🌼' },
  { id: 'heartpin', slot: 'head',  cat: 'bow',     need: 24,  icon: '❤️' },
  { id: 'starpin',  slot: 'head',  cat: 'bow',     need: 40,  icon: '⭐' },
  { id: 'bowblue',  slot: 'head',  cat: 'bow',     need: 62,  icon: '🎀', hue: 190 },
  { id: 'cherry',   slot: 'head',  cat: 'bow',     need: 88,  icon: '🍒' },
  { id: 'tube',     slot: 'body',  cat: 'tube',    need: 15,  icon: '🛟' },
  { id: 'tubedot',  slot: 'body',  cat: 'tube',    need: 22,  icon: '🛟', hue: 200 },
  { id: 'tubemint', slot: 'body',  cat: 'tube',    need: 34,  icon: '🛟', hue: 120 },
  { id: 'melon',    slot: 'body',  cat: 'tube',    need: 55,  icon: '🍉' },
  { id: 'donut',    slot: 'body',  cat: 'tube',    need: 80,  icon: '🍩' },
  { id: 'float',    slot: 'body',  cat: 'tube',    need: 80, icon: '🏳️‍🌈' },
  { id: 'hat',      slot: 'head',  cat: 'hat',     need: 28,  icon: '👒' },
  { id: 'cap',      slot: 'head',  cat: 'hat',     need: 45,  icon: '🧢' },
  { id: 'beanie',   slot: 'head',  cat: 'hat',     need: 66,  icon: '🧶' },
  { id: 'santa',    slot: 'head',  cat: 'hat',     need: 80,  icon: '🎅' },
  { id: 'propeller', slot: 'head', cat: 'hat',     need: 72, icon: '🚁' },
  { id: 'party',    slot: 'head',  cat: 'hat',     need: 83, icon: '🥳' },
  { id: 'round',    slot: 'face',  cat: 'glasses', need: 30,  icon: '👓' },
  { id: 'glasses',  slot: 'face',  cat: 'glasses', need: 38,  icon: '🕶️' },
  { id: 'goggles',  slot: 'face',  cat: 'glasses', need: 58,  icon: '🥽' },
  { id: 'stargl',   slot: 'face',  cat: 'glasses', need: 76,  icon: '🌟' },
  { id: 'nerd',     slot: 'face',  cat: 'glasses', need: 96,  icon: '🤓' },
  { id: 'heartgl',  slot: 'face',  cat: 'glasses', need: 77, icon: '💖' },
  { id: 'bell',     slot: 'neck',  cat: 'scarf',   need: 50,  icon: '🔔' },
  { id: 'scarf',    slot: 'neck',  cat: 'scarf',   need: 70,  icon: '🧣' },
  { id: 'tie',      slot: 'neck',  cat: 'scarf',   need: 92,  icon: '👔' },
  { id: 'pearl',    slot: 'neck',  cat: 'scarf',   need: 75, icon: '🦪' },
  { id: 'lei',      slot: 'neck',  cat: 'scarf',   need: 88, icon: '🌺' },
  { id: 'bowtie',   slot: 'neck',  cat: 'scarf',   need: 91, icon: '🦋' },
  // 👕 옷 (상의): 몸통을 감싸는 옷. (예전 '황금 오리' 자리)
  { id: 'tee',      slot: 'top',   cat: 'top',     need: 18, icon: '👕' },
  { id: 'hoodie',   slot: 'top',   cat: 'top',     need: 36, icon: '🧥' },
  { id: 'sailor',   slot: 'top',   cat: 'top',     need: 52, icon: '⚓' },
  { id: 'aloha',    slot: 'top',   cat: 'top',     need: 68, icon: '🌺' },
  { id: 'dress',    slot: 'top',   cat: 'top',     need: 84, icon: '👗' },
  { id: 'vest',     slot: 'top',   cat: 'top',     need: 93, icon: '🦺' },
  { id: 'crown',    slot: 'head',  cat: 'special', need: 70, icon: '👑' },
  { id: 'rainbow',  slot: 'fx',    cat: 'splash',  need: 86, icon: '🌈' },
  { id: 'wings',    slot: 'back',  cat: 'special', need: 96, icon: '🪽' },
  { id: 'hearts',   slot: 'fx',    cat: 'splash',  need: 99, icon: '💕' },
  // ❄️ 겨울 한정 (12~2월): 별로는 안 열리고 코스에서 모은 눈송이로 바꿈 (snow = 눈송이 값). 받은 건 시즌이 지나도 계속 내 것
  //   icecrown 은 눈썰매 레이스 1등 상품 (sledOnly: 눈송이로는 못 바꿈)
  { id: 'earmuff',  slot: 'head',  cat: 'winter',  need: Infinity, snow: 20,  icon: '🎧' },
  { id: 'knitscarf', slot: 'neck', cat: 'winter',  need: Infinity, snow: 35,  icon: '🧣', hue: 120 },
  { id: 'snowhat',  slot: 'head',  cat: 'winter',  need: Infinity, snow: 50,  icon: '⛄' },
  { id: 'snowfx',   slot: 'fx',    cat: 'winter',  need: Infinity, snow: 80,  icon: '❄️' },
  { id: 'icecrown', slot: 'head',  cat: 'winter',  need: Infinity, snow: 0, sledOnly: true, icon: '👑', hue: 180 },
];
const LOOK_CATS = ['bow', 'tube', 'hat', 'glasses', 'scarf', 'top', 'splash', 'special', 'winter'];   // ❄️ winter: 겨울이거나 하나라도 가졌을 때만 보임   // splash: 🌈 무지개·💕 하트 물보라를 버튼 하나로 묶음
const HAT_IDS = ['hat', 'crown', 'santa', 'party', 'cap', 'beanie', 'propeller', 'snowhat', 'icecrown'];   // 쓰면 머리 깃털을 숨기는 것
const totalStars = () => Object.values(save.missions || {}).reduce((a, m) => a + starCount(m), 0);
// 테스트 모드: 레벨·레이스·꾸미기 전부 열기. 주소 뒤에 ?unlock=1 → 켜짐, ?unlock=0 → 꺼짐 (이 브라우저에 저장됨). 별 기록은 그대로
let TEST_UNLOCK = false;
try {
  if (!DEV_BUILD) throw 0;   // 출시 앱(안드로이드)에서는 테스트 모드 없음
  const q = new URLSearchParams(location.search).get('unlock');
  if (q === '1') localStorage.setItem('duckwaterway.unlockAll', '1');
  if (q === '0') localStorage.setItem('duckwaterway.unlockAll', '0');
  TEST_UNLOCK = localStorage.getItem('duckwaterway.unlockAll') !== '0';   // 개발용 미리보기(http://localhost:포트)에선 기본으로 다 열림 (미리보기 저장소가 자주 비워져서). ?unlock=0 이면 잠금 그대로
} catch (e) {}
// 🧪 테스트용 APK (build-apk.sh 가 디버그 빌드에만 js/test-build.js 를 넣음): 모든 레벨·레이스를 처음부터 열어 둠. 저장된 진행 기록은 그대로
const TEST_BUILD = !!window.DUCK_TEST_BUILD;
const ALL_OPEN = TEST_UNLOCK || TEST_BUILD;
const lookUnlocked = l => TEST_UNLOCK || totalStars() >= l.need || !!(save.looksBought && save.looksBought[l.id]);
const lookPrice = l => Math.max(20, Math.round(l.need * 0.8 / 5) * 5);   // 🪙 별이 모자랄 때 코인으로 바로 사기 (별 1개 ≈ 코인 0.8개)
const lookBuyable = l => l.slot !== 'home' && !l.snow && !l.sledOnly;   // (❄️ 겨울 꾸미기는 코인이 아니라 눈송이로)   // 꾸며진 내 집은 엔딩 보상이라 별로만
const rainbowMats = [0xff6b6b, 0xffa94d, 0xffe066, 0x69db7c, 0x4dabf7, 0xb197fc].map(c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95 }));
let rainbowI = 0;
const heartFxMats = [0xff4f8b, 0xff8fb8, 0xffc2d8, 0xe64980].map(c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95 }));
const snowFxMats = [0xffffff, 0xe7f5ff, 0xa5d8ff, 0x74c0fc].map(c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95 }));   // ❄️ 눈꽃 물보라

// 튜브: 빨강·흰색 줄무늬 (구명 튜브 느낌)
const tubeTex = canvasTex(128, 16, (g, w, h) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e8323c'; g.fillRect(i * 16, 0, 16, h); }
});
// 하늘색 땡땡이 튜브
const dotTex = canvasTex(128, 32, (g, w, h) => {
  g.fillStyle = '#4dabf7'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff';
  for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(i * 16 + 8 + j * 8, j * 16 + 8, 4, 0, Math.PI * 2); g.fill(); }
});
// 고깔모자 줄무늬 (분홍·하늘)
const partyTex = canvasTex(16, 64, (g, w, h) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#74c0fc' : '#ff6b9a'; g.fillRect(0, i * 8, w, 8); }
});
// 하트 안경 렌즈 모양
const mintTex = canvasTex(128, 16, (g, w, h) => {   // 민트 줄무늬 튜브
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#38d9a9'; g.fillRect(i * 16, 0, 16, h); }
});
const starGeo = (() => {   // ⭐ 다섯 꼭지 별 (머리핀·별 안경)
  const s = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.45 : 1; k ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false });
  geo.center(); geo.userData.keep = true;
  return geo;
})();
const heartGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9);
  s.bezierCurveTo(-0.2, -0.6, -1, -0.2, -1, 0.35);
  s.bezierCurveTo(-1, 0.85, -0.45, 1.05, 0, 0.6);
  s.bezierCurveTo(0.45, 1.05, 1, 0.85, 1, 0.35);
  s.bezierCurveTo(1, -0.2, 0.2, -0.6, 0, -0.9);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false, curveSegments: 10 });
  geo.center(); geo.userData.keep = true;
  return geo;
})();
// 👕 옷: 몸통(구 0.4×0.31×0.44, 가운데 y 0.22)을 위에서부터 감싸는 껍데기 + 옷마다 장식
//   껍데기 무늬는 캔버스 텍스처 (u: 몸 둘레, 0.25 = 등 · 0.75 = 가슴 / v: 위 → 아래)
const TOP_IDS = ['tee', 'hoodie', 'sailor', 'aloha', 'dress', 'vest'];
const topTexCache = {};
// 옷 색 (몸통 무늬 · 목/밑단/소매 테두리 · 진한 윤곽): 노란 오리와 확 구분되게 하얀 바탕은 쓰지 않고, 테두리는 진한 색 + 검은 윤곽
const TOP_COL = {
  tee:    { trim: 0x24408e, dark: '#1a2f6b' },
  hoodie: { trim: 0xe0558f, dark: '#a8306a' },
  sailor: { trim: 0x1f3a8a, dark: '#14275e' },
  aloha:  { trim: 0x0f7f8f, dark: '#0a5560' },
  dress:  { trim: 0xff6fa3, dark: '#c23f74' },
  vest:   { trim: 0xd9480f, dark: '#8a2c05' },
};
function topTex(id) {
  if (topTexCache[id]) return topTexCache[id];
  const tex = canvasTex(256, 128, (g, w, h) => {
    const SQ = 0.42;   // 몸통에 감기면 가로가 늘어나서, 무늬는 가로를 줄여 그려야 제 모양
    const sq = (x, y, fn) => { g.save(); g.translate(x, y); g.scale(SQ, 1); fn(); g.restore(); };
    const heart = (x0, y0, r, fill, stroke) => sq(x0, y0, () => {   // 🤍 하트 (윤곽 포함)
      const x = 0, y = 0;
      g.beginPath(); g.moveTo(x, y + r * 0.9);
      g.bezierCurveTo(x - r * 1.3, y + r * 0.1, x - r * 0.9, y - r * 1.0, x, y - r * 0.35);
      g.bezierCurveTo(x + r * 0.9, y - r * 1.0, x + r * 1.3, y + r * 0.1, x, y + r * 0.9);
      g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = Math.max(2, r * 0.22); g.strokeStyle = stroke; g.stroke(); }
    });
    if (id === 'tee') {   // 하늘색 바탕 + 굵은 남색 줄무늬 + 가슴에 노란 별
      g.fillStyle = '#7cc3ff'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#24408e'; for (let y = 14; y < h; y += 24) g.fillRect(0, y, w, 10);
      g.fillStyle = '#ffffff'; for (let y = 14 + 10; y < h; y += 24) g.fillRect(0, y, w, 3);   // 줄 사이 얇은 하얀 선
      sq(w * 0.75, h * 0.42, () => { g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = '#7a4a00'; g.strokeText('★', 0, 0); g.fillStyle = '#ffd43b'; g.fillText('★', 0, 0); });
    } else if (id === 'hoodie') {   // 진분홍 하트 티셔츠: 가슴에 하얀 하트(진한 윤곽) + 옆 솔기
      g.fillStyle = '#ff7fb3'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(160,30,90,.35)'; g.lineWidth = 2; for (const x of [0.5, 1]) { g.beginPath(); g.moveTo(w * x - 1, 0); g.lineTo(w * x - 1, h); g.stroke(); }   // 옆 솔기
      heart(w * 0.75, h * 0.4, 26, '#ffffff', '#a8306a');
    } else if (id === 'sailor') {   // 하늘색 세일러복 + 가슴 V자 남색 깃 + 밑단 하얀 줄
      g.fillStyle = '#8fd0ff'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1f3a8a'; g.beginPath(); g.moveTo(w * 0.62, 0); g.lineTo(w * 0.75, h * 0.55); g.lineTo(w * 0.88, 0); g.closePath(); g.fill();   // 앞 V 깃
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(w * 0.66, 0); g.lineTo(w * 0.75, h * 0.4); g.lineTo(w * 0.84, 0); g.closePath(); g.fill();
      g.fillStyle = '#8fd0ff'; g.beginPath(); g.moveTo(w * 0.68, 0); g.lineTo(w * 0.75, h * 0.32); g.lineTo(w * 0.82, 0); g.closePath(); g.fill();
      g.fillStyle = '#1f3a8a'; g.fillRect(0, h * 0.74, w, 14); g.fillStyle = '#ffffff'; g.fillRect(0, h * 0.74 + 5, w, 4);
    } else if (id === 'aloha') {   // 🌺 해변용 하와이 셔츠: 청록 바탕 + 큰 히비스커스 꽃 + 야자잎 + 앞 단추 줄
      g.fillStyle = '#20b4c4'; g.fillRect(0, 0, w, h);
      let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const leaf = (x, y, r, rot) => sq(x, y, () => { g.rotate(rot);   // 🌿 야자잎 (진한 윤곽 + 잎맥)
        g.beginPath(); g.ellipse(0, 0, r * 0.38, r, 0, 0, Math.PI * 2); g.fillStyle = '#2fa84f'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#145c2a'; g.stroke();
        g.beginPath(); g.moveTo(0, -r); g.lineTo(0, r); g.lineWidth = 1.6; g.stroke(); });
      const hib = (x, y, r, col, dark) => sq(x, y, () => {   // 🌺 히비스커스: 다섯 장 꽃잎 + 노란 꽃술
        for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.3; g.beginPath(); g.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.55, r * 0.42, a, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.lineWidth = 2.5; g.strokeStyle = dark; g.stroke(); }
        g.beginPath(); g.arc(0, 0, r * 0.22, 0, Math.PI * 2); g.fillStyle = dark; g.fill();
        g.strokeStyle = '#ffe14d'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(r * 0.45, -r * 0.45); g.stroke();
        g.fillStyle = '#ffe14d'; g.beginPath(); g.arc(r * 0.48, -r * 0.48, 3, 0, Math.PI * 2); g.fill(); });
      for (let i = 0; i < 12; i++) leaf(rnd() * w, 10 + rnd() * (h - 20), 24 + rnd() * 8, rnd() * Math.PI);
      const cols = [['#ff4f6d', '#a3122f'], ['#ffffff', '#c2185b'], ['#ffb02e', '#b35a00']];
      for (let i = 0; i < 8; i++) { const c = cols[i % 3]; hib((i / 8) * w + 8 + rnd() * 10, 26 + ((i % 2) ? 0.42 : 0) * h + rnd() * 14, 24 + rnd() * 5, c[0], c[1]); }
      g.fillStyle = '#0a5560'; g.fillRect(w * 0.75 - 2, 0, 4, h);   // 앞 여밈
      for (let k = 0; k < 3; k++) sq(w * 0.75 + 5, h * (0.3 + k * 0.22), () => { g.beginPath(); g.arc(0, 0, 6, 0, Math.PI * 2); g.fillStyle = '#fff6dc'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#6b4a1e'; g.stroke(); });   // 단추
    } else if (id === 'dress') {   // 진한 하늘색 꽃무늬 원피스
      g.fillStyle = '#6fb6ff'; g.fillRect(0, 0, w, h);
      let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 40; i++) {
        const x = rnd() * w, y = 10 + rnd() * (h - 16), col = ['#ff7fa8', '#ffffff', '#ffd54d'][i % 3];
        sq(x, y, () => {
          g.fillStyle = 'rgba(20,50,110,.45)'; for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 6.2, 0, Math.PI * 2); g.fill(); }   // 꽃 그림자 윤곽
          g.fillStyle = col; for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 5, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#ff9f1a'; g.beginPath(); g.arc(0, 0, 3.8, 0, Math.PI * 2); g.fill();
        });
      }
      g.fillStyle = '#ff6fa3'; g.fillRect(0, h * 0.34, w, 9); g.fillStyle = '#c23f74'; g.fillRect(0, h * 0.34 + 9, w, 2); g.fillRect(0, h * 0.34 - 2, w, 2);   // 허리 띠
      for (let x = 0; x < w; x += 12) { g.beginPath(); g.arc(x + 6, h - 8, 6.5, 0, Math.PI); g.fillStyle = '#ffb3cf'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#c23f74'; g.stroke(); }   // 밑단 물결 프릴 (무늬)
    } else if (id === 'vest') {   // 🦺 구명조끼 티셔츠: 주황 + 칸 선 + 앞 지퍼 + 검은 버클 띠 두 줄 + 등의 반사띠 (무늬로만, 얇은 천)
      g.fillStyle = '#ff7a1a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(140,40,0,.45)'; g.lineWidth = 3; for (let x = 16; x < w; x += 32) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x, h - 6); g.stroke(); }   // 누빔 칸
            for (const y of [0.4, 0.72]) {   // 버클 띠 (몸 둘레)
        g.fillStyle = '#1e2433'; g.fillRect(0, h * y - 6, w, 12);
        g.fillStyle = '#5c6478'; g.fillRect(0, h * y - 1, w, 2);
      }
      g.fillStyle = '#c9d2dc'; g.fillRect(w * 0.08, h * 0.12, w * 0.34, 9); g.fillStyle = '#4a5363'; g.fillRect(w * 0.08, h * 0.12 - 2, w * 0.34, 2); g.fillRect(w * 0.08, h * 0.12 + 9, w * 0.34, 2);   // 등 위쪽 반사띠
      g.fillStyle = '#8a2c05'; g.fillRect(w * 0.75 - 3, 0, 6, h);   // 앞 지퍼
      g.fillStyle = '#ffd8b0'; for (let y = 3; y < h; y += 6) g.fillRect(w * 0.75 - 1, y, 2, 3);
      for (const y of [0.4, 0.72]) sq(w * 0.75, h * y, () => { g.fillStyle = '#0b0f18'; g.fillRect(-13, -9, 26, 18); g.fillStyle = '#7d8799'; g.fillRect(-9, -5, 18, 10); g.fillStyle = '#0b0f18'; g.fillRect(-5, -2, 10, 4); });   // 버클
    }
    // 목둘레·밑단 가장자리에 진한 선 (오리 노랑과 옷의 경계가 또렷하게)
    const dk = TOP_COL[id].dark; g.fillStyle = dk; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 5, w, 5);
  });
  tex.wrapS = THREE.RepeatWrapping;
  return (topTexCache[id] = tex);
}
function makeTop(g, id) {
  const M = c => toon(c), C = TOP_COL[id];
  const mat = new THREE.MeshToonMaterial({ map: topTex(id), gradientMap: gradTex, side: THREE.DoubleSide });
  // 👕 모두 얇은 티셔츠 스타일: 몸에 딱 붙는 껍데기 + 가는 목둘레·밑단 테 + 얇은 반소매 (물가에서 입는 가벼운 옷)
  const low = id === 'dress' ? 0.7 : 0.6;   // 원피스(롱 티셔츠)는 조금 더 아래까지
  const RX = 0.412, RY = 0.322, RZ = 0.452;   // 몸통(0.4·0.31·0.44)보다 아주 조금만 크게
  addOutlined(g, new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0.2 * Math.PI, (low - 0.2) * Math.PI), mat, V(0, 0.22, 0.04), V(RX, RY, RZ), true, 0.022);   // 몸통 (목 구멍은 비움)
  const ringY = 0.22 + RY * Math.cos(low * Math.PI), ringR = Math.sin(low * Math.PI);   // 옷자락 높이·둘레
  const neckY = 0.22 + RY * Math.cos(0.2 * Math.PI), neckR = Math.sin(0.2 * Math.PI);
  const band = (y, r, tube, col) => {   // 몸을 두르는 가는 테 (진한 윤곽)
    const m = addOutlined(g, new THREE.TorusGeometry(1, tube, 6, 40), M(col), V(0, y, 0.04), V(RX * r + 0.004, RZ * r + 0.004, 1), true, 0.014); m.rotation.x = Math.PI / 2; return m;
  };
  band(neckY + 0.004, neckR, 0.06, C.trim);                                    // 목둘레 (립 넥)
  band(ringY + 0.004, ringR, 0.035, id === 'sailor' ? 0x1f3a8a : C.trim);      // 밑단
  const sleeveCol = { tee: 0x24408e, hoodie: 0xff7fb3, sailor: 0x8fd0ff, aloha: 0x20b4c4, dress: 0x6fb6ff, vest: 0xff7a1a }[id];
  if (id !== 'vest' && id !== 'dress') for (const sx of [-1, 1]) {   // 반소매: 날개 위에 얇게 걸친 반달 (구명조끼·꽃무늬는 민소매 나시)
    const sl = addOutlined(g, new THREE.TorusGeometry(1, 0.2, 6, 20, Math.PI), M(sleeveCol), V(sx * 0.4, 0.27, 0.06), V(0.2, 0.15, 0.07), true, 0.014);
    sl.rotation.set(0, Math.PI / 2, 0);
  }
  if (id === 'sailor') {   // ⚓ 등에 납작하게 붙은 남색 세일러 깃 + 가슴의 작은 빨간 리본
    const collar = addOutlined(g, new THREE.BoxGeometry(1, 1, 1), M(0x1f3a8a), V(0, 0.48, 0.22), V(0.36, 0.012, 0.22), true, 0.014); collar.rotation.x = -0.62;
    const line = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), M(0xffffff)); line.scale.set(0.3, 0.014, 0.02); line.position.set(0, 0.42, 0.31); line.rotation.x = -0.62; g.add(line);
    for (const sx of [-1, 1]) addOutlined(g, sphLow, M(0xf03e3e), V(sx * 0.05, 0.42, -0.4), V(0.05, 0.032, 0.015), true, 0.014);
    addOutlined(g, sphLow, M(0xc92a2a), V(0, 0.42, -0.405), V(0.024, 0.024, 0.015), true, 0.014);
  }
  if (id === 'aloha') {   // 🌺 납작하게 젖힌 오픈 칼라 두 장
    for (const sx of [-1, 1]) { const c = addOutlined(g, new THREE.BoxGeometry(1, 1, 1), M(0x17a2b2), V(sx * 0.08, 0.47, -0.25), V(0.1, 0.12, 0.01), true, 0.014); c.rotation.set(-0.85, sx * 0.35, sx * 0.55); }
  }
}
function makeAccessory(id) {
  const g = new THREE.Group();
  const M = c => toon(c);
  if (id === 'bow') {
    addOutlined(g, sphLow, M(0xff7fa0), V(-0.11, 1.07, -0.14), V(0.11, 0.07, 0.05));
    addOutlined(g, sphLow, M(0xff7fa0), V(0.11, 1.07, -0.14), V(0.11, 0.07, 0.05));
    addOutlined(g, sphLow, M(0xff5f88), V(0, 1.07, -0.14), V(0.05, 0.05, 0.05));
  } else if (id === 'tube') {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.13, 12, 28), new THREE.MeshToonMaterial({ map: tubeTex, gradientMap: gradTex }));
    m.rotation.x = Math.PI / 2; m.position.y = 0.2; g.add(m);
    const o = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.15, 12, 28), outlineMat); o.rotation.x = Math.PI / 2; o.position.y = 0.2; g.add(o);
  } else if (id === 'hat') {
    // 머리 꼭대기에 딱 맞게 씌우고, 머리 위를 기준으로 살짝 기울임. 진한 윤곽 + 남색 띠로 노란 오리와 구분
    const hat = new THREE.Group(); hat.position.set(0, 0.98, -0.2); hat.rotation.set(-0.08, 0, 0.16); g.add(hat);
    const straw = M(0xe8c27a), E = 0.045;
    addOutlined(hat, new THREE.CylinderGeometry(1, 1, 1, 24), straw, V(0, 0, 0), V(0.46, 0.035, 0.46), true, E);           // 챙
    addOutlined(hat, new THREE.CylinderGeometry(0.82, 1, 1, 24), straw, V(0, 0.12, 0), V(0.24, 0.21, 0.24), true, E);      // 모자 몸통
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24), M(0x3b5bdb)); band.position.set(0, 0.06, 0); band.scale.set(0.245, 0.07, 0.245); hat.add(band);
    addOutlined(hat, sphLow, M(0xff7fa0), V(0.2, 0.07, -0.13), V(0.06, 0.06, 0.04), true, 0.02);                            // 띠에 꽃 장식
  } else if (id === 'glasses') {
    const dark = new THREE.MeshBasicMaterial({ color: 0x1e1e2a });
    for (const sx of [-1, 1]) {
      const lens = new THREE.Mesh(sphLow, dark); lens.scale.set(0.095, 0.075, 0.03); lens.position.set(sx * 0.135, 0.79, -0.515); lens.rotation.y = sx * -0.35; g.add(lens);
      const shine = new THREE.Mesh(sphLow, shineMat); shine.scale.set(0.025, 0.015, 0.01); shine.position.set(sx * 0.135 - 0.03, 0.81, -0.545); g.add(shine);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.02), dark); bridge.position.set(0, 0.8, -0.535); g.add(bridge);
  } else if (id === 'scarf') {
    addOutlined(g, new THREE.TorusGeometry(1, 0.32, 10, 24), M(0xff6b6b), V(0, 0.5, -0.12), V(0.27, 0.27, 0.22)).rotation.x = Math.PI / 2;
    const tail = addOutlined(g, new THREE.BoxGeometry(1, 1, 1), M(0xff6b6b), V(0.14, 0.38, -0.32), V(0.1, 0.22, 0.04));
    tail.rotation.z = 0.25;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), M(0xffffff)); stripe.scale.set(0.105, 0.035, 0.045); stripe.position.set(0.12, 0.31, -0.32); stripe.rotation.z = 0.25; g.add(stripe);
  } else if (TOP_IDS.includes(id)) {
    makeTop(g, id);
  } else if (id === 'earmuff') {
    // 🎧 귀마개: 머리 위를 넘는 하얀 띠 + 양옆 분홍 털뭉치
    const pink = M(0xff8fab);
    addOutlined(g, new THREE.TorusGeometry(1, 0.06, 8, 24, Math.PI), M(0xf1f3f5), V(0, 0.8, -0.2), V(0.3, 0.3, 0.3), true, 0.02);
    for (const sx of [-1, 1]) addOutlined(g, sphLow, pink, V(sx * 0.3, 0.78, -0.2), V(0.1, 0.12, 0.12), true, 0.03);
  } else if (id === 'knitscarf') {
    // 🧣 초록 털실 목도리 + 하얀 눈꽃 줄 + 술 달린 꼬리
    const green = M(0x2f9e44), white = M(0xffffff);
    addOutlined(g, new THREE.TorusGeometry(1, 0.34, 10, 24), green, V(0, 0.5, -0.12), V(0.28, 0.28, 0.23)).rotation.x = Math.PI / 2;
    const st = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 6, 24), white); st.rotation.x = Math.PI / 2; st.position.set(0, 0.5, -0.12); st.scale.set(0.3, 0.3, 0.24); g.add(st);
    const tail = addOutlined(g, BOX, green, V(-0.14, 0.37, -0.33), V(0.11, 0.24, 0.045)); tail.rotation.z = -0.25;
    for (const dy of [0.33, 0.27]) { const b = new THREE.Mesh(BOX, white); b.scale.set(0.115, 0.025, 0.05); b.position.set(-0.13 + (0.37 - dy) * 0.25, dy, -0.33); b.rotation.z = -0.25; g.add(b); }
  } else if (id === 'snowhat') {
    // ⛄ 하늘색 털모자: 눈꽃 무늬 띠 + 커다란 하얀 방울
    const h = new THREE.Group(); h.position.set(0, 0.96, -0.2); h.rotation.z = -0.08; g.add(h);
    addOutlined(h, new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(0x4dabf7), V(0, 0, 0), V(0.255, 0.27, 0.255), true, 0.04);
    addOutlined(h, new THREE.TorusGeometry(1, 0.38, 8, 22), M(0xffffff), V(0, 0.01, 0), V(0.255, 0.255, 0.22), true, 0.03).rotation.x = Math.PI / 2;
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, d = new THREE.Mesh(sphLow, M(0xffffff)); d.scale.setScalar(0.03); d.position.set(Math.sin(a) * 0.215, 0.12, Math.cos(a) * 0.215); h.add(d); }
    addOutlined(h, sphLow, M(0xffffff), V(0, 0.3, 0), V(0.1, 0.1, 0.1), true, 0.03);
  } else if (id === 'icecrown') {
    // 👑❄️ 얼음 왕관 (눈썰매 레이스 1등 상품): 반투명 하늘빛 얼음 뿔 + 하얀 테
    const cr = new THREE.Group(); cr.position.set(0, 1.0, -0.2); cr.rotation.z = -0.1; g.add(cr);
    const ice = new THREE.MeshToonMaterial({ color: 0x99e9f2, gradientMap: gradTex, transparent: true, opacity: 0.9 });
    addOutlined(cr, new THREE.CylinderGeometry(1, 0.92, 1, 16, 1, true), M(0xe3fafc), V(0, 0.04, 0), V(0.23, 0.1, 0.23), true, 0.04);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2, hh = k % 2 ? 0.13 : 0.2;
      addOutlined(cr, new THREE.ConeGeometry(1, 1, 5), ice, V(Math.sin(a) * 0.21, 0.08 + hh / 2, Math.cos(a) * 0.21), V(0.05, hh, 0.05), true, 0.025);
    }
    addOutlined(cr, sphLow, M(0x3bc9db), V(0, 0.05, -0.235), V(0.04, 0.04, 0.02), false);
  } else if (id === 'crown') {
    // 진한 주황빛 금색 + 빨간 벨벳 + 진한 윤곽. 머리 꼭대기에 얹고 그 자리 기준으로 살짝 기울임
    const crown = new THREE.Group(); crown.position.set(0, 1.0, -0.2); crown.rotation.z = -0.14; g.add(crown);
    const gold = M(0xffa21a), E = 0.04;
    addOutlined(crown, sphLow, M(0xd6336c), V(0, 0.06, 0), V(0.19, 0.12, 0.19), true, E);                                // 벨벳
    addOutlined(crown, new THREE.CylinderGeometry(1, 0.92, 1, 16, 1, true), gold, V(0, 0.05, 0), V(0.235, 0.14, 0.235), true, E);   // 테
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.028, 8, 24), M(0xfff0b3)); rim.rotation.x = Math.PI / 2; rim.position.y = -0.015; crown.add(rim);
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2;
      addOutlined(crown, new THREE.ConeGeometry(1, 1, 6), gold, V(Math.sin(a) * 0.225, 0.17, Math.cos(a) * 0.225), V(0.055, 0.13, 0.055), true, 0.03);
      addOutlined(crown, sphLow, M(0xfff0b3), V(Math.sin(a) * 0.225, 0.25, Math.cos(a) * 0.225), V(0.035, 0.035, 0.035), true, 0.02);
      addOutlined(crown, sphLow, M([0xff3b6b, 0x2f9bff, 0x2fc96a][k % 3]), V(Math.sin(a) * 0.24, 0.05, Math.cos(a) * 0.24), V(0.035, 0.035, 0.02), false);
    }
  } else if (id === 'bowblue') {
    // 하늘색 큰 리본 + 흰 땡땡이, 머리 위에서 살짝 옆으로 기울임
    const b = new THREE.Group(); b.position.set(0.06, 1.07, -0.14); b.rotation.z = -0.25; g.add(b);
    const blue = M(0x4dabf7), dot = M(0xffffff);
    for (const sx of [-1, 1]) {
      addOutlined(b, sphLow, blue, V(sx * 0.13, 0, 0), V(0.13, 0.085, 0.055));
      for (const [dx, dy] of [[0.07, 0.03], [0.14, -0.03], [0.17, 0.035]]) {
        const d = new THREE.Mesh(sphLow, dot); d.scale.set(0.022, 0.022, 0.012); d.position.set(sx * dx, dy, -0.05); b.add(d);
      }
    }
    addOutlined(b, sphLow, M(0x1c7ed6), V(0, 0, 0), V(0.055, 0.055, 0.055));
  } else if (id === 'flower') {
    // 데이지 꽃핀: 머리 오른쪽 위에 위로 향하게
    const f = new THREE.Group(); f.position.set(0.17, 1.02, -0.2); f.rotation.set(-0.35, 0, -0.35); g.add(f);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2;
      const p = addOutlined(f, sphLow, M(0xffffff), V(Math.cos(a) * 0.075, 0, Math.sin(a) * 0.075), V(0.055, 0.022, 0.032), true, 0.02);
      p.rotation.y = -a;
    }
    addOutlined(f, sphLow, M(0xff9f1c), V(0, 0.012, 0), V(0.045, 0.03, 0.045), true, 0.02);
  } else if (id === 'tubedot') {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.13, 12, 28), new THREE.MeshToonMaterial({ map: dotTex, gradientMap: gradTex }));
    m.rotation.x = Math.PI / 2; m.position.y = 0.2; g.add(m);
    const o = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.15, 12, 28), outlineMat); o.rotation.x = Math.PI / 2; o.position.y = 0.2; g.add(o);
  } else if (id === 'donut') {
    // 도넛 튜브: 빵 + 분홍 크림 + 알록달록 스프링클
    const base = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.13, 12, 28), M(0xd9984f)); base.rotation.x = Math.PI / 2; base.position.y = 0.2; g.add(base);
    const o = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.15, 12, 28), outlineMat); o.rotation.x = Math.PI / 2; o.position.y = 0.2; g.add(o);
    const ice = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.115, 12, 28), M(0xff8fb8)); ice.rotation.x = Math.PI / 2; ice.position.y = 0.245; g.add(ice);
    const cols = [0xffffff, 0x4dabf7, 0xffe066, 0x69db7c, 0xb197fc];
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * Math.PI * 2 + (k % 3) * 0.12, r = 0.44 + ((k * 7) % 5 - 2) * 0.03;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), M(cols[k % cols.length]));
      sp.scale.set(0.05, 0.016, 0.016); sp.position.set(Math.cos(a) * r, 0.345, Math.sin(a) * r); sp.rotation.y = k * 1.3; g.add(sp);
    }
  } else if (id === 'santa') {
    // 빨간 산타 모자: 흰 털 테두리 + 옆으로 축 처진 끝 + 흰 방울
    const h = new THREE.Group(); h.position.set(0, 1.0, -0.19); h.rotation.set(-0.1, 0, 0.1); g.add(h);
    const red = M(0xe03131), fur = M(0xffffff);
    addOutlined(h, new THREE.CylinderGeometry(0.62, 1, 1, 20), red, V(0, 0.16, 0), V(0.23, 0.27, 0.23), true, 0.04);
    const tip = new THREE.Group(); tip.position.set(0, 0.28, 0); tip.rotation.z = -1.05; h.add(tip);
    addOutlined(tip, new THREE.ConeGeometry(1, 1, 18), red, V(0, 0.12, 0), V(0.145, 0.27, 0.145), true, 0.035);
    addOutlined(tip, sphLow, fur, V(0, 0.27, 0), V(0.075, 0.075, 0.075), true, 0.03);
    addOutlined(h, new THREE.TorusGeometry(1, 0.28, 10, 24), fur, V(0, 0.03, 0), V(0.245, 0.245, 0.24), true, 0.035).rotation.x = Math.PI / 2;
  } else if (id === 'party') {
    // 줄무늬 고깔모자 + 방울, 살짝 옆으로 비스듬히
    const h = new THREE.Group(); h.position.set(0.04, 1.0, -0.2); h.rotation.z = -0.22; g.add(h);
    addOutlined(h, new THREE.ConeGeometry(1, 1, 18), new THREE.MeshToonMaterial({ map: partyTex, gradientMap: gradTex }), V(0, 0.18, 0), V(0.16, 0.38, 0.16), true, 0.04);
    addOutlined(h, sphLow, M(0xffe066), V(0, 0.4, 0), V(0.065, 0.065, 0.065), true, 0.03);
    addOutlined(h, new THREE.TorusGeometry(1, 0.35, 8, 20), M(0xffffff), V(0, 0, 0), V(0.16, 0.16, 0.12), true, 0.03).rotation.x = Math.PI / 2;
  } else if (id === 'round') {
    // 동그란 갈색 테 안경 + 살짝 비치는 렌즈
    const frame = M(0x6b4226), lensM = new THREE.MeshBasicMaterial({ color: 0xd8f1ff, transparent: true, opacity: 0.45 });
    for (const sx of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 8, 20), frame); ring.position.set(sx * 0.135, 0.79, -0.52); ring.rotation.y = sx * -0.35; g.add(ring);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.075, 18), lensM); lens.position.set(sx * 0.135, 0.79, -0.525); lens.rotation.y = Math.PI + sx * -0.35; g.add(lens);
      const shine = new THREE.Mesh(sphLow, shineMat); shine.scale.set(0.022, 0.013, 0.01); shine.position.set(sx * 0.135 - 0.03, 0.815, -0.545); g.add(shine);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), frame); bridge.position.set(0, 0.8, -0.54); g.add(bridge);
  } else if (id === 'heartgl') {
    // 분홍 하트 안경
    const pink = new THREE.MeshBasicMaterial({ color: 0xff4f8b });
    for (const sx of [-1, 1]) {
      const hm = addOutlined(g, heartGeo, pink, V(sx * 0.14, 0.79, -0.52), V(0.1, 0.1, 0.1), true, 0.03);
      hm.rotation.y = sx * -0.35;
      const shine = new THREE.Mesh(sphLow, shineMat); shine.scale.set(0.022, 0.015, 0.01); shine.position.set(sx * 0.14 - 0.035, 0.815, -0.55); g.add(shine);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), M(0xd6336c)); bridge.position.set(0, 0.8, -0.54); g.add(bridge);
  } else if (id === 'bell') {
    // 빨간 방울 목걸이
    addOutlined(g, new THREE.TorusGeometry(1, 0.13, 8, 24), M(0xe03131), V(0, 0.5, -0.12), V(0.27, 0.27, 0.22)).rotation.x = Math.PI / 2;
    addOutlined(g, sphLow, M(0xffc61a), V(0, 0.45, -0.47), V(0.085, 0.085, 0.085), true, 0.03);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x5a3a10 }));
    slit.scale.set(0.08, 0.014, 0.02); slit.position.set(0, 0.43, -0.55); g.add(slit);
    const shine = new THREE.Mesh(sphLow, shineMat); shine.scale.set(0.02, 0.02, 0.01); shine.position.set(-0.03, 0.48, -0.545); g.add(shine);
  } else if (id === 'bowtie') {
    // 파란 땡땡이 나비넥타이
    const t = new THREE.Group(); t.position.set(0, 0.46, -0.36); g.add(t);
    const blue = M(0x4c6ef5);
    for (const sx of [-1, 1]) {
      const w = addOutlined(t, new THREE.ConeGeometry(1, 1, 4), blue, V(sx * 0.08, 0, 0), V(0.075, 0.13, 0.04), true, 0.03);
      w.rotation.z = sx * Math.PI / 2;
      const d = new THREE.Mesh(sphLow, M(0xffffff)); d.scale.set(0.018, 0.018, 0.01); d.position.set(sx * 0.1, 0.015, -0.035); t.add(d);
    }
    addOutlined(t, sphLow, M(0x364fc7), V(0, 0, -0.005), V(0.038, 0.04, 0.035), true, 0.025);
  } else if (id === 'heartpin') {
    // 빨간 하트 머리핀: 머리 오른쪽 위
    const f = new THREE.Group(); f.position.set(0.17, 1.03, -0.2); f.rotation.set(-0.2, 0.3, -0.4); g.add(f);
    addOutlined(f, heartGeo, M(0xf03e3e), V(0, 0, 0), V(0.09, 0.09, 0.09), true, 0.03);
    const sh = new THREE.Mesh(sphLow, shineMat); sh.scale.set(0.02, 0.014, 0.01); sh.position.set(-0.035, 0.03, -0.03); f.add(sh);
  } else if (id === 'starpin') {
    // 노란 별 머리핀
    const f = new THREE.Group(); f.position.set(0.16, 1.04, -0.2); f.rotation.set(-0.2, 0.3, -0.35); g.add(f);
    addOutlined(f, starGeo, M(0xffd43b), V(0, 0, 0), V(0.1, 0.1, 0.1), true, 0.03);
  } else if (id === 'cherry') {
    // 체리 머리핀: 빨간 열매 두 개 + 초록 꼭지 + 잎
    const f = new THREE.Group(); f.position.set(0.15, 1.02, -0.18); f.rotation.z = -0.35; g.add(f);
    for (const sx of [-1, 1]) {
      addOutlined(f, sphLow, M(0xe03131), V(sx * 0.06, 0, 0), V(0.055, 0.055, 0.055), true, 0.025);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 5), M(0x2f9e44)); st.position.set(sx * 0.03, 0.08, 0); st.rotation.z = -sx * 0.45; f.add(st);
    }
    addOutlined(f, sphLow, M(0x51cf66), V(0.04, 0.15, 0), V(0.05, 0.02, 0.03), true, 0.02).rotation.z = 0.5;
  } else if (id === 'tubemint') {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.13, 12, 28), new THREE.MeshToonMaterial({ map: mintTex, gradientMap: gradTex }));
    m.rotation.x = Math.PI / 2; m.position.y = 0.2; g.add(m);
    const o = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.15, 12, 28), outlineMat); o.rotation.x = Math.PI / 2; o.position.y = 0.2; g.add(o);
  } else if (id === 'melon') {
    // 수박 튜브: 초록 껍질 + 빨간 속 + 까만 씨
    const rind = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.13, 12, 28), M(0x2b8a3e)); rind.rotation.x = Math.PI / 2; rind.position.y = 0.2; g.add(rind);
    const o = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.15, 12, 28), outlineMat); o.rotation.x = Math.PI / 2; o.position.y = 0.2; g.add(o);
    const white = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.118, 12, 28), M(0xe9fac8)); white.rotation.x = Math.PI / 2; white.position.y = 0.235; g.add(white);
    const red = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.1, 12, 28), M(0xff6b6b)); red.rotation.x = Math.PI / 2; red.position.y = 0.26; g.add(red);
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2 + (k % 2) * 0.2, r = 0.44 + (k % 3 - 1) * 0.045;
      const sd = new THREE.Mesh(sphLow, M(0x212529)); sd.scale.set(0.022, 0.012, 0.014); sd.position.set(Math.cos(a) * r, 0.355, Math.sin(a) * r); sd.rotation.y = -a; g.add(sd);
    }
  } else if (id === 'float') {
    // 무지개 튜브: 여섯 가지 색 조각
    const cols = [0xff6b6b, 0xffa94d, 0xffe066, 0x69db7c, 0x4dabf7, 0xb197fc];
    for (let k = 0; k < 6; k++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.13, 12, 6, Math.PI / 3 + 0.01), M(cols[k]));
      m.rotation.set(Math.PI / 2, 0, k * Math.PI / 3); m.position.y = 0.2; g.add(m);
    }
    const o = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.15, 12, 28), outlineMat); o.rotation.x = Math.PI / 2; o.position.y = 0.2; g.add(o);
  } else if (id === 'cap') {
    // 🧢 파란 야구 모자: 머리를 덮는 둥근 모자 + 앞(부리 쪽, -z)으로 쭉 나온 챙 + 꼭대기 단추 + 앞 노란 마크
    //    (예전엔 챙 반원이 뒤쪽(+z)을 향해 머리 속에 묻혀서 작은 바가지만 보였음)
    const h = new THREE.Group(); h.position.set(0, 0.94, -0.2); h.rotation.x = -0.08; g.add(h);
    const blue = M(0x1c7ed6), dark = M(0x1864ab);
    addOutlined(h, new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), blue, V(0, -0.02, 0), V(0.3, 0.25, 0.3), true, 0.04);   // 모자 몸통
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), dark); band.scale.set(0.305, 0.05, 0.305); band.position.y = 0.0; h.add(band);   // 아래 테두리
    const brim = addOutlined(h, new THREE.CylinderGeometry(1, 1, 1, 20, 1, false, Math.PI / 2, Math.PI), dark, V(0, -0.005, -0.17), V(0.27, 0.025, 0.3), true, 0.035);   // 챙 (앞쪽 반원)
    brim.rotation.x = 0.12;   // 챙 끝이 살짝 아래로
    addOutlined(h, sphLow, M(0xffffff), V(0, 0.235, 0), V(0.04, 0.025, 0.04), true, 0.02);   // 꼭대기 단추
    for (const a of [0, Math.PI / 3, -Math.PI / 3]) {   // 앞쪽 바느질 선
      const seam = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 4, 20, Math.PI / 2), dark);
      seam.scale.set(0.302, 0.252, 0.302); seam.position.y = -0.02; seam.rotation.set(0, Math.PI / 2 + a, 0); h.add(seam);
    }
    const badge = new THREE.Mesh(sphLow, M(0xffd43b)); badge.scale.set(0.065, 0.055, 0.02); badge.position.set(0, 0.11, -0.27); badge.rotation.x = 0.5; h.add(badge);
  } else if (id === 'beanie') {
    // 털실 비니: 줄무늬 + 방울
    const h = new THREE.Group(); h.position.set(0, 0.96, -0.2); h.rotation.z = 0.08; g.add(h);
    addOutlined(h, new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(0xf76707), V(0, 0, 0), V(0.25, 0.26, 0.25), true, 0.04);
    for (const [y, r] of [[0.1, 0.235], [0.18, 0.19]]) { const st = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 6, 22), M(0xffffff)); st.rotation.x = Math.PI / 2; st.position.y = y; h.add(st); }
    addOutlined(h, new THREE.TorusGeometry(1, 0.35, 8, 22), M(0xd9480f), V(0, 0.01, 0), V(0.25, 0.25, 0.22), true, 0.03).rotation.x = Math.PI / 2;
    addOutlined(h, sphLow, M(0xffffff), V(0, 0.29, 0), V(0.075, 0.075, 0.075), true, 0.03);
  } else if (id === 'propeller') {
    // 🚁 프로펠러 헬멧: 분홍 헬멧 + 까만 테두리·끈 + 꼭대기에서 빙글빙글 도는 노란 프로펠러
    // 앞쪽을 살짝 들어 올려(뒤로 기울여) 안경과 겹치지 않게
    const h = new THREE.Group(); h.position.set(0, 0.88, -0.19); h.rotation.x = 0.3; g.add(h);
    // 🌈 빨주노초파남보 조각이 옆으로 빙 둘러 (비치볼처럼)
    const RB = [0xff4d4d, 0xff9f1c, 0xffe14d, 0x51cf66, 0x339af0, 0x3b5bdb, 0x9c5de6];
    for (let k = 0; k < 7; k++) { const seg = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 12, k * Math.PI * 2 / 7, Math.PI * 2 / 7, 0, Math.PI / 2), toon(RB[k])); seg.scale.setScalar(0.34); h.add(seg); }
    const hol = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), outlineMat); hol.scale.setScalar(0.355); h.add(hol);   // 윤곽선
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 8, 30), M(0x2b2b33)); rim.rotation.x = Math.PI / 2; h.add(rim);   // 까만 테두리
    for (const sx of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6), M(0x2b2b33));   // 턱끈
      strap.position.set(sx * 0.29, -0.13, -0.08); strap.rotation.set(0.45, 0, sx * -0.25); h.add(strap);
      const bolt = new THREE.Mesh(sphLow, M(0xced4da)); bolt.scale.setScalar(0.03); bolt.position.set(sx * 0.335, 0.03, 0); h.add(bolt);
    }
    const top = new THREE.Mesh(sphLow, M(0x7a4a2a)); top.scale.set(0.07, 0.03, 0.05); top.position.set(0.03, 0.335, -0.06); h.add(top);   // 꼭대기 갈색 점
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), M(0xdee2e6)); post.position.y = 0.43; h.add(post);
    const prop = new THREE.Group(); prop.position.y = 0.54; h.add(prop);
    addOutlined(prop, sphLow, M(0xffd43b), V(0, 0, 0), V(0.045, 0.035, 0.045), true, 0.02);
    for (const sx of [-1, 1]) { const bl = addOutlined(prop, sphLow, M(0xffe066), V(sx * 0.2, 0, 0), V(0.19, 0.012, 0.05), true, 0.02); bl.rotation.x = sx * 0.3; }
    g.userData.prop = prop;
  } else if (id === 'goggles') {
    // 수경: 하늘색 렌즈 + 노란 끈
    const rim = M(0x343a40), lensM = new THREE.MeshBasicMaterial({ color: 0x74c0fc, transparent: true, opacity: 0.75 });
    for (const sx of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.025, 8, 20), rim); ring.position.set(sx * 0.135, 0.79, -0.52); ring.rotation.y = sx * -0.35; g.add(ring);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.08, 18), lensM); lens.position.set(sx * 0.135, 0.79, -0.53); lens.rotation.y = Math.PI + sx * -0.35; g.add(lens);
      const shine = new THREE.Mesh(sphLow, shineMat); shine.scale.set(0.025, 0.015, 0.01); shine.position.set(sx * 0.135 - 0.03, 0.815, -0.55); g.add(shine);
    }
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.022, 6, 30), M(0xfcc419)); strap.position.set(0, 0.8, -0.22); strap.rotation.x = Math.PI / 2; strap.scale.set(1, 1.05, 1); g.add(strap);
  } else if (id === 'stargl') {
    // 별 모양 노란 안경
    for (const sx of [-1, 1]) {
      const sm = addOutlined(g, starGeo, new THREE.MeshBasicMaterial({ color: 0xffd43b }), V(sx * 0.14, 0.79, -0.52), V(0.11, 0.11, 0.1), true, 0.03);
      sm.rotation.y = sx * -0.35;
      const shine = new THREE.Mesh(sphLow, shineMat); shine.scale.set(0.022, 0.015, 0.01); shine.position.set(sx * 0.14 - 0.03, 0.815, -0.55); g.add(shine);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), M(0xf59f00)); bridge.position.set(0, 0.8, -0.54); g.add(bridge);
  } else if (id === 'nerd') {
    // 두꺼운 까만 네모 안경
    const blk = new THREE.MeshBasicMaterial({ color: 0x1e1e2a }), lensM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 });
    for (const sx of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(sx * 0.135, 0.79, -0.52); e.rotation.y = sx * -0.35; g.add(e);
      for (const [x, y, w, h] of [[0, 0.065, 0.19, 0.032], [0, -0.065, 0.19, 0.032], [0.08, 0, 0.032, 0.16], [-0.08, 0, 0.032, 0.16]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), blk); b.position.set(x, y, 0); e.add(b);
      }
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.11), lensM); lens.position.z = -0.005; lens.rotation.y = Math.PI; e.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.03), blk); bridge.position.set(0, 0.81, -0.54); g.add(bridge);
  } else if (id === 'tie') {
    // 빨간 넥타이: 목 매듭 + 가슴으로 내려오는 넓은 끝
    const red = M(0xe03131);
    addOutlined(g, new THREE.TorusGeometry(1, 0.12, 8, 24), M(0xffffff), V(0, 0.5, -0.12), V(0.27, 0.27, 0.22)).rotation.x = Math.PI / 2;   // 하얀 셔츠 깃
    addOutlined(g, new THREE.BoxGeometry(1, 1, 1), red, V(0, 0.46, -0.4), V(0.07, 0.06, 0.05), true, 0.025);
    const tl = addOutlined(g, new THREE.ConeGeometry(1, 1, 4), red, V(0, 0.3, -0.43), V(0.075, 0.26, 0.03), true, 0.025);
    tl.rotation.set(-0.35, Math.PI / 4, Math.PI);
    const st = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), M(0xffe066)); st.scale.set(0.09, 0.018, 0.035); st.position.set(0, 0.3, -0.455); st.rotation.set(-0.35, 0, 0.5); g.add(st);
  } else if (id === 'pearl') {
    // 진주 목걸이
    for (let k = 0; k < 22; k++) {
      const a = k / 22 * Math.PI * 2;
      const p = new THREE.Mesh(sphLow, M(0xfff8f0)); p.scale.setScalar(0.04); p.position.set(Math.sin(a) * 0.29, 0.5 - Math.max(0, -Math.cos(a)) * 0.06, -0.12 + Math.cos(a) * -0.25); g.add(p);
    }
    addOutlined(g, sphLow, M(0xffc9de), V(0, 0.42, -0.4), V(0.055, 0.055, 0.05), true, 0.02);
  } else if (id === 'lei') {
    // 하와이 꽃목걸이: 알록달록 꽃이 목을 빙 둘러
    const cols = [0xff6b9d, 0xffd43b, 0xb197fc, 0xff8787, 0x63e6be];
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2, x = Math.sin(a) * 0.3, z = -0.12 + Math.cos(a) * -0.26, y = 0.5 - Math.max(0, -Math.cos(a)) * 0.05;
      const fl = new THREE.Group(); fl.position.set(x, y, z); fl.lookAt(x * 3, y, z * 3 + 0.24); g.add(fl);
      for (let q = 0; q < 5; q++) { const b = q / 5 * Math.PI * 2; addOutlined(fl, sphLow, M(cols[k % cols.length]), V(Math.cos(b) * 0.04, Math.sin(b) * 0.04, 0), V(0.035, 0.035, 0.02), q === 0, 0.015); }
      const c = new THREE.Mesh(sphLow, M(0xfff3bf)); c.scale.setScalar(0.022); c.position.z = 0.01; fl.add(c);
    }
  } else if (id === 'wings') {
    g.userData.wings = [];
    // 🪽 등 뒤 하얀 천사 날개 (깃털 세 겹)
    for (const sx of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(sx * 0.13, 0.46, 0.25);   // 날개 뿌리가 등(몸통 위쪽 뒤) 표면에 붙게
      w.rotation.set(0.35, sx * -0.5, sx * 0.55); g.add(w); g.userData.wings.push({ w, sx });   // 날개 끝이 위·뒤로 향하게
      for (let k = 0; k < 3; k++) addOutlined(w, sphLow, M(k ? 0xf8f9fa : 0xffffff), V(sx * (0.12 + k * 0.1), 0.02 + k * 0.07, 0), V(0.2 - k * 0.04, 0.1 - k * 0.015, 0.035), true, 0.025);   // 바깥쪽 깃털일수록 위로
    }
  }
  return g;
}
// 지금 착용 중인 꾸미기를 플레이어 오리에 입힘 (황금 오리는 오리를 새로 만듦)
function applyLook() {
  const gold = false;   // (✨ 황금 오리는 빠지고 👕 옷이 들어옴. 예전 저장의 equip.color 는 무시)
  if (!!duck.userData.gold !== gold) {
    const sc = duck.scale.x, pos = duck.position.clone(), rot = duck.rotation.clone(), vis = duck.visible;
    scene.remove(duck);
    duck = gold ? makeDuck({ scale: 1, body: 0xe39b17, wing: 0xb87708, bill: 0xff6f1a }) : makeDuck({ scale: 1 });   // 황금 오리: 진한 호박색 금빛
    duck.userData.gold = gold;
    duck.scale.setScalar(sc); duck.position.copy(pos); duck.rotation.copy(rot); duck.visible = vis;
    scene.add(duck);
  }
  const bob = duck.userData.bob;
  if (duck.userData.acc) bob.remove(duck.userData.acc);
  const acc = new THREE.Group();
  for (const slot of ['head', 'body', 'face', 'neck', 'back', 'top']) {
    const id = save.equip[slot], l = LOOKS.find(x => x.id === id);
    if (l && lookUnlocked(l)) acc.add(makeAccessory(id));
  }
  bob.add(acc); duck.userData.acc = acc;
  duck.userData.prop = (acc.children.find(c => c.userData.prop) || { userData: {} }).userData.prop || null;
  duck.userData.angel = (acc.children.find(c => c.userData.wings) || { userData: {} }).userData.wings || null;   // 🪽 천사 날개 (살랑살랑 펄럭임)   // 🚁 프로펠러 (매 프레임 회전)
  const hatOn = HAT_IDS.includes(save.equip.head) && lookUnlocked(LOOKS.find(l => l.id === save.equip.head));
  for (const tf of duck.userData.tufts) tf.visible = !hatOn;   // 모자·왕관을 쓰면 머리 깃털이 삐져나오지 않게
}
function lookName(l) { return t('look_' + l.id); }
// 오리 성장: 10레벨마다 한 단계씩 커짐 (1~10: 아기 오리 크기 → 51~60: 다 자란 크기)
const growStage = n => Math.min(5, Math.floor((n - 1) / 10));
const growScale = n => 0.62 + (1.25 - 0.62) * growStage(n) / 5;
const P = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, idx: 0, lat: 0, prog: 0, yaw: 0, roll: 0, spin: 0 };
let elapsed = 0, timeT = 0, splashT = 0, countT = 0, lastBump = 0, celebrateT = 0;
let hearts = MAX_HEARTS_BASE, shieldT = 0;
const camF = { x: 0, z: -1 };   // 카메라 앞 방향(고정: 북쪽) → 조작 기준
const inGame = () => ['intro', 'countdown', 'playing', 'paused', 'falling', 'respawning', 'win', 'failed', 'outro'].includes(state);

function loadLevel(i) {
  camF.x = 0; camF.z = -1;   // 조작 기준 방향: 보통은 고정 (코인 슬라이드 레이스만 추적 카메라를 따라 바뀜)
  if (springWater) { springWater.mat.color.copy(springWater.base); springWater = null; }   // 🌸 레벨 60 봄빛으로 바꿨던 물색 되돌림
  if (world) {
    scene.remove(world.group);
    world.group.traverse(o => { if (o.geometry && o.geometry !== sph && o.geometry !== sphLow && !o.geometry.userData.keep) o.geometry.dispose(); });
  }
  levelIdx = i; titleScene = false; clearTitleSky(); suspended = null; iceberg = null; iceT = 6;
  world = buildLevelWorld(LEVELS[i]);
  world.missions = missionsFor(i + 1, world);
  if (world.frozen) world.missions = world.missions.map(m => m.id === 'balloons' ? { ...m, id: 'snowmen' } : m);   // ⛄ 별 자리는 그대로, 글만 눈사람으로
  duck.scale.setScalar(growScale(LEVELS[i].race ? LEVELS[i].no : i + 1));
  setDuckSled(!!(world.sled || world.frozen));   // ❄️🛷 눈썰매 레이스·언 물길에선 썰매를 탐
  updateSnowHud();
  scene.add(world.group);
  placeShopDecor(world);   // 🛍️ 마지막 레벨: 상점에서 산 물건들
  buildHomeKids(world);    // 🐥 구해 준 아기 오리들 (마지막 레벨 내 집 연못)
  resetDuck();
}

// 첫 화면: 출발점 대신, 레벨 1 도착 연못에서 엄마·아기 오리들과 함께 있는 모습
let titleScene = false;
function showTitleScene() {
  if (titleScene && world) return;   // 이미 첫 화면 연못이면 그대로
  loadLevel(0);
  const c = world.pondC, m = world.family[0] ? world.family[0].duck.position : c;
  let ux = m.x - c.x, uz = m.z - c.z; const L = Math.hypot(ux, uz) || 1; ux /= L; uz /= L;   // 연못 가운데 → 엄마 방향
  titleDir = { x: -ux, z: -uz };                                                           // 카메라는 반대쪽(가족 정면)
  // 엄마 바로 옆, 아기들 사이에 서서 카메라 쪽을 봄
  Object.assign(P, { x: c.x + ux * (L - 0.6) - uz * 0.95, y: c.y, z: c.z + uz * (L - 0.6) + ux * 0.95, vx: 0, vy: 0, vz: 0 });
  P.yaw = Math.atan2(ux, uz);
  duck.position.set(P.x, P.y, P.z); duck.rotation.set(0, P.yaw, 0);
  // 게임 중에 찾는 아기 오리(하트 표시) 4마리: 카메라 쪽 앞 물가(START 버튼 위 빈자리)에
  titleKids = [];
  for (let j = 0; j < 4; j++) {
    const side = (j - 1.5) * 0.85, fwd = 0.5 + (j % 2) * 0.45;
    const d = makeDuck({ scale: 0.55 * 0.7 });   // 게임 속 아기 오리의 70% 크기
    d.position.set(c.x + titleDir.x * fwd - titleDir.z * side, c.y, c.z + titleDir.z * fwd + titleDir.x * side);
    d.rotation.y = Math.atan2(-titleDir.x, -titleDir.z) + Math.PI;   // 카메라 쪽을 봄
    const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false }));
    mark.scale.setScalar(0.45); mark.position.set(0, 1.9, 0); d.add(mark);
    d.userData.mark = mark; d.userData.ph = j * 1.3; d.userData.ki = j;
    world.group.add(d); titleKids.push(d);
  }
  // 오리마다 기준 자리 + 천천히 돌아다닐 궤적(서로 다른 속도·크기)
  const ducks = [...world.family.map(f => f.duck), duck, ...titleKids];
  titleWander = ducks.map((d, k) => ({ d, hx: d.position.x, hz: d.position.z, y: d.position.y,
    ax: 0.55 + (k % 3) * 0.15, az: 0.35 + ((k + 1) % 3) * 0.12, w1: 0.16 + k * 0.025, w2: 0.11 + ((k * 7) % 5) * 0.02, ph: k * 1.7, yaw: d.rotation.y, player: d === duck, kid: titleKids.includes(d), ki: d.userData.ki, mom: !!(world.family[0] && d === world.family[0].duck) }));
  titleScene = true; titleSel = 0; titleDrag = null;
  titleRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9 }));
  titleRing.rotation.x = Math.PI / 2; titleRing.visible = false; world.group.add(titleRing);   // 오리를 누르면 발밑에 노란 고리
  titleArrow = new THREE.Sprite(new THREE.SpriteMaterial({ map: titleArrowTex, transparent: true, depthWrite: false, depthTest: false }));   // 🔻 "이 오리는 움직일 수 있어요" 표시
  titleArrow.scale.setScalar(0.52); titleArrow.renderOrder = 20; world.group.add(titleArrow);
  titleCam(); camera.position.copy(camTarget); lookCur.copy(lookTarget); camera.lookAt(lookCur);
  setupTitleSky();
  if (isXmas()) {   // 🎄 크리스마스 시즌: 첫 화면 연못가(가족 뒤 한쪽)에 반짝이는 트리 + 시즌 첫 방문엔 🎅 산타 모자 선물
    const tg = new THREE.Group(); SHOP_BUILD.xtree(tg);
    const px = -uz, pz = ux, D = POND_R + 1.1, S = 3.1;   // 가족 뒤 물가, 옆으로 조금 비켜서 (화면 안쪽)
    tg.position.set(c.x + ux * D + px * S, c.y, c.z + uz * D + pz * S);
    tg.rotation.y = Math.atan2(c.x - tg.position.x, c.z - tg.position.z); tg.scale.setScalar(1.35);
    world.group.add(tg); world.shopAnims = [...(world.shopAnims || []), tg];
    setTimeout(() => { if (state === 'title' || state === 'levels') xmasGreet(); }, 1200);
  }
}
let titleDir = { x: 0, z: 1 }, titleWander = [], titleKids = [], titleArrow = null;
// 🔻 첫 화면 주인공 오리 머리 위 작은 역삼각형 (노랑 + 갈색 테두리)
const titleArrowTex = canvasTex(64, 64, g => {
  g.lineJoin = 'round'; g.beginPath(); g.moveTo(10, 14); g.lineTo(54, 14); g.lineTo(32, 52); g.closePath();
  g.fillStyle = '#ffd43b'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#5a4632'; g.stroke();
  g.beginPath(); g.moveTo(20, 20); g.lineTo(34, 20); g.lineTo(27, 31); g.closePath(); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill();   // 반짝
});
// 첫 화면 오리들: 각자 자리 근처를 8자 모양으로 천천히 헤엄치며 가는 쪽을 바라봄
function wanderTitleDucks(dt) {
  const t = elapsed;
  for (const d of titleKids) {   // 아기 오리: 말랑말랑 + 하트 둥실
    cuteIdle(d, dt, elapsed + d.userData.ph);
    d.userData.mark.position.y = 1.9 + Math.sin(elapsed * 3 + d.userData.ph) * 0.12;
  }
  for (const w of titleWander) {   // 각자 자리 근처 8자 궤적 쪽으로 천천히
    if (w.x === undefined) { w.x = w.d.position.x; w.z = w.d.position.z; }
    let tx = w.hx + Math.sin(t * w.w1 + w.ph) * w.ax, tz = w.hz + Math.sin(t * w.w2 * 2 + w.ph * 1.3) * w.az;
    if (w.kid) {   // 아기 오리 4마리: 화면 가운데 아래(START 위)에서 작은 타원을 따라 한 줄로 졸졸
      const u = t * 0.3 - w.ki * 0.75;
      let dx = camera.position.x - lookCur.x, dz = camera.position.z - lookCur.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const ex = lookCur.x + dx * 2.6, ez = lookCur.z + dz * 2.6, lx = -dz, lz = dx;   // 카메라가 바라보는 선 위 → 좌우로 흔들려도 화면 가운데
      tx = ex + lx * Math.cos(u) * 1.0 + dx * Math.sin(u) * 0.45;
      tz = ez + lz * Math.cos(u) * 1.0 + dz * Math.sin(u) * 0.45;
    }
    if (w.player && w.goal) {   // 🐤 눌러서 정한 곳으로 헤엄쳐 감
      tx = w.goal.x; tz = w.goal.z;
      if (!w.fast && Math.hypot(tx - w.x, tz - w.z) < 0.12) { w.hx = tx; w.hz = tz; w.ph = -t * w.w1; w.goal = null; }   // 도착하면 그 자리가 새 집
    }
    const R = w.d.scale.x * 0.45, tg = pondAvoid({ x: tx, z: tz }, R + 0.1); tx = tg.x; tz = tg.z;   // 🛟 가려는 곳이 분수·보트 위면 그 옆으로
    const k = damp(w.kid ? 4 : w.player && w.goal ? (w.fast ? 7 : 1.8) : 1.2, dt);
    w.px = w.x; w.pz = w.z;
    w.x += (tx - w.x) * k; w.z += (tz - w.z) * k;
  }
  for (let i = 0; i < titleWander.length; i++) for (let j = i + 1; j < titleWander.length; j++) {   // 서로 부딪히지 않게 살짝 밀어냄
    const a = titleWander[i], b = titleWander[j];
    const minD = (a.d.scale.x + b.d.scale.x) * (a.kid && b.kid ? 0.5 : 0.62);   // 아기 줄은 바짝 붙어도 됨
    let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz) || 1e-4;
    if (d < minD) { const push = (minD - d) / 2; dx /= d; dz /= d; a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push; }
  }
  for (const w of titleWander) pondAvoid(w, w.d.scale.x * 0.45);   // 🛟 분수·보트·선착장은 뚫지 않고 옆으로 비켜 감
  for (const w of titleWander) {
    const vx = w.x - w.px, vz = w.z - w.pz;
    if (w.mom) {   // 엄마 오리는 항상 앞(카메라 쪽)을 봄
      const sw = Math.sin(t * 0.32 + 0.8), look = 0.85 * Math.sign(sw) * Math.min(1, Math.abs(sw) * 2.4);   // 왼쪽·앞·오른쪽을 번갈아 두리번 (잠깐씩 멈춰서)
      let d = Math.atan2(-(camera.position.x - w.x), -(camera.position.z - w.z)) + look - w.yaw;   // 카메라 쪽 기준
      d = Math.atan2(Math.sin(d), Math.cos(d)); w.yaw += d * damp(3, dt);
    } else if (vx * vx + vz * vz > 1e-8) {   // 가는 방향을 바라봄 (얼굴은 로컬 -z)
      let d = Math.atan2(-vx, -vz) - w.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); w.yaw += d * damp(2.5, dt);
    }
    if (w.player) {
      P.x = w.x; P.z = w.z; P.yaw = w.yaw;
      w.hop = Math.max(0, (w.hop || 0) - dt);
      P.y = w.y + (w.hop > 0 ? Math.sin((1 - w.hop / 0.4) * Math.PI) * 0.4 : 0);   // 누르면 폴짝
      if (titleArrow) {   // 🔻 머리 위에서 콩콩 (끌고 있을 땐 숨김)
        titleArrow.visible = state === 'title' && titleDrag === null;
        titleArrow.position.set(w.x, P.y + 1.5 * duck.scale.x + 0.12 + Math.abs(Math.sin(elapsed * 4)) * 0.12, w.z);
      }
      if (titleRing) {
        titleSel = Math.max(0, titleSel - dt);
        titleRing.visible = titleSel > 0;
        titleRing.position.set(w.x, w.y + 0.06, w.z);
        titleRing.scale.setScalar(duck.scale.x * (1 + Math.sin(elapsed * 6) * 0.08));
        titleRing.material.opacity = Math.min(1, titleSel) * 0.9;
      }
    }
    else { w.d.position.x = w.x; w.d.position.z = w.z; w.d.rotation.y = w.yaw; }
  }
}
// ---------- 💧 연못 물: 깊은 가운데 → 얕은 가장자리, 일렁이는 빛 무늬(코스틱), 잔물결, 반짝임 ----------
let world0Shore = null;
function makePondMat(theme) {
  const tint = new THREE.Color(theme === 'night' ? 0x7486c4 : theme === 'sunset' ? 0xffdccc : 0xffffff);
  const m = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, tint: { value: tint } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float time; uniform vec3 tint; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 p = vUv * 2.0 - 1.0; float r = length(p);
        vec3 deep = vec3(0.13, 0.45, 0.80), mid = vec3(0.27, 0.64, 0.92), shallow = vec3(0.62, 0.89, 0.99);
        vec3 col = mix(deep, mid, smoothstep(0.0, 0.62, r));
        col = mix(col, shallow, smoothstep(0.72, 1.0, r));
        col += (1.0 - smoothstep(0.0, 0.5, r)) * 0.04;   // 가운데 살짝 밝게 (하늘 반사)
        gl_FragColor = vec4(col * tint, 1.0);
      }`,
  });
  m.color = tint;   // 예전처럼 .color.setHex(...) 로 노을·밤 색을 입힐 수 있게
  return m;
}
// 첫 화면: 헤엄치는 오리마다 퍼져 나가는 물결 고리
const rippleGeo = new THREE.RingGeometry(0.34, 0.4, 36), ripplePool = [];
for (let i = 0; i < 18; i++) {
  const m = new THREE.Mesh(rippleGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.visible = false; m.userData.life = 0; scene.add(m); ripplePool.push(m);
}
function spawnRipple(x, y, z, s) {
  const m = ripplePool.find(q => !q.visible); if (!m) return;
  m.position.set(x, y + 0.02, z); m.visible = true; m.userData.life = 0; m.userData.s = s || 1;
}
function updatePondRipples(dt) {
  for (const m of ripplePool) {
    if (!m.visible) continue;
    const L = (m.userData.life += dt), k = L / 1.6;
    if (k >= 1 || !(state === 'title' || state === 'levels' || state === 'win' || state === 'countdown' || state === 'playing')) { m.visible = false; continue; }   // (플레이 중: 떠내려오는 통나무·돌, 자갈밭 물결)
    m.scale.setScalar(m.userData.s * (0.8 + k * 3.2)); m.material.opacity = 0.55 * (1 - k);
  }
  if ((state === 'title' || state === 'levels') && titleScene && world) {
    for (const w of titleWander) {
      w.rip = (w.rip || Math.random()) - dt;
      const v = w.px !== undefined ? Math.hypot(w.x - w.px, w.z - w.pz) / Math.max(dt, 1e-3) : 0;
      if (w.rip <= 0) { w.rip = v > 0.3 ? 0.45 : 1.4 + Math.random(); spawnRipple(w.x, world.pondC.y, w.z, w.d.scale.x * (w.mom ? 0.8 : 1.4)); }
    }
  }
  if (state === 'win' && world && world.pondC) {   // 🏁 도착한 연못에서도: 연못 위 오리들(나·엄마·아기들) 둘레에 물결 고리
    const c = world.pondC, ducks = [duck, ...world.family.map(f => f.duck), ...(world.babies || []).map(b => b.duck)];
    for (const d of ducks) {
      if (!d || !d.visible) continue;
      const p = d.position;
      if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 > 4.6 ** 2 || Math.abs(p.y - c.y) > 0.6) continue;
      const u = d.userData, v = u.rpx !== undefined ? Math.hypot(p.x - u.rpx, p.z - u.rpz) / Math.max(dt, 1e-3) : 0;
      u.rpx = p.x; u.rpz = p.z;
      u.rip = (u.rip === undefined ? Math.random() : u.rip) - dt;
      if (u.rip <= 0) { u.rip = v > 0.3 ? 0.45 : 1.4 + Math.random(); spawnRipple(p.x, c.y, p.z, d.scale.x * (d === duck ? 1.4 : 1.2)); }
    }
  }
}
// ---------- 🐤 첫 화면: 주인공 오리를 눌러 끌어서 옮기거나, 누른 뒤 연못을 톡 치면 그쪽으로 헤엄쳐 감 ----------
const titleRay = new THREE.Raycaster(), titlePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), titleHit = new THREE.Vector3();
let titleDrag = null, titleSel = 0, titleRing = null;
const POND_R = 4.8;
function titlePointer(e) {   // 화면 좌표 → 연못 수면 위의 점 (연못 안쪽으로 제한)
  const r = renderer.domElement.getBoundingClientRect();
  titleRay.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const c = world.pondC; titlePlane.constant = -c.y;
  if (!titleRay.ray.intersectPlane(titlePlane, titleHit)) return null;
  let dx = titleHit.x - c.x, dz = titleHit.z - c.z; const d = Math.hypot(dx, dz), R = POND_R - 0.7;
  const inPond = d <= POND_R + 0.4;
  if (d > R) { dx *= R / d; dz *= R / d; }
  return { x: c.x + dx, z: c.z + dz, inPond };
}
function duckUnderPointer(e) {   // 화면에서 주인공 오리 근처를 눌렀는지
  const r = renderer.domElement.getBoundingClientRect();
  const v = new THREE.Vector3(P.x, P.y + 0.5 * duck.scale.x, P.z).project(camera);
  const sx = (v.x + 1) / 2 * r.width + r.left, sy = (1 - v.y) / 2 * r.height + r.top;
  return Math.hypot(e.clientX - sx, e.clientY - sy) < Math.max(42, r.width * 0.1);
}
const titleMe = () => titleWander.find(w => w.player);
window.addEventListener('pointerdown', e => {
  if (state !== 'title' || !titleScene || !world || e.target.closest('button')) return;
  const me = titleMe(); if (!me) return;
  if (duckUnderPointer(e)) {   // 오리를 누름: 꽥! 하고 폴짝, 끌면 따라옴
    titleDrag = e.pointerId; titleSel = 2; me.hop = 0.4;
    Sfx.init(); Sfx.quack(1.25);
    return;
  }
  {   // 연못을 톡 치면 그쪽으로 헤엄쳐 감
    const p = titlePointer(e);
    if (p && p.inPond) {
      me.goal = p; me.fast = false; titleSel = 1.5;
      burst(p.x, world.pondC.y + 0.05, p.z, 8, 1.2, 0.06, 0.5); Sfx.splash(0.08);
    }
  }
});
// 🏁 가족에게 도착한 뒤에도: 연못을 톡 치면 그쪽으로 헤엄쳐 감 (결과창 판·버튼을 누른 건 빼고)
window.addEventListener('pointerdown', e => {
  if (state !== 'win' || !world || !world.pondC || e.target.closest('button') || e.target.closest('.panel')) return;
  const p = titlePointer(e);
  if (!p || !p.inPond) return;
  world.arrive = { x: p.x, z: p.z };
  burst(p.x, world.pondC.y + 0.05, p.z, 8, 1.2, 0.06, 0.5); Sfx.splash(0.08);
});
window.addEventListener('pointermove', e => {
  if (e.pointerId !== titleDrag || state !== 'title' || !world) return;
  const p = titlePointer(e), me = titleMe();
  if (p && me) { me.goal = p; me.fast = true; titleSel = 2; }
});
const titleDragEnd = e => { if (e.pointerId === titleDrag) { titleDrag = null; const me = titleMe(); if (me) me.fast = false; } };
window.addEventListener('pointerup', titleDragEnd); window.addEventListener('pointercancel', titleDragEnd);

// ---------- 🌅🌙 첫 화면 하늘: 실제 시각에 따라 저녁(17~20시)엔 노을, 밤(20~6시)엔 별·달이 뜬 밤바다 ----------
const titleTimeTheme = () => {
  if (window.__titleTheme) return window.__titleTheme;   // 테스트용
  try { const f = localStorage.getItem('duckwaterway.titleTheme'); if (f) return f; } catch (e) {}   // 테스트용 고정 (이 값이 없으면 실제 시각)
  const h = new Date().getHours();
  return h >= 20 || h < 6 ? 'night' : h >= 17 ? 'sunset' : 'day';
};
let titleSky = null;
const vGrad = stops => canvasTex(4, 256, (g, w, h) => { const grd = g.createLinearGradient(0, 0, 0, h); for (const [p, c] of stops) grd.addColorStop(p, c); g.fillStyle = grd; g.fillRect(0, 0, w, h); });
const sunTex = canvasTex(128, 128, (g) => {
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,248,215,1)'); grd.addColorStop(0.28, 'rgba(255,214,140,1)'); grd.addColorStop(0.34, 'rgba(255,170,110,0.55)'); grd.addColorStop(1, 'rgba(255,140,110,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
});
const moonTex = canvasTex(128, 128, (g) => {
  const grd = g.createRadialGradient(64, 64, 20, 64, 64, 64);
  grd.addColorStop(0, 'rgba(220,230,255,0.5)'); grd.addColorStop(1, 'rgba(160,180,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff7da'; g.beginPath(); g.arc(64, 64, 24, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(214,200,160,0.55)';
  for (const [x, y, r] of [[56, 58, 5], [71, 70, 4], [60, 74, 3], [72, 55, 2.5]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
});
const glitterTex = canvasTex(64, 256, (g, w, h) => {   // 수면에 비치는 빛 (해·달 쪽이 밝고 앞으로 올수록 흐려짐)
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * h, k = 1 - y / h, ww = (6 + Math.random() * 20) * (0.35 + k);
    g.fillStyle = `rgba(255,255,255,${(0.25 + Math.random() * 0.5) * k})`;
    g.fillRect(w / 2 - ww / 2 + (Math.random() - 0.5) * 18 * (0.4 + k), y, ww, 1.5 + Math.random() * 2);
  }
});
// 🏝️ 메인 바다의 섬들: 멀리 큰 섬, 가까이 작은 섬 → 원근감 (멀수록 안개에 흐려짐)
let titleIslands = null;
function makeIsland(r, h, nTrees, seed) {
  const g = new THREE.Group(), rnd = mulberry(seed);
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.2, 0.6, 22), toon(0xf1dfae)); sand.position.y = 0.05; g.add(sand);
  const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(0x78c466)); hill.scale.y = h / r; hill.position.y = 0.3; g.add(hill);
  if (r > 6) {   // 큰 섬: 봉우리 하나 더 + 바위 절벽
    const peak = new THREE.Mesh(new THREE.SphereGeometry(r * 0.55, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(0x66b558)); peak.scale.y = (h * 1.5) / (r * 0.55); peak.position.set(r * 0.25, 0.3, -r * 0.15); g.add(peak);
    const cliff = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.3, 0), toon(0xb9ad9b)); cliff.scale.set(1, 0.8, 1); cliff.position.set(-r * 0.6, 0.6, r * 0.35); g.add(cliff);
  }
  for (let i = 0; i < nTrees; i++) {
    const a = rnd() * Math.PI * 2, d = rnd() * r * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const y = 0.3 + h * Math.sqrt(Math.max(0, 1 - (d / r) ** 2)) - 0.2, ts = (r > 6 ? 2.2 : 1) * (0.8 + rnd() * 0.5);
    g.add(makeTree(x, y, z, ts));
  }
  for (let i = 0; i < 3; i++) {   // 물가 바위
    const a = rnd() * Math.PI * 2, rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.09 + 0.2, 0), toon(0xa9a59e));
    rock.position.set(Math.cos(a) * r * 1.08, 0.2, Math.sin(a) * r * 1.08); g.add(rock);
  }
  return g;
}
function setupTitleIslands() {
  if (titleIslands) scene.remove(titleIslands);
  const g = new THREE.Group(), c = world.pondC, fx = -titleDir.x, fz = -titleDir.z, rx = fz, rz = -fx;
  for (const [fwd, side, r, h, nt, sd] of [[88, -26, 15, 5, 7, 11], [70, 30, 9, 3.2, 4, 12], [40, 17, 3.2, 1.4, 2, 13], [33, -14, 2.2, 1, 1, 14], [50, -21, 1.6, 0.7, 1, 15]]) {
    const isl = makeIsland(r, h, nt, sd);
    isl.position.set(c.x + fx * fwd + rx * side, LAKE_Y, c.z + fz * fwd + rz * side); isl.rotation.y = sd;
    g.add(isl);
  }
  // 섬은 멀리 있으니 카메라가 좌우로 살랑여도 조금만 움직이게: 카메라 위치를 중심으로 묶어 두고 카메라를 대부분 따라가게 함
  const C0 = camera.position.clone();
  for (const isl of g.children) isl.position.sub(new THREE.Vector3(C0.x, 0, C0.z));
  g.position.set(C0.x, 0, C0.z);
  g.userData = { C0, yaw0: Math.atan2(lookCur.x - C0.x, lookCur.z - C0.z) };
  scene.add(g); titleIslands = g;
}
function updateTitleIslands() {
  const g = titleIslands; if (!g) return;
  const { C0, yaw0 } = g.userData, cam = camera.position;
  g.position.set(C0.x + (cam.x - C0.x) * 0.85, 0, C0.z + (cam.z - C0.z) * 0.85);   // 위치는 85% 따라감
  const yaw = Math.atan2(lookCur.x - cam.x, lookCur.z - cam.z);
  g.rotation.y = Math.atan2(Math.sin(yaw - yaw0), Math.cos(yaw - yaw0)) * 0.9;   // 방향은 90% 따라감 → 화면에선 아주 살짝만 움직임
}
function clearTitleSky() {
  if (titleIslands) { scene.remove(titleIslands); titleIslands = null; }
  if (!titleSky) return;
  scene.remove(titleSky.g); scene.remove(titleSky.refl); if (titleSky.sea) scene.remove(titleSky.sea); titleSky = null;
}
function setupTitleSky() {
  clearTitleSky();
  setupTitleIslands();
  const kind = titleTimeTheme();
  if (kind === 'day') {   // ☀️ 낮: 메인에 들어올 때마다 랜덤 날씨 (맑음·비·눈·낙엽·꽃잎)
    const wk = ['none', 'rain', 'snow', 'leaves', 'petals'][Math.floor(Math.random() * 5)];
    if (wk === 'rain') applyRainTint('day');
    else {   // 맑은 낮: 하늘·바다를 더 진하고 선명하게 (안개도 멀리 → 먼 섬이 덜 뿌옇게)
      scene.background.setHex(0x7cc6ff); scene.fog.color.setHex(0x9ad3ff);
      scene.fog.near = 45; scene.fog.far = 240;
      lakeMat.color.setHex(0x2a74c8);
    }
    setWeather(wk, false);
    return;
  }
  setWeather('none');
  const night = kind === 'night';
  applyTheme(kind, BIOMES[0]);
  world.theme = kind;   // 밤이면 반딧불도 날아다님
  world.pond.material.color.setHex(night ? 0x7f8fc8 : 0xffe6dc);   // 연못 물빛도 밤·노을 색으로
  const horizon = night ? 0x1b2547 : 0xffc56e;
  scene.background.setHex(horizon); scene.fog.color.setHex(horizon);
  if (!night) { scene.fog.near = 60; scene.fog.far = 320; }   // 노을: 바다가 수평선까지 보이게
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 20), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false,
    map: vGrad(night ? [[0, '#03071a'], [0.3, '#0b1433'], [0.47, '#16203f'], [0.5, '#1b2547'], [1, '#1b2547']]
                     : [[0, '#c93a3a'], [0.34, '#e04a36'], [0.4, '#f0623a'], [0.44, '#fb823f'], [0.475, '#ffa84e'], [0.495, '#ffc66e'], [0.5, '#ffc56e'], [1, '#ffc56e']]) }));   // 노을: 화면에 보이는 아래쪽 하늘에 진한 주황 → 노란 수평선 그라데이션
  dome.renderOrder = -2; g.add(dome);
  // 해·달: 카메라가 좌우로 살랑여도 늘 화면 안에 (해는 수평선 가운데, 달은 왼쪽 위 하늘)
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: night ? moonTex : sunTex, transparent: true, depthWrite: false, fog: false }));
  orb.scale.setScalar(night ? 40 : 70); orb.renderOrder = -1; g.add(orb);
  let stars = null;
  if (night) {
    const pos = [];
    for (let i = 0; i < 420; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.asin(0.04 + Math.random() * 0.96) * (0.4 + Math.random() * 0.6) + 0.04, R = 200;
      pos.push(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    stars = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex, size: 5, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false, color: 0xf2f4ff }));
    stars.renderOrder = -1; g.add(stars);
  }
  // 수면에 길게 비치는 해·달빛
  const refl = new THREE.Group();
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(night ? 9 : 16, 150), new THREE.MeshBasicMaterial({ map: glitterTex, transparent: true, depthWrite: false, fog: false,
    blending: THREE.AdditiveBlending, color: night ? 0xc8d6ff : 0xffc690, opacity: night ? 0.55 : 0.75 }));
  strip.rotation.x = -Math.PI / 2; strip.position.z = -85; refl.add(strip);   // 앞(-z)이 해·달 쪽
  scene.add(g); scene.add(refl);
  // 노을: 먼 바다(수평선)까지 수면을 이어 그려서 해의 아래쪽 2/3가 바다 뒤로 가려지게
  let sea = null;
  if (!night) {
    sea = new THREE.Mesh(new THREE.RingGeometry(95, 214, 64, 1), lakeMat);   // 호수와 같은 재질 → 이음매 없이 수평선까지 바다
    sea.rotation.x = -Math.PI / 2; scene.add(sea);
  }
  titleSky = { g, refl, stars, kind, orb, sea, az: night ? 0.14 : -0.1, el: night ? 0.19 : 0.035 };
  updateTitleSky();
}
function updateTitleSky() {
  if (!titleSky) return;
  if (state !== 'title' && state !== 'levels') { clearTitleSky(); return; }
  const S = titleSky, D = 190;
  S.g.position.copy(camera.position);
  S.refl.position.set(camera.position.x, LAKE_Y + 0.03, camera.position.z);
  // 하늘(별·달·해)은 아주 멀리 있으니 카메라가 좌우로 살랑여도 화면에서는 아주 살짝만 움직이게 (카메라 회전을 97% 따라감)
  const camYaw = Math.atan2(lookCur.x - camera.position.x, lookCur.z - camera.position.z);
  if (S.yaw0 === undefined) S.yaw0 = camYaw;
  const dYaw = Math.atan2(Math.sin(camYaw - S.yaw0), Math.cos(camYaw - S.yaw0)) * 0.97;
  if (S.stars) S.stars.rotation.y = dYaw;
  const yaw = S.yaw0 + dYaw - S.az;   // 처음 화면 가운데 방향에서 살짝 옆
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  let el = S.el, dist = D;
  if (S.sea) {   // 🌅 해: 수평선(먼 바다 끝)에 2/3가 걸리게 → 위 1/3만 보임
    S.sea.position.set(camera.position.x, LAKE_Y + 0.02, camera.position.z);
    dist = 210;
    const hor = -Math.atan((camera.position.y - LAKE_Y) / 214), r = (S.orb.scale.x / 2 * 0.31) / dist;   // 수평선 높이, 해 반지름(각도)
    el = hor - r / 3;
  }
  S.orb.position.set(dx * dist * Math.cos(el), dist * Math.sin(el), dz * dist * Math.cos(el));
  S.refl.rotation.y = Math.atan2(-dx, -dz);
  if (titleSky.stars) titleSky.stars.material.opacity = 0.75 + Math.sin(elapsed * 1.7) * 0.2;
}
function titleCam() {   // 가족 정면에서 좌우로 천천히 살랑 (뒤로는 돌지 않음)
  const c = world.pondC, m = titleWander[0] ? { x: titleWander[0].hx, z: titleWander[0].hz } : c;
  const a = Math.atan2(titleDir.x, titleDir.z) + Math.sin((state === 'intro' ? introCamT : elapsed) * 0.18) * 0.7;   // 레벨 1 이야기 동안은 카메라 고정
  const fx = (c.x + m.x) / 2, fz = (c.z + m.z) / 2;
  camTarget.set(fx + Math.sin(a) * 8.6, c.y + 3.6, fz + Math.cos(a) * 8.6);   // 호수가 넉넉히 보이게 조금 뒤로
  lookTarget.set(fx, c.y + 1.0, fz);   // 가족이 화면 가운데쯤 오게
}

const START_I = 4;    // 출발 위치

// ---------- 🎯 새총 출발 ----------
// 몇몇 레벨은 출발점 옆 아래 받침대에서 시작: 조이스틱을 빙글빙글 돌리면 고무줄이 뒤로 당겨지고, 손을 떼면 물길 위로 슝 날아가 착지
// (코스 조각은 그대로라 코스 모양·기록은 안 바뀜. 날아가는 동안은 시간도 안 흐름)
const SLING_LAND = 28;    // 착지할 곳: 출발 샘플에서 앞으로 28칸 (7)
const SLING_TURNS = 5;    // 이만큼 돌려야 끝까지 당겨지고, 그래야 놓았을 때 발사됨
const SLING_PULL = 2.9;    // 끝까지 당기면 오리가 뒤로 가는 거리
const SLING_REST = -0.4;  // 안 당겼을 때 오리 자리 (새총 바로 뒤, 로컬 z)
const SLING_POUCH_R = 0.46;   // 주머니 반지름 (오리 크기 1 기준)
const slingAiming = () => !!(world && world.sling && world.sling.st === 'aim' && state === 'countdown');
const slingLevel = n => n >= 3 && n < 60 && n % 4 === 3 && n !== 7 && n !== 35;   // 3·11·15·19… (7·35는 따로 알려 줄 안내가 있어서 뺌)
const UP_V = new THREE.Vector3(0, 1, 0);
function buildSling(S, add, snow) {
  const N = S.length, s0 = S[START_I], li = START_I + SLING_LAND;
  if (li + 16 >= N) return null;
  for (let i = 0; i <= li + 16; i++) {   // 출발 ~ 착지 뒤까지 평범한 물길일 때만
    const q = S[i];
    if (q.fall || q.gap || q.ramp || q.jet || q.lift || q.slide || q.fork || q.loopZone || q.rail || q.arena || q.cliff || q.pool || q.boom || q.fun || q.hop || q.stone || q.wz || q.gt) return null;
  }
  const B = S[li], y = Math.max(LAKE_Y + 0.5, s0.y - 3.2);
  const ZF = -2.3, ZB = SLING_REST + SLING_PULL + 1.4, HW = 2.1;   // 섬: 앞(새총 쪽) ~ 뒤(끝까지 당긴 곳 너머), 반폭
  const sides = [1, -1].sort((a, b) => s0.nz * b - s0.nz * a);   // 화면 아래(카메라 쪽, +z) 쪽을 먼저: 물길에 안 가림
  for (const sg of sides) {
    const off = s0.w + 4.2, x = s0.x + s0.nx * off * sg - s0.tx * 1.2, z = s0.z + s0.nz * off * sg - s0.tz * 1.2;
    const yaw = Math.atan2(-(B.x - x), -(B.z - z));   // 섬 앞(-z)이 착지점 쪽
    const cs = Math.cos(yaw), sn = Math.sin(yaw), W = (lx, lz) => ({ x: x + lx * cs + lz * sn, z: z - lx * sn + lz * cs });
    const pts = [];
    for (let lz = ZF; lz <= ZB + 0.01; lz += 1.2) for (const lx of [-HW, 0, HW]) pts.push(W(lx, lz));
    let ok = true;
    for (let j = 0; j < N && ok; j += 2) {   // 섬 둘레에 다른 물길이 없어야 함 (출발 물길은 섬 위로 높이 지나가니 조금만 띄움)
      const q = S[j];
      if (q.y < y - 2 || q.y > y + 12) continue;
      const m = j < li + 24 ? q.w + 0.8 : q.w + 2;
      for (const c of pts) if (Math.hypot(q.x - c.x, q.z - c.z) < m) { ok = false; break; }
    }
    if (!ok) continue;
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw;
    const zc = (ZF + ZB) / 2, hl = (ZB - ZF) / 2;
    const isle = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.12, 0.7, 28), toon(snow ? 0xf2f6fb : 0x8fd36a)); isle.scale.set(HW, 1, hl); isle.position.set(0, -0.35, zc); g.add(isle);   // 🌱 잔디 섬
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.06, 0.5, 28), toon(0xe6cf98)); rim.scale.set(HW + 0.35, 1, hl + 0.35); rim.position.set(0, -0.8, zc); g.add(rim);   // 모래 둘레
    const H = y - 1.05 - LAKE_Y;
    if (H > 0.3) {   // 🪨 아래로 이어지는 바위 기둥
      const rock = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.35, H, 9), toon(0xa49d90)); rock.scale.set(HW * 0.8, 1, hl * 0.8); rock.position.set(0, -1.05 - H / 2, zc); g.add(rock);
    }
    const groove = new THREE.Mesh(new THREE.PlaneGeometry(1.0, SLING_PULL + 1.2), toon(0xc9a46c)); groove.rotation.x = -Math.PI / 2; groove.position.set(0, 0.012, SLING_REST + (SLING_PULL + 1.2) / 2 - 0.4); g.add(groove);   // 끌려간 자국 (흙길)
    const stoneGeo = new THREE.DodecahedronGeometry(0.3, 0), stoneMat = toon(0xb9b2a5), leafMat = toon(snow ? 0x4f8f6a : 0x5fb85a), flowerCols = [0xff9fb6, 0xffffff, 0xffd84d];
    let k = 0; const dk = ZB / 6.75;   // (돌·풀 자리는 섬 길이에 맞춰 줄임)
    for (const [lx, lz, sc] of [[-1.5, 0.6, 1.1], [1.6, 2.4, 0.8], [-1.3, 4.3, 0.9], [1.4, 5.6, 1.2], [0.9, -1.6, 0.7]]) { const r = new THREE.Mesh(stoneGeo, stoneMat); r.scale.set(sc, sc * 0.7, sc); r.position.set(lx, 0.08, lz * dk); r.rotation.y = lx * 3; g.add(r); }
    for (const [lx, lz] of [[-1.0, -1.2], [1.2, 0.9], [-1.5, 2.8], [1.5, 4.1], [-0.9, 6.0], [0.8, 6.4], [-1.6, 5.2]]) {   // 🌼 풀포기 + 꽃
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 5), leafMat); tuft.position.set(lx, 0.2, lz * dk); g.add(tuft);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), toon(flowerCols[k++ % 3])); fl.position.set(lx + 0.15, 0.3, lz * dk + 0.1); g.add(fl);
    }
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), leafMat); bush.scale.set(1, 0.75, 1); bush.position.set(-1.25, 0.35, ZB - 1.1); g.add(bush);
    // 🪵 Y자로 갈라진 나뭇가지 새총: 오리 키에 맞춘 낮고 넓은 갈래 (갈래 사이로 오리가 빠져나감)
    const FZ = -1.05, TX = 0.6, TY = 1.05, bark = toon(0x7a4a26), barkDark = toon(0x5e3719);
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.3, 7), barkDark); root.position.set(0, 0.15, FZ); g.add(root);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.62, 9), bark); trunk.position.set(0, 0.31, FZ); g.add(trunk);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 9, 7), bark); knot.position.set(0, 0.62, FZ); g.add(knot);
    for (const sx of [-1, 1]) {   // 갈래: 갈라지는 곳 (0, 0.62) → 끝 (±TX, TY)
      const dx = sx * TX, dy = TY - 0.62, L = Math.hypot(dx, dy);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, L, 8), bark);
      arm.position.set(dx / 2, 0.62 + dy / 2, FZ); arm.rotation.z = -Math.atan2(dx, dy); g.add(arm);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), barkDark); tip.position.set(dx, TY + 0.02, FZ); g.add(tip);
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 10), toon(0xa8322a)); wrap.position.set(dx * 0.96, TY - 0.06, FZ); wrap.rotation.z = -Math.atan2(dx, dy); g.add(wrap);   // 고무줄 감은 자리
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.32, 5), bark); twig.position.set(dx * 0.55 + sx * 0.12, 0.92, FZ); twig.rotation.z = sx * 1.0; g.add(twig);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), leafMat); leaf.scale.set(1.4, 0.4, 0.8); leaf.position.set(dx * 0.55 + sx * 0.27, 1.0, FZ); g.add(leaf);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    add(g); g.updateMatrixWorld(true);
    const tips = [-1, 1].map(sx => g.localToWorld(new THREE.Vector3(sx * TX * 0.96, TY - 0.06, FZ)));
    const bandMat = toon(0xd2453a), bands = tips.map(() => add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 7), bandMat)));
    // 👜 가죽 주머니: 오리 엉덩이를 뒤에서 반원으로 감싸는 띠. 양 끝(오리 옆구리)에 고무줄이 하나씩 이어짐
    const pouch = new THREE.Group(), strap = new THREE.Mesh(new THREE.TorusGeometry(SLING_POUCH_R, 0.05, 6, 18, Math.PI), toon(0x8b5a2b));
    strap.rotation.x = Math.PI / 2; pouch.add(strap);
    for (const sx of [-1, 1]) { const ring = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), toon(0x5e3719)); ring.position.set(sx * SLING_POUCH_R, 0, 0); pouch.add(ring); }
    add(pouch);
    return { g, x, y, z, yaw, li, tips, bands, pouch, FZ, st: 'done', ch: 0, lastA: null, held: false, waitT: 0, t: 0, t2: 0, nextSnd: 0 };
  }
  return null;
}
const slingBusy = () => !!(world && world.sling && world.sling.st !== 'done');
const slingLocal = (sl, x, y, z) => sl.g.localToWorld(new THREE.Vector3(x, y, z));
const slingDuckZ = k => SLING_REST + SLING_PULL * k;   // 당긴 만큼 뒤로 (받침대 뒤쪽 = 로컬 +z)
function slingReset(sl) {   // 레벨 시작: 오리를 받침대 위에
  sl.st = 'aim'; sl.ch = 0; sl.lastA = null; sl.held = false; sl.waitT = 0; sl.t = 0; sl.t2 = 0; sl.nextSnd = 0.02; sl.turns = -1;
  const p = slingLocal(sl, 0, 0, slingDuckZ(0));
  Object.assign(P, { x: p.x, y: sl.y, z: p.z, vx: 0, vy: 0, vz: 0, idx: START_I, lat: 0, prog: world.samples[START_I].d, air: false });
  P.yaw = sl.yaw;
  updateSlingBands(sl, 0);
}
function slingHint(sl) {   // 안내 + 몇 바퀴 돌렸나
  const n = sl.ch >= 1 ? 'ready' : Math.min(SLING_TURNS - 1, Math.floor(sl.ch * SLING_TURNS));
  if (n === sl.turns) return;
  sl.turns = n;
  const h = $('#hint');
  h.textContent = sl.ch >= 1 ? t('slingReady') : `${t('hintSling', SLING_TURNS)}  🌀 ${n} / ${SLING_TURNS}`;
  h.classList.remove('hidden');
}
function slingAim(dt) {   // 카운트다운 대신: 돌린 만큼 당겨짐 → 끝까지 당긴 뒤 놓으면 발사 (시간은 이때부터 흐름)
  const sl = world.sling; sl.waitT += dt;
  timeT += dt; updateHud();
  if (timeT >= world.limit) { timeUp(); return; }
  const m = Math.hypot(input.x, input.y);
  // 손을 뗐는지: 조이스틱을 누르고 있으면(가운데를 잠깐 지나가도) 계속 당기는 중. 손가락을 떼야(방향키도 다 떼야) 발사
  const pressing = joyId !== null || keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight || keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD;
  if (m <= 0.45 && pressing) { sl.lastA = null; slingHint(sl); const p0 = slingLocal(sl, 0, 0, slingDuckZ(sl.ch)); P.x = p0.x; P.z = p0.z; P.y = sl.y; P.yaw = sl.yaw; return; }   // (가운데 근처: 각도는 새로 잡음)
  if (m > 0.45) {
    const a = Math.atan2(input.y, input.x);
    if (sl.lastA != null && sl.ch < 1) {
      let d = a - sl.lastA; d = Math.atan2(Math.sin(d), Math.cos(d));
      sl.ch = Math.min(1, sl.ch + Math.abs(d) / (Math.PI * 2 * SLING_TURNS));
      if (sl.ch >= sl.nextSnd) { sl.nextSnd += 0.025; Sfx.stretch(sl.ch); buzz(8 + sl.ch * 16, 40 + sl.ch * 170); }   // 📳 끼익끼익 팽팽해질수록 세게
      if (sl.ch >= 1) { Sfx.power(); buzz(60, 230); }   // 끝까지 당김!
    }
    sl.lastA = a; sl.held = true;
  } else {
    sl.lastA = null;
    if (sl.held && sl.ch >= 1) { slingLaunch(); return; }
    if (sl.held && sl.ch >= 0.05) { slingFlopStart(sl); return; }   // 덜 당기고 놓음 → 힘없이 짧게 날아가 퐁당
    sl.held = false;
  }
  slingHint(sl);
  const p = slingLocal(sl, 0, 0, slingDuckZ(sl.ch));
  P.x = p.x; P.z = p.z; P.y = sl.y; P.yaw = sl.yaw;
}
// 💦 덜 당긴 채 놓으면: 힘없이 짧게 붕 → 물길까지 못 가고 섬 앞으로 떨어져 아래 호수에 퐁당 → 다시 새총에서 (시간은 계속 흐름)
function slingFlopStart(sl) {
  const k = sl.ch, L = slingLocal(sl, 0, 0, -3.2 - 1.0 * k);   // 섬 앞쪽 바로 너머 (물길에는 한참 못 미침)
  sl.st = 'flop'; sl.t = 0; sl.t2 = 0; sl.splashed = false;
  sl.A = { x: P.x, y: P.y, z: P.z };
  const dx = L.x - P.x, dz = L.z - P.z, T0 = 0.55 + 0.35 * k;   // 섬 높이로 다시 내려올 때까지 걸리는 시간
  sl.fv = { x: dx / T0, z: dz / T0, y: JUMP_G * T0 / 2 };      // (그때 딱 섬 앞 너머에 오게)
  P.air = true;
  $('#hint').classList.add('hidden');
  Sfx.twang(); setTimeout(() => Sfx.quack(1.6), 120); buzz(25, 120 + k * 80);
}
function slingFlop(dt) {
  const sl = world.sling;
  timeT += dt; updateHud();
  if (timeT >= world.limit) { timeUp(); return; }
  sl.t += dt;
  if (!sl.splashed) {
    if (P.y < sl.y) { const f = Math.exp(-3 * dt); sl.fv.x *= f; sl.fv.z *= f; }   // 섬 아래로 떨어지기 시작하면 거의 똑바로 아래로
    sl.fv.y -= JUMP_G * dt;
    P.vx = sl.fv.x; P.vz = sl.fv.z; P.vy = sl.fv.y;
    P.x += sl.fv.x * dt; P.y += sl.fv.y * dt; P.z += sl.fv.z * dt;
    if (P.y <= LAKE_Y) {   // 퐁당!
      P.y = LAKE_Y; sl.splashed = true; sl.t = 0; P.vx = P.vz = 0;
      Sfx.plop(); Sfx.splash(0.8); buzz(70, 180); burst(P.x, LAKE_Y + 0.1, P.z, 26, 3, 0.12, 0.8); spawnRipple(P.x, LAKE_Y, P.z, 2.2);
      showToast(t('slingWeak'), 1600);
    }
  } else {
    P.y = LAKE_Y - Math.min(1, sl.t / 0.3) * 0.6;   // 쏙 잠겼다가
    if (sl.t > 1.0) {   // 다시 새총으로
      slingReset(sl); duck.position.set(P.x, P.y, P.z);
      burst(P.x, P.y + 0.3, P.z, 12, 2, 0.08, 0.5); Sfx.quack(1.3);
      slingHint(sl);
    }
  }
}
function slingLaunch() {
  const sl = world.sling, B = world.samples[sl.li];
  sl.st = 'fly'; sl.t = 0; sl.t2 = 0;
  sl.A = { x: P.x, y: P.y, z: P.z }; sl.B = { x: B.x, y: B.y, z: B.z };
  sl.T = 1.15 + 0.4 * sl.ch; sl.h = Math.max(0, B.y - P.y) * 0.5 + 2.2 + 3.2 * sl.ch;
  P.air = true;
  state = 'playing'; calibrate();
  if (controlMode !== 'joy') { joyReset(); joyZone.classList.add('hidden'); }   // 기울이기 모드: 새총 당길 때만 보이던 조이스틱 숨김
  showCount(t('go'), true); Sfx.beep(true);
  setTimeout(() => $('#countdown').classList.add('hidden'), 600);
  $('#hint').classList.add('hidden');
  Sfx.twang(); Sfx.whoosh(); setTimeout(() => Sfx.quack(1.4), 120); buzz(45, 230);
  burst(P.x, P.y + 0.2, P.z, 14, 2.4, 0.08, 0.5);
}
function slingFly(dt) {   // physicsStep 에서: 포물선으로 날아가 착지점에 첨벙
  const sl = world.sling, A = sl.A, B = sl.B;
  sl.t += dt;
  const k = Math.min(1, sl.t / sl.T);
  const x = lerp(A.x, B.x, k), z = lerp(A.z, B.z, k), y = lerp(A.y, B.y, k) + 4 * sl.h * k * (1 - k);
  P.vx = (x - P.x) / dt; P.vz = (z - P.z) / dt; P.vy = (y - P.y) / dt;
  P.x = x; P.y = y; P.z = z;
  if (k < 1) return;
  const s = world.samples[sl.li], v = LEVELS[levelIdx].flow * (0.5 + 1.1 * sl.ch);
  Object.assign(P, { x: s.x, y: s.y, z: s.z, idx: sl.li, lat: 0, prog: s.d, air: false, vy: 0, vx: s.tx * v, vz: s.tz * v });
  sl.st = 'done';
  Sfx.splash(0.9); burst(P.x, P.y + 0.1, P.z, 24, 3, 0.11, 0.7); buzz(40, 210);
  if (sl.ch >= 0.9) { P.boostT = BOOST_T * 0.6; Sfx.power(); quietToast(t('slingPerfect'), 1400); }   // 꽉 당겼으면 잠깐 빨라짐
}
function updateSlingBands(sl, dt) {   // 고무줄: 양쪽 갈래 끝 → 오리 옆구리의 주머니 양 끝. 날아간 뒤엔 갈래 사이에서 부르르 떨다 축 늘어짐
  if (!sl) return;
  const sc = duck.scale.x;
  if (sl.st === 'aim') {
    const p = slingLocal(sl, 0, 0.3 * sc, slingDuckZ(sl.ch) + 0.05 * sc);   // 오리 몸 가운데 높이 (주머니가 엉덩이를 뒤에서 감쌈)
    sl.pouch.position.copy(p); sl.pouch.rotation.set(0, sl.yaw, 0); sl.pouch.scale.set(sc, 1.9 * sc, sc);
  } else {
    sl.t2 += dt;
    const w = Math.sin(sl.t2 * 30) * Math.exp(-sl.t2 * 3.5) * 0.35;
    const p = slingLocal(sl, 0, 0.98, sl.FZ + 0.12 + w);   // 갈래 바로 뒤에 걸림
    sl.pouch.position.copy(p); sl.pouch.rotation.set(0.5, sl.yaw, 0, 'YXZ'); sl.pouch.scale.set(1.25, 1.6, 0.35);   // 빈 주머니는 납작하게
  }
  sl.pouch.updateMatrixWorld(true);
  for (let k = 0; k < 2; k++) {
    const a = sl.tips[k], b = sl.bands[k], e = sl.pouch.localToWorld(new THREE.Vector3((k ? 1 : -1) * SLING_POUCH_R, 0, 0));
    const dx = e.x - a.x, dy = e.y - a.y, dz = e.z - a.z, L = Math.hypot(dx, dy, dz) || 0.001;
    b.position.set((a.x + e.x) / 2, (a.y + e.y) / 2, (a.z + e.z) / 2);
    const thin = clamp(1.4 / Math.max(L, 0.5), 0.55, 1.2);   // 늘어날수록 가늘게
    b.scale.set(thin, L, thin);
    b.quaternion.setFromUnitVectors(UP_V, new THREE.Vector3(dx / L, dy / L, dz / L));
  }
}
// ---------- 🎢 코스 중간 롤러코스터 ----------
// 곧은 물길 한가운데 정거장에 수레가 기다림 → 오리가 닿으면 쏙 타고, 레일이 물길 옆으로 크게 빠져나가
// (체인 오르막 또는 발사 → 큰 낙하 → 회오리·언덕 …) 한 바퀴 돌아 조금 앞쪽 물길로 돌아와 오리를 퐁 내려 줌. 코스 조각은 그대로
// 모양은 레벨마다 자기 시드로: 나가는 쪽·거리, 높이, 오르막 방식, 회오리 유무, S자 휘기, 언덕 수가 다 다름
const COASTER_G = 14;
const coasterLevel = n => n >= 9 && n < 60 && n % 4 === 1;   // 9·13·17·21 …
// 🛝 워터슬라이드: 롤러코스터와 같은 길 만들기·타기(자동)를 쓰고 모양만 다름 (레일 대신 물이 흐르는 반원 미끄럼통 + 오리는 작은 네모 고무배를 타고)
//    정거장의 고무배에 쏙 → 물 엘리베이터(물살이 밀어 올림)로 꼭대기 → 굽이굽이 미끄러져 내려와 앞쪽 물길에 첨벙
//    레벨 14·22·32·38·48·54 (롤러코스터·새총·보스 레벨과 안 겹침, 42·46은 자리가 안 나와서 뺌). 레벨이 높을수록 더 높이 올라가고(꼭대기), 굽이가 많고 조금 더 휘며, 내리막이 여러 번 나뉘어(쭉 내려갔다 → 완만 → 또 쭉) 길고 신나짐
const TUBE_SLIDE_LEVELS = [14, 22, 32, 38, 48, 54];
const tubeSlideLevel = n => TUBE_SLIDE_LEVELS.includes(n);
const slideK = n => clamp((n - 14) / 40, 0, 1);   // 0 (레벨 14) ~ 1 (레벨 54): 길이·높이·굽이 정도
function buildCoaster(S, add, levelNo, def, taken, objIdx, coinAt) {
  const N = S.length, rng = mulberry(levelNo * 977 + 41), D = Math.PI / 180;
  const plainAt = q => !(q.fall || q.gap || q.ramp || q.jet || q.lift || q.slide || q.fork || q.loopZone || q.rail || q.arena || q.cliff || q.pool || q.boom || q.fun || q.hop || q.stone || q.land || q.island || q.epi || q.wz || q.wd || q.gt || q.sd || q.race);   // (🌬️ 바람 구역에도 정거장·내리는 곳을 두지 않음)
  const plainRun = (a, b) => { if (a < 0 || b >= N) return false; for (let j = a; j <= b; j++) if (!plainAt(S[j])) return false; return true; };
  let heavy = 0;   // 무거운 겹침 검사 횟수 제한
  for (let attempt = 0; attempt < 16; attempt++) {
    // 1) 모양 고르기 (레벨 시드)
    const water = tubeSlideLevel(levelNo), kr = rng(), kind = water || kr < 0.5 ? 'lift' : 'launch', side0 = rng() < 0.5 ? 1 : -1;   // 🛟 워터슬라이드는 늘 물 엘리베이터로 올라감
    const hx = rng() < 0.55, helix = hx && !water, wiggle = water || !hx || rng() < 0.4;   // 🛟 워터슬라이드는 회오리 없이 크고 완만한 S자 하나
    const wk = water ? slideK(levelNo) : 0;
    const sideJoin = water && attempt < 8;   // 🛝 처음 8번은 물길 옆에 붙어 합류하는 자리를 찾고, 그래도 없으면 예전처럼 위에서 굽이 돌아 물길로 내려옴
    const H = water ? 4.8 + rng() * 1.6 + wk * 4.5 : 10 + rng() * 7, d = 3.5 + rng() * 7, Rh = 3.4 + rng() * 1.4, e1 = 2 + rng() * 4 + wk * 4, e2 = 2 + rng() * 3 + wk * 3, rAdd = rng() * 0.8;
    // 🛝 워터슬라이드 굽이: S자(왼·오른·왼)를 레벨에 따라 1~3번, 높을수록 조금 더 꺾이고 반지름은 조금 작게 (그래도 늘 넉넉하게: 급하게 꺾이지 않음)
    const wiggles = [];
    if (water) {
      const nW = Math.max(1, 1 + Math.round(wk * 2) - Math.floor((attempt % 8) / 4)), a = 32 + wk * 14, R = 7.5 - wk * 2;   // (자리가 안 나오면 굽이를 줄여 다시)
      for (let j = 0; j < nW; j++) { const sg = (j % 2 ? -1 : 1) * (rng() < 0.5 ? 1 : -1), aj = a * (0.85 + rng() * 0.3); wiggles.push(['A', aj * sg, R], ['A', -2 * aj * sg, R], ['A', aj * sg, R]); if (j < nW - 1) wiggles.push(['S', 2 + rng() * 2]); }
    }
    const want = Math.floor(N * (0.3 + rng() * 0.4)), cands = [];
    for (let i = Math.floor(N * 0.2); i < N * 0.8; i += 6) cands.push(i);
    cands.sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
    for (const i0 of cands) for (const side of [side0, -side0]) {   // (왼쪽·오른쪽 둘 다 해 봄)
      if (i0 < 80 || i0 + 160 >= N) continue;
      const A = S[i0];
      if (!(A.wl && A.wr) || !plainRun(i0 - 10, i0 + 12)) continue;   // 정거장 앞뒤는 난간 있는 평범한 물길
      if (S.slice(Math.max(0, i0 - 40), i0).some(q => q.wz || q.wd || q.gt)) continue;   // 🌊🌬️🚪 파도·바람·수문을 막 지나 정신없을 때 바로 타는 쪽을 골라야 하지 않게
      if (taken.some(o => o > i0 - 30 && o < i0 + 12) || objIdx.some(o => o > i0 - 16 && o < i0 + 8)) continue;
      const R1 = Math.max(4, A.w + 1.6) + rAdd;
      const tl = Math.hypot(A.tx, A.tz), T = { x: A.tx / tl, z: A.tz / tl }, V = { x: A.nx * side, z: A.nz * side };
      const toA = (x, z) => ({ u: (x - A.x) * T.x + (z - A.z) * T.z, v: (x - A.x) * V.x + (z - A.z) * V.z });   // 세계 → (u 앞, v 바깥쪽)
      // 2) 나가는 길 + 바깥 길 (거북이 그리기: 직선·호)
      const pl = []; let u = 0, v = A.w * 0.5, ang = 0, sP = 0;   // (레일은 물길 바깥쪽 절반에서 출발: 수레 쪽 길)
      const put = k => pl.push({ u, v, s: sP, k });
      const run = sg => {
        if (sg[0] === 'S') { const n = Math.max(1, Math.ceil(sg[1] / 0.4)); for (let i = 0; i < n; i++) { u += Math.cos(ang) * sg[1] / n; v += Math.sin(ang) * sg[1] / n; sP += sg[1] / n; put(0); } }
        else { const da = sg[1] * D, R = sg[2], n = Math.max(2, Math.ceil(Math.abs(da) * R / 0.4)), st = da / n, ch = 2 * R * Math.sin(Math.abs(st) / 2);
          for (let i = 0; i < n; i++) { const mid = ang + st / 2; u += Math.cos(mid) * ch; v += Math.sin(mid) * ch; ang += st; sP += ch; put(st / ch); } }
      };
      put(0);
      [['S', 1.5], ['A', 90, R1], ['S', d], ['A', -90, R1], ['S', e1]].forEach(run);
      const sHelix0 = sP;
      if (helix) run(['A', 360, Rh]);
      const sHelix1 = sP;
      if (wiggle) (water ? wiggles : [['A', 40, 4], ['A', -80, 4], ['A', 40, 4]]).forEach(run);
      run(['S', e2]);
      const sEnd = sP, E = { u, v, ang };
      // 3) 내릴 자리 B: 바깥 길 끝보다 앞쪽, 앞뒤가 평범한 곳
      let i1 = -1;
      for (let i = i0 + 40; i < Math.min(N - 30, i0 + (water ? 800 : 400)) && i1 < 0; i += 2) {   // (🛝 높은 레벨 워터슬라이드는 길어서 더 멀리까지 찾아봄)
        const q = toA(S[i].x, S[i].z);
        if (water) {   // 🛝 워터슬라이드: 물길이 굽어 있어도 되게, 바깥 길 끝에서 '거리'로 찾음 (뒤쪽만 아니면 됨, 돌아오는 곡선이 알아서 휘어 들어감)
          const dd = Math.hypot(q.u - E.u, q.v - E.v);
          if (dd < R1 * 2 + 4 || q.u < E.u - 2) continue;
          if (dd > R1 * 2 + (sideJoin ? 60 : 34)) continue;   // (옆 합류는 자리 고르기가 까다로워 조금 더 멀리까지)
        } else {
          if (q.u < E.u + R1 * 2 + 3.5) continue;   // (돌아오는 곡선이 넉넉히 돌 수 있게)
          if (q.u > E.u + R1 * 2 + 22) break;
        }
        const pre = sideJoin ? 44 : 6;
        const flatPre = () => { for (let j = i - pre; j < i; j += 2) if (Math.abs(S[j].y - S[i].y) > 0.35 || S[j].gap || S[j].fork || S[j].loopZone || S[j].arena) return false; return S[i - pre].tx * S[i].tx + S[i - pre].tz * S[i].tz > 0.85; };
        if (plainRun(i - Math.min(pre, 30), i + 20) && !objIdx.some(o => o > i - Math.min(pre, 30) && o < i + 20) && (!sideJoin || flatPre())) i1 = i;   // (🛝 합류 앞쪽은 물길 밖이라 평평하고 곧기만 하면 됨)
      }
      if (i1 < 0) continue;
      const B = S[i1];
      if (taken.some(o => o > i0 - 30 && o < i1 + 30)) continue;   // 사이에 아기 오리·아이템이 있으면 못 줍게 되니 안 됨
      let mid = true; for (let j = i0; j <= i1 && mid; j++) { const q = S[j]; if (q.arena || q.fork || q.loopZone || q.epi) mid = false; }
      if (!mid) continue;
      // 4) 돌아오는 길: 바깥 길 끝 E → (부드러운 곡선) → Q → 90° 굽이로 B 바로 뒤에서 물길 방향으로 → B
      const bl = Math.hypot(B.tx, B.tz), tB = toA(A.x + B.tx / bl, A.z + B.tz / bl), oB = toA(A.x + B.nx * side, A.z + B.nz * side);
      const Bp = toA(B.x, B.z), Bb = { u: Bp.u - tB.u * 1.5, v: Bp.v - tB.v * 1.5 };
      let Q = { u: Bb.u - tB.u * R1 + oB.u * R1, v: Bb.v - tB.v * R1 + oB.v * R1 }, angQ = Math.atan2(-oB.v, -oB.u);
      // 🛝 워터슬라이드: 위에서 90°로 꺾여 떨어지지 않고, 물길 옆에서 비스듬히(25°) 다가와 나란히 붙으며 합류 (고속도로 진입로처럼)
      const MA = 25 * D, MR = 7, ML = (B.w + WALL_T + SL_R + 0.5 - MR * (1 - Math.cos(MA))) / Math.sin(MA);   // ML: 난간 바깥(통 폭만큼 더)에서 비스듬히 출발하는 직선 길이
      let mΔ = 0, mergeL = 0;
      if (sideJoin) {
        const thB = Math.atan2(tB.v, tB.u), du = tB.u * Math.cos(MA) - oB.u * Math.sin(MA), dv = tB.v * Math.cos(MA) - oB.v * Math.sin(MA), thD = Math.atan2(dv, du);
        mΔ = Math.atan2(Math.sin(thB - thD), Math.cos(thB - thD));
        const La = Math.abs(mΔ) * MR, n = Math.max(4, Math.ceil(La / 0.05)), ds = La / n;
        let pu = Bb.u, pv = Bb.v, h = thB;
        for (let k = 0; k < n; k++) { pu -= Math.cos(h) * ds; pv -= Math.sin(h) * ds; h -= mΔ / La * ds; }   // 합류 굽이를 거꾸로 따라가 시작점을 찾음
        Q = { u: pu - Math.cos(thD) * ML, v: pv - Math.sin(thD) * ML }; angQ = thD; mergeL = ML + La + 1.5;
      }
      const dE = Math.hypot(Q.u - E.u, Q.v - E.v), kk = Math.max(2, dE * 0.42);
      const c1 = { u: E.u + Math.cos(E.ang) * kk, v: E.v + Math.sin(E.ang) * kk }, c2 = { u: Q.u - Math.cos(angQ) * kk, v: Q.v - Math.sin(angQ) * kk };
      const bz = t => { const a = 1 - t; return { u: a * a * a * E.u + 3 * a * a * t * c1.u + 3 * a * t * t * c2.u + t * t * t * Q.u, v: a * a * a * E.v + 3 * a * a * t * c1.v + 3 * a * t * t * c2.v + t * t * t * Q.v }; };
      const fine = []; for (let k = 0; k <= 200; k++) fine.push(bz(k / 200));
      let okB = true, acc = 0, prevA = E.ang;
      for (let k = 1; k <= 200; k++) {
        const a = fine[k - 1], b = fine[k], sl = Math.hypot(b.u - a.u, b.v - a.v);
        acc += sl;
        if (acc >= 0.4 || k === 200) {
          const na = Math.atan2(b.v - pl[pl.length - 1].v, b.u - pl[pl.length - 1].u), seg = Math.hypot(b.u - pl[pl.length - 1].u, b.v - pl[pl.length - 1].v);
          let da = na - prevA; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) > 0.42) okB = false;   // 너무 급하게 꺾이면 안 됨
          u = b.u; v = b.v; ang = na; sP += seg; prevA = na; put(da / Math.max(seg, 0.01)); acc = 0;
        }
      }
      if (!okB || (!sideJoin && v < R1)) continue;
      ang = angQ;
      if (sideJoin) { run(['S', ML]); run(['A', mΔ / D, MR]); run(['S', 1.5]); }
      else { run(['A', 90, R1]); run(['S', 1.5]); }
      const P_ = sP;
      // 5) 높이: 지점(s, y)을 잡고 그 사이를 부드럽게 (지점에선 수평)
      const yA = A.y + 0.12, yB = B.y + 0.12, low = LAKE_Y + 1.4, wallY = Math.max(yA, yB) + 1.6;
      const sOut1 = 1.5 + R1 * Math.PI / 2 + d;
      const keys = [[0, yA], [1.5, yA]];
      let yTop;
      if (kind === 'lift') {   // ⛓️ 체인 오르막 → 꼭대기 → 돌면서 큰 낙하
        yTop = yA + H;
        keys.push([1.5 + R1 * 0.9, yA + 1.4], [sOut1, yTop], [sOut1 + Math.max(4.5, H * 0.33), Math.max(low, yA - 1 - rng() * 3)]);
      } else {   // 🚀 낮게 나가서 쏘아짐 → 높이 솟았다 뚝
        yTop = yA + H * 1.05;
        const sT = sOut1 + R1 * Math.PI / 2 + 2.5;
        keys.push([1.5 + R1 * 0.9, yA + 1.8], [sOut1 - 1, yA + 2.0], [sT, yTop], [sT + Math.max(4.5, H * 0.33), Math.max(low, yA - 1 - rng() * 3)]);
      }
      let sNow = keys[keys.length - 1][0];
      const yLow = keys[keys.length - 1][1];
      if (helix) {   // 🌀 회오리: 들어가기 전 언덕 → 빙글 돌며 내려감
        const hy = Math.max(yLow + 5.5, low + 5.5), h0 = sHelix0 - 2 > sNow + 3 ? sHelix0 - 1 : sNow + 4;
        keys.push([h0, hy], [Math.max(sHelix1, h0 + 8), hy - 4.6]);
      }
      sNow = keys[keys.length - 1][0];
      const sRet = sideJoin ? P_ - mergeL : P_ - 1.5 - R1 * Math.PI / 2;   // 마지막 굽이 시작 (🛝 워터슬라이드는 옆 합류 시작)
      for (let hs = sNow + 6; hs < sRet - 7; hs += 7 + rng() * 3) {   // ⛰️ 남은 길엔 언덕
        const top = Math.max(low + 2.5, yB + 1.5 + rng() * 4.5);
        keys.push([hs, top], [hs + 3.5, Math.max(low, top - 3 - rng() * 2)]);
      }
      keys.push([sRet - 1, Math.max(wallY + 0.6, yB + 2.4)], [P_ - 1.5 - R1 * 0.6, yB + 1.1], [P_ - 1.5, yB], [P_, yB]);
      const K = []; for (const q of keys.sort((a, b) => a[0] - b[0])) if (!K.length || q[0] > K[K.length - 1][0] + 1.2 || q[0] >= P_ - 1.6) K.push(q);
      let yAt = s => { let k = 0; while (k < K.length - 2 && K[k + 1][0] < s) k++; const a = K[k], b = K[k + 1], f = clamp((s - a[0]) / ((b[0] - a[0]) || 1), 0, 1); return a[1] + (b[1] - a[1]) * (0.5 - 0.5 * Math.cos(Math.PI * f)); };
      if (water) {   // 🛟 워터슬라이드 높이: 물 엘리베이터로 한 번 올라간 뒤엔 끝까지 쭉 내리막 (중간 언덕·회오리 없음) → 마지막 굽이에서 물길로 스르르
        const yE = sideJoin ? yB + 0.45 : Math.max(wallY + 0.7, yB + 1.6), s1 = sideJoin ? sRet - 2.5 : sRet - 1, s2 = sideJoin ? sRet + 0.8 : P_ - 1.5;   // (옆에서 합류: 물길 물높이 바로 위까지 내려와 난간 틈으로 스르르 들어감 · 자리가 없으면 난간 위로 굽이 돌아 내려옴)
        yTop = Math.max(yA + H, yE + 2.5);
        const ease = f => 0.5 - 0.5 * Math.cos(Math.PI * clamp(f, 0, 1));
        yAt = s => s <= 1.5 ? yA
          : s <= sOut1 ? yA + (yTop - yA) * ease((s - 1.5) / (sOut1 - 1.5))
          : s <= s1 ? (u => { const m = 1 + Math.round(wk * 2), U = Math.min(u * m, m - 1e-6), j = Math.floor(U), f = U - j; return yTop - (yTop - yE) * (j + f - Math.sin(2 * Math.PI * f) / (2 * Math.PI)) / m; })(clamp((s - sOut1) / (s1 - sOut1), 0, 1))   // 내리막을 레벨에 따라 1~3번으로 나눔: 각각 쭉 내려갔다 완만해짐 (늘 내리막, 언덕 없음)
          : s <= s2 ? yE + (yB - yE) * ease((s - s1) / (s2 - s1)) : yB;
      }
      const pts = pl.map(q => new THREE.Vector3(A.x + T.x * q.u + V.x * q.v, yAt(q.s), A.z + T.z * q.u + V.z * q.v));
      // 6) 다른 물길·레일끼리 겹치지 않는지 (레일 아래 기둥 자리 포함)
      if (++heavy > 120) return null;
      let clear = true;
      for (let k = 0; k < pts.length && clear; k += 3) {
        const c = pts[k], nearEnds = pl[k].s < 1.5 + R1 * 1.3 || pl[k].s > (sideJoin ? P_ - mergeL - 7 : P_ - 1.5 - R1 * 1.3);
        if (c.y < LAKE_Y + 0.8) clear = false;
        for (let j = 0; j < N && clear; j += 2) {
          const q = S[j], own = sideJoin ? (j > i0 - 40 && j < i0 + 40) || (j > i1 - 52 && j < i1 + 40) : j > i0 - 40 && j < i1 + 40;   // (🛝 워터슬라이드: 출발·합류 자리 근처만 '자기 물길'로 봐줌)
          if (own && nearEnds) continue;
          if (q.y < c.y + 3.5 && Math.hypot(q.x - c.x, q.z - c.z) < q.w + (own ? 1.2 : 2.0)) clear = false;
        }
        for (let m = k + 20; m < pts.length && clear; m += 2) {   // 레일끼리 엇갈리면 높이 3.2 이상 차이
          const q = pts[m]; if (Math.hypot(q.x - c.x, q.z - c.z) < 1.4 && Math.abs(q.y - c.y) < 3.2) clear = false;
        }
      }
      if (!clear) continue;
      return makeCoaster(S, add, { kind, side, i0, i1, A, B, pl, pts, T, V, yTop, def, helix, coinAt, water });
    }
  }
  return null;
}
// 🛟 워터슬라이드 미끄럼통: 길(fr: 0.3마다 위치 p · 앞 t · 위 n · 왼쪽 l)을 따라 반원보다 조금 깊은 통 + 바닥에 흐르는 물 + 하얀 테두리 + 줄무늬 띠
//    통 단면의 중심은 p 위 SL_R, 오리 튜브는 바닥(p)에 앉음. 굽은 곳은 길이 기울어서(bank) 오리가 벽을 타고 올라간 것처럼 보임
const SL_R = 0.78, SL_A = 1.75;   // 통 반지름 · 바닥에서 테두리까지 각도 (≈100°)
function buildTubeSlide(g, fr, offCurve, segs) {
  const ring = (rad, a0, a1, M) => {   // 단면 호(a0~a1)를 길 따라 이은 띠 (u: 단면 0~1, v: 길이)
    const pos = [], uv = [], idx = [];
    fr.forEach((f, k) => {
      const C = f.p.clone().addScaledVector(f.n, SL_R);
      for (let j = 0; j <= M; j++) { const a = a0 + (a1 - a0) * j / M, q = C.clone().addScaledVector(f.l, Math.sin(a) * rad).addScaledVector(f.n, -Math.cos(a) * rad); pos.push(q.x, q.y, q.z); uv.push(j / M, k * 0.3 / 3); }
      if (k) { const r0 = (k - 1) * (M + 1), r1 = k * (M + 1); for (let j = 0; j < M; j++) idx.push(r0 + j, r1 + j, r0 + j + 1, r0 + j + 1, r1 + j, r1 + j + 1); }
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  };
  const shell = new THREE.Mesh(ring(SL_R, -SL_A, SL_A, 18), toon(0xffb43a, { side: THREE.DoubleSide })); g.add(shell);   // 노랑 통 (안팎 모두)
  const under = new THREE.Mesh(ring(SL_R + 0.07, -SL_A, SL_A, 18), toon(0xff7a4a, { side: THREE.DoubleSide })); g.add(under);   // 바깥 껍데기는 주황 (두께감)
  // 💧 바닥에 흐르는 물 (물길 물무늬가 흘러감, 살짝 투명)
  const wt = waterTex.clone(); wt.needsUpdate = true; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(1, 1);
  const water = new THREE.Mesh(ring(SL_R - 0.03, -0.75, 0.75, 8), new THREE.MeshBasicMaterial({ map: wt, color: 0xbfefff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  water.renderOrder = 2; g.add(water); g.userData.slideTex = wt;
  // 하얀 테두리 (양쪽 끝 둥근 테)
  const rimMat = toon(0xffffff);
  for (const sd of [-1, 1]) g.add(new THREE.Mesh(new THREE.TubeGeometry(offCurve(sd * Math.sin(SL_A) * (SL_R + 0.035), SL_R - Math.cos(SL_A) * (SL_R + 0.035)), segs, 0.07, 6), rimMat));
  // 🎀 3마다 하얀·파란 띠 (통을 감싼 고리: 빠르기가 느껴지게)
  const bandMats = [toon(0xffffff), toon(0x3ab6f0)];
  for (let k = 5, n = 0; k < fr.length - 2; k += 10, n++) {
    const f = fr[k], C = f.p.clone().addScaledVector(f.n, SL_R), pts = [];
    for (let j = 0; j <= 14; j++) { const a = -SL_A + 2 * SL_A * j / 14; pts.push(C.clone().addScaledVector(f.l, Math.sin(a) * (SL_R + 0.08)).addScaledVector(f.n, -Math.cos(a) * (SL_R + 0.08))); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.045, 5), bandMats[n % 2]));
  }
}
function makeSlideRaft(cart) {   // 🚤 작고 네모난 고무배: 노란 공기 튜브 네 변 + 둥근 모서리 + 파란 바닥 + 하얀 손잡이 줄 (오리는 바닥에 앉음, 꾸미기 튜브를 껴도 안 겹침)
  const HW = 0.42, HL = 0.55, r = 0.12, y = 0.2, side = toon(0xffc93a), corner = toon(0xff8a3d), floor = toon(0x2b6cd6), rope = toon(0xffffff);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, 0.06, HL * 2), floor); fl.position.y = 0.11; cart.add(fl);
  for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, HL * 2, 12), side); m.rotation.x = Math.PI / 2; m.position.set(sx * HW, y, 0); cart.add(m); }   // 왼쪽·오른쪽 변
  for (const sz of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, HW * 2, 12), side); m.rotation.z = Math.PI / 2; m.position.set(0, y, sz * HL); cart.add(m); }   // 앞·뒤 변
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 12, 8), corner); m.position.set(sx * HW, y, sz * HL); cart.add(m); }   // 둥근 모서리
  for (const sx of [-1, 1]) for (const sz of [-0.25, 0.25]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 12, Math.PI), rope); h.position.set(sx * (HW + r * 0.95), y, sz); h.rotation.set(0, Math.PI / 2, sx > 0 ? -Math.PI / 2 : Math.PI / 2); cart.add(h); }   // 옆 손잡이 줄
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, HL * 1.4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })); hl.position.set(-HW + 0.03, y + r * 0.92, 0); cart.add(hl);   // 반짝이는 빛
  cart.userData.raft = true;
}
function makeCoaster(S, add, o) {
  const { pl, pts, i0, i1, A, B, def } = o;
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); curve.arcLengthDivisions = Math.max(1500, pts.length * 4);
  const len = curve.getLength();
  // 기울기(뱅크): 도는 곳에선 안쪽으로 살짝 기울어짐. 입력점들의 3D 누적 길이로 찾아봄
  const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + pts[k].distanceTo(pts[k - 1]));
  const rawB = pl.map(q => clamp(o.side * q.k * 2.6, -0.6, 0.6)), bank = rawB.map((_, k) => { let t = 0, n = 0; for (let j = k - 7; j <= k + 7; j++) if (rawB[j] != null) { t += rawB[j]; n++; } return t / n; });
  const bankAt = sl => { const x = sl * cum[cum.length - 1] / len; let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m; else hi = m; } const f = clamp((x - cum[lo]) / ((cum[hi] - cum[lo]) || 1), 0, 1); return bank[lo] + (bank[hi] - bank[lo]) * f; };
  const UP = new THREE.Vector3(0, 1, 0);
  const frameOf = (p, t, b) => {
    const th = new THREE.Vector3(t.x, 0, t.z); if (th.lengthSq() < 1e-6) th.set(1, 0, 0); th.normalize();
    const L0 = new THREE.Vector3().crossVectors(UP, th).normalize(), N0 = new THREE.Vector3().crossVectors(t, L0).normalize();
    const n = N0.clone().multiplyScalar(Math.cos(b)).addScaledVector(L0, Math.sin(b)), l = L0.clone().multiplyScalar(Math.cos(b)).addScaledVector(N0, -Math.sin(b));
    return { p, t, n, l };
  };
  const nSp = Math.ceil(len / 0.3), sp = curve.getSpacedPoints(nSp);
  const fr = sp.map((p, k) => { const a = sp[Math.max(0, k - 1)], b = sp[Math.min(sp.length - 1, k + 1)]; return frameOf(p, b.clone().sub(a).normalize(), bankAt(k * len / nSp)); });
  const g = new THREE.Group(); add(g);
  const postMat = toon(0xf3f1ec);
  const offCurve = (side, up) => new THREE.CatmullRomCurve3(fr.map(f => f.p.clone().addScaledVector(f.l, side).addScaledVector(f.n, up)));
  const segs = Math.min(2400, sp.length * 2);
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), tp = new THREE.Vector3();
  let merge = null;
  if (o.water) {   // 🛟 반원 미끄럼통 + 흐르는 물. 끝은 물길 옆 난간 자리에서 끝남(입구가 물길 물높이에 닿음) → 그 자리 난간은 잘라 냄
    let endK = fr.length, mA = 1e9, mB = -1, j = Math.max(0, i1 - 160);
    for (let k = Math.max(0, fr.length - 160); k < fr.length; k++) {
      const p = fr[k].p; let bj = j, bd = Infinity;
      for (let q = Math.max(0, i1 - 160); q <= Math.min(S.length - 1, i1 + 8); q++) { const d2 = (S[q].x - p.x) ** 2 + (S[q].z - p.z) ** 2; if (d2 < bd) { bd = d2; bj = q; } }
      const q = S[bj], lat = o.side * ((p.x - q.x) * q.nx + (p.z - q.z) * q.nz);
      if (lat > q.w - SL_R && lat < q.w + WALL_T + SL_R && Math.abs(p.y - q.y) < 1.2) { mA = Math.min(mA, bj); mB = Math.max(mB, bj); }
      if (endK === fr.length && lat <= q.w + 0.05 && Math.abs(p.y - q.y) < 0.6) endK = k + 1;
    }
    const frS = fr.slice(0, endK);
    buildTubeSlide(g, frS, (side, up) => new THREE.CatmullRomCurve3(frS.map(f => f.p.clone().addScaledVector(f.l, side).addScaledVector(f.n, up))), Math.min(2400, frS.length * 2));
    if (mB >= 0) merge = { sg: o.side, a: mA - 2, b: mB + 2 };
  }
  else {
    const railMat = toon(0x2f8fe0), spineMat = toon(0xff8a3d), tieMat = toon(0x5a5f6a);   // 파란 레일 · 주황 등뼈 (기차 레일과 구분)
    for (const sd of [-1, 1]) g.add(new THREE.Mesh(new THREE.TubeGeometry(offCurve(sd * 0.36, 0), segs, 0.065, 6), railMat));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(offCurve(0, -0.28), segs, 0.12, 7), spineMat));
    const tieGeo = new THREE.BoxGeometry(0.86, 0.06, 0.12), ties = new THREE.InstancedMesh(tieGeo, tieMat, Math.ceil(fr.length / 2));
    let nt = 0;
    for (let k = 0; k < fr.length; k += 2) { const f = fr[k]; m4.makeBasis(f.l.clone().negate(), f.n, f.t.clone().negate()); qq.setFromRotationMatrix(m4); tp.copy(f.p).addScaledVector(f.n, -0.14); m4.compose(tp, qq, one); ties.setMatrixAt(nt++, m4); }
    ties.count = nt; g.add(ties);
  }
  // 받침 기둥: 2.8마다. 아주 가파른 곳, 바로 아래로 다른 레일·물길이 지나는 곳은 빼고
  const postGeo = new THREE.CylinderGeometry(0.08, 0.12, 1, 7), posts = [];
  let lastS = -9;
  for (let k = 0; k < fr.length; k++) {
    const sl = k * len / nSp; if (sl - lastS < (o.water ? 8.4 : 2.8)) continue;   // (🛝 워터슬라이드는 기둥 1/3)
    const f = fr[k]; if (Math.abs(f.t.y) > 0.8) continue;
    const c = f.p; let okp = c.y - LAKE_Y > 0.8;
    for (let j = 0; j < fr.length && okp; j += 2) if (Math.abs(j - k) > 8 && fr[j].p.y < c.y - 0.5 && Math.hypot(fr[j].p.x - c.x, fr[j].p.z - c.z) < 1.0) okp = false;
    for (let j = Math.max(0, i0 - 60); j < Math.min(S.length, i1 + 60) && okp; j += 2) { const q = S[j]; if (q.y < c.y && Math.hypot(q.x - c.x, q.z - c.z) < q.w + 0.9) okp = false; }
    if (!okp) continue;
    lastS = sl; posts.push([c.x, c.y - (o.water ? 0.1 : 0.36), c.z]);
  }
  const pim = new THREE.InstancedMesh(postGeo, postMat, Math.max(1, posts.length));
  posts.forEach(([x, yTop, z], k) => { const h = yTop - LAKE_Y; m4.compose(tp.set(x, LAKE_Y + h / 2, z), qq.identity(), new THREE.Vector3(1, h, 1)); pim.setMatrixAt(k, m4); });
  pim.count = posts.length; g.add(pim);
  // 🎪 정거장 아치: 난간 위 기둥 둘 + 줄무늬 가로대 + 🎢 표지
  const archMat = toon(o.water ? 0x2fc4e8 : 0xff8a3d), archMat2 = toon(0xffffff);
  for (const sg of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 8), archMat2); m.position.set(A.x + A.nx * sg * (A.w + 0.16), A.y + 1.3, A.z + A.nz * sg * (A.w + 0.16)); g.add(m); }
  for (let k = 0; k < 6; k++) { const f = (k + 0.5) / 6 * 2 - 1, m = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, (A.w + 0.16) * 2 / 6), k % 2 ? archMat2 : archMat); m.position.set(A.x + A.nx * f * (A.w + 0.16), A.y + 2.6, A.z + A.nz * f * (A.w + 0.16)); m.rotation.y = Math.atan2(A.nx, A.nz); g.add(m); }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: glyphTex(o.water ? '🛝' : '🎢'), transparent: true, side: THREE.DoubleSide })); const ln = o.side * A.w * 0.5; sign.position.set(A.x + A.nx * ln, A.y + 3.25, A.z + A.nz * ln); sign.rotation.y = Math.atan2(A.tx, A.tz); g.add(sign);
  // 🛟 부표 줄: 정거장 앞에서 물길을 두 갈래로 (수레 쪽 = 롤러코스터, 반대쪽 = 그냥 물길)
  const buoyGeo = new THREE.SphereGeometry(0.17, 10, 8), bA = toon(0xff6a3d), bB = toon(0xffffff);
  for (let k = 0, j = i0 - 34; j <= i0 + 2; j += 3, k++) { const q = S[j], b = new THREE.Mesh(buoyGeo, k % 2 ? bB : bA); b.position.set(q.x, q.y + 0.08, q.z); b.castShadow = true; g.add(b); }
  // 🚃 수레 (🛝 워터슬라이드는 작은 네모 고무배)
  const cart = new THREE.Group();
  if (o.water) makeSlideRaft(cart);
  else {
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 1.15), toon(0x2f8fe0)); body.position.y = 0.24; cart.add(body);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.46, 0.32), toon(0xff8a3d)); nose.position.set(0, 0.3, -0.68); cart.add(nose);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.16), toon(0x1f6fb8)); back.position.set(0, 0.36, 0.6); cart.add(back);
  const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.1, 10), wheelMat = toon(0x40444c);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const w = new THREE.Mesh(wheelGeo, wheelMat); w.rotation.z = Math.PI / 2; w.position.set(a * 0.42, 0.05, b * 0.38); cart.add(w); }
  }
  g.add(cart);
  g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  for (let j = Math.max(0, i0 - 60); j <= Math.min(S.length - 1, i1 + 30); j++) S[j].cz = true;
  if (o.coinAt) for (let sl = 9; sl < len - 9; sl += o.water ? 6.4 : 3.2) { const k = sl / len, p2 = curve.getPointAt(k), t2 = curve.getTangentAt(k); if (Math.abs(t2.y) < 0.75) o.coinAt(p2.x, p2.y, p2.z, i0); }   // 천적·새는 이 근처에서 안 나옴   // (🛝 워터슬라이드는 코인 절반)
  const c = { merge, water: !!o.water, slideTex: g.userData.slideTex || null, kind: o.kind, side: o.side, curve, len, bankAt, frameOf, i0, i1, dA: A.d, cart, st: 'wait', s: 0.75, v: 0, E: 0, cap: Infinity, sndS: 0, topped: false, Bt: { x: B.tx, z: B.tz }, launchS: [0, 0], yTop: o.yTop };
  // 발사형: 바깥으로 나가는 직선에서 쏘아짐 (그 구간 s 범위)
  if (o.kind === 'launch') {   // 바깥쪽 직선(옆으로 A.w+2 넘게 나간 곳 ~ 다음 굽은 곳)
    const k0 = Math.max(0, pl.findIndex(q => Math.abs(q.v) > A.w + 2)), k1 = Math.max(k0 + 1, pl.findIndex((q, k) => k > k0 && q.k !== 0)), cT = cum[cum.length - 1];
    c.launchS = [cum[k0] * len / cT, cum[k1] * len / cT];
  }
  // 타는 시간 미리 재 봄 → 제한 시간에 (헤엄쳐 갈 시간과의 차이만큼) 더함
  coasterReset(c, true);
  let tRide = 0; c.v = 2; c.E = c.v * c.v + 2 * COASTER_G * curve.getPointAt(c.s / len).y;
  while (c.s < len && tRide < 60) { coasterAdvance(c, 1 / 30, def.flow, true); tRide += 1 / 30; }
  coasterReset(c, true);
  c.rideT = tRide; c.extraT = Math.max(0, Math.ceil(tRide - (B.d - A.d) / (def.flow * 1.6)));
  return c;
}
const coasterBusy = () => !!(world && world.coaster && world.coaster.st === 'ride');
function coasterFrame(c, s) {
  const k = clamp(s / c.len, 0, 1);
  return c.frameOf(c.curve.getPointAt(k), c.curve.getTangentAt(k).normalize(), c.bankAt(clamp(s, 0, c.len)));
}
function coasterPlaceCart(c, f) {
  const m4 = new THREE.Matrix4();
  m4.makeBasis(f.l.clone().negate(), f.n, f.t.clone().negate());
  c.cart.quaternion.setFromRotationMatrix(m4);
  if (c.water && c.st === 'ride') c.cart.rotateY(Math.sin(elapsed * 1.7) * 0.35);   // 🛝 고무배가 살랑살랑 돌며 미끄러짐 (오리도 같이)
  c.cart.position.copy(f.p).addScaledVector(f.n, 0.06);
  c.cart.scale.setScalar(Math.max(1, duck.scale.x));
}
function coasterReset(c, quiet) {   // 수레를 정거장으로
  c.st = 'wait'; c.s = 0.75; c.v = 0; c.E = 0; c.cap = Infinity; c.sndS = 0; c.topped = false; c.said = false; if (c.cart) c.cart.visible = true;
  if (!quiet || c.cart) coasterPlaceCart(c, coasterFrame(c, c.s));
}
function coasterBoard(c) {   // 🎢 정거장 수레에 쏙
  c.st = 'ride';
  c.v = clamp(Math.hypot(P.vx, P.vz), 1.5, 4);
  c.E = c.v * c.v + 2 * COASTER_G * coasterFrame(c, c.s).p.y;
  P.air = true; P.boostT = 0;
  Sfx.quack(1.3); if (c.water) Sfx.splash(0.6); else Sfx.clack(); burst(P.x, P.y + 0.2, P.z, 12, 2, 0.08, 0.5); buzz(30, 150);
  quietToast(t(c.water ? 'tubeBoard' : 'coasterBoard'), 1500);
}
function coasterAdvance(c, dt, flow, sim) {   // 빠르기: 높이로 정함 (에너지), 오르막에서 모자라면 체인이 끌어올림, 끝에선 브레이크
  const G = COASTER_G, vExit = Math.min(8, flow * 2 + 2);
  const f0 = coasterFrame(c, c.s), y = f0.p.y;
  let chain = false;
  if (c.kind === 'launch' && c.s >= c.launchS[0] && c.s <= c.launchS[1]) {   // 🚀 쏘아짐
    const vL = Math.sqrt(Math.max(0, 2 * G * (c.yTop - y))) + 3.5;
    c.v = Math.min(vL, c.v + 22 * dt);
    c.E = c.v * c.v + 2 * G * y;
  } else {
    c.E -= (c.water ? 6 : 4) * dt;   // 조금씩 느려짐 (🛟 물 미끄럼은 조금 더)
    const v2 = c.E - 2 * G * y;
    const vc = c.water ? 4.6 : 3.2;   // (🛟 워터슬라이드는 물 엘리베이터: 물살이 조금 더 빠르게 밀어 올림)
    if (v2 < vc * vc) { c.v = vc; c.E = c.v * c.v + 2 * G * y; chain = f0.t.y > 0.05; }   // ⛓️ 체인
    else c.v = Math.sqrt(v2);
  }
  if (c.s > c.len - 7) { c.cap = Math.max(vExit, Math.min(c.cap, c.v) - 34 * dt); c.v = Math.min(c.v, c.cap); }
  c.s += c.v * dt;
  if (!sim) {
    if (chain && c.s >= c.sndS) { c.sndS = c.s + 0.9; if (c.water) Sfx.splash(0.12); else Sfx.clack(); }
    const f = coasterFrame(c, c.s);
    if (!c.topped && f.t.y < -0.55) { c.topped = true; Sfx.whoosh(); Sfx.quack(1.5); buzz(90, 200); }
    if (f.t.y > -0.2) c.topped = false;
  }
}
function coasterStep(dt) {   // physicsStep 에서
  const c = world.coaster;
  coasterAdvance(c, dt, LEVELS[levelIdx].flow, false);
  const f = coasterFrame(c, c.s);
  coasterPlaceCart(c, f);
  P.vx = f.t.x * c.v; P.vz = f.t.z * c.v; P.vy = f.t.y * c.v;
  P.x = f.p.x; P.y = f.p.y; P.z = f.p.z;
  P.idx = c.i0; P.prog = c.dA + 0.5;
  if (c.water) {   // 💦 고무배 양옆·뒤로 물보라 (빠를수록 많이) + 빠를 땐 반짝
    const sp = clamp(c.v / 14, 0.2, 1);
    if (Math.random() < dt * 40 * sp) { const sd = Math.random() < 0.5 ? -1 : 1, q = f.p.clone().addScaledVector(f.l, sd * 0.45).addScaledVector(f.t, -0.3); spawnDrop(q.x, q.y + 0.15, q.z, f.l.x * sd * 1.6 - f.t.x * 0.8, 1.2 + Math.random() * 1.5 * sp, f.l.z * sd * 1.6 - f.t.z * 0.8, 0.07 + Math.random() * 0.04, 0.45); }
    if (c.v > 9 && Math.random() < dt * 8) spawnSprite(starTex, f.p.x + (Math.random() - 0.5), f.p.y + 0.5, f.p.z + (Math.random() - 0.5), -f.t.x * 3, 0.3, -f.t.z * 3, 0.1, 0.35);
  }
  if (c.s < c.len) return;
  // 끝: 수레는 멈추고 오리만 물길로 퐁
  c.st = 'done';
  const S = world.samples, B = S[c.i1], vExit = Math.min(8, LEVELS[levelIdx].flow * 2 + 2);
  Object.assign(P, { x: f.p.x + B.tx * 0.3, y: f.p.y + 0.35, z: f.p.z + B.tz * 0.3, vx: B.tx * vExit, vz: B.tz * vExit, vy: 2.0, air: true, idx: c.i1, lat: 0, prog: B.d });
  if (c.water) Object.assign(P, { y: B.y, vy: 0, air: false });   // 🛝 옆에서 물길에 합류했으니 그대로 이어서 헤엄 (퐁 뛰지 않음)
  if (c.water) { Sfx.splash(1); burst(f.p.x, f.p.y + 0.2, f.p.z, 34, 3.6, 0.12, 0.8); quietToast(t('tubeSplash'), 1200); }   // 💦 첨벙! (고무배는 그 자리에 그대로 둠)
  trail.length = 0; let kb = 0;   // 따라오던 아기 오리들도 내린 자리 뒤로
  for (const b of world.babies) if (b.state === 'follow') { kb++; b.x = B.x - B.tx * kb; b.z = B.z - B.tz * kb; b.y = B.y; }
  Sfx.quack(1.3); buzz(30, 150);
}
function coasterDuckPose(u) {   // 수레에 앉은 오리: 수레와 같이 기울고, 내리막에선 날개 번쩍
  const c = world.coaster, f = coasterFrame(c, c.s), sc = duck.scale.x;
  duck.quaternion.copy(c.cart.quaternion);
  duck.position.copy(f.p).addScaledVector(f.n, (c.water ? 0.12 : 0.3) * Math.max(1, sc));   // (🛝 고무배 바닥에 앉음)
  u.bob.position.y = 0; u.bob.rotation.set(0, 0, Math.sin(elapsed * 30) * 0.03 * Math.min(1, c.v / 15));
  const up = f.t.y < -0.25;
  u.wingL.rotation.x = u.wingR.rotation.x = 0;
  u.wingL.rotation.z = up ? -1.9 - Math.sin(elapsed * 25) * 0.15 : -0.3; u.wingR.rotation.z = up ? 1.9 + Math.sin(elapsed * 25) * 0.15 : 0.3;   // 🙌 만세!
}

// ---------- 🏜️ 협곡 '떨어지는 것' 구간: 💨 바람에 쓰러지는 버섯바위 기둥 · 🪨 절벽 낙석 · 🦅 대머리수리가 떨어뜨린 뼈다귀 (구간마다 번갈아, 사막 협곡에 어울리게) ----------
// 규칙은 셋 다 같음: 오리가 갈 자리 물 위에 그림자가 생겨 커지다가 '무언가'가 떨어짐 → 맞으면 하트 ½. 어디서 떨어지는지가 눈에 보이게:
//   💨🗿 물길 옆 버섯바위 기둥: 오리가 다가오면 거센 바람(모래먼지가 물길을 가로질러 날림, 오리도 살짝 밀림) → 기둥이 삐걱 흔들리다 물길을 가로질러 쿵 쓰러져 물에 잠김 (빨리 지나가거나 기다렸다 지나감, 밑동만 남음)
//   🪨 물길 한쪽에 층층이 깎인 사암 절벽: 꼭대기 돌이 흔들 → 굴러 떨어져 중간 턱에 탁 튕기고(흙먼지) → 물길로 첨벙
//   🦅 대머리수리가 하늘 높이 빙빙 돌며 물 위에 큰 날개 그림자를 드리우다가 → 끼익! 급강하해 커다란 뼈다귀를 내던지고 다시 솟구침
const FALL_G = 18;   // 떨어지는 빠르기 (중력)
const fallDustMat = new THREE.MeshBasicMaterial({ color: 0xd9b38a, transparent: true, opacity: 0.85 });
const SAND = { a: 0xc98a5a, b: 0xb06f45, c: 0xdca172, top: 0xe3b07c };   // 사암 색 (협곡 바위·절벽과 같게)
function buildFallZone(S, group, gr, P3, i0, i1, vr) {
  const N = S.length, q0 = S[i0];
  const Z = { i0, i1, d0: q0.d, d1: S[i1].d, t: 0.4, vr, pool: [], spires: [], birds: [] };
  const sideFree = (a, b, side, uMax, hMax) => {   // 물길 바깥(옆 uMax까지, 아래로 호수까지)에 다른 물길이 지나가면 안 됨
    for (let k = Math.max(0, a); k <= Math.min(N - 1, b); k += 6) {
      const q = S[k];
      for (let j = 0; j < N; j += 2) {
        if (j > a - 40 && j < b + 40) continue;
        const o = S[j]; if (o.y > q.y + hMax + 1.5) continue;
        for (const u of [0.8, uMax * 0.55, uMax]) { const c = P3(q, side * (q.w + WALL_T + u), 0); if (Math.hypot(o.x - c.x, o.z - c.z) < o.w + 1.3) return false; }
      }
    }
    return true;
  };
  if (Z.vr === 'spire') {   // 🗿 구간을 따라 버섯바위 기둥 3개 (왼쪽·오른쪽 번갈아, 바깥 자리가 비어 있어야 함)
    let sd = gr() < 0.5 ? 1 : -1;
    for (const k of [i0 + 14, i0 + 44, i0 + 74]) { const side = [sd, -sd].find(s2 => sideFree(k - 4, k + 4, s2, 1.8, 6)); sd = -sd; if (side != null) Z.spires.push(makeSpire(S, group, gr, P3, k, side)); }
    if (Z.spires.length < 2) { for (const A of Z.spires) { group.remove(A.g); A.sh.parent && A.sh.parent.parent && A.sh.parent.parent.remove(A.sh.parent); } Z.spires = []; Z.vr = 'cliff'; }
  }
  if (Z.vr === 'cliff') {   // 🪨 구간 한쪽에 절벽
    const s0 = gr() < 0.5 ? 1 : -1, side = [s0, -s0].find(s2 => sideFree(i0 - 10, i1 + 10, s2, 3.3, 6));
    if (side == null) Z.vr = 'bird';
    else {
      Z.side = side; Z.cliff = makeCliff(S, group, gr, P3, Math.max(0, i0 - 12), Math.min(N - 1, i1 + 12), side);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: glyphTex('⚠️'), transparent: true, side: THREE.DoubleSide }));   // 낙석 주의 표지 (절벽 반대쪽 물가)
      sign.position.copy(P3(q0, -side * (q0.w + 0.6), 1.5)); sign.rotation.y = Math.atan2(q0.tx, q0.tz); group.add(sign);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), toon(0x8a5a32)); post.position.copy(P3(q0, -side * (q0.w + 0.6), 0.6)); group.add(post);
    }
  }
  if (Z.vr === 'bird') for (let k = 0; k < 2; k++) {   // 🦅 대머리수리 2마리 (번갈아 날아옴)
    const b = makeVulture(); b.visible = false; group.add(b);
    const sh = b.userData.shadow; sh.material = birdShadowMat.clone(); sh.material.transparent = true; sh.renderOrder = 3; sh.visible = false; group.add(sh);   // 물 위 날개 그림자 (빙빙 도는 게 보이게)
    Z.birds.push({ g: b, sh, on: false });
  }
  // 떨어지는 것 + 그 그림자 (한 번에 2~3개씩 연달아 떨어지니 넉넉히)
  const shGeo = new THREE.CircleGeometry(0.6, 20), rockGeo = new THREE.DodecahedronGeometry(0.34, 0), rockMat = toon(SAND.b, { flatShading: true });
  for (let k = 0; k < (Z.vr === 'spire' ? 0 : 8); k++) {
    const sh = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({ color: 0x2a1a10, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    sh.rotation.x = -Math.PI / 2; sh.renderOrder = 3; sh.visible = false; group.add(sh);
    const m = Z.vr === 'bird' ? makeBone() : new THREE.Mesh(rockGeo, rockMat); if (Z.vr === 'bird') m.scale.setScalar(1.8);   // (🦴 커다란 뼈다귀)
    m.visible = false; m.traverse(o => { if (o.isMesh) o.castShadow = true; }); group.add(m);
    Z.pool.push({ sh, m, on: false });
  }
  return Z;
}
function sandPillar(g, gr, x, z, topY, r0, r1) {   // 호수에서 솟은 사암 기둥 (층층 줄무늬)
  const H = topY - LAKE_Y + 0.4, rot = gr() * 3;
  const pil = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, H, 8), toon(SAND.a, { flatShading: true })); pil.position.set(x, topY - H / 2, z); pil.rotation.y = rot; pil.castShadow = true; g.add(pil);
  for (let j = 1; j * 0.9 < H - 0.6; j++) { const f = 1 - (j * 0.9) / H, rr = r0 + (r1 - r0) * (1 - f) + 0.04; const band = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr + 0.02, 0.14, 8), toon(j % 2 ? SAND.b : SAND.c, { flatShading: true })); band.position.set(x, topY - j * 0.9, z); band.rotation.y = rot; g.add(band); }
}
function makeSpire(S, group, gr, P3, k, side) {   // 🗿 물길 옆 버섯바위 기둥: 호수에서 솟은 밑동(그대로 남음) + 그 위 높은 줄무늬 기둥과 넓적한 머리돌(바람에 물길 쪽으로 쓰러짐)
  const q = S[k], g = new THREE.Group(); group.add(g);
  const Lp = q.w + WALL_T + 0.85, base = P3(q, side * Lp, 0), baseTop = q.y + 0.3;
  sandPillar(g, gr, base.x, base.z, baseTop, 0.72, 1.0);   // 밑동 (쓰러지지 않음, 물길 높이까지)
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.74, 0.22, 9), toon(SAND.top, { flatShading: true })); stump.position.set(base.x, baseTop + 0.05, base.z); g.add(stump);   // 밑동 윗면 (쓰러진 뒤 보이는 꺾인 자리)
  // 쓰러지는 부분: 물길 방향 틀(가로 = n, 위 = y, 앞뒤 = t) 안에서 밑동 꼭대기를 축으로 돎
  const pv = new THREE.Group(); pv.position.set(base.x, baseTop, base.z);
  pv.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(q.nx, 0, q.nz).normalize(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(q.tx, 0, q.tz).normalize()));
  g.add(pv);
  const tilt = new THREE.Group(); pv.add(tilt);   // 이 그룹을 z축으로 돌려 쓰러뜨림
  const H = 4.2, segs = [[0.0, 1.2, 0.56, 0.5], [1.2, 2.3, 0.5, 0.44], [2.3, 3.35, 0.44, 0.36]];
  segs.forEach(([y0, y1, r0, r1], j) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 8), toon(j % 2 ? SAND.c : SAND.a, { flatShading: true })); m.position.y = (y0 + y1) / 2; m.rotation.y = gr() * 3; m.castShadow = true; tilt.add(m);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r1 + 0.03, r1 + 0.05, 0.1, 8), toon(SAND.b, { flatShading: true })); band.position.y = y1 - 0.05; tilt.add(band);
  });
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.35, 8), toon(SAND.b, { flatShading: true })); neck.position.y = 3.5; tilt.add(neck);
  const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), toon(0xa9683f, { flatShading: true })); cap.scale.set(1.25, 0.7, 1.1); cap.position.y = H - 0.25; cap.rotation.y = gr() * 3; cap.castShadow = true; tilt.add(cap);   // 넓적한 머리돌 (버섯바위)
  // 쓰러질 자리 물 위 그림자 (물길 폭을 가로지르는 긴 띠)
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2 * q.w + 0.6, 1.2), new THREE.MeshBasicMaterial({ color: 0x2a1a10, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
  const shF = new THREE.Group(); shF.position.copy(P3(q, 0, 0.06)); shF.quaternion.copy(pv.quaternion); group.add(shF);
  sh.rotation.x = -Math.PI / 2; sh.renderOrder = 3; sh.visible = false; shF.add(sh);
  return { g, pv, tilt, sh, idx: k, d: q.d, y: q.y, side, Lp, H, st: 'idle', t: 0, th: 0, w: 0, hit: false, sinkY: 0 };
}
function resetSpire(A) {
  Object.assign(A, { st: 'idle', t: 0, th: 0, w: 0, hit: false, sinkY: 0 });
  A.tilt.rotation.set(0, 0, 0); A.tilt.position.set(0, 0, 0); A.tilt.visible = true; A.sh.visible = false;
}
const SPIRE = { trig: 7.0, sway: 0.6, acc: 11 };   // 오리가 이만큼 앞에 오면 바람 · 흔들리는 시간 · 쓰러지는 빠르기 (빨리 쓰러지게)
function updateSpire(A, dt, playing) {   // 💨 거센 바람 → 기둥이 삐걱 흔들 → 물길을 가로질러 쿵 쓰러짐 → 물에 잠겨 가라앉음
  if (A.st === 'idle') {
    if (playing && P.prog > A.d - SPIRE.trig && P.prog < A.d - 0.8) { A.st = 'sway'; A.t = 0; Sfx.whoosh(); Sfx.rumble(); buzz(50, 110); gimSay('gimWind'); }
    return;
  }
  if (A.st === 'gone') return;
  A.t += dt;
  const S = world.samples, q = S[A.idx], wx = -A.side * q.nx, wz = -A.side * q.nz;   // 바람 방향 = 기둥 → 물길 건너편
  if (A.st === 'sway' || A.st === 'fall') {   // 💨 바람: 모래먼지가 물길을 가로질러 날림 + 오리도 살짝 밀림
    for (let n = 0; n < 2; n++) if (Math.random() < dt * 30) { const a = (Math.random() - 0.5) * 6, o = A.side * (q.w + 1.5); spawnDrop(q.x + q.nx * o + q.tx * a, q.y + 0.3 + Math.random() * 1.8, q.z + q.nz * o + q.tz * a, wx * (5 + Math.random() * 3), 0.6, wz * (5 + Math.random() * 3), 0.04 + Math.random() * 0.03, 0.9, fallDustMat); }
    if (playing && !P.air && Math.abs(P.prog - A.d) < 6) { P.vx += wx * 1.6 * dt; P.vz += wz * 1.6 * dt; }
  }
  if (A.st === 'sway') {   // 삐걱삐걱: 물길 쪽으로 점점 크게 기울었다 돌아옴
    const k = A.t / SPIRE.sway;
    A.th = Math.max(0, Math.sin(A.t * 9) * 0.05 * k + k * 0.1);
    A.sh.visible = true; A.sh.material.opacity = 0.08 + 0.25 * k;
    if (A.t >= SPIRE.sway) { A.st = 'fall'; A.t = 0; A.w = 0.4; Sfx.tumble(); }
  } else if (A.st === 'fall') {   // 쓰러짐: 넘어갈수록 빨라짐 (거꾸로 선 진자처럼)
    A.w += (SPIRE.acc * Math.sin(A.th) + 0.9) * dt; A.th += A.w * dt;
    A.sh.material.opacity = Math.min(0.55, A.sh.material.opacity + dt * 0.8);
    if (A.th >= Math.PI / 2) {   // 쿵! 물길을 가로질러 첨벙
      A.th = Math.PI / 2; A.st = 'sink'; A.t = 0; A.sh.visible = false;
      Sfx.kerplunk(); Sfx.bump(); buzz(140, 230);
      for (let j = 0; j <= 6; j++) { const lat = A.side * (A.Lp - 0.6 - j * (A.H - 0.6) / 6); if (Math.abs(lat) > q.w + 0.2) continue; const x = q.x + q.nx * lat, z = q.z + q.nz * lat; burst(x, q.y + 0.2, z, 12, 3, 0.11, 0.6); spawnRipple(x, q.y, z, 1.3); }
      if (!A.hit && playing && !P.air && Math.abs(P.prog - A.d) < 0.6 + DUCK_R) { A.hit = true; stats.prey = (stats.prey || 0) + 1; gimHit(true); }
    }
  } else if (A.st === 'sink') {   // 물속으로 스르르 (공중에 남는 조각 없음)
    A.sinkY += dt * (0.6 + A.t * 1.6); A.tilt.position.y = -A.sinkY;   // (쓰러진 틀에선 아래로 = 물속으로)
    if (A.t > 1.5) { A.st = 'gone'; A.tilt.visible = false; }
  }
  A.tilt.rotation.z = A.side * A.th;
}
function makeCliff(S, group, gr, P3, a, b, side) {   // 🪨 층층이 깎인 사암 절벽: 물길 쪽 면에 튀어나온 턱(돌이 튕기는 곳), 위는 평평, 아래는 호수까지
  const prof = H => [[0.3, null], [0.15, 0.9], [0.0, 2.05], [0.06, 2.28], [0.42, 2.4], [0.32, 3.4], [0.55, H], [1.6, H + 0.25], [2.9, H + 0.05], [3.25, null]];   // (u 바깥쪽, 높이; null = 호수까지)
  const cols = h => h < 1.0 ? SAND.b : h < 2.3 ? 0xd39a68 : h < 3.5 ? 0xc0804f : SAND.top;
  const pos = [], col = [], idx = [], secs = [], cc = new THREE.Color();
  const ks = []; for (let k = a; k <= b; k += 3) ks.push(k); if (ks[ks.length - 1] !== b) ks.push(b);
  ks.forEach((k, si) => {
    const q = S[k], taper = Math.min(1, Math.min(si, ks.length - 1 - si) / 3), H = 4.5 + gr() * 0.7;
    const pr = prof(H).map(([u, h]) => [u + (gr() - 0.5) * 0.14, h == null ? LAKE_Y - q.y - 0.5 : 0.5 + (h - 0.5) * (0.25 + 0.75 * taper)]);
    for (const [u, h] of pr) { const p = P3(q, side * (q.w + WALL_T + u), 0); pos.push(p.x, q.y + h, p.z); cc.setHex(u > 1.0 && h > 3 ? 0xd8a86f : cols(h)); col.push(cc.r, cc.g, cc.b); }
    secs.push({ k, top: P3(q, side * (q.w + WALL_T + pr[6][0] - 0.1), pr[6][1] + 0.3), ledge: P3(q, side * (q.w + WALL_T + pr[3][0] + 0.05), pr[3][1] + 0.12), full: taper > 0.9 });
  });
  const M = prof(5).length;
  for (let s = 1; s < ks.length; s++) for (let j = 0; j < M - 1; j++) { const r0 = (s - 1) * M + j, r1 = s * M + j; idx.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1); }
  for (const [s, flip] of [[0, false], [ks.length - 1, true]]) { const o = s * M; for (let j = 1; j < M - 1; j++) { if (flip) idx.push(o, o + j + 1, o + j); else idx.push(o, o + j, o + j + 1); } }   // 양 끝 막음
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true, flatShading: true, side: THREE.DoubleSide })); m.castShadow = true; m.receiveShadow = true; group.add(m);
  const rockGeo = new THREE.DodecahedronGeometry(0.3, 0), rockMat = toon(0xa9683f, { flatShading: true });
  for (const sec of secs) if (sec.full && gr() < 0.55) {   // 꼭대기·턱 위 돌멩이 (떨어질 돌이 원래 거기 있던 것처럼)
    const r = new THREE.Mesh(rockGeo, rockMat); r.position.copy(gr() < 0.6 ? sec.top : sec.ledge); r.position.y -= 0.08; r.scale.setScalar(0.6 + gr() * 0.7); r.rotation.set(gr() * 3, gr() * 3, gr() * 3); r.castShadow = true; group.add(r);
  }
  return { m, secs };
}
function makeVulture() {   // 🦅 대머리수리: 짙은 갈색 몸·날개 + 분홍빛 대머리 + 목둘레 흰 깃털 목도리 + 옅은 갈고리 부리, 발엔 뼈다귀 (까마귀·독수리와 다른 사막 새)
  const g = makeBird('vulture'), body = g.userData.body;
  const remap = { 0x6b4423: 0x4a3324, 0x47290f: 0x231810, 0xf7f3ea: 0xe8a596, 0xf2b705: 0xd9cba8 };
  g.traverse(o => { if (o.isMesh && o.material && o.material.isMeshToonMaterial && remap[o.material.color.getHex()] != null) o.material = toon(remap[o.material.color.getHex()]); });
  body.traverse(o => { if (o.isMesh && o.geometry.type === 'BoxGeometry' && o.position.z > 0.7) o.material = toon(0x2e2016); });   // 꼬리는 짙게 (대머리 색이 꼬리까지 묻지 않게)
  const ruff = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.09, 8, 16), toon(0xf1e6d4)); ruff.position.set(0, 0.1, -0.46); ruff.rotation.x = 1.25; body.add(ruff);   // 목둘레 흰 깃털
  g.scale.setScalar(0.95); g.rotation.order = 'YXZ';
  const bone = makeBone(); bone.scale.setScalar(2.0); bone.position.set(0, -0.62, 0.05); body.add(bone); g.userData.fish = bone;
  return g;
}
function makeBone() {   // 🦴 뼈다귀 (가운데 막대 + 양 끝 둥근 마디 두 개씩)
  const b = new THREE.Group(), mat = toon(0xf3ead6);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.46, 8), mat); shaft.rotation.z = Math.PI / 2; b.add(shaft);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat); k.position.set(sx * 0.25, 0, sz * 0.05); b.add(k); }
  return b;
}
const VUL = { TC: 1.4, TD: 0.7, hR: 3.2, vb: 6.5, rc: 2.2, w: 2.4 };   // 🦅 빙빙 도는 시간 · 급강하 시간 · 내던지는 높이 · 빠르기 · 원 반지름 · 도는 빠르기
function vulShadow(B, wy) {   // 🦅 물 위 날개 그림자: 새 바로 아래, 낮게 날수록 진하고 작게
  const h = B.g.position.y - wy, sh = B.sh, k = clamp(1 - (h - 2) / 6, 0.3, 1);
  sh.position.set(B.g.position.x, wy + 0.04, B.g.position.z); sh.rotation.y = B.g.rotation.y; sh.scale.set(2.6 * (1.4 - k * 0.4), 1.6 * (1.4 - k * 0.4), 1); sh.material.opacity = 0.18 + 0.3 * k;
}
function resetFallZone(Z) {
  Z.t = 0.4;
  for (const r of Z.pool) { r.on = false; r.sh.visible = false; r.m.visible = false; }
  for (const A of Z.spires) resetSpire(A);
  for (const b of Z.birds) { b.on = false; b.g.visible = false; b.sh.visible = false; }
}
function spawnFallVolley(Z) {   // 오리가 갈 자리 조금 앞에 1~3개를 연달아. 떨어뜨릴 게 없으면 false
  const S = world.samples, s0 = S[P.idx], va = Math.max(1.5, P.vx * s0.tx + P.vz * s0.tz);
  const free = () => Z.pool.find(o => !o.on);
  const waterAt = (i, lat) => { const q = S[i]; return { x: q.x + q.nx * lat, y: q.y + (q.bank || 0) * lat, z: q.z + q.nz * lat }; };
  const bird = Z.vr === 'bird', Tl = bird ? VUL.TC + VUL.TD + Math.sqrt(2 * VUL.hR / FALL_G) : 1.2;
  const ahead = va * Tl * 0.95 + 0.4 + Math.random() * 2.6;
  const n = bird ? 1 : Math.random() < 0.25 ? 1 : Math.random() < 0.55 ? 2 : 3;   // (🦅 한 번에 한 마리가 크게)
  const i0 = P.idx + Math.round(ahead / 0.25), l0 = P.lat + (Math.random() - 0.5) * 0.9;
  let dl = 0;
  for (let j = 0; j < n; j++) {
    const r = free(); if (!r) break;
    const B = bird && Z.birds.find(o => !o.on); if (bird && !B) break;
    const i = clamp(i0 + (j ? Math.round((Math.random() - 0.4) * 12) : 0), Z.i0, Math.min(S.length - 1, Z.i1 + 40)), q = S[i];
    const lat = clamp(l0 + (j ? (j % 2 ? 1 : -1) * (0.8 + Math.random() * 0.5) : 0), -q.w + 0.45, q.w - 0.45), W = waterAt(i, lat);
    if (j) dl += bird ? 0.5 + Math.random() * 0.4 : 0.18 + Math.random() * 0.57;
    Object.assign(r, { on: true, t: -dl, x: W.x, y: W.y, z: W.z, idx: i, landed: false, post: 0, rad: bird ? 0.42 : 0.55, said: false });
    if (!bird) {   // 🪨 절벽: 그 자리에서 가장 가까운 절벽 마디의 꼭대기 → 턱 → 물
      let sec = Z.cliff.secs[0]; for (const c of Z.cliff.secs) if (Math.abs(c.k - i) < Math.abs(sec.k - i)) sec = c;
      Object.assign(r, { kind: 'rock', T: 1.15 + Math.random() * 0.25, top: sec.top.clone(), ledge: sec.ledge.clone(), bounced: false });
    } else {   // 🦅 대머리수리: 뛰어들 자리 뒤 하늘 높이 빙빙 → 급강하 → 그 빠르기 그대로 뼈다귀를 내던져 정확히 그림자 자리에
      const sd = Math.random() < 0.5 ? 1 : -1, dir = new THREE.Vector3(q.nx * sd + q.tx * 0.7, 0, q.nz * sd + q.tz * 0.7).normalize(), tf = Math.sqrt(2 * VUL.hR / FALL_G);
      const rel = new THREE.Vector3(W.x, W.y + VUL.hR, W.z).addScaledVector(dir, -VUL.vb * tf), O = rel.clone().addScaledVector(dir, -4.5); O.y = W.y + 6.5;
      Object.assign(r, { kind: 'bone', T: VUL.TC + VUL.TD + tf, bird: B, dir, rel, O, a0: Math.random() * 6.28, cried: false, dived: false, pc: null });
      B.on = true; B.g.visible = true; B.g.userData.fish.visible = true; B.sh.visible = true; meet('vulture', 1);
    }
  }
  return true;
}
function updateFallZone(Z, dt, playing) {
  const S = world.samples;
  for (const A of Z.spires) updateSpire(A, dt, playing);   // 💨🗿 바람에 기둥이 쓰러짐 (따로 떨어뜨리지 않음)
  if (Z.vr === 'spire') return;
  const inZ = playing && P.prog > Z.d0 - 2 && P.prog < Z.d1;
  if (inZ) { Z.t -= dt; if (Z.t <= 0) { Z.t = 0.7 + Math.random() * 1.1; if (spawnFallVolley(Z)) gimSay(Z.vr === 'bird' ? 'gimBird' : 'gimRock'); } }
  for (const r of Z.pool) {
    if (!r.on) continue;
    r.t += dt;
    if (r.t < 0) continue;   // 연달아 떨어지는 다음 것: 차례를 기다림
    const k = r.kind === 'bone' ? clamp((r.t - VUL.TC) / (r.T - VUL.TC), 0, 1) : Math.min(1, r.t / r.T), shOn = r.kind !== 'bone' || r.t > VUL.TC;   // (🦅 그림자는 급강하할 때부터)
    r.sh.visible = shOn && !r.landed; r.sh.position.set(r.x, r.y + 0.05, r.z); r.sh.scale.setScalar(0.3 + 0.7 * k); r.sh.material.opacity = 0.12 + 0.38 * k;
    if (!r.landed) {
      if (r.kind === 'rock') {
        const t = r.t; r.m.visible = true;
        if (t < 0.28) { r.m.position.set(r.top.x + Math.sin(t * 50) * 0.04, r.top.y, r.top.z); r.m.rotation.set(0, 0, Math.sin(t * 40) * 0.15); }   // 꼭대기에서 흔들
        else if (t < 0.56) {   // 턱으로 굴러 떨어짐
          if (!r.said) { r.said = true; Sfx.tumble(); }
          const f = (t - 0.28) / 0.28; r.m.position.set(lerp(r.top.x, r.ledge.x, f), r.top.y + (r.ledge.y - r.top.y) * f * f, lerp(r.top.z, r.ledge.z, f)); r.m.rotation.set(t * 9, t * 5, 0);
        } else {   // 탁! 턱에서 튕겨 물길로 포물선
          if (!r.bounced) { r.bounced = true; Sfx.tumble(); for (let j = 0; j < 10; j++) spawnDrop(r.ledge.x, r.ledge.y + 0.1, r.ledge.z, (Math.random() - 0.5) * 1.6, 0.6 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6, 0.06 + Math.random() * 0.05, 0.6, fallDustMat); }
          const f = clamp((t - 0.56) / (r.T - 0.56), 0, 1), arc = 4 * f * (1 - f) * 0.7;
          r.m.position.set(lerp(r.ledge.x, r.x, f), lerp(r.ledge.y, r.y, f * f) + arc, lerp(r.ledge.z, r.z, f)); r.m.rotation.set(t * 11, t * 7, 0);
        }
      } else {   // 🦅 대머리수리 + 뼈다귀
        const B = r.bird, bt = r.t, wings = B.g.userData.wings;
        if (bt < VUL.TC) {   // 빙빙: 큰 원을 천천히, 날개는 활짝 펴고 몸은 안쪽으로 기울임
          const a = r.a0 + bt * VUL.w; B.g.position.set(r.O.x + Math.cos(a) * VUL.rc, r.O.y + Math.sin(bt * 2) * 0.12, r.O.z + Math.sin(a) * VUL.rc);
          B.g.rotation.set(0, Math.atan2(Math.sin(a), -Math.cos(a)), 0.38);
          for (const wg of wings) wg.pv.rotation.z = wg.sx * (0.14 + Math.sin(elapsed * 2.2) * 0.06);
          if (!r.cried && bt > 0.1) { r.cried = true; Sfx.gull(0.5); }
          r.pc = B.g.position.clone();
        } else if (bt < VUL.TC + VUL.TD) {   // 끼익! 급강하: 날개를 접고 머리부터
          if (!r.dived) { r.dived = true; Sfx.whoosh(); Sfx.gull(0.6); }
          const f = (bt - VUL.TC) / VUL.TD, e = f * f * (3 - 2 * f), to = r.rel.clone().sub(r.pc);
          B.g.position.copy(r.pc).addScaledVector(to, e);
          B.g.rotation.set(-0.55 * Math.sin(Math.PI * Math.min(1, f * 1.2)), Math.atan2(-to.x, -to.z), 0);
          for (const wg of wings) wg.pv.rotation.z = wg.sx * -0.55;
        } else {   // 휙 내던지고 날개를 퍼덕이며 다시 솟구침
          const ct = bt - VUL.TC - VUL.TD; B.g.userData.fish.visible = false;
          B.g.position.copy(r.rel).addScaledVector(r.dir, VUL.vb * ct); B.g.position.y += ct * 3;
          B.g.rotation.set(0.35, Math.atan2(-r.dir.x, -r.dir.z), 0);
          for (const wg of wings) wg.pv.rotation.z = wg.sx * (0.15 + Math.sin(elapsed * 11) * 0.75);
          r.m.visible = true; r.m.position.copy(r.rel).addScaledVector(r.dir, VUL.vb * ct); r.m.position.y = r.rel.y - 0.5 * FALL_G * ct * ct;
          r.m.rotation.set(0, Math.atan2(-r.dir.x, -r.dir.z), ct * 11);   // 빙글빙글
        }
        vulShadow(B, r.y);
      }
      if (r.t >= r.T) {   // 첨벙!
        r.landed = true; r.post = 0; r.m.visible = true; r.m.position.set(r.x, r.y, r.z); r.sh.visible = false;
        if (r.kind === 'bone') { Sfx.splash(0.5); burst(r.x, r.y + 0.15, r.z, 14, 2.2, 0.08, 0.5); }
        else { Sfx.kerplunk(); burst(r.x, r.y + 0.2, r.z, 22, 3, 0.11, 0.6); }
        spawnRipple(r.x, r.y, r.z, 1.2);
        if (Math.abs(r.idx - P.idx) < 10 && !P.air && (P.x - r.x) ** 2 + (P.z - r.z) ** 2 < (r.rad + DUCK_R) ** 2 && playing) { stats.prey = (stats.prey || 0) + 1; gimHit(true); if (hearts > 0) quietToast(t('gimRockHit', hearts), 1500); }
      }
    } else {   // 떨어진 뒤: 🪨 바로 가라앉음 · 🦴 잠깐 둥둥 떴다가 가라앉음
      r.post += dt; const pt = r.post;
      if (r.kind === 'bone') {
        const B = r.bird; B.g.position.addScaledVector(r.dir, VUL.vb * dt); B.g.position.y += dt * 3;
        for (const wg of B.g.userData.wings) wg.pv.rotation.z = wg.sx * (0.15 + Math.sin(elapsed * 11) * 0.75);
        vulShadow(B, r.y);
        r.m.position.set(r.x, r.y + 0.04 + Math.sin(pt * 4) * 0.03 - Math.max(0, pt - 1.0) * 0.5, r.z); r.m.rotation.y += dt * 0.5;
        if (pt > 1.8) { r.on = false; r.m.visible = false; B.on = false; B.g.visible = false; B.sh.visible = false; }
      } else {
        r.m.position.y -= dt * 2;
        if (pt > 0.5) { r.on = false; r.m.visible = false; }
      }
    }
  }
}

// ---------- 🧩 환경별 고유 장치 ----------
function resetGimmicks() {
  const G = world && world.gim; if (!G) return;
  for (const it of G.list) {
    if (G.kind === 'web') { it.isTorn = false; it.web.visible = true; it.torn.visible = false; it.web.scale.set(1, 1, 1); it.spider.position.y = 0.95; }
    if (G.kind === 'tramp') it.sq = 0;
    if (G.kind === 'rockfall') resetFallZone(it);
    if (G.kind === 'boulder') { it.ph = -1; it.t0 = null; for (const b of it.ms) b.hitT = -9; }
  }
  G.said = {};
}
function gimSay(key) { const G = world.gim; if (!G.said || G.said === true) G.said = {}; if (G.said[key]) return; G.said[key] = true; showToast(t(key), 1800); }   // (안내마다 레벨에서 한 번씩)
// physicsStep 에서 (물 위에 있을 때): 꽃을 밟으면 튀어 오르고, 거미줄에 닿으면 걸림. true 면 이번 단계는 끝
function gimPhysics(s) {
  const G = world.gim; if (!G || !G.kind) return false;
  if (G.kind === 'tramp') for (const it of G.list) {
    if (Math.abs(it.idx - P.idx) > 8) continue;
    if ((P.x - it.x) ** 2 + (P.z - it.z) ** 2 > (it.R + DUCK_R * 0.3) ** 2 || Math.abs(P.y - it.y) > 0.6) continue;
    const va = P.vx * s.tx + P.vz * s.tz, vl = P.vx * s.nx + P.vz * s.nz, vf = Math.max(it.vF, va);
    P.vx = s.tx * vf + s.nx * vl * 0.4; P.vz = s.tz * vf + s.nz * vl * 0.4;
    P.air = true; P.vy = it.VY; P.y = it.y + 0.05; it.sq = 1;
    Sfx.boing(); setTimeout(() => Sfx.quack(1.5), 80); buzz(35, 170); burst(it.x, it.y + 0.3, it.z, 12, 2.2, 0.08, 0.5);
    // (🌸 트램펄린은 보면 알아서 따로 안내하지 않음)
    return true;
  }
  if (G.kind === 'web') for (const it of G.list) {
    if (it.isTorn || Math.abs(it.idx - P.idx) > 2 || P.prog < it.d - 0.15 || P.prog > it.d + 0.4) continue;
    if (P.lat < it.lo - DUCK_R * 0.15 || P.lat > it.hi + DUCK_R * 0.15) continue;
    P.web = { it, n: 0, last: 0, t: 0 }; P.vx = P.vz = 0; P.boostT = 0;
    Sfx.bump(); Sfx.quack(1.6); buzz(60, 160);
    showToast(t('webToast'), 1800);
    return true;
  }
  return false;
}
const WEB_SHAKES = 6;   // 좌우로 이만큼 흔들면 끊어짐
function webStep(dt) {   // 🕸️ 거미줄에 걸림: 조이스틱을 좌우로 흔들면 끊고 나감 (5초 지나면 저절로)
  const W = P.web, it = W.it, S = world.samples, s = S[it.idx];
  W.t += dt;
  const hold = -0.18, x = s.x + s.tx * hold + s.nx * P.lat, z = s.z + s.tz * hold + s.nz * P.lat;
  P.x += (x - P.x) * damp(12, dt); P.z += (z - P.z) * damp(12, dt); P.vx = P.vz = 0; P.y = s.y;
  const sx = input.x > 0.5 ? 1 : input.x < -0.5 ? -1 : 0;
  if (sx && sx !== W.last) {
    W.last = sx; W.n++;
    Sfx.stretch(W.n / WEB_SHAKES); buzz(14, 90 + W.n * 20);
    it.web.scale.set(1 + 0.08 * sx, 1, 1);
    burst(P.x + s.tx * 0.3, P.y + 0.6, P.z + s.tz * 0.3, 3, 1, 0.04, 0.3);
  }
  it.web.scale.x += (1 - it.web.scale.x) * damp(10, dt);
  if (W.n >= WEB_SHAKES || W.t > 5) {
    it.isTorn = true; it.web.visible = false; it.torn.visible = true; P.web = null;   // (나뭇가지는 그대로, 찢어진 가닥만 늘어짐)
    const f = LEVELS[levelIdx].flow * 1.3; P.vx = s.tx * f; P.vz = s.tz * f;
    Sfx.whoosh(); Sfx.quack(1.4); buzz(40, 200);
    for (let k = 0; k < 14; k++) spawnSprite(starTex, P.x + s.tx * 0.3, P.y + 0.7, P.z + s.tz * 0.3, (Math.random() - 0.5) * 3, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 3, 0.12, 0.5);
    quietToast(t('webFree'), 900);
  }
}
function gimHit(halfHeart) {   // 바위·낙석에 맞음
  Sfx.bump(); hitFlash(); buzz(140, 240); burst(P.x, P.y + 0.4, P.z, 18, 2.6, 0.1, 0.6);
  if (!halfHeart) return;
  if (shieldT > 0) { quietToast(t('lurkBlock'), 1400); return; }
  hearts = Math.max(0, hearts - 0.5); updateHeartsHud(true);
  if (hearts <= 0) { P.fallIdx = P.idx; outOfHearts(); }
}
function updateGimmicks(dt) {
  const G = world && world.gim; if (!G || !G.kind || state === 'paused') return;
  const S = world.samples, playing = state === 'playing', live = playing || state === 'countdown' || state === 'falling' || state === 'respawning';
  if (G.kind === 'tramp') for (const it of G.list) {
    it.sq = Math.max(0, it.sq - dt * 2.2);
    const b = it.sq > 0 ? Math.sin((1 - it.sq) * Math.PI * 3) * it.sq : 0;
    it.top.scale.set(1 + b * 0.25, 1 - b * 0.6, 1 + b * 0.25); it.top.rotation.y += dt * 0.4;
    it.g.position.y = it.y + Math.sin(elapsed * 2 + it.idx) * 0.03;
  }
  if (G.kind === 'boulder') for (const it of G.list) {
    // 한 주기: [기다림] → 꼭대기에서 흔들흔들(0.7초) → 하나씩 0.55초 간격으로 굴러 내려와 물길을 가로지름 → 반대쪽 난간 너머로 떨어짐
    // 오리가 다가오면(앞 2~12칸) 꼭대기에서 흔들흔들(0.6초) → 하나씩 0.55초 간격으로 굴러 내려와 오리 앞을 가로지름. 오리가 아직 앞에 있으면 또 굴러옴
    const q = it.q, SL = it.SL, Tr = 1.6, WOB = 0.6, near = Math.abs(it.d - P.prog) < 40, rel = it.d - P.prog;
    const seqT = WOB + it.ms[it.ms.length - 1].dl + Tr + 0.9, canGo = live && state !== 'countdown' && rel > 2 && rel < 12;
    if (it.t0 != null && elapsed - it.t0 > seqT) it.t0 = null;
    if (it.t0 == null && canGo) {
      it.t0 = elapsed;
      Sfx.rumble(); setTimeout(() => Sfx.rumble(), 450); const c = q.w + SL.out - 0.6; burst(q.x + q.nx * it.side * c, q.y + SL.hOut + 0.3, q.z + q.nz * it.side * c, 14, 1.8, 0.12, 0.6);
      gimSay('gimBoulder');
    }
    const ph0 = it.t0 == null ? -1 : elapsed - it.t0 - WOB;   // 굴러 내려오기 시작한 뒤 시간 (흔들리는 동안은 음수)
    const u0 = q.w + SL.out - 0.6, uE = -(q.w + 0.9), D = u0 - uE, T = new THREE.Vector3(q.tx, 0, q.tz).normalize();
    const hAt = u => u > q.w + SL.in ? SL.hIn + (SL.hOut - SL.hIn) * (u - q.w - SL.in) / (SL.out - SL.in)   // 비탈 위
      : Math.abs(u) > q.w - 0.15 ? Math.min(1, (Math.abs(u) - (q.w - 0.15)) / 0.45) * (WALL_H + 0.08) : 0;   // 난간 넘기 / 물 위
    for (const b of it.ms) {
      const R = it.R * b.m.scale.x, ph = it.t0 == null ? -9 : ph0 - b.dl, wob = it.t0 != null && ph < 0, roll = ph >= 0 && ph < Tr, fall = ph >= Tr && ph < Tr + 0.9;
      b.m.visible = near && (ph < 0 || roll || fall);   // (기다릴 땐 꼭대기에 얌전히 앉아 있음)
      if (!b.m.visible) continue;
      let u, y;
      if (!roll && !fall) { u = u0; y = q.y + SL.hOut + R; }
      else if (roll) { const k = ph / Tr, e = k * k * 0.45 + k * 0.55; u = u0 - D * e; y = q.y + hAt(u) + R; }   // 비탈에서 점점 빨라짐
      else { const tf = ph - Tr; u = uE - tf * 2.2; y = q.y + (WALL_H + 0.08) + R - tf * tf * 14; }
      const lat = it.side * u;
      b.m.position.set(q.x + q.nx * lat, y, q.z + q.nz * lat).addScaledVector(T, b.a);
      if (wob) b.m.position.addScaledVector(new THREE.Vector3(q.nx, 0, q.nz), Math.sin(elapsed * 40 + b.a * 3) * 0.1 * it.side);
      b.m.rotation.set(0, 0, 0); b.m.rotateOnWorldAxis(T, it.side * (u0 - u) / R);
      if (roll && Math.random() < dt * 14) {
        if (Math.abs(lat) < q.w) spawnDrop(b.m.position.x, q.y + 0.05, b.m.position.z, (Math.random() - 0.5) * 1.5, 1 + Math.random(), (Math.random() - 0.5) * 1.5, 0.07, 0.4);
        else burst(b.m.position.x, y - R + 0.05, b.m.position.z, 1, 0.6, 0.08, 0.4);   // 비탈 흙먼지
      }
      const inWater = roll && Math.abs(lat) < q.w + 0.1;
      if (playing && inWater && !P.air && !P.web && elapsed - b.hitT > 1 && Math.abs(P.prog - (it.d + b.a)) < R + 0.35 && Math.abs(P.lat - lat) < R + DUCK_R) {
        b.hitT = elapsed; stats.bumps = (stats.bumps || 0) + 1;
        const va = P.vx * q.tx + P.vz * q.tz;   // 바위가 굴러가는 쪽으로 툭 밀림 + 앞으로 가던 속도 절반
        P.vx -= q.tx * va * 0.5 - q.nx * -it.side * 3.2; P.vz -= q.tz * va * 0.5 - q.nz * -it.side * 3.2; P.boostT = 0; P.bumpT = BUMP_T;
        gimHit(false); quietToast(t('gimBoulderHit'), 1200);
      }
    }
  }
  if (G.kind === 'rockfall') for (const Z of G.list) updateFallZone(Z, dt, playing);   // 🌴🪨🐦
  if (G.kind === 'web') for (const it of G.list) {   // 🕷️ 실에 매달려 오르락내리락 · 줄이 끊기면 가지로 후다닥
    const sp = it.spider, top = it.H - 0.1;
    const want = it.isTorn ? top : 0.9 + Math.sin(elapsed * 1.3 + it.idx) * 0.14;
    sp.position.y += (want - sp.position.y) * damp(it.isTorn ? 6 : 3, dt);
    sp.rotation.z = Math.sin(elapsed * 2 + it.idx) * 0.15;
    const len = Math.max(0.02, top + 0.1 - sp.position.y - 0.1);
    it.thread.scale.y = len; it.thread.position.set(it.sx, sp.position.y + 0.1 + len / 2, 0.03);
  }
  if (G.kind === 'ice') for (const it of G.list) {   // 🧊 끝의 얼음 조각들이 물 위에서 살짝 들썩
    if (!it.fm || Math.abs(P.prog - (it.d0 + it.d1) / 2) > 40) continue;
    const pa = it.fm.geometry.attributes.position;
    for (const f of it.floes) { const y = f.y + Math.sin(elapsed * 1.6 + f.ph) * 0.02; for (let k = 0; k < f.n; k++) pa.setY(f.base + k, y); }
    pa.needsUpdate = true;
  }
  if (G.kind === 'ice' && playing && !P.air) {
    const s = S[P.idx];
    if (s.ice) {
      if (!P.onIce) { P.onIce = true; gimSay('gimIce'); Sfx.whoosh(); }
      const sp = Math.hypot(P.vx, P.vz);
      if (Math.random() < dt * 10 * Math.min(1, sp / 3)) spawnSprite(starTex, P.x + (Math.random() - 0.5) * 0.5, P.y + 0.08, P.z + (Math.random() - 0.5) * 0.5, 0, 0.4, 0, 0.1, 0.4);   // 반짝 얼음 가루
    } else P.onIce = false;
  }
}

// ---------- 👹 10단위 보스 ----------
// 뒷부분에 들어서면 보스가 오리 바로 뒤에서 나타나(물속에서 솟구침 / 하늘에서 내리꽂음 / 물이 불어남) 쫓아옴.
// 느리면 따라잡혀 덮침(하트 1개 + 앞으로 튕겨 나감). 결승선까지 도망치면 따돌림.
// 벽처럼 생긴 보스(홍수·바위·눈사태)는 지나가는 장애물을 휩쓸어 날려 버리고, 물속 보스(메기·악어)는 장애물 밑으로 잠수해서 지나감
// 루프·깔때기·공터·기차·분수·거미줄·롤러코스터 중엔 공격 안 함
const WAKE_N = 26, WAKE_STEP = 0.32;   // 🌊 물속 보스 V자 물살: 마디 수 · 마디 간격
const BOSS_ICON = { catfish: '🐟', flood: '🌊', boulder: '🪨', eagle: '🦅', croc: '🐊', avalanche: '❄️', glacier: '🧊' };
const BOSS_GAP0 = 4.5, BOSS_BAND = 8, BOSS_FLIP_T = 0.75;   // (BOSS_FLIP_T: 받혀서 붕 뜬 오리가 한 바퀴 도는 시간)
const BOSS_SNOUT = 0.75;   // 🐟🐊 물속 보스: 보스 위치에서 주둥이 끝까지 (몸은 그 뒤로 길게)
const GLACIER_FRONT = 1.15;   // 🧊 빙하 앞 끝 ~ 보스 위치 거리 (몸이 커도 덮치는 거리는 다른 보스와 같게)   // 나타나는 거리 · 이보다 멀어지면 따라붙음
function makeBossVisual(kind, w) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); g.userData.body = body;
  if (kind === 'catfish' || kind === 'croc') {
    const m = makeLurker(kind); body.add(m);
    const box = new THREE.Box3().setFromObject(m), sx = box.max.x - box.min.x || 1;
    const want = kind === 'croc' ? w * 1.25 : w * 1.45;   // 물길 폭 안에 들어가게 (악어는 몸통 폭이 물길의 60% 쯤)
    m.scale.multiplyScalar(want / sx); g.userData.model = m;
    // 긴 몸은 뒤로: 주둥이 끝이 보스 위치 바로 앞(SNOUT)에 오게 (예전엔 몸 가운데가 보스 위치라 머리가 오리 앞까지 튀어나와 오리가 등에 올라탄 것처럼 보였음)
    const b2 = new THREE.Box3().setFromObject(m); m.position.z += -BOSS_SNOUT - b2.min.z; g.userData.len = b2.max.z - b2.min.z;
  } else if (kind === 'eagle') {   // 🦅 대왕 매: 청회색 등 · 크림색 가슴과 얼굴 · 노란 테 두른 매서운 눈 · 눈 밑 검은 '콧수염' 무늬 · 끝이 노란 짙은 갈고리 부리 · 뾰족한 날개 끝 · 노란 발과 검은 발톱
    const m = makeBird('crow'), bd2 = m.userData.body;
    const remap = { 0x1c1a24: 0x5b6775, 0x0b0b0e: 0x2b3038, 0x2a2633: 0xf1e9da, 0x2a2a30: 0x34363c };
    const drop = [];
    m.traverse(o => {
      if (!o.isMesh || !o.material || !o.material.color) return;
      const h = o.material.color.getHex();
      if (o.material.isMeshBasicMaterial) {   // 빨간 눈 → 노란 매 눈
        if (h === 0xff3b1f) { o.material = o.material.clone(); o.material.color.setHex(0xffd21a); }
        else if (h === 0xff2a1a) { o.material = o.material.clone(); o.material.color.setHex(0xffc400); o.material.opacity = 0.25; }
        else if (h === 0x1a0000) o.scale.set(0.03, 0.032, 0.02);   // 둥글고 큰 검은 눈동자
        return;
      }
      if (o.geometry && o.geometry.type === 'ConeGeometry' && o.parent === bd2 && o.position.y > 0.35) { drop.push(o); return; }   // 까마귀 머리 위 뾰족 깃털은 없앰
      if (remap[h] != null) { o.material = o.material.clone(); o.material.color.setHex(remap[h]); }
    });
    for (const o of drop) o.parent.remove(o);
    bd2.traverse(o => { if (o.isMesh && o.geometry.type === 'CylinderGeometry' && o.position.y < -0.2) o.visible = false; });   // (원래 짧은 다리는 숨기고 아래에서 새로)
    const cream = toon(0xf1e9da), slate = toon(0x2b3038), yellow = toon(0xf5c518), talonM = toon(0x1f1f22);
    addOutlined(bd2, sph, cream, V(0, -0.09, -0.32), V(0.27, 0.2, 0.42), false);   // 가슴
    for (let k = 0; k < 6; k++) { const sp = new THREE.Mesh(sphLow, slate); sp.scale.set(0.05, 0.02, 0.03); sp.position.set((k % 3 - 1) * 0.1, -0.12 - Math.floor(k / 3) * 0.07, -0.62 + Math.floor(k / 3) * 0.08); bd2.add(sp); }   // 가슴 무늬
    for (const sx of [-1, 1]) {
      const mal = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), slate); mal.position.set(sx * 0.16, 0.12, -0.84); mal.rotation.z = sx * 0.15; bd2.add(mal);   // 눈 밑 검은 무늬
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.32, 6), yellow); leg.position.set(sx * 0.12, -0.34, 0.05); bd2.add(leg);
      for (let k = 0; k < 3; k++) { const tl = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.14, 5), talonM); tl.position.set(sx * 0.12 + (k - 1) * 0.04, -0.5, 0); tl.rotation.x = Math.PI * 0.85; bd2.add(tl); }
    }
    const cere = new THREE.Mesh(sphLow, yellow); cere.scale.set(0.07, 0.05, 0.06); cere.position.set(0, 0.13, -0.9); bd2.add(cere);   // 부리 뿌리 노란 부분
    for (const wg of m.userData.wings) {   // 날개: 청회색 + 날개 끝을 길고 뾰족하게 (매 날개)
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 4), slate); tip.rotation.z = -wg.sx * Math.PI / 2; tip.scale.set(1, 1, 0.3); tip.position.set(wg.sx * 1.55, 0, 0.12); wg.pv.add(tip);
    }
    m.scale.setScalar(1.9); body.add(m); g.userData.model = m;   // (오리보다 훨씬 크지만 하늘을 다 덮진 않게)
    const sh = m.userData.shadow; sh.material = birdShadowMat.clone(); sh.renderOrder = 3; g.add(sh); g.userData.shadow = sh;   // 날개 편 매 모양 그림자
  } else if (kind === 'boulder') {
    const R = clamp(w * 0.62, 0.75, 1.25), m = new THREE.Mesh(new THREE.DodecahedronGeometry(R, 1), toon(0x8f8577)); m.castShadow = true; body.add(m); g.userData.R = R;
    for (let k = 0; k < 6; k++) { const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), toon(0x6f675c)); const a = k * 1.1; c.position.set(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, (k % 3 - 1) * 0.35); m.add(c); }   // 울퉁불퉁
    g.userData.wall = true;
  } else if (kind === 'glacier') {   // 🧊 거대 빙산 (얼굴 없음)
    // 🏔️ 물길을 꽉 채운 채 떠밀려 오는 길쭉한 빙산 (장난감 같은 뾰족 왕관 대신 진짜 빙산처럼)
    //   · 몸통 하나: 둥글게 각진 덩어리 → 위는 평평한 눈 덮인 고원 + 뒤쪽에 비바람에 깎인 둥근 봉우리 둘, 앞은 비스듬히 깎인 뱃머리
    //   · 색은 높이로: 눈(흰색) → 옅은 하늘색 얼음(겹겹이 쌓인 줄무늬) → 물 밑은 짙은 청록
    const hw = clamp(w * 0.9, 1.2, 1.9), L = hw * 2.7, H = hw * 0.95, KEEL = hw * 0.85;
    g.userData.R = H * 0.9; g.userData.L = L; g.userData.H = H;
    const nz = (x, y, z, s) => Math.sin(x * 3.1 + s) * Math.sin(y * 2.7 + s * 1.7) * Math.sin(z * 2.3 + s * 0.6) + 0.5 * Math.sin(x * 7.3 + z * 5.1 + s * 2.3) * Math.sin(y * 6.1 - s);   // 매끄러운 울퉁불퉁 (같은 자리 꼭짓점은 같은 값 → 틈 없음)
    const peak = (x, z, px, pz, r) => Math.exp(-((x - px) ** 2 + (z - pz) ** 2) / (r * r));
    const sq = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
    const geo = new THREE.IcosahedronGeometry(1, 4), pa = geo.attributes.position, col = new Float32Array(pa.count * 3), c3 = new THREE.Color();
    const cSnow = new THREE.Color(0xf6fbff), cIce = new THREE.Color(0xbfe6f7), cBand = new THREE.Color(0x9ed3ee), cDeep = new THREE.Color(0x2f86b8), cKeel = new THREE.Color(0x1d5f8f);
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
      const sx = sq(x, 0.55), sz = sq(z, 0.7);   // 둥근 공 → 둥글게 각진 덩어리
      const bow = Math.max(0, -sz);   // 앞쪽(-z): 뱃머리처럼 좁고 낮게
      let X = sx * hw * (1 - 0.32 * bow * bow), Z = sz * L / 2, Y;
      if (y > 0) {
        const top = H * (1 - 0.45 * bow * bow);
        Y = top * Math.min(1, sq(y, 0.45) * 1.25);   // 위는 평평한 고원
        Y += H * (0.75 * peak(sx, sz, -0.25, 0.45, 0.42) + 0.45 * peak(sx, sz, 0.42, 0.05, 0.32)) * Math.pow(y, 1.5);   // 봉우리: 뒤쪽 큰 것 + 옆 작은 것 (고원 위에서만)
      } else Y = sq(y, 0.8) * KEEL * (1 - 0.3 * bow);
      const n = nz(x, y, z, 1.3) * hw * 0.07;   // 깎이고 녹은 자국
      X += x * n; Y += (y > 0 ? 0.6 : 1) * y * n; Z += z * n;
      pa.setXYZ(i, X, Y, Z);
      const hy = Y / H;   // 색: 높이로 (물높이 = 0)
      if (Y < -0.05) c3.copy(cDeep).lerp(cKeel, clamp(-Y / KEEL, 0, 1));
      else if (hy > 0.82 + 0.06 * nz(x, 0, z, 4)) c3.copy(cSnow).lerp(cIce, nz(x * 1.7, 0.3, z * 1.9, 9) > 0.35 ? 0.55 : 0);   // 눈 덮인 위 (군데군데 눈이 녹아 얼음이 드러남)
      else { c3.copy(cIce).lerp(cBand, Math.sin(hy * 26 + nz(x, 0, z, 7) * 2) > 0.55 ? 0.8 : 0); c3.lerp(cDeep, clamp(0.25 - hy, 0, 0.25) * 1.4); }   // 겹겹이 쌓인 얼음 줄무늬 · 물가는 살짝 푸르게
      col[i * 3] = c3.r; col[i * 3 + 1] = c3.g; col[i * 3 + 2] = c3.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const hull = new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true, flatShading: true }));
    hull.position.z = L / 2; hull.castShadow = true; body.add(hull);   // 몸통 앞 끝이 body 의 z = 0 (updateBoss 가 body 를 GLACIER_FRONT 만큼 앞에 둠)
    g.userData.wall = true;
  } else {   // 🌊 홍수 / ❄️ 눈사태: 물 표면이 솟음 (buildLevelWorld 의 boss.dense). 눈사태는 굴러오는 눈덩이 몇 개만 따로
    g.userData.wall = true;
    if (kind === 'avalanche') { g.userData.balls = []; for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + Math.random() * 0.22, 1), toon(0xf6faff)); b.castShadow = true; body.add(b); g.userData.balls.push({ m: b, lat: (Math.random() * 2 - 1) * 0.8, ph: Math.random() * 6, r: b.geometry.parameters.radius }); } }
  }
  return g;
}
let bossBarEl = null;
function bossBar(show, k, kind) {
  if (!bossBarEl) {
    bossBarEl = document.createElement('div');
    bossBarEl.style.cssText = 'position:absolute;left:50%;top:118px;transform:translateX(-50%);width:66%;display:flex;align-items:center;gap:6px;pointer-events:none;z-index:4;opacity:.92';
    bossBarEl.innerHTML = '<span class="bi" style="font-size:22px;filter:drop-shadow(0 1px 1px #0006)"></span><div style="flex:1;height:12px;border-radius:7px;background:rgba(0,0,0,.35);overflow:hidden;box-shadow:inset 0 1px 2px #0005"><div class="bf" style="height:100%;width:0;border-radius:7px;background:linear-gradient(90deg,#ffcf3a,#ff5a3a)"></div></div>';
    $('#hud').appendChild(bossBarEl);
  }
  bossBarEl.style.display = show ? 'flex' : 'none';
  if (!show) return;
  if (!bossBarEl._placed) {   // 하트 줄 바로 아래에 (겹치지 않게)
    const h = $('#hudHearts'), hud = $('#hud');
    if (h && hud) { const hb = h.getBoundingClientRect(), ub = hud.getBoundingClientRect(); if (hb.height > 0) { bossBarEl.style.top = Math.round(hb.top - ub.top + hb.height / 2 - bossBarEl.offsetHeight / 2) + 'px'; bossBarEl._placed = true; } h.style.zIndex = '7'; }   // 하트 줄과 같은 높이 (하트가 게이지 위에 보임: 알림과 안 겹치게)
  }
  bossBarEl.querySelector('.bi').textContent = BOSS_ICON[kind] || '👹';
  const f = bossBarEl.querySelector('.bf'); f.style.width = (k * 100).toFixed(0) + '%';
  f.style.opacity = k > 0.75 ? (Math.sin(elapsed * 18) > 0 ? 1 : 0.45) : 1;   // 가까우면 깜빡깜빡
}
function bossRestore(B) {   // 날려 버렸던 장애물 제자리로
  for (const k of B.knocked) { k.o.g.visible = true; k.o.g.position.copy(k.p0); k.o.g.rotation.copy(k.r0); if (k.o.pad) k.o.pad.visible = true; }
  B.knocked = []; for (const o of B.obs) o.gone = false;
}
function resetBoss() {
  const B = world && world.boss; bossBar(false);
  if (!B) return;
  bossRestore(B);
  Object.assign(B, { on: false, done: false, d: 0, lat: 0, idx: B.i0, cool: 0, warnT: 0, doneT: 0, atk: 0, inT: 0, dive: 0, v: null, latT: 0, yaw: null, stunT: 0 });
  B.g.visible = false; if (B.wake) B.wake.forEach(m => m.visible = false);
  if (B.dense) updateDenseWater(world, { waters: B.dense, waves: [] });
  bossFx(0); bossShake = 0; if (B.wasOn) { B.wasOn = false; bossMusic(false); }
  B.crashT = null; B.gateHit = false; B.eSplash = false; if (B.gate) B.gate.panel.position.y = 3.0;
  if (B.chunks) { for (const ch of B.chunks) world.group.remove(ch.m); B.chunks = null; }
  B.g.userData.body.traverse(o => { if (o.isMesh) o.visible = true; });
  const bd = B.g.userData.body; bd.position.set(0, 0, 0); bd.rotation.set(0, 0, 0); bd.scale.setScalar(1);
}
const bossBusyDuck = () => P.loop || P.bm || P.fn || P.arena || P.cart || P.held || P.diveT > 0 || P.web || coasterBusy();
function bossRoar(kind) { if (kind === 'eagle') Sfx.hawkCry(); else if (kind === 'catfish') Sfx.growl(1.15); else if (kind === 'croc') Sfx.growl(0.85); else Sfx.roar(); bossShake = Math.max(bossShake, 0.35); }
// 👹 긴장감: 화면 가장자리 붉은 빛(가까울수록 맥박) · 화면 흔들림 · 등장 이름 띠
let bossShake = 0, bossFxEl = null, bossBannerEl = null, bossBeatT = 0;
function bossFx(k) {   // k: 0~1 (붉은 정도)
  if (!bossFxEl) {
    bossFxEl = document.createElement('div');
    bossFxEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:1;opacity:0;background:radial-gradient(ellipse at center, rgba(0,0,0,0) 52%, rgba(190,10,10,.55) 100%)';
    $('#hud').prepend(bossFxEl);
  }
  bossFxEl.style.opacity = k.toFixed(3);
}
function bossBanner(text) {
  if (!bossBannerEl) {
    bossBannerEl = document.createElement('div');
    bossBannerEl.style.cssText = 'position:absolute;left:0;right:0;top:34%;text-align:center;pointer-events:none;z-index:6;font-size:34px;font-weight:900;color:#fff;letter-spacing:1px;text-shadow:0 0 12px #b00,0 3px 0 #600,0 0 30px #f00;transition:transform .35s cubic-bezier(.2,1.6,.4,1),opacity .5s;opacity:0;transform:scale(2.2)';
    $('#hud').appendChild(bossBannerEl);
  }
  bossBannerEl.textContent = text;
  bossBannerEl.style.transition = 'none'; bossBannerEl.style.opacity = '0'; bossBannerEl.style.transform = 'scale(2.2)';
  void bossBannerEl.offsetWidth;
  bossBannerEl.style.transition = 'transform .35s cubic-bezier(.2,1.6,.4,1),opacity .5s'; bossBannerEl.style.opacity = '1'; bossBannerEl.style.transform = 'scale(1)';
  clearTimeout(bossBannerEl._t); bossBannerEl._t = setTimeout(() => { bossBannerEl.style.opacity = '0'; bossBannerEl.style.transform = 'scale(.8)'; }, 1900);
}
function bossMusic(on) { Sfx.setSong(on ? 'boss' : (LEVELS[levelIdx].theme || themeFor(levelIdx + 1))); }
// 🚪💥 보스 격파: 수문이 떨어져 닫힘 → 보스가 달려와 쾅 → 보스마다 쓰러지는 모습 + 별·폭죽 + 보상
function updateBossDefeat(B, dt) {
  const G = B.gate, ud = B.g.userData, S = world.samples;
  const pt = Math.min(1, B.doneT / 0.28), py = 3.0 - (pt * pt) * 2.3;   // 수문: 0.28초 만에 쿵 (가속하며)
  G.panel.position.y = py;
  if (pt >= 1 && !B.gateHit) { B.gateHit = true; bossShake = 0.5; Sfx.bump(); buzz(80, 200); for (let k = 0; k < 18; k++) { const o = (Math.random() * 2 - 1) * G.w; spawnDrop(G.x + -G.tz * o, G.y + 0.1, G.z + G.tx * o, (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.1, 0.5); } }
  if (B.crashT == null) {
    B.d = Math.min(B.stopD, B.d + Math.max(9, (B.stopD - B.d) * 3) * dt);   // 결승 수문으로 돌진
    if (B.d >= B.stopD - 0.01 && B.doneT > 0.3) {   // 💥 쾅!
      B.crashT = 0; bossShake = 1.1; Sfx.bossSting(); Sfx.bump(); bossRoar(B.kind); buzz(260, 255);
      const fx = G.x - G.tx * 0.5, fz = G.z - G.tz * 0.5, snow = B.kind === 'avalanche' || B.kind === 'glacier';
      burst(fx, G.y + 0.8, fz, 60, 5, 0.16, 1.0);
      for (let k = 0; k < 50; k++) { const o = (Math.random() * 2 - 1) * G.w; spawnDrop(fx + -G.tz * o, G.y + 0.3 + Math.random(), fz + G.tx * o, -G.tx * (1 + Math.random() * 3) + (Math.random() - 0.5) * 2, 2 + Math.random() * 4, -G.tz * (1 + Math.random() * 3) + (Math.random() - 0.5) * 2, snow ? 0.16 : 0.12, 0.9); }
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; spawnSprite(starTex, fx, G.y + 1.6, fz, Math.cos(a) * 3.5, 2 + Math.random() * 2, Math.sin(a) * 3.5, 0.3, 1.0); }   // ✨ 별 폭죽
      bossBanner(t('bossDefeat_' + B.kind));   // (보스마다 쓰러지는 말: 빙하는 '산산조각', 메기는 '기절' …)
      const r = 20 + (stats.bossHits > 0 ? 0 : 20);   // 🪙 격파 보상 (한 번도 안 잡혔으면 두 배)
      save.coins = (save.coins || 0) + r; updateCoinsHud(true); setTimeout(() => showToast(t('bossReward', r, B.kind), 2000), 900);
      if (B.kind === 'boulder' || B.kind === 'glacier') {   // 🪨🧊 산산조각 (빙하는 얼음 조각)
        bodyHide(ud.body); B.chunks = [];
        const ice = B.kind === 'glacier';
        for (let k = 0; k < (ice ? 14 : 10); k++) { const m = new THREE.Mesh(ice ? new THREE.OctahedronGeometry(0.16 + Math.random() * 0.26, 0) : new THREE.DodecahedronGeometry(0.18 + Math.random() * 0.25, 0), toon(ice ? (k % 3 ? 0xbfeaff : 0xf7fbff) : 0x8f8577)); m.position.copy(B.g.position); m.position.y += ud.R; m.castShadow = true; world.group.add(m); B.chunks.push({ m, vx: -G.tx * 2 + (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 5, vz: -G.tz * 2 + (Math.random() - 0.5) * 6, sp: (Math.random() - 0.5) * 12, sp2: false }); }
      }
    }
  } else {
    B.crashT += dt;
    const c = B.crashT;
    if ((B.kind === 'catfish' || B.kind === 'croc' || B.kind === 'eagle') && c < 2.2 && Math.random() < dt * 9) {   // 😵 머리 위 빙글빙글 별
      const hp = ud.body.getWorldPosition(new THREE.Vector3()), a = elapsed * 6 + Math.random();
      spawnSprite(starTex, hp.x + Math.cos(a) * 0.6, hp.y + 1.0, hp.z + Math.sin(a) * 0.6, -Math.sin(a) * 1.6, 0.4, Math.cos(a) * 1.6, 0.18, 0.5);
    }
    if (B.chunks) for (const ch of B.chunks) {
      if (!ch.m.visible) continue;
      ch.vy -= 14 * dt; ch.m.position.x += ch.vx * dt; ch.m.position.y += ch.vy * dt; ch.m.position.z += ch.vz * dt; ch.m.rotation.x += ch.sp * dt; ch.m.rotation.y += ch.sp * dt;
      if (!ch.sp2 && ch.m.position.y < G.y) { ch.sp2 = true; Sfx.kerplunk(); burst(ch.m.position.x, G.y + 0.1, ch.m.position.z, 10, 2, 0.1, 0.5); }
      if (ch.m.position.y < G.y - 1.5) ch.m.visible = false;
    }
  }
}
function bodyHide(bd) { bd.traverse(o => { if (o.isMesh) o.visible = false; }); }
function updateBoss(dt) {
  const B = world && world.boss; if (!B || state === 'paused') return;
  const S = world.samples, flow = LEVELS[levelIdx].flow, playing = state === 'playing', ud = B.g.userData, bd = ud.body;
  const surge = B.kind === 'flood' || B.kind === 'avalanche';
  if (!B.on) {
    if (!playing || P.prog < B.d0) return;
    B.on = true; B.d = P.prog - BOSS_GAP0; B.lat = B.latT = P.lat; B.idx = P.idx; B.inT = 0; B.riseT = 0; B.surfaced = false; B.yawV = 0; B.vLast = null; B.acc = 0; B.cool = 2.0; B.v = null; B.yaw = null; B.stunT = 0; B.g.visible = true;   // 바로 뒤에서 등장 (처음 2초는 안 덮침)
    if (bossBarEl) bossBarEl._placed = false;   // (화면 크기가 바뀌었을 수 있으니 하트 위치를 다시 잼)
    B.wasOn = true; bossMusic(true); Sfx.bossSting(); setTimeout(() => bossRoar(B.kind), 350); buzz(300, 255); bossShake = 0.6;
    bossBanner(t('bossName_' + B.kind)); setTimeout(() => showToast(t('bossCome_' + B.kind), 2400), 900);
    meet('boss_' + B.kind, 3.5);   // 📒 (이름 배너가 지나간 뒤에 스티커 카드)
    const q = S[P.idx]; burst(q.x - q.tx * BOSS_GAP0, q.y + 0.3, q.z - q.tz * BOSS_GAP0, 40, 4, 0.14, 0.9);   // 첨벙!
  }
  // 따돌림 / 실패
  if (!B.done && (state === 'win' || state === 'outro')) {   // 🚪 결승 수문이 쾅 닫히고 → 보스가 부딪혀 쓰러짐
    B.done = true; B.doneT = 0; B.crashT = null; bossBar(false); bossFx(0); P.surfLift = 0;
    if (B.wasOn) { B.wasOn = false; bossMusic(false); }
    const G = B.gate; B.stopD = G.d - (B.kind === 'glacier' ? GLACIER_FRONT + 0.15 : B.kind === 'boulder' ? ud.R + 0.15 : B.kind === 'eagle' ? 1.2 : ud.wall ? 0.55 : BOSS_SNOUT + 0.2);
    if (B.d > B.stopD) B.d = B.stopD - 2;
  }
  if (state === 'failed') { bossBar(false); bossFx(0); return; }
  const gap = P.prog - B.d;
  B.inT = Math.min(1, B.inT + dt / 0.9);   // 등장 연출 (0 → 1)
  let k0 = B.inT;
  if (B.done) { B.doneT += dt; updateBossDefeat(B, dt); k0 = B.crashT == null ? 1 : Math.max(0, 1 - B.crashT / 0.7); if (B.crashT != null && B.crashT > 3.2) B.g.visible = false; }
  if (playing && !B.done) {
    let vb = flow + 2.0 + levelIdx / 30 - (B.kind === 'croc' ? 1.1 : 0);   // 열심히 헤엄치면 겨우 앞서는 빠르기 (🐊 대왕 악어는 조금 느리게: 50레벨 7.7 → 6.6, 오리 전속력 ~8.8)
    if (gap > BOSS_BAND) vb += (gap - BOSS_BAND) * 1.3;
    if (B.stunT > 0) { B.stunT -= dt; vb *= clamp(1 - B.stunT / 1.1, 0, 1) * 0.6; }   // 덮친 뒤엔 잠깐 멈칫했다가 다시 천천히 속도를 냄
    if (bossBusyDuck() && gap < 6) vb = 0;   // 루프·공터 등에선 따라붙지 않음
    B.v = B.v == null ? vb : B.v + (vb - B.v) * damp(3, dt);   // 빠르기가 툭툭 바뀌지 않고 스르르 (몸이 큰 보스답게)
    B.d = Math.min(B.d + B.v * dt, P.prog - (ud.len ? 1.0 : 0.3));
    if (bossBusyDuck() && gap < 6) B.d -= Math.min(6 - gap, 3) * dt;   // (순간이동 대신 천천히 물러남)
    B.cool = Math.max(0, B.cool - dt);
    if (gap < 3.6 && B.cool <= 0 && elapsed - B.warnT > 2.2) { B.warnT = elapsed; bossRoar(B.kind); quietToast(t('bossNear'), 1000); }
    if (gap < 1.4 && B.cool <= 0 && !P.air && !bossBusyDuck()) {   // 💥 덮침
      B.cool = 2.8; B.atk = 1; B.stunT = 1.1; stats.bossHits = (stats.bossHits || 0) + 1;
      // 🐤💫 오리가 앞으로 붕 튕겨 날아감 (보스는 제자리에서 잠깐 멈칫: 뒤로 순간이동하지 않음)
      const s = S[P.idx], vl = P.vx * s.tx + P.vz * s.tz;
      P.vx += s.tx * (Math.max(0, 7 - vl)) - s.nx * P.lat * 0.6; P.vz += s.tz * (Math.max(0, 7 - vl)) - s.nz * P.lat * 0.6;   // (가운데 쪽으로 조금: 튕겨서 벽 밖으로 떨어지지 않게)
      if (!S[Math.min(S.length - 1, P.idx + 12)].gap && !S[Math.min(S.length - 1, P.idx + 12)].fall) { P.air = true; P.vy = 3.8; P.bossFlipT = BOSS_FLIP_T; }
      P.boostT = 0.4;
      Sfx.chomp(); bossRoar(B.kind); bossShake = 0.8; hitFlash(); buzz(220, 255); burst(P.x, P.y + 0.4, P.z, 26, 3.2, 0.12, 0.7);
      if (shieldT > 0) quietToast(t('lurkBlock'), 1400);
      else { hearts = Math.max(0, hearts - 1); updateHeartsHud(true); if (hearts <= 0) { P.fallIdx = P.idx; outOfHearts(); return; } quietToast(t('bossHit', hearts), 1600); }
    }
  }
  if (!B.done) {
    const dk = clamp(1 - (gap - 1.4) / BOSS_BAND, 0, 1);
    bossBar(true, dk, B.kind);
    const nearK = clamp(1 - (gap - 1.4) / 4.5, 0, 1), pulse = 0.5 + 0.5 * Math.sin(elapsed * (5 + nearK * 9));   // 가까울수록 빠르게 쿵쿵
    bossFx(Math.min(0.95, 0.18 + nearK * (0.45 + 0.35 * pulse) + bossShake));
    if (playing && nearK > 0.25 && (bossBeatT -= dt) <= 0) { bossBeatT = 0.95 - nearK * 0.5; Sfx.heartbeat(0.6 + nearK * 0.5); }
  }
  if (bossShake > 0 && !B.done) { const a = bossShake * 0.35; camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a; }   // 화면 흔들림
  bossShake = Math.max(0, bossShake - dt * 1.2);
  let i = B.idx; while (i < S.length - 1 && S[i + 1].d <= B.d) i++; while (i > 0 && S[i].d > B.d) i--; B.idx = i;
  const q = S[i], wall = ud.wall;
  // 장애물: 벽 보스는 휩쓸어 날림, 물속 보스는 그 밑으로 잠수
  let obsNear = 0;
  for (const o of B.obs) {
    if (o.gone) continue;
    const rel = o.d - B.d;
    if (wall && rel < 0.6 && rel > -3 && !B.done) {
      o.gone = true; B.knocked.push({ o, p0: o.g.position.clone(), r0: o.g.rotation.clone(), t: 0, vx: q.tx * 5 + (Math.random() - 0.5) * 3, vz: q.tz * 5 + (Math.random() - 0.5) * 3, vy: 5 + Math.random() * 3, sp: (Math.random() - 0.5) * 10 });
      Sfx.bump(); burst(o.g.position.x, o.g.position.y + 0.5, o.g.position.z, 16, 3, 0.12, 0.6);
    }
    if (!wall && B.kind !== 'eagle' && rel > -(ud.len || 2) + BOSS_SNOUT - 0.3 && rel < BOSS_SNOUT + 1.6) obsNear = 1;   // 장애물이 몸 아래(주둥이 앞 ~ 꼬리)에 걸쳐 있는 동안만 잠수
    if (B.kind === 'eagle' && rel > -3 && rel < 7) B.overH = Math.max(B.overH || 0, (o.top + 1.0) * clamp(1.6 - Math.abs(rel - 0.5) / 4.2, 0, 1));   // 🦅 높은 장애물 앞에선 솟아올라 넘어감
  }
  for (const k of B.knocked) {   // 휩쓸린 장애물: 붕 날아가며 빙글빙글 → 사라짐
    if (!k.o.g.visible) continue;
    k.t += dt; k.vy -= 14 * dt;
    k.o.g.position.x += k.vx * dt; k.o.g.position.y += k.vy * dt; k.o.g.position.z += k.vz * dt; k.o.g.rotation.x += k.sp * dt; k.o.g.rotation.z += k.sp * 0.7 * dt;
    if (k.o.pad) k.o.pad.visible = false;
    if (k.t > 1.3) k.o.g.visible = false;
  }
  B.dive += ((obsNear > 0 ? 1 : 0) - B.dive) * damp(3, dt);
  B.climb = (B.climb || 0) + ((B.overH || 0) - (B.climb || 0)) * damp(6, dt); B.overH = 0;
  B.lat += ((wall ? 0 : clamp(P.lat, -q.w * 0.45, q.w * 0.45)) - B.lat) * damp(1.6, dt);
  B.atk = Math.max(0, B.atk - dt * 1.6);
  B.g.position.set(q.x + q.nx * B.lat, q.y + (q.bank || 0) * B.lat, q.z + q.nz * B.lat);
  if (ud.len) {   // 🐟🐊 긴 몸: 주둥이(지금 따라가는 옆 자리)와 꼬리(조금 늦게 따라오는 옆 자리)를 잇는 방향으로 몸을 돌림 → 굽은 물길·옆으로 비킬 때 자연스럽게 방향을 틂
    B.latT += (B.lat - B.latT) * damp(1.1, dt);
    const at = (d, lat) => { let j = i; while (j < S.length - 1 && S[j + 1].d <= d) j++; while (j > 0 && S[j].d > d) j--; const s = S[j]; return [s.x + s.nx * lat, s.z + s.nz * lat]; };
    const h = at(B.d + BOSS_SNOUT, B.lat), tl = at(B.d + BOSS_SNOUT - ud.len, B.latT), want = Math.atan2(-(h[0] - tl[0]), -(h[1] - tl[1]));
    if (B.yaw == null) B.yaw = want;
    B.yaw += Math.atan2(Math.sin(want - B.yaw), Math.cos(want - B.yaw)) * damp(5, dt);
    B.g.rotation.y = B.yaw;
  } else B.g.rotation.y = Math.atan2(-q.tx, -q.tz);
  const near = clamp(1 - (gap - 1.4) / 4, 0, 1);
  if (B.kind === 'catfish' || B.kind === 'croc') {
    // 물속에서 솟구치며 등장 · 헤엄칠 땐 몸을 좌우로 흔들며 꼬리를 휘저음 · 장애물 밑으론 잠수 · 덮칠 땐 앞으로 확 덤빔
    // (헤엄: 큰 몸은 천천히 살랑 · 꼬리는 한 박자 늦게 크게 · 몸이 살짝 기우뚱)
    const m = ud.model, tail = m.userData.tail, croc = B.kind === 'croc', fq = (croc ? 2.0 : 2.6) * (0.8 + 0.2 * clamp((B.v || 0) / 5, 0, 1.5)), ph = elapsed * fq, sw = Math.sin(ph);
    const emerge = B.inT < 1 ? Math.sin(B.inT * Math.PI) * 0.5 - (1 - B.inT) * 0.9 : 0;   // 물속에서 스르르 떠올라 첨벙
    const lunge = Math.sin(Math.PI * Math.min(1, B.atk * 1.15));
    // (🐟 메기는 물 위로 등·머리가 드러나게 떠서 헤엄 · 가끔 더 불쑥 솟았다 가라앉아 뭐가 쫓아오는지 보임)
    const surf = croc ? 0 : 0.2 + Math.max(0, Math.sin(elapsed * 1.3)) * 0.14;
    bd.position.y = -0.08 + surf + near * 0.08 + emerge - B.dive * 1.15 + lunge * (croc ? 0.22 : 0.4) + Math.sin(ph * 0.5) * (croc ? 0.03 : 0.05);
    bd.position.z = -lunge * (croc ? 1.0 : 0.75);   // 덤벼듦 (로컬 -z 가 앞)
    bd.rotation.y = sw * (croc ? 0.05 : 0.07); bd.rotation.z = Math.sin(ph + 0.6) * 0.035;
    bd.rotation.x = -near * 0.06 - lunge * (croc ? 0.18 : 0.3) + B.dive * 0.12;   // (잠수할 땐 머리부터 살짝 숙이고 들어감)
    if (B.crashT != null) {   // 😵 배를 뒤집고 빙글빙글 별 → 천천히 가라앉음
      const c = B.crashT; bd.rotation.z = Math.min(Math.PI, c * 6); bd.rotation.y = 0; bd.rotation.x = 0; bd.position.z = 0;
      bd.position.y = 0.15 - Math.max(0, c - 1.6) * 0.9 + Math.sin(c * 5) * 0.05;
    }
    if (tail) tail.rotation.y = Math.sin(ph - 1.3) * (croc ? 0.4 : 0.5);
    // 🌊 머리 쪽 물이 불룩하게 밀려 올라오고 둘레에 거품 (물 표면 자체가 움직임)
    const amp = (B.kind === 'croc' ? 0.15 : 0.08) * k0 * (1 - B.dive * 0.85) * (B.crashT != null ? Math.max(0, 1 - B.crashT) : 1);
    updateDenseWater(world, { waters: B.dense, waves: amp > 0.004 ? [{ d: B.d + BOSS_SNOUT + 0.3, lat: B.lat, lw: q.w * 0.55, grow: 1, amp, dir: 1 }] : [] });
    if (k0 > 0.3 && !B.done && Math.random() < dt * 26) { const o = clamp(B.lat + (Math.random() - 0.5) * 1.2, -q.w + 0.2, q.w - 0.2), f = BOSS_SNOUT - 0.4 + Math.random() * 0.9; spawnDrop(q.x + q.nx * o + q.tx * f, q.y + 0.1, q.z + q.nz * o + q.tz * f, q.tx * 1.4 + q.nx * (Math.random() - 0.5), 0.8 + Math.random() * 1.2, q.tz * 1.4 + q.nz * (Math.random() - 0.5), 0.07, 0.45); }
  } else if (B.kind === 'eagle') {   // 하늘에서 내리꽂으며 등장 · 크게 날개짓 · 가까우면 낮게 · 덮칠 때 휙
    const swoopIn = (1 - B.inT) * 7, fl = Math.sin(elapsed * (near > 0.5 || (B.climb || 0) > 2.2 ? 9 : 6));   // (올라갈 땐 힘차게 퍼덕)
    bd.position.y = Math.max(2.0 - near * 1.0 - B.atk * 0.7, B.climb || 0) + Math.sin(elapsed * 2.4) * 0.15 + swoopIn;   // (물레방아 같은 높은 장애물은 날아 넘음)
    bd.rotation.x = near * 0.35 + B.atk * 0.3 - (1 - B.inT) * 0.6;
    for (const wg of ud.model.userData.wings) { wg.pv.rotation.z = wg.sx * (0.15 + fl * 0.75); wg.pv.rotation.x = Math.sin(elapsed * 6 + 1) * 0.1; }
    if (B.crashT != null) {   // 😵 빙글빙글 돌며 물에 처박힘 → 둥둥 → 가라앉음
      const c = B.crashT; bd.rotation.y += dt * Math.max(0, 14 - c * 6); bd.rotation.z = Math.sin(c * 9) * 0.5 * Math.max(0, 1 - c);
      bd.position.y = Math.max(0.1, 1.6 - c * c * 6) - Math.max(0, c - 1.6) * 0.9; bd.rotation.x = 0.8;
      for (const wg of ud.model.userData.wings) wg.pv.rotation.z = wg.sx * (c < 0.6 ? Math.sin(c * 40) * 0.8 : -0.4);
      if (!B.eSplash && bd.position.y <= 0.12) { B.eSplash = true; Sfx.kerplunk(); burst(B.g.position.x, q.y + 0.2, B.g.position.z, 34, 4, 0.14, 0.8); }
    }
    const sh = ud.shadow, fz = clamp(1.15 - bd.position.y * 0.08, 0.55, 1.1); sh.position.set(0, 0.05, bd.position.z); sh.material.opacity = clamp((0.45 + near * 0.4) * k0 * fz, 0, 0.9); sh.scale.set(6.4 * fz, 4.0 * fz, 1);   // 낮게 날수록 크고 진하게
  } else if (B.kind === 'glacier') {   // 🧊 거대 빙하: 물에 반쯤 잠겨 둥실둥실 떠내려옴 (구르지 않음) · 등장 땐 뒤에서 첨벙 떨어져 물에 뜸 · 앞에 물이 불룩 밀리고 거품
    //  · 방향: 앞 끝과 뒤 끝이 각각 물길 위에 놓이게 무겁게 천천히 돎 (굽은 길에서 툭툭 꺾이지 않음)
    //  · 기울기: 굽은 길에선 바깥쪽으로 기우뚱 · 빨라지면 앞이 살짝 들림 · 출렁임은 느리고 묵직하게
    //  · 등장: 물속에 잠겨 있다가 부력으로 불쑥 떠올라 몇 번 출렁이며 자리 잡음 (물이 줄줄 흘러내림)
    //  · 양옆이 물길 벽에 스치며 얼음 부스러기·물보라
    const H = ud.H, L = ud.L, hw = q.w * 0.9;
    // 🦘 점프 틈(물이 끊긴 곳): 물 위에 둥둥 뜬 채 허공을 지나가던 것 → 틈 앞 물살에 밀려 포물선으로 붕 날아 건너가 반대편 물에 쿵 첨벙
    if (!B.gapRuns) B.gapRuns = runs(S, 'gap');
    const gr = B.gapRuns.find(([a, b]) => i >= a - 1 && i <= b);
    let air = 0, tilt = 0;
    if (gr) {
      const [a, b] = gr, A = S[Math.max(0, a - 1)], Z = S[Math.min(S.length - 1, b + 1)], u = clamp((B.d - A.d) / ((Z.d - A.d) || 1), 0, 1), H = 0.9 + 0.25 * (Z.d - A.d);
      air = lerp(A.y, Z.y, u) + H * 4 * u * (1 - u) - q.y; tilt = -(H * 4 * (1 - 2 * u)) / ((Z.d - A.d) || 1) * 0.5;   // 올라갈 땐 앞이 들리고 내려올 땐 숙임
      B.inGap = true;
    } else if (B.inGap) { B.inGap = false; Sfx.kerplunk(); Sfx.splash(0.9); bossShake = Math.max(bossShake, 0.5); burst(B.g.position.x, q.y + 0.2, B.g.position.z, 50, 4.5, 0.16, 0.9); }   // 쿵 첨벙!
    B.g.position.y += air;
    // 방향: 앞 끝(보스 위치 + FRONT)과 뒤 끝(L 만큼 뒤)을 잇는 선
    const at = d => { let j = i; while (j < S.length - 1 && S[j + 1].d <= d) j++; while (j > 0 && S[j].d > d) j--; return S[j]; };
    const hd = at(B.d + GLACIER_FRONT), tl = at(B.d + GLACIER_FRONT - L * 0.85), want = Math.atan2(-(hd.x - tl.x), -(hd.z - tl.z));
    if (B.yaw == null) B.yaw = want;
    const dyaw = Math.atan2(Math.sin(want - B.yaw), Math.cos(want - B.yaw)) * damp(3, dt);
    B.yaw += dyaw; B.g.rotation.y = B.yaw;
    B.yawV += (dyaw / Math.max(dt, 1e-4) - B.yawV) * damp(2.5, dt);   // 도는 빠르기 (기울기용)
    const v = B.v || 0; if (B.vLast == null) B.vLast = v;
    B.acc += ((v - B.vLast) / Math.max(dt, 1e-4) - B.acc) * damp(2, dt); B.vLast = v;
    // 등장: 부력으로 떠오름 (아래로 잠겼다가 위로 넘쳐 올랐다가 가라앉으며 자리 잡음)
    B.riseT += dt;
    const rt = B.riseT, rise = -H * 1.4 * Math.exp(-2.4 * rt) * Math.cos(4.0 * rt), riseV = rt < 2 ? H * 1.4 * Math.exp(-2.4 * rt) * (2.4 * Math.cos(4 * rt) + 4 * Math.sin(4 * rt)) : 0;
    const swell = Math.sin(elapsed * 0.9) * 0.05 + Math.sin(elapsed * 0.53 + 1.7) * 0.035;
    bd.position.y = -H * 0.1 + (gr ? 0 : swell) + rise + (B.crashT != null ? -Math.max(0, B.crashT - 1.4) * 0.8 : 0);   // (부서진 뒤엔 남은 게 가라앉음)
    bd.position.z = -GLACIER_FRONT;   // 몸통 앞 끝이 보스 위치보다 FRONT 만큼 앞 (덮치는 거리는 다른 보스와 같게), 긴 몸은 뒤로
    const roll = -clamp(B.yawV * v * 0.03, -0.11, 0.11) + Math.sin(elapsed * 0.7 + 1) * 0.022;
    const pitch = clamp(B.acc * 0.015, -0.05, 0.08) + clamp(riseV * 0.04, -0.12, 0.12) + Math.sin(elapsed * 0.83) * 0.018 - B.atk * 0.1 + tilt;
    bd.rotation.set(pitch, 0, roll);
    const fw = [-Math.sin(B.yaw), -Math.cos(B.yaw)], rg = [Math.cos(B.yaw), -Math.sin(B.yaw)], gp = B.g.position;
    if (!B.surfaced && rise > -H * 0.15 && riseV > 0) { B.surfaced = true; Sfx.kerplunk(); Sfx.splash(0.9); buzz(120, 230); bossShake = Math.max(bossShake, 0.5); burst(gp.x - fw[0] * (L / 2 - GLACIER_FRONT), q.y + 0.2, gp.z - fw[1] * (L / 2 - GLACIER_FRONT), 60, 4.5, 0.16, 1.0); }   // 쏴아 떠오름!
    if (rt < 2.2 && rise > -H * 0.6 && Math.random() < dt * 60) {   // 💧 떠오르며 몸에서 물이 줄줄 흘러내림
      const sd = Math.random() < 0.5 ? -1 : 1, lz = -GLACIER_FRONT + Math.random() * L, lx = sd * hw * (0.6 + Math.random() * 0.35);   // (몸 기준: +z 가 뒤)
      spawnDrop(gp.x + rg[0] * lx - fw[0] * lz, gp.y + bd.position.y + H * (0.5 + Math.random() * 0.4), gp.z + rg[1] * lx - fw[1] * lz, rg[0] * sd * 1.2, 0.3, rg[1] * sd * 1.2, 0.08, 0.6);
    }
    const amp = (gr ? 0 : 0.26) * k0 * (B.crashT != null ? Math.max(0, 1 - B.crashT) : 1);
    updateDenseWater(world, { waters: B.dense, waves: amp > 0.004 ? [{ d: B.d + GLACIER_FRONT * 0.9, lat: 0, lw: q.w * 0.75, grow: 1, amp, dir: 1 }] : [] });   // 앞에 물이 불룩
    if (!gr && k0 > 0.3 && !B.done && Math.random() < dt * 30) { const o = (Math.random() * 2 - 1) * (q.w - 0.2), f = GLACIER_FRONT * 0.8 + Math.random() * 0.5; spawnDrop(B.g.position.x + q.nx * o + q.tx * f, q.y + 0.1, B.g.position.z + q.nz * o + q.tz * f, q.tx * 1.6 + q.nx * (Math.random() - 0.5), 0.6 + Math.random(), q.tz * 1.6 + q.nz * (Math.random() - 0.5), 0.08, 0.45); }   // 앞·옆 하얀 물거품
    if (!gr && B.surfaced && !B.done && v > 1 && Math.random() < dt * (14 + Math.abs(B.yawV) * 60)) {   // 🧊 양옆이 물길 벽에 스치며 얼음 부스러기 (굽은 길에선 바깥 벽에 더 세게)
      const sd = Math.abs(B.yawV) > 0.05 ? -Math.sign(B.yawV) : (Math.random() < 0.5 ? -1 : 1), s2 = at(B.d - Math.random() * L * 0.6), o = sd * (s2.w - 0.08);
      spawnDrop(s2.x + s2.nx * o, s2.y + 0.15 + Math.random() * 0.4, s2.z + s2.nz * o, -s2.nx * sd * 0.6 + s2.tx * 0.8, 1.2 + Math.random() * 1.4, -s2.nz * sd * 0.6 + s2.tz * 0.8, 0.06 + Math.random() * 0.05, 0.5);
    }
  } else if (B.kind === 'boulder') {   // 위에서 쿵 떨어지며 등장 → 굴러옴
    const R = ud.R; bd.position.y = R + (1 - B.inT) * (1 - B.inT) * 7; if (B.crashT == null) bd.rotation.x -= (flow + 2) * dt / R;
    if (B.inT < 1 && B.inT + dt / 0.9 >= 1) { Sfx.bump(); buzz(120, 230); burst(B.g.position.x, q.y + 0.2, B.g.position.z, 30, 3.5, 0.14, 0.8); }
    if (Math.random() < dt * 20 && !B.done) spawnDrop(B.g.position.x + q.nx * (Math.random() - 0.5) * 2 * R, q.y + 0.1, B.g.position.z + q.nz * (Math.random() - 0.5) * 2 * R, q.tx * 2, 1 + Math.random(), q.tz * 2, 0.08, 0.5);
  } else {   // 🌊❄️ 물(눈) 표면이 솟아 밀려옴
    const crest = B.d + 0.4, amp = (B.kind === 'avalanche' ? 1.0 : 0.9) * (B.crashT != null ? Math.max(0, 1 - B.crashT / 0.6) : k0);
    updateDenseWater(world, { waters: B.dense, waves: amp > 0.01 ? [{ d: crest, side: 0, grow: 1, amp, dir: 1 }] : [], snow: B.kind === 'avalanche' });
    const u = P.prog - crest; if (!B.done) P.surfLift = playing && !P.air && u > -6 && u < 1.8 ? waveLift(u) * amp : 0;   // 오리도 파도 앞면에 들썩
    for (let n = 0; n < 3; n++) if (Math.random() < dt * 34 * k0) {   // 꼭대기 물보라·눈보라
      const o = (Math.random() * 2 - 1) * (q.w - 0.2), up = SURF.H * amp;
      spawnDrop(B.g.position.x + q.nx * o + q.tx * 0.6, q.y + up, B.g.position.z + q.nz * o + q.tz * 0.6, q.tx * 2.6, 0.6 + Math.random() * 1.8, q.tz * 2.6, B.kind === 'avalanche' ? 0.14 : 0.1, 0.7);
    }
    if (ud.balls) for (const b of ud.balls) {   // ❄️ 앞에서 굴러 내려오는 눈덩이
      const lat = b.lat * (q.w - 0.4), f = ((elapsed * 0.9 + b.ph) % 1.6);
      b.m.position.set(-lat, b.r + waveLift(f - 0.2) * amp * 0.3, -(0.5 + f * 1.2)); b.m.rotation.x -= dt * 6; b.m.visible = k0 > 0.1;
    }
    if (k0 <= 0 && B.done) B.g.visible = false;
  }
}

let raceStart = null;   // 레이스 출발 자리 (출발선 바로 뒤, 다른 오리들과 나란히)
function resetDuck() {
  let si = START_I, lat0 = 0;
  if (world.raceK && raceStart) { while (si < world.samples.length - 1 && world.samples[si + 1].d <= raceStart.d) si++; lat0 = raceStart.lat; }
  const s = world.samples[si];
  Object.assign(P, { x: s.x + s.nx * lat0, y: s.y, z: s.z + s.nz * lat0, vx: 0, vy: 0, vz: 0, idx: si, lat: lat0, prog: s.d, roll: 0, spin: 0, slope: 0, inFall: false, air: false, held: null, boostT: 0, forkSide: 0, inFast: false, bigAir: false, onSlide: false, cliffAir: false, diveT: 0, skip: 0, loop: null, loopCool: 0, onGravel: false, vliftRun: false, postLiftT: 0, cart: null, cartCool: 0, bumpT: 0, pinchT: 0, onLip: false, dockHop: false, surfLift: 0, arena: false, bm: null, fn: null, web: null, onIce: false, bossFlipT: 0 });
  P.yaw = Math.atan2(-s.tx, -s.tz);
  if (world.sling) slingReset(world.sling);   // 🎯 새총 레벨: 받침대 위에서 시작
  if (world.coaster) coasterReset(world.coaster);   // 🎢 롤러코스터: 수레는 정거장에서 기다림
  duck.visible = true; duck.rotation.set(0, P.yaw, 0); duck.position.set(P.x, P.y, P.z);
  resetAmbient();
  snapCamera();
  timeT = 0; celebrateT = 0; shieldT = 0; hearts = maxHearts(); updateHeartsHud();
  heartItem = null; heartTimer = HEART_CHECK; heartSpawns = 0;
  trail.length = 0; babyGot = 0; updateBabyHud(); resetStats();
  for (const f of world.family) f.duck.position.y = f.baseY;
  resetEagle(); resetLurker(); resetGimmicks(); resetBoss(); hitFlashT = 0;
  for (const k of world.carts || []) placeCartAt(k, k.a + 4, 0);   // 🚃 기차는 승강장으로
  resetArena(world.arena);   // 🎈 풍선·출구 문·미로 코인 처음대로
  for (const b of world.trackBalloons || []) { b.up = false; b.t = 0; b.g.visible = true; if (b.buoy) b.buoy.visible = true; b.g.position.set(b.x, b.y, b.z); b.g.rotation.z = 0; if (b.petals) { setLotusOpen(b.petals, 0); b.core.visible = false; } else b.core.scale.setScalar(0.01); if (b.bf) { b.bf.visible = true; b.bf.position.set(0, 0.62, 0); b.bf.rotation.set(0, 0, 0); } }   // 🎈 물길 풍선도 (🦋 나비는 다시 봉오리 위로)
  updateLotusHud();   // 🪷 연꽃 수 0부터
}

function nearestIdx(x, z, hint) {
  const S = world.samples;
  let best = hint, bd = Infinity;
  for (let i = Math.max(0, hint - 24); i <= Math.min(S.length - 1, hint + 40); i++) {
    const d = (S[i].x - x) ** 2 + (S[i].z - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// 점프 중 (공중): 물살 영향 없이 날아가다가, 물길 위에 내려앉거나 끊어진 곳으로 떨어짐
function airStep(dt, ax, az) {
  const S = world.samples;
  if (P.bossFlipT > 0) {   // 👹💫 보스에 받혀 붕 나는 중: 물길을 따라 앞으로 날아가고 가운데로 모임 (굽은 길에서 옆으로 날아가 떨어지지 않게)
    const s = S[P.idx], sp = Math.max(0, P.vx * s.tx + P.vz * s.tz), pull = -P.lat * 1.6;
    P.vx = s.tx * sp + s.nx * pull; P.vz = s.tz * sp + s.nz * pull;
  }
  const airK = P.bigAir ? 0.55 : P.hopAir ? 0.9 : 0.2;   // 징검다리 폴짝 땐 좌우를 잘 맞출 수 있게   // 🎯 멀리뛰기 땐 날아가며 과녁 쪽으로 더 잘 틀 수 있음
  P.vx += ax * airK * dt; P.vz += az * airK * dt;
  P.x += P.vx * dt; P.z += P.vz * dt;
  P.vy -= JUMP_G * ((world.coinRace || world.waveRace) && !P.dockHop ? 2.5 : 1) * dt; P.y += P.vy * dt;   // (기차에서 옆 물길로 내릴 땐 보통 중력: 둥실 폴짝)
  P.idx = nearestIdx(P.x, P.z, P.idx);
  const s = S[P.idx];
  const dx = P.x - s.x, dz = P.z - s.z, along = dx * s.tx + dz * s.tz, lat = dx * s.nx + dz * s.nz;
  P.lat = lat; P.prog = s.d + along;
  const sy = s.y + (s.bank || 0) * ((P.x - s.x) * s.nx + (P.z - s.z) * s.nz);
  if (!s.gap && P.y <= sy) {                       // 착지
    const impact = -P.vy;
    if (impact > 1.6 && !P.dockHop) buzz(22 + Math.min(1, impact / 8) * 38, 90 + Math.min(1, impact / 8) * 140);   // 📳 착지: 세게 떨어질수록 길고 세게
    P.air = false; P.y = sy; P.vy = 0;
    if (P.dockHop) { P.dockHop = false; const vl = P.vx * s.nx + P.vz * s.nz; P.vx -= s.nx * vl * 0.85; P.vz -= s.nz * vl * 0.85; Sfx.splash(0.4); }   // 옆으로 폴짝 내린 기세만 멈추고, 앞으로 달리던 속도는 그대로
    if (Math.abs(lat - (s.so || 0)) > s.w + 0.05) { P.hopAir = false; startFall(); return; }
    if (P.hopAir) { P.hopAir = false; Sfx.bump(); burst(P.x, P.y + 0.05, P.z, 6, 1.2, 0.06, 0.35); return; }   // 돌 위에 톡
    if (P.cliffAir) {   // ⛰️ 웅덩이에 착수
      P.cliffAir = false;
      if (P.cliffFast) {   // 빠르면: 물수제비처럼 통통 튀며 그대로 달림
        P.vy = 1.6; P.air = true;
        Sfx.splash(0.5); burst(P.x, P.y + 0.1, P.z, 12, 2, 0.08, 0.45);
        quietToast(t('cliffFast'), 1300);
        return;
      }
      P.diveT = CLIFF_DIVE; P.vx *= 0.15; P.vz *= 0.15;   // 느리면: 풍덩! 깊은 물에 잠깐 빠졌다가 떠오름
      Sfx.plop(); burst(P.x, P.y + 0.1, P.z, 26, 3.2, 0.12, 0.8);
      quietToast(t('cliffSlow'), 1300);
      return;
    }
    Sfx.splash(0.6); burst(P.x, P.y + 0.1, P.z, 16, 2.4, 0.1, 0.6);
    if (P.bigAir) { P.bigAir = false; scoreLanding(); }
  } else if (s.gap && P.y < s.y - 0.5) {            // 끊어진 곳으로 퐁당
    P.air = false; stats.jumpFails++; startFall(true);
  }
}

// ---------- 🚃 광산 기차 ----------
const CART_GAUGE = 0.3;   // 레일 두 줄 사이 반폭
const CART_Y = 0.42;      // 기차 안에 앉은 오리 높이 (레일 샘플 높이 기준)
const glyphTexCache = {};
function glyphTex(txt) {   // 이모지 글자 텍스처 (표지판용)
  if (glyphTexCache[txt]) return glyphTexCache[txt];
  const c = document.createElement('canvas'); c.width = 128 * Math.max(1, [...txt].length > 2 ? 2 : 1); c.height = 128;
  const g = c.getContext('2d'); g.font = '96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(txt, c.width / 2, 70);
  return (glyphTexCache[txt] = new THREE.CanvasTexture(c));
}
function makeMineCart(col) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const rust = toon(col || 0xb5651d), band = toon(0x4a4e57), inside = toon(0x5c3b1e);
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); body.add(b); return b; };
  // 오리가 쏙 들어가 앉을 만큼 큼직하게 (폭 1.2 · 길이 1.5)
  const W = 1.2, L = 1.5, H = 0.5, Y = 0.55;
  box(W, 0.06, L, inside, 0, 0.3, 0);                                   // 바닥
  for (const sx of [-1, 1]) box(0.08, H, L, rust, sx * W / 2, Y, 0);     // 옆판
  for (const sz of [-1, 1]) box(W, H, 0.08, rust, 0, Y, sz * L / 2);     // 앞뒤판
  for (const y of [Y - H / 2 + 0.06, Y + H / 2 - 0.04]) {                // 쇠 띠
    for (const sx of [-1, 1]) box(0.1, 0.06, L + 0.02, band, sx * (W / 2 + 0.01), y, 0);
    for (const sz of [-1, 1]) box(W + 0.02, 0.06, 0.1, band, 0, y, sz * (L / 2 + 0.01));
  }
  const ol = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, H + 0.04, L + 0.04), outlineMat); ol.position.y = Y; ol.scale.setScalar(1.02); body.add(ol);
  const wheels = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), band);
    w.rotation.z = Math.PI / 2; w.position.set(sx * (CART_GAUGE + 0.02), 0.22, sz * 0.5); body.add(w); wheels.push(w);
    const hub = new THREE.Mesh(sphLow, toon(0xffd43b)); hub.scale.setScalar(0.04); hub.position.set(sx * (CART_GAUGE + 0.065), 0.22, sz * 0.5); body.add(hub);
  }
  g.userData = { body, wheels };
  return g;
}
// 기차를 레일 샘플 i (+ 다음 샘플 쪽으로 frac) 의 옆 위치 lat 에 놓고 경사만큼 앞뒤로 기울임
// 🎢 롤러코스터 기차 한 대(c = { m, d, side })를 레일 위 거리 d 자리에 (코인 슬라이드 레이스). 고른 레일(side) + 승강장 옆 비킴(dockOff)
const TRAIN_GAP = 2.0;
function railLaneAt(k, i, f, side) {
  const SS = k.samples, s = SS[i], n = SS[Math.min(i + 1, SS.length - 1)], key = side === k.coinSide ? 'rlaneW' : 'rlane';
  return lerp(s.dockOff, n.dockOff, f) + side * lerp(s[key], n[key], f);
}
function placeTrainCar(k, c, dt) {
  const SS = k.samples;
  let i = k.a; while (i < SS.length - 2 && SS[i + 1].d <= c.d) i++;
  const f = clamp((c.d - SS[i].d) / Math.max(0.01, SS[i + 1].d - SS[i].d), 0, 1);
  const ia = Math.max(k.a, i - 3), ib = Math.min(SS.length - 2, i + 3);
  const dlat = (railLaneAt(k, ib, 0, c.side) - railLaneAt(k, ia, 0, c.side)) / Math.max(0.05, SS[ib].d - SS[ia].d);
  placeCartAt({ cart: c.m, samples: SS }, i, railLaneAt(k, i, f, c.side), f, dt, dlat);
  c.i = i;
  return i;
}
function placeCartAt(k, i, lat, frac = 0, smooth = 0, dlat = 0) {   // dlat: 레일이 옆으로 벌어지는 정도 (코인 레일·갈림 레일에서 기차가 레일 방향을 보게)
  const SS = k.samples;
  const s = SS[i], n = SS[Math.min(i + 1, SS.length - 1)], f = frac;
  const x = s.x + (n.x - s.x) * f, y = s.y + (n.y - s.y) * f, z = s.z + (n.z - s.z) * f;
  const pa = SS[Math.max(0, i - 3)], pb = SS[Math.min(SS.length - 1, i + 3)];
  const pitch = Math.atan2(pb.y - pa.y, Math.hypot(pb.x - pa.x, pb.z - pa.z) || 1);
  k.cart.position.set(x + s.nx * lat, y, z + s.nz * lat);
  const ta = SS[Math.max(0, i - 4)], tb = SS[Math.min(SS.length - 1, i + 4)];
  const bend = (tb.tx - ta.tx) * s.nx + (tb.tz - ta.tz) * s.nz;   // + : 왼쪽으로 휨
  const yaw = Math.atan2(-(s.tx + s.nx * dlat), -(s.tz + s.nz * dlat)), roll = clamp(-bend * 1.1, -0.35, 0.35);   // 커브에서 바깥쪽으로 살짝 기욺
  k.cart.rotation.order = 'YXZ';
  if (smooth) {   // 타는 중: 기울기·방향이 샘플마다 툭툭 바뀌지 않게 부드럽게 따라감
    const r = k.cart.rotation, kk = Math.min(1, smooth * 10);
    let dy = yaw - r.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    r.set(r.x + (pitch - r.x) * kk, r.y + dy * kk, r.z + (roll - r.z) * kk);
  } else k.cart.rotation.set(pitch, yaw, roll);
}
// 기차 타는 중: 레일을 따라 자동으로 굴러감. 내리막에서 빨라지고 오르막에서 느려짐. 갈라지기 전에 좌우로 기울여 레일 선택
const CART_WAIT = 0, CART_HOP = 0.45;   // 🚃 탈 때: 바로 폴짝 (뛰는 동안 화면은 멈춰 있다가, 타고 나면 다시 따라감)
const cartBoarding = () => state === 'playing' && P.cart && P.cart.board < CART_WAIT + CART_HOP;
function cartStep(dt, ax, az) {
  const C = P.cart, k = C.k, S = world.samples, def = LEVELS[levelIdx];
  let s = S[C.i];
  if (C.board < CART_WAIT + CART_HOP) {   // 승강장: 오리가 기차 안으로 폴짝 뛰어오름 (기차는 기다림)
    if (C.board === 0 && !C.car) {
      const lk0 = C.choice === k.coinSide ? 'rlaneW' : 'rlane';
      placeCartAt(k, C.i, C.choice * s[lk0]);
    }
    C.board += dt;
    if (C.car) {   // 🎢 폴짝 뛰는 동안 기차는 달려오던 속도 그대로 출발 (오리는 움직이는 기차로 쏙)
      C.car.st = 'board'; C.d += C.v * dt;
      const lim = trainBlockD(k, C.car, C.d); if (C.d > lim) { C.d = Math.max(lim, C.d - C.v * dt); C.v = Math.min(C.v, 2); }   // 앞에 아직 서 있는 기차가 있으면 그 뒤에서 기다림
      while (C.i < k.b && S[C.i + 1].d <= C.d) C.i++;
      C.car.d = C.d; C.car.side = C.choice; placeTrainCar(k, C.car, dt);
    }
    const u = clamp((C.board - CART_WAIT) / (C.car ? 0.3 : CART_HOP), 0, 1), e = u * u * (3 - 2 * u), c = k.cart.position;
    P.x = C.bx + (c.x - C.bx) * e; P.z = C.bz + (c.z - C.bz) * e;
    P.y = C.by + (c.y + CART_Y - C.by) * e + Math.sin(Math.PI * u) * 0.9;
    P.vx = P.vz = P.vy = 0; P.slope = 0;
    if (C.car) { P.idx = C.i; P.prog = C.d; }
    if (u > 0 && !C.hopped) { C.hopped = true; Sfx.whoosh(); }
    if (u < 1) return;
    C.board = 99;
    Sfx.bump(); Sfx.clack(); burst(c.x, c.y + 0.5, c.z, 10, 1.8, 0.07, 0.45);   // 쿵! 안착
  }
  const lin = (ax * s.nx + az * s.nz) / INPUT_ACC;   // + = 왼쪽으로 기울임
  if (C.i < k.sp - 2 && Math.abs(lin) > 0.25) {
    const ch = lin > 0 ? 1 : -1;
    if (ch !== C.choice) { C.choice = ch; Sfx.click(); }
  }
  const nx = S[Math.min(C.i + 1, k.b)], dy = (nx.y - s.y) / Math.max(0.05, nx.d - s.d);
  const onFast = C.i >= k.sp && C.i <= k.ep && C.choice === -k.coinSide && s.rlane > 0.3;
  C.v += -dy * 16 * dt;                                       // 내리막 가속, 오르막 감속 (쌩쌩)
  if (onFast) C.v += 10 * dt;                                 // ⚡ 빠른 레일
  const vMin = s.chain ? 5 : def.flow * 2.4;
  if (s.chain) { C.v += (5 - C.v) * Math.min(1, 3 * dt); if (!C.chainFx) { C.chainFx = true; quietToast(t('chainToast'), 1600); } }   // 🎢 체인 오르막: 덜컹덜컹 천천히 (두근두근)
  if (C.v < vMin) C.v += (vMin - C.v) * Math.min(1, 2.5 * dt);   // 오르막에서 너무 느려지면 부드럽게 다시 붙음 (뚝 멈칫하지 않게)
  C.v = clamp(C.v, s.chain ? 3 : def.flow * 1.6, onFast ? 28 : 21);         // 예전의 2배 속도
  if (k.cars && S[C.i].dock && C.i > (k.a + k.b) / 2) {   // 🎢 내리는 곳: 멈추지 않고 달리는 그대로 옆 물길로 폴짝 → 빈 기차는 혼자 서서히 멈춤
    P.cart = null; P.cartCool = 1; k.meDone = true;
    if (C.car) { C.car.st = 'coast'; C.car.who = null; C.car.d = C.d; C.car.v = C.v; }
    P.x = k.cart.position.x; P.z = k.cart.position.z; P.y = k.cart.position.y + CART_Y;
    const fv = clamp(C.v, def.flow * 1.6, def.flow * 3.2);
    P.vx = s.tx * fv - s.nx * 4.2; P.vz = s.tz * fv - s.nz * 4.2; P.vy = 3.0; P.air = true; P.dockHop = true;
    Sfx.quack(1.5); if (!world.unloadHint) { world.unloadHint = true; quietToast(t('unloadToast'), 1400); }
    return;
  }
  if (onFast && !C.fastFx) { C.fastFx = true; Sfx.whoosh(); }
  const lk = C.choice === k.coinSide ? 'rlaneW' : 'rlane';   // 고른 레일의 옆 위치
  const s1 = S[Math.min(C.i + 1, k.b)], dl = (s1[lk] - s[lk]) / Math.max(0.05, s1.d - s.d);
  const coinSlow = lk === 'rlaneW' ? 1 - 0.2 * clamp((s.rlaneW - 0.3) / 1.5, 0, 1) : 1;   // 🪙 코인 레일은 빙 돌아가는 만큼 더 오래 걸림 (서서히)
  C.d += C.v * coinSlow * dt / Math.sqrt(1 + dl * dl);
  if (k.cars) {   // 🎢 앞 기차가 아직 승강장에 있거나 같은 레일 바로 앞에서 달리면 뒤에서 브레이크 (상대 기차와 똑같은 규칙)
    let lim = trainBlockD(k, C.car, C.d), vf = 2;
    const myKey = trainRailKey(k, C.i, C.choice);
    for (const c of k.cars) if (c !== C.car && (c.st === 'ride' || c.st === 'board' || c.st === 'coast') && c.d > C.d - 0.01 && c.d - TRAIN_GAP < lim && trainRailKey(k, c.i, c.side) === myKey) { lim = c.d - TRAIN_GAP; vf = c.v; }
    if (C.d > lim) { C.d = Math.max(lim, C.d - C.v * dt); C.v = Math.min(C.v, vf); }
  }
  while (C.i < k.b && S[C.i + 1].d <= C.d) C.i++;
  s = S[C.i];
  const n = S[Math.min(C.i + 1, k.b)], f = clamp((C.d - s.d) / Math.max(0.01, n.d - s.d), 0, 1);
  const lat = lerp(s.dockOff, n.dockOff, f) + C.choice * (s[lk] + (n[lk] - s[lk]) * f);   // (🎢 승강장·내리는 곳에선 레일이 옆으로 비켜 있음)
  const ia = Math.max(k.a, C.i - 3), ib = Math.min(k.b, C.i + 3), latAt = j => S[j].dockOff + C.choice * S[j][lk];
  placeCartAt(k, C.i, lat, f, dt, (latAt(ib) - latAt(ia)) / Math.max(0.05, S[ib].d - S[ia].d));
  if (C.car) { C.car.d = C.d; C.car.side = C.choice; C.car.i = C.i; C.car.v = C.v; C.car.st = 'ride'; }
  P.x = k.cart.position.x; P.z = k.cart.position.z; P.y = k.cart.position.y + CART_Y;
  P.vx = s.tx * C.v; P.vz = s.tz * C.v; P.vy = 0;
  P.idx = C.i; P.lat = lat; P.prog = C.d; P.slope = 0;
  for (const w of k.cart.userData.wheels) w.rotation.x += C.v * dt / 0.13;   // 바퀴 굴러감
  C.clack -= C.v * dt;
  if (C.clack <= 0) { C.clack = s.chain ? 0.55 : 1.6; Sfx.clack(); }            // 덜컹 (체인 오르막은 촘촘히)
  if (!k.cars && C.i >= k.exitI) {   // 🏁 끝 범퍼에 쿵 → 오리만 앞으로 붕 날아서 물길로 풍덩
    P.cart = null; P.cartCool = 1.2;
    const v = clamp(C.v, def.flow * 1.4, def.flow * 2.2);
    P.vx = s.tx * v; P.vz = s.tz * v; P.vy = 3.2; P.air = true;
    Sfx.bump(); buzz(60, 200); Sfx.quack(1.5); burst(P.x, P.y, P.z, 10, 2, 0.08, 0.5);
  }
}

// 🎢 루프 위의 점: θ = 0(입구, 바닥) → π(꼭대기) → 2π(출구, 바닥). 옆으로는 입구 줄(lat0) → 출구 줄(lat1)로 옮겨 감
const LOOP_T = 1.8;
function loopPoint(L, th, startLat) {
  const u = th / (Math.PI * 2), sm = u * u * (3 - 2 * u);
  let lat = L.lat0 + (L.lat1 - L.lat0) * sm;
  if (startLat !== null && startLat !== undefined && th < 1.2) { const k = th / 1.2; lat = startLat + (lat - startLat) * k * k * (3 - 2 * k); }   // 들어간 자리에서 관 줄로 부드럽게
  const f = L.R * Math.sin(th), up = L.R * (1 - Math.cos(th));
  return { x: L.x + L.tx * f + L.nx * lat, y: L.y + up, z: L.z + L.tz * f + L.nz * lat };
}
// 🎯 멀리뛰기 착지 점수: 과녁 가운데에 가까울수록 코인 많이
function scoreLanding() {
  const tg = (world.targets || []).find(q => Math.abs(q.idx - P.idx) < 40);
  if (!tg) return;
  const d = Math.hypot(P.x - tg.x, P.z - tg.z);
  const c = d < 0.6 * TG_SCALE ? 5 : d < 1.2 * TG_SCALE ? 3 : d < 1.8 * TG_SCALE ? 1 : 0;   // 노랑 5 · 빨강 3 · 파랑 1 (과녁 띠 경계와 같음)
  if (c) {
    stats.targets++;   // 🎯 과녁 미션
    save.coins = (save.coins || 0) + c; stats.coins += c; updateCoinsHud(true);
    for (let k = 0; k < c; k++) setTimeout(() => Sfx.coin(), k * 90);
    for (let k = 0; k < 6 + c * 2; k++) spawnSprite(starTex, P.x, P.y + 0.6, P.z, (Math.random() - 0.5) * 4, 2.5 + Math.random() * 2.5, (Math.random() - 0.5) * 4, 0.3, 0.9);
    quietToast(t(c === 5 ? 'jumpBull' : c === 3 ? 'jumpGood' : 'jumpOk', c), 1800);
    if (c === 5) Sfx.power();
  } else quietToast(t('jumpLand'), 1300);
}
// 💦 벽 없는 커브에서 오리가 물길 끝에 아슬아슬 붙으면, 오리가 밀어낸 물이 가장자리 밖으로 넘쳐 흘러내림
const spillMat = new THREE.MeshBasicMaterial({ color: 0xcdeeff, transparent: true, opacity: 0.9 }), spillMat2 = new THREE.MeshBasicMaterial({ color: 0x7cc8f2, transparent: true, opacity: 0.85 });
let spillSfxT = 0;
const gravelDustMat = new THREE.MeshBasicMaterial({ color: 0xa89c8e }); let gravelSfxT = 0;
function spillEdge(S, s, sg, lc, over, dt) {
  const a = S[Math.max(0, P.idx - 4)], b = S[Math.min(S.length - 1, P.idx + 4)];
  const bend = ((b.tx - a.tx) * s.nx + (b.tz - a.tz) * s.nz);   // + : 왼쪽으로 휘는 길
  const curve = Math.abs(bend);
  if (curve < 0.05) return;
  const outer = Math.sign(bend) !== sg;   // 바깥쪽 가장자리일수록 더 많이 넘침
  const spd = Math.hypot(P.vx, P.vz);
  const near = clamp((over + 0.55) / 0.55, 0, 1);
  const rate = near * clamp(spd / 3, 0.4, 1.6) * clamp(curve / 0.25, 0.4, 1) * (outer ? 150 : 60);
  let n = rate * dt; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
  const ex = s.x + s.nx * (lc + sg * s.w), ez = s.z + s.nz * (lc + sg * s.w);
  const va = P.vx * s.tx + P.vz * s.tz;
  for (let i = 0; i < n; i++) {
    const back = (Math.random() - 0.3) * 1.3, out = 0.9 + Math.random() * 1.8;
    spawnDrop(ex - s.tx * back + s.nx * sg * 0.05, s.y + (s.bank || 0) * (lc + sg * s.w) + 0.05 + Math.random() * 0.12, ez - s.tz * back + s.nz * sg * 0.05,
      s.nx * sg * out + s.tx * va * 0.45, 0.9 + Math.random() * 1.8 * near, s.nz * sg * out + s.tz * va * 0.45,
      0.11 + Math.random() * 0.11, 0.6 + Math.random() * 0.5, Math.random() < 0.6 ? spillMat : spillMat2);
  }
  if (Math.random() < rate * dt * 0.25) {   // 하얀 물거품이 가장자리에서 부풀었다 사라짐
    const back = (Math.random() - 0.2) * 1.2;
    spawnSprite(steamTex, ex - s.tx * back, s.y + 0.15, ez - s.tz * back, s.nx * sg * 0.9 + s.tx * va * 0.4, 0.6, s.nz * sg * 0.9 + s.tz * va * 0.4, 0.7 + Math.random() * 0.5 * near, 0.45, 2.5);
  }
  spillSfxT -= dt;
  if (n > 0 && near > 0.45 && spillSfxT <= 0) { spillSfxT = 0.28 + Math.random() * 0.2; Sfx.splash(0.05 + 0.07 * near); }
}

function physicsStep(dt) {
  if (world.sling && world.sling.st === 'fly') { slingFly(dt); return; }   // 🎯 새총으로 날아가는 중
  if (world.coaster && world.coaster.st === 'ride') { coasterStep(dt); return; }   // 🎢 롤러코스터 타는 중
  if (world.coaster && world.coaster.st === 'wait') {
    const c = world.coaster;
    if (!c.said && P.idx > c.i0 - 60 && P.idx < c.i0) { c.said = true; showToast(t(c.water ? 'tubeChoice' : 'coasterChoice'), 2200); }
    if (!P.air && !P.loop && !P.arena && P.prog >= c.dA + 0.45 && P.prog < c.dA + 4 && P.lat * c.side > 0) { coasterBoard(c); return; }   // 🎢 수레 쪽 길이면 쏙 (반대쪽은 그냥 물길)
  }
  const def = LEVELS[levelIdx];
  const S = world.samples;
  let s = S[P.idx];
  if (P.boostT > 0) P.boostT = Math.max(0, P.boostT - dt);

  // 카메라 기준 방향으로 입력 → 힘
  const fx = camF.x, fz = camF.z, rx = -fz, rz = fx;
  const ax = (rx * input.x + fx * input.y) * INPUT_ACC;
  const az = (rz * input.x + fz * input.y) * INPUT_ACC;
  if (P.held) {   // ⛲ 분수 위에 둥실 (조작 불가) → 시간이 지나면 아래로 떨어져 다시 출발
    const h = P.held, f = h.f;
    h.t += dt;
    P.x += (f.x - P.x) * damp(6, dt); P.z += (f.z - P.z) * damp(6, dt);
    P.y = f.y + f.h + 0.05 + Math.sin(h.t * 7) * 0.08; P.vx = P.vz = 0; P.vy = 0;
    P.yaw += dt * 4;   // 물기둥 위에서 빙글빙글
    if (h.t >= FOUNTAIN_HOLD) { P.held = null; P.air = true; P.vy = 0.5; f.phase = 'idle'; f.t = 3 + Math.random() * 2; }
    return;
  }
  if (P.loopCool > 0) P.loopCool -= dt;
  if (P.cartCool > 0) P.cartCool -= dt;
  { const k0 = world.coinRace && world.carts[0] && world.carts[0].cars ? world.carts[0] : null;   // 🎢 승강장 도착 → 맨 앞 빈 기차를 찜 (도착한 순서대로)
    if (k0 && !k0.myCar && !k0.meDone && P.idx >= k0.a - 6) { const c = trainFree(k0); if (c) { c.st = 'claimed'; c.who = 'me'; k0.myCar = c; } } }
  if (!P.cart && !P.air && !(P.cartCool > 0) && s.rail && world.carts) {   // 🚃 승강장에 닿으면 기차에 쏙
    const k = world.carts.find(q => P.idx >= q.a && P.idx <= q.b);
    const free = k && k.cars && k.myCar && k.myCar.st === 'claimed' && P.prog >= k.myCar.d - 1.2 && trainClear(k, k.myCar) ? k.myCar : null;   // 🎢 찜한 기차 옆에 와 있고, 앞 기차가 떠났으면 폴짝 → 바로 출발
    if (k && P.idx < k.exitI && !k.meDone && (!k.cars || free)) {   // (🎢 롤러코스터는 한 번만: 내린 뒤 옆 물길에선 다시 안 탐)
      if (free) { free.st = 'board'; free.who = 'me'; k.cart = free.m; }
      const i = free ? free.i : Math.max(P.idx, k.a + 4);
      P.cart = { k, i, d: free ? free.d : S[i].d, car: free, v: Math.max(def.flow * 2.4, Math.hypot(P.vx, P.vz)), choice: k.cars ? k.coinSide : P.lat > 0.3 ? 1 : P.lat < -0.3 ? -1 : k.coinSide, clack: 0.5, fastFx: false,
        board: 0, bx: P.x, by: P.y, bz: P.z };   // 🚃 폴짝 올라탐
      Sfx.quack(1.3); burst(P.x, P.y + 0.3, P.z, 8, 1.6, 0.07, 0.4);
      if (!world.cartHint) { world.cartHint = true; quietToast(t('cartToast'), 2200); }
    }
  }
  if (P.cart) { cartStep(dt, ax, az); return; }
  if (world.arena && !P.air && !P.loop) {   // 🎈🧩 공터에 들어서면 자유롭게 헤엄치는 공터 모드 (출구로 나가면 다시 물길)
    const A = world.arena;
    if (!P.arena && P.idx >= A.i0 - 2 && P.idx <= A.i1) { const l = arenaLocal(A, P.x, P.z); if (l.u > 0.02 && l.u < A.D) enterArena(); }
    if (P.arena) { arenaStep(dt, ax, az); return; }
  }
  if (P.bm) { boomStep(dt); return; }   // 🪃 부메랑 벽 타는 중 (조작 없음)
  if (P.fn) { funStep(dt); return; }   // 🌪️ 깔때기 도는 중 (조작 없음)
  if (s.fun && world.funnels && !P.air && !P.loop) {   // 🌪️ 그릇 가장자리에 닿음 → 빙글빙글
    const F = world.funnels.find(q => P.idx >= q.i0 && P.idx <= q.i1);
    if (F) {
      // 들어온 자리에서 그대로 이어서 돌기 시작: 옆 위치 → 그릇 시작 각도, 남는 작은 차이(앞뒤·높이)는 처음 0.5초 동안 서서히 없앰 (예전엔 늘 가운데로 휙 튀었음)
      const r0 = F.rb - 0.4, dth = Math.asin(clamp(-P.lat / r0, -0.8, 0.8)), p0 = funPose(F, 0, dth);
      P.fn = { F, t: 0, dth, ox: P.x - p0.x, oy: P.y - p0.y, oz: P.z - p0.z, v: Math.max(def.flow, P.vx * F.tx + P.vz * F.tz) }; P.idx = F.i0; P.slope = 0; P.boostT = 0; Sfx.whoosh(); Sfx.quack(1.3);
      if (!world.funHint) { world.funHint = true; quietToast(t('funToast'), 1600); }
      funStep(0); return; }
  }
  if (s.boom && world.booms && !P.air && !P.loop) {   // 🪃 미끄럼틀 끝 벽에 닿음 → 들어온 빠르기만큼 벽을 타고 올라감
    const B = world.booms.find(q => P.idx >= q.i0 && P.idx <= (q.i0 + q.i1) / 2);   // (나온 길에서 거꾸로 헤엄쳐 들어온 건 다시 태우지 않음: 같은 벽을 계속 반복했음)
    if (B) { startBoom(B, def); boomStep(0); return; }
    const Bb = world.booms.find(q => P.idx > (q.i0 + q.i1) / 2 && P.idx <= q.i1);
    if (Bb) {   // 거꾸로 들어오면 나온 길 시작에 막힌 것처럼 멈춤
      const o = S[Bb.out], lat = clamp(P.lat, -o.w + 0.45, o.w - 0.45), vf = P.vx * o.tx + P.vz * o.tz;
      P.idx = Bb.out; P.lat = lat; P.prog = o.d; P.x = o.x + o.nx * lat; P.z = o.z + o.nz * lat;
      if (vf < 0) { P.vx -= o.tx * vf; P.vz -= o.tz * vf; }
    }
  }
  if (P.loop) {   // 🎢 루프 타는 중: 관을 따라 자동으로 한 바퀴 (조작 없음)
    const Lp = P.loop, L = Lp.L;
    Lp.th += (Math.PI * 2 / LOOP_T) * dt * (1.15 - 0.3 * Math.sin(Lp.th / 2));   // 꼭대기에서 살짝 느려짐
    if (Lp.th >= Math.PI * 2) {
      const sE = S[L.idx];
      P.loop = null; P.loopCool = 1.2;
      P.x = L.x + L.nx * L.lat1; P.z = L.z + L.nz * L.lat1; P.y = sE.y; P.lat = L.lat1;
      P.vx = L.tx * Lp.spd; P.vz = L.tz * Lp.spd; P.vy = 0; P.boostT = 0.6;
      P.idx = nearestIdx(P.x, P.z, P.idx);
      Sfx.splash(0.5); burst(P.x, P.y + 0.1, P.z, 18, 2.6, 0.1, 0.6);
      return;
    }
    const p = loopPoint(L, Lp.th, Lp.lat0);
    P.x = p.x; P.y = p.y; P.z = p.z; P.vx = L.tx * Lp.spd; P.vz = L.tz * Lp.spd;
    if (Math.random() < dt * 30) spawnDrop(P.x, P.y + 0.2, P.z, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, 0.06, 0.35);
    return;
  }
  if (P.diveT > 0) {   // 🌊 웅덩이 속에 잠깐 쏙 → 보글보글 → 떠오름
    P.diveT -= dt;
    const k = 1 - Math.max(0, P.diveT) / CLIFF_DIVE;
    P.y = s.y - Math.min(1, k / 0.18, (1 - k) / 0.25) * 2.3; P.vx *= 0.9; P.vz *= 0.9;   // 머리 끝까지 쏙 잠겼다가 (오리 키 ≈ 1.8)
    if (Math.random() < dt * 25) spawnDrop(P.x + (Math.random() - 0.5) * 0.5, s.y + 0.05, P.z + (Math.random() - 0.5) * 0.5, 0, 0.8 + Math.random(), 0, 0.05, 0.4);
    if (P.diveT <= 0) { P.y = s.y; P.vx = s.tx * def.flow * 0.7; P.vz = s.tz * def.flow * 0.7; Sfx.quack(1.3); burst(P.x, P.y + 0.2, P.z, 12, 2, 0.08, 0.5); }
    return;
  }
  if (P.web) { webStep(dt); return; }   // 🕸️ 거미줄에 걸림
  if (P.air) { airStep(dt, ax, az); if (state === 'playing') checkEnd(); return; }
  if (gimPhysics(s)) return;   // 🌸 꽃 트램펄린 · 🕸️ 거미줄

  // 소용돌이 안에서는 물살이 거의 오리를 밀어주지 못함 → 확실히 느려짐
  let whirlK = 0;
  for (const w of world.whirls) {
    const d = Math.hypot(w.x - P.x, w.z - P.z), R = w.R + 0.15;
    if (d < R && Math.abs(w.y - P.y) < 1) whirlK = Math.max(whirlK, 1 - d / R);
  }

  // 물살: 오리 속도를 흐름 속도로 끌어당김 (부력/관성 느낌)
  // 옆 물살: 물길을 따라 좌우로 천천히 바뀌는 흐름 (레벨이 오를수록 강해짐)
  // ⚡ 빨라지는 물살: 가속 패드를 밟았거나 갈림길의 빠른 쪽. 갈림길의 안전한 쪽은 조금 느림
  let flowMul = 1;
  if (s.fast && s.fside) {
    const fast = (P.lat - s.ic) * s.fside > 0;
    if (fast) { P.boostT = Math.max(P.boostT, 0.35); if (!P.inFast) Sfx.whoosh(); }
    else flowMul = 0.78;   // 안전한 길은 확실히 느림
    P.inFast = fast;
  } else P.inFast = false;
  if (P.boostT > 0) flowMul = 1 + BOOST_K * Math.min(1, P.boostT / 0.35);
  if (P.inFast) flowMul = Math.max(flowMul, 1 + BOOST_K * 2);   // 🔀 갈림길 빠른 길: 가속 화살표 물살은 보통 가속의 2배 (+150%)
  if (s.lift) flowMul = Math.max(flowMul, s.vlift ? 5.4 : 2.7);   // 🎢 물 엘리베이터 (빠른 오르막 물살). 골짜기(긴 내리막 뒤) 오르막은 그 2배
  if (s.jet || (S[P.idx + 8] && S[P.idx + 8].jet)) { if (P.boostT < 0.1) Sfx.whoosh(); P.boostT = Math.max(P.boostT, 0.6); }   // 🎯 멀리뛰기 직전: 쌩~
  if (!world.cliffHint && S[P.idx + 24] && S[P.idx + 24].cliff) { world.cliffHint = true; showToast(t('cliffHint'), 1800); }
  if (s.slide) {   // 🛝 워터슬라이드: 물살이 아주 빠름 (코인 슬라이드 레이스는 더 빠르게)
    flowMul = Math.max(flowMul, world.coinRace || world.waveRace ? SLIDE_RACE_FLOW : 1.75);
    if (!P.onSlide) { P.onSlide = true; Sfx.whoosh(); if (!world.coinRace && !world.waveRace && !world.sled) quietToast(t('slideToast'), 1400); }
  } else P.onSlide = false;
  if (world.coinRace && s.coaster) {   // 🎢 롤러코스터: 오르막에선 느려지고, 꼭대기를 빠르게 넘으면 붕 뜸
    if (!world.coasterHint) { world.coasterHint = true; Sfx.whoosh(); quietToast(t('coasterToast'), 1500); }
    if (s.slope < 0) { P.vx += s.tx * s.slope * FALL_BOOST * dt; P.vz += s.tz * s.slope * FALL_BOOST * dt; }
    const va = P.vx * s.tx + P.vz * s.tz;
    if (s.crest && va > 8) { P.air = true; P.vy = va * 0.14; Sfx.quack(1.4); }
  }
  if (world.coinRace && s.rail) flowMul = Math.max(flowMul, 2.4);   // 🎢 승강장·내리는 곳 옆 물길: 빠른 물살 (레이스가 끊기지 않게)
  if (world.coinRace || world.waveRace) {   // 🔺 역류 물살: 물살이 오리를 뒤로 붙잡음 · 🪵 통나무 턱
    let onBack = false;
    for (const b of world.backs) if (P.idx >= b.i0 && P.idx <= b.i1 && P.lat >= b.lo * s.w - DUCK_R * 0.5 && P.lat <= b.hi * s.w + DUCK_R * 0.5) onBack = true;
    if (onBack) {
      flowMul *= 0.25;
      const k = Math.exp(-1.6 * dt); P.vx *= k; P.vz *= k;
      if (Math.random() < dt * 20) spawnDrop(P.x + (Math.random() - 0.5) * 0.5, P.y + 0.1, P.z + (Math.random() - 0.5) * 0.5, -s.tx * 1.5, 1 + Math.random(), -s.tz * 1.5, 0.06, 0.4);
      if (!P.onBack) { stats.slows = (stats.slows || 0) + 1; Sfx.splash(0.4); if (!world.backHint) { world.backHint = true; quietToast(t('backToast'), 1500); } }
    }
    P.onBack = onBack;
    for (const b of world.bumps) {   // 🪵 통나무 턱: 넘는 순간 쿵! 앞으로 가던 속도가 반으로 (하트는 그대로)
      if (Math.abs(P.idx - b.idx) > 1 || P.lat < b.lo - DUCK_R * 0.5 || P.lat > b.hi + DUCK_R * 0.5 || elapsed - b.hitT < 0.8) continue;
      b.hitT = elapsed; stats.slows = (stats.slows || 0) + 1;
      const va = P.vx * s.tx + P.vz * s.tz;
      if (va > 0) { P.vx -= s.tx * va * 0.6; P.vz -= s.tz * va * 0.6; }
      P.boostT = 0; Sfx.bump(); buzz(70, 200); burst(P.x, P.y + 0.25, P.z, 14, 2.2, 0.08, 0.5);
      if (!world.bumpHint) { world.bumpHint = true; quietToast(t('bumpToast'), 1500); }
    }
  }
  let onGravel = false;   // 🪨 자갈밭: 물살이 약하고 바닥에 걸려서 조금 느려짐
  for (const gv of world.gravels) {
    if (P.idx < gv.i0 || P.idx > gv.i1) continue;
    if (P.lat * gv.side > gv.inner[P.idx - gv.i0] - DUCK_R * 0.6) onGravel = true;
  }
  if (onGravel) {
    flowMul *= 0.72;
    const k = Math.exp(-1.0 * dt); P.vx *= k; P.vz *= k;
    const sp = Math.hypot(P.vx, P.vz);
    if (Math.random() < dt * 14 * Math.min(1, sp / 2)) spawnDrop(P.x + (Math.random() - 0.5) * 0.6, P.y + 0.05, P.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.2, 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2, 0.05, 0.35, gravelDustMat);
    gravelSfxT -= dt;
    if (gravelSfxT <= 0 && sp > 0.6) { gravelSfxT = 0.16 + Math.random() * 0.1; Sfx.gravel(); }
    if (!P.onGravel) { stats.gravel++; if (!world.gravelHint) { world.gravelHint = true; quietToast(t('gravelToast'), 1500); } }
  }
  P.onGravel = onGravel;
  let dipRate = 0;   // ⤵️ 갈라진 직선의 내려가는 쪽: 내리막은 살짝 빨라지고, 오르막은 물살이 약하고 무거워 느려짐
  if (s.sd && dipW(s, P.lat) > 0) {
    const nb2 = S[Math.min(S.length - 1, P.idx + 1)];
    dipRate = ((nb2.sdz || 0) - (s.sdz || 0)) / 0.25 * dipW(s, P.lat);   // + 오르막 / - 내리막 (높이 변화 / 길이, 꺼진 만큼)
    if (dipRate > 0) { flowMul *= Math.max(0.3, 1 - dipRate * DIP_UP); const k = Math.exp(-dipRate * DIP_UPD * dt); P.vx *= k; P.vz *= k; }
    else flowMul *= 1 + Math.min(0.35, -dipRate * DIP_DOWN);
  }
  P.dipRate = dipRate;
  const flow = def.flow * flowMul;
  const cross = s.stone ? 0 : (def.cross || 0) * Math.sin(s.d * 0.32 + 1.3) * Math.min(1, s.d / 8);   // 징검다리 위엔 옆 물살 없음
  const flowK = 1 - 0.85 * Math.min(1, whirlK * 2.5);
  if (s.bank) { P.vx -= s.nx * BANK_G * s.bank * dt; P.vz -= s.nz * BANK_G * s.bank * dt; }   // 🛣️ 기울어진 코너: 낮은 안쪽으로 살짝 밀림
  const iceD = s.ice ? 0.1 : 1, iceA = s.ice ? 0.3 : 1;   // ❄️ 빙판: 물살도 조작도 잘 안 먹고 미끄러짐
  P.vx += (s.tx * flow * flowK + s.nx * cross - P.vx) * WATER_DRAG * iceD * dt + ax * iceA * dt;
  P.vz += (s.tz * flow * flowK + s.nz * cross - P.vz) * WATER_DRAG * iceD * dt + az * iceA * dt;
  if (s.slide && !world.coinRace && !world.waveRace) {
    // 🌀 나선·굽은 슬라이드: 빠른 속도 그대로 직진하려는 힘(원심력) 때문에 바깥 벽에 딱 붙어 안쪽으로 못 가던 것
    //    → 길이 휘는 만큼 속도 방향도 같이 돌려 주고(대부분 상쇄), 옆으로 미끄러지는 속도는 조금 빨리 줄여서 조작대로 움직이게
    const a = S[Math.max(0, P.idx - 4)], b = S[Math.min(S.length - 1, P.idx + 4)];
    const kap = ((b.tx - a.tx) * s.nx + (b.tz - a.tz) * s.nz) / ((b.d - a.d) || 1);   // 휘는 정도 (+ : 왼쪽 = n 쪽이 안쪽)
    const va = P.vx * s.tx + P.vz * s.tz, acc = va * va * kap * SLIDE_GRIP;
    P.vx += s.nx * acc * dt; P.vz += s.nz * acc * dt;
    const vl = P.vx * s.nx + P.vz * s.nz, k = Math.min(1, SLIDE_LAT_DAMP * dt);
    P.vx -= s.nx * vl * k; P.vz -= s.nz * vl * k;
  }
  for (const w of world.whirls) {   // 소용돌이: 가운데로 끌어당기며 빙글빙글 + 느려짐
    const dx = w.x - P.x, dz = w.z - P.z, d = Math.hypot(dx, dz), R = w.R + 0.15;
    if (d < R && Math.abs(w.y - P.y) < 1) {
      const k = 1 - d / R, ux = dx / (d || 1), uz = dz / (d || 1);
      P.vx += (ux * 4.5 - uz * 8) * k * dt; P.vz += (uz * 4.5 + ux * 8) * k * dt;
      const slow = 1 - 3.2 * Math.min(1, k * 2) * dt; P.vx *= slow; P.vz *= slow;
      if (!w.inside) { w.inside = true; Sfx.whoosh(); stats.whirls++; }
    } else w.inside = false;
  }
  if (s.lift) {   // 🎢 오르막: 내리막에서 붙은 속도가 중력에 깎이듯 줄어듦 (너무 빨리 튀어 나가지 않게)
    const va = P.vx * s.tx + P.vz * s.tz, cap = def.flow * (s.vlift ? 6.0 : 3.0);
    if (va > cap) { const k = (va - cap) * Math.min(1, 3.5 * dt); P.vx -= s.tx * k; P.vz -= s.tz * k; }
  }
  if (s.slope > 0) { // 폭포 경사: 앞으로 쭉 미끄러지며 빨라짐
    P.vx += s.tx * s.slope * FALL_BOOST * dt; P.vz += s.tz * s.slope * FALL_BOOST * dt;
  }
  P.x += P.vx * dt; P.z += P.vz * dt;

  P.idx = nearestIdx(P.x, P.z, P.idx);
  s = S[P.idx];
  let dx = P.x - s.x, dz = P.z - s.z;
  const along = dx * s.tx + dz * s.tz;
  let lat = dx * s.nx + dz * s.nz;

  // 🎢 골짜기 오르막 끝: 빠르게 올라온 힘으로 잠깐 붕~ 떠올랐다 착지 (그 뒤엔 빨리 원래 속도로)
  if (P.vliftRun && !s.vlift && !s.gap && !s.ramp && !P.air) {
    const va = P.vx * s.tx + P.vz * s.tz;
    let clear = true; for (let k = P.idx; k < Math.min(S.length, P.idx + 40); k++) if (S[k].gap || S[k].ramp || S[k].fall || S[k].stone) { clear = false; break; }
    if (clear && va > def.flow * 2.2) {
      P.vliftRun = false; P.postLiftT = 1.6;
      P.vx *= 0.75; P.vz *= 0.75;   // 위로 튀는 만큼 앞으로는 조금 덜 (다음 직선 안에 착지)
      P.air = true; P.vy = 3.4; P.y = s.y; P.lat = lat; P.prog = s.d + along;
      Sfx.whoosh(); Sfx.quack(1.5); burst(P.x, P.y + 0.1, P.z, 12, 2.2, 0.08, 0.5);
      return;
    }
  }
  P.vliftRun = !!s.vlift;
  if (P.postLiftT > 0) {   // 붕 뜬 뒤: 너무 빠른 속도는 금방 줄여서 다음 코너에서 날아가지 않게
    P.postLiftT -= dt;
    const va = P.vx * s.tx + P.vz * s.tz, cap = def.flow * 1.6;
    if (va > cap) { const k = (va - cap) * Math.min(1, 2.2 * dt); P.vx -= s.tx * k; P.vz -= s.tz * k; }
  }

  // 점프대 끝을 지나 끊어진 곳에 들어서면 → 앞으로 가던 속도만큼 날아오름
  if (s.gap && s.hop) {   // 🪨 징검다리: 다음 돌까지 일정하게 폴짝 (좌우는 직접 맞춤)
    const vl = P.vx * s.nx + P.vz * s.nz;
    P.vx = s.tx * HOP_V + s.nx * vl; P.vz = s.tz * HOP_V + s.nz * vl;
    P.air = true; P.vy = HOP_VY; P.hopAir = true; P.y = s.y;
    Sfx.quack(1.55);
    if (!world.stoneHint) { world.stoneHint = true; showToast(t('stoneToast'), 1800); }
    return;
  }
  if (s.loopIn && !P.loop && !(P.loopCool > 0) && world.loops) {   // 🎢 루프 입구: 관으로 쏙 → 한 바퀴
    const L = world.loops.find(q => q.idx === P.idx) || world.loops.find(q => Math.abs(q.idx - P.idx) < 3);
    if (L) {
      const va = Math.max(0, P.vx * s.tx + P.vz * s.tz);
      P.loop = { L, th: 0, lat0: P.lat, spd: Math.max(va, def.flow * 1.6) };
      Sfx.whoosh(); Sfx.quack(1.4);
      if (!world.loopHint) { world.loopHint = true; quietToast(t('loopToast'), 1500); }
      return;
    }
  }
  if (s.gap && s.cliff) {   // ⛰️ 절벽 끝: 그대로 아래 웅덩이로 떨어짐. 최고 속도의 80% 이상이면 웅덩이를 스치듯 건너감
    const va = Math.max(0, P.vx * s.tx + P.vz * s.tz);
    P.air = true; P.vy = 1.7 + Math.min(0.8, va * 0.1); P.cliffAir = true; P.cliffFast = va >= 0.8 * (def.flow + CLIFF_VMAX_ADD);   // 물 끝에서 폴짝 뛰어내림
    Sfx.quack(1.2); buzz(25, 120);
    for (let k = 0; k < 10; k++) spawnDrop(P.x + (Math.random() - 0.5) * 0.5, P.y + 0.05, P.z + (Math.random() - 0.5) * 0.5, -s.tx * (0.5 + Math.random()) + (Math.random() - 0.5), 1 + Math.random() * 1.4, -s.tz * (0.5 + Math.random()) + (Math.random() - 0.5), 0.07, 0.45);   // 발 박차는 물보라
    return;
  }
  if (s.gap) {
    let va = Math.max(0, P.vx * s.tx + P.vz * s.tz);
    if (world.coinRace || world.waveRace) {   // 🛝 슬라이드 레이스 점프대: 느려진 채로 와도 슬라이드 기본 빠르기로는 튀어 올라 건너감 (떨어졌다 바로 앞에서 다시 시작해도)
      const need = def.flow * SLIDE_RACE_FLOW + 1.5;
      if (va < need) { P.vx += s.tx * (need - va); P.vz += s.tz * (need - va); va = need; }
    }
    P.air = true; P.y = P.rampY || s.y; P.vy = world.coinRace || world.waveRace ? Math.min(va * JUMP_VY, 3.0) : va * JUMP_VY; P.bigAir = s.big;   // 🛝 코인 레이스: 가파른 내리막이라 낮고 짧게 (아니면 커브 밖까지 날아감)
    Sfx.quack(1.3);
    return;
  }

  // 출발점 뒤로는 못 감
  if (P.idx === 0 && along < 0) {
    P.x -= along * s.tx; P.z -= along * s.tz;
    const va = P.vx * s.tx + P.vz * s.tz;
    if (va < 0) { P.vx -= va * s.tx; P.vz -= va * s.tz; }
  }

  // 좌/우 경계 처리
  const lim = s.w - DUCK_R, lc = s.so || 0;   // lc: 징검다리 돌 가운데 (좌우로 엇갈림)
  for (const sg of [1, -1]) {
    const hasWall = (sg === 1 ? s.wl : s.wr) || s.island || shieldT > 0 || (s.sd === sg && s.sdz < -0.05);   // (⤵️ 꺼진 물길: 물가가 높아 바깥은 돌벽처럼)   // 방패 중·섬 위 물가는 벽처럼
    const over = (lat - lc) * sg - lim;
    if (!hasWall && over > -0.55 && !s.gap && !s.cliff && (lat - lc) * sg <= s.w + 0.05) spillEdge(S, s, sg, lc, over, dt);   // 💦 벽 없는 커브 끝: 물이 넘침
    if (over <= 0) continue;
    if (hasWall) {
      P.x -= s.nx * sg * over; P.z -= s.nz * sg * over; lat = lc + sg * lim;
      const vn = (P.vx * s.nx + P.vz * s.nz) * sg;
      if (vn > 0) {
        P.vx -= s.nx * sg * vn * (1 + WALL_REST); P.vz -= s.nz * sg * vn * (1 + WALL_REST);
        if (vn > 1.2 && elapsed - lastBump > 0.25) {
          lastBump = elapsed; Sfx.bump(); buzz(30, 120); stats.bumps++;
          burst(P.x + s.nx * sg * 0.3, P.y + 0.2, P.z + s.nz * sg * 0.3, 6, 1.6, 0.07, 0.45);
        }
      }
    } else if ((lat - lc) * sg > s.w + 0.05) {
      startFall(); return;
    }
  }
  // 🎢 루프 입구 깔때기: 왼쪽이 좁아지는 만큼 벽처럼 밀어 줌 (루프에서 막 내려온 직후엔 출구 줄이라 빼고)
  if (s.lf > 0.01 && !(P.loopCool > 0)) {
    const edge = funnelEdge(s) - DUCK_R, over = lat - edge;
    if (over > 0) {
      P.x -= s.nx * over; P.z -= s.nz * over; lat = edge;
      const vn = P.vx * s.nx + P.vz * s.nz;
      if (vn > 0) { P.vx -= s.nx * vn; P.vz -= s.nz * vn; }   // 튕기지 않고 둑을 따라 미끄러지듯
    }
  }
  // 🔀 갈림길 가운데 섬: 섬에 들어서기 전에 있던 쪽 길로만 다님 (섬에 부딪히면 튕김)
  if (s.ih > 0.02) {
    const sg = P.forkSide || (lat >= 0 ? 1 : -1), lim2 = s.ih + DUCK_R, over = lim2 - (lat - s.ic) * sg;
    if (over > 0) {
      P.x += s.nx * sg * over; P.z += s.nz * sg * over; lat = s.ic + sg * lim2;
      const vn = -(P.vx * s.nx + P.vz * s.nz) * sg;
      if (vn > 0) {
        P.vx += s.nx * sg * vn * (1 + WALL_REST); P.vz += s.nz * sg * vn * (1 + WALL_REST);
        if (vn > 1.2 && elapsed - lastBump > 0.25) { lastBump = elapsed; Sfx.bump(); buzz(30, 120); stats.bumps++; }
      }
    }
  } else P.forkSide = lat >= 0 ? 1 : -1;
  { const k0 = world.coinRace && world.carts[0] && world.carts[0].cars ? world.carts[0] : null;   // 🎢 찜한 기차를 지나쳐 가지 않음 (그 옆에서 폴짝)
    if (k0 && k0.myCar && k0.myCar.st === 'claimed' && s.d + along > k0.myCar.d + 0.2) {
      const back = s.d + along - (k0.myCar.d + 0.2); P.x -= s.tx * back; P.z -= s.tz * back;
      const va = P.vx * s.tx + P.vz * s.tz; if (va > 0) { P.vx -= s.tx * va; P.vz -= s.tz * va; }
    }
  }
  if (world.coinRace && s.rail) {   // 🎢 롤러코스터 옆 물길: 레일 쪽 돌턱에 막힘
    const lim2 = s.dockOff - DOCK_IN - DUCK_R, over = lat - lim2;
    if (over > 0) { P.x -= s.nx * over; P.z -= s.nz * over; lat = lim2; const vn = P.vx * s.nx + P.vz * s.nz; if (vn > 0) { P.vx -= s.nx * vn; P.vz -= s.nz * vn; } }
  }
  P.lat = lat;
  P.prog = s.d + along;
  for (const b of world.boosts) {   // ⚡ 가속 패드
    if (Math.abs(P.idx - b.idx) > 5 || Math.abs(lat - b.off) > b.hw + 0.2) continue;
    if (elapsed - b.hitT > 1) {
      Sfx.whoosh(); burst(P.x, P.y + 0.2, P.z, 10, 2, 0.07, 0.45);
      P.vx += s.tx * 1.5; P.vz += s.tz * 1.5; stats.boosts++;
      if (P.boostT < 0.5 && !(world.race && world.race.st === 'run')) quietToast(t('boostToast'), 900);   // 레이스 중엔 진행 막대를 가리지 않게
    }
    b.hitT = elapsed; P.boostT = BOOST_T;
  }
  // 물길 높이 (샘플 사이 보간)
  const nb = S[clamp(P.idx + (along >= 0 ? 1 : -1), 0, S.length - 1)];
  const span = Math.abs(nb.d - s.d) || 1;
  const nbY = nb.gap && !s.gap ? s.y : nb.y;   // (다음이 절벽·점프 틈이면 그 아래 높이로 끌려 내려가지 않게: 물 끝까지 같은 높이로 가서 뜀)
  P.y = lerp(s.y, nbY, clamp(Math.abs(along) / span, 0, 1)) + (s.bank || 0) * lat;   // 기울어진 코너: 옆 높이만큼
  if (s.sd) P.y += lerp(s.sdz || 0, nb.sdz || 0, clamp(Math.abs(along) / span, 0, 1)) * dipW(s, lat);   // ⤵️ 한쪽만 쑥 꺼지는 구간
  P.slope = s.slope - (P.dipRate || 0);
  if (s.ramp) P.rampY = P.y;
  for (const m of world.mills) {   // 물레방아: 물에 잠긴 날개에 부딪히면 뒤로 크게 튕겨 나감
    const mx = P.x - m.x, mz = P.z - m.z;
    const ma = mx * m.s.tx + mz * m.s.tz, ml = mx * m.s.nx + mz * m.s.nz;
    if (Math.abs(ml) > m.w + 0.3 || Math.abs(ma) > m.R + 0.6 || Math.abs(m.y - P.y) > 1) continue;
    // 오리 몸(아래·가운데·머리 높이) 중 어디든 날개와 겹치면 부딪힘. 오리가 클수록 머리도 높음
    const sc = duck.scale.x, hs = [0.15, 0.5 * sc, 0.85 * sc], span = m.w * 2 + 0.1, lx = -ml;   // lx: 로컬 x (오른쪽 +)
    for (const { sd, off } of m.blades) {   // 3등분: 가운데는 빈칸, 양쪽 날개는 90° 엇갈림 (30~ 한쪽은 날개 4개)
      if (Math.abs(lx - sd * span / 3) > span / 6 + DUCK_R * 0.6) continue;   // 오리가 그쪽 칸에 걸쳐 있지 않으면 안 부딪힘
      let phi = m.theta + off;
      phi = Math.atan2(Math.sin(phi), Math.cos(phi));          // 0 = 바로 아래를 향함
      if (Math.cos(phi) <= 0.05) continue;                      // 위쪽을 향한 날개
      let pa = 0, best = 1e9;
      for (const h of hs) {   // 그 높이에서 날개의 앞뒤 위치 (날개 끝이 그 높이까지 내려와야 함)
        const down = m.H - h;
        if (down <= 0 || Math.cos(phi) * m.R < down) continue;
        const p = down * Math.tan(phi);
        if (Math.abs(ma - p) < Math.abs(best)) { best = ma - p; pa = p; }
      }
      const pd = best, minD = 0.08 + DUCK_R * 0.85;
      if (Math.abs(pd) >= minD) continue;
      const sg = pd >= 0 ? 1 : -1;
      P.x += m.s.tx * (pa + sg * minD - ma); P.z += m.s.tz * (pa + sg * minD - ma);
      const va = P.vx * m.s.tx + P.vz * m.s.tz;
      const kick = shieldT > 0 ? 1.2 : 3.2;
      const nv = sg > 0 ? Math.max(va, 1.5) : -kick;            // 뒤에서 부딪히면 뒤로 튕김
      P.vx += m.s.tx * (nv - va); P.vz += m.s.tz * (nv - va);
      if (elapsed - m.hitT > 0.5) {
        m.hitT = elapsed; stats.millHits++;
        Sfx.bump(); buzz(90, 230); Sfx.quack(1.4);
        burst(P.x, P.y + 0.4, P.z, 10, 2.2, 0.09, 0.5);
      }
    }
  }
  for (const L of world.logs) {   // 통나무: 부딪히면 튕겨 나감 (방패 중엔 멈추기만)
    if (Math.abs(L.y - P.y) > 1) continue;
    const ex = L.bx - L.ax, ez = L.bz - L.az;
    const t = clamp(((P.x - L.ax) * ex + (P.z - L.az) * ez) / (ex * ex + ez * ez), 0, 1);
    const cx = L.ax + ex * t, cz = L.az + ez * t;
    let nx = P.x - cx, nz = P.z - cz; const d = Math.hypot(nx, nz), minD = (L.r || 0.3) + DUCK_R;
    if (d >= minD) continue;
    if (d < 1e-4) { nx = -s.tx; nz = -s.tz; } else { nx /= d; nz /= d; }
    P.x = cx + nx * minD; P.z = cz + nz * minD;
    const vn = P.vx * nx + P.vz * nz;
    if (vn < 0) {
      stats.logHits++;
      const shield = shieldT > 0;
      P.vx -= nx * vn * (shield ? 1 : 1.6); P.vz -= nz * vn * (shield ? 1 : 1.6);
      if (!shield) { P.vx += nx * 1.2; P.vz += nz * 1.2; }
      if (-vn > 0.8 && elapsed - lastBump > 0.25) {
        lastBump = elapsed; Sfx.bump(); buzz(50, 170);
        burst(cx, P.y + 0.3, cz, 8, 1.8, 0.08, 0.5);
        if (L.snowman) { L.wob = 1; burst(cx, P.y + 0.6, cz, 22, 2.8, 0.1, 0.7); Sfx.plop(); }   // ⛄ 눈사람: 눈가루가 펑 + 흔들흔들
      }
    }
  }
  for (const L of world.bumpLogs || []) {   // 🪵 낮은 통나무: 막지 않고 넘어감. 엉덩방아 쿵 + 속도 조금 줄어듦 (방패 중엔 덜)
    if (P.prog < L.d - 3) { L.hit = false; continue; }   // 다시 뒤로 가면(되살아나기 등) 또 넘을 수 있게
    if (L.hit || P.air || P.prog < L.d - 0.1 || P.prog > L.d + 1.5 || Math.abs(L.y - P.y) > 1) continue;
    if (P.lat < L.lo - DUCK_R * 0.6 || P.lat > L.hi + DUCK_R * 0.6) continue;   // 통나무 옆으로 비켜 가면 그냥 지나감
    L.hit = true; stats.bumps = (stats.bumps || 0) + 1;
    const k = shieldT > 0 ? 0.85 : 0.62;
    P.vx *= k; P.vz *= k; P.boostT = 0; P.bumpT = BUMP_T;
    Sfx.bump(); buzz(80, 220); Sfx.splash(0.3); setTimeout(() => Sfx.quack(1.35), 120);
    burst(P.x, P.y + 0.25, P.z, 12, 2.2, 0.08, 0.5);
    if (!world.bumpSaid) { world.bumpSaid = true; quietToast(t('bumpLogToast'), 1400); }
  }
  if (P.bumpT > 0) P.bumpT = Math.max(0, P.bumpT - dt);
  if (world.winds.length || world.gates.length) featurePhysics(S[P.idx], dt);   // 🌬️ 바람 · 🚪 수문
  for (const f of world.fountains) {   // ⛲ 물기둥이 솟는 중에 닿으면 위로 붕 (방패 중엔 괜찮음)
    if (f.phase !== 'erupt' || f.h < 0.8 || shieldT > 0 || Math.abs(f.y - P.y) > 1) continue;
    if ((P.x - f.x) ** 2 + (P.z - f.z) ** 2 < (f.R + DUCK_R) ** 2) {
      P.held = { f, t: 0 }; stats.fountains++;
      f.t = Math.max(f.t, FOUNTAIN_HOLD + 0.2);   // 떠 있는 동안 물기둥 유지
      Sfx.whoosh(); Sfx.quack(1.5);
      burst(f.x, f.y + 0.4, f.z, 18, 3, 0.1, 0.7);
      quietToast(t('fountainToast'), 1400);
      break;
    }
  }
  for (const c of world.crabs) {   // 꽃게: 부딪히면 옆으로 밀려남
    const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz), minD = 0.45 + DUCK_R;
    if (d >= minD || Math.abs(c.y - P.y) > 1) continue;
    const ux = dx / (d || 1), uz = dz / (d || 1);
    P.x = c.x + ux * minD; P.z = c.z + uz * minD;
    if (elapsed - c.hitT > 0.6) {
      c.hitT = elapsed; stats.crabHits++;
      const kick = shieldT > 0 ? 1.5 : 3;
      P.vx += ux * kick; P.vz += uz * kick;
      Sfx.bump(); buzz(70, 210); Sfx.pinch(); setTimeout(() => Sfx.quack(1.6), 120);   // 찰칵찰칵 → 꽥!
      burst(c.x, P.y + 0.4, c.z, 8, 2, 0.08, 0.5);
      c.snapT = 0.4;   // 집게 딱!
      // ✂️ 꼬집기: 꽃게가 오리 쪽으로 홱 돌아 집게를 뻗어 딱딱 집음 → 오리는 아야! 하고 펄쩍 (💢)
      c.pinchT = PINCH_T; c.pinchYaw = Math.atan2(-(P.x - c.x), -(P.z - c.z));   // (꽃게 얼굴 = -z)
      P.pinchT = PINCH_T;
      for (let k = 0; k < 5; k++) spawnSprite(starTex, (P.x + c.x) / 2, P.y + 0.5, (P.z + c.z) / 2, (Math.random() - 0.5) * 3, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 3, 0.2, 0.5);
      if (shieldT <= 0 && state === 'playing' && elapsed - crabHeartT >= 1) {   // 🦀 꼬집히면 하트 반 개 (한 번 꼬집힌 뒤 1초 동안은 또 부딪혀도 하트 그대로)
        crabHeartT = elapsed;
        hearts = Math.max(0, hearts - 0.5); updateHeartsHud(true);
        if (hearts <= 0) { P.fallIdx = P.idx; outOfHearts(); return; }
        quietToast(t('crabToast', hearts), 1300);
      }
    }
  }
  const ck = world.clock;   // ⏰ 시계: 코스 80~88% 지점에서 지금 속도로는 시간이 빠듯하면 앞(90%)에 나타남
  if (ck && !ck.shown && !ck.skip && state === 'playing') {
    const f = P.prog / world.total;
    if (f >= 0.88 || P.idx > ck.idx - 12) ck.skip = true;   // 여유 있게 지나왔으면 이번 판엔 안 나옴
    else if (f >= 0.8) {
      const left = world.limit - timeT, pace = P.prog / Math.max(timeT, 1), need = (world.total - P.prog) / Math.max(pace, 0.5);
      if (left < need * 1.15 + 2) {
        ck.shown = true; ck.g.visible = true; ck.popT = elapsed;
        Sfx.power(); quietToast(t('clockAppear'), 1600);
      }
    }
  }
  if (ck && ck.shown && !ck.taken && (ck.x - P.x) ** 2 + (ck.z - P.z) ** 2 < 1.44 &&   // (조금 넉넉하게: 1.2)
      Math.abs(ck.y - P.y) < 1) {
    ck.taken = true; ck.g.visible = false;
    world.limit += ck.bonus;
    Sfx.power();
    burst(ck.x, ck.y + 0.8, ck.z, 16, 2.4, 0.09, 0.7);
    quietToast(t('clockToast', ck.bonus), 1500);
  }
  for (const it of world.items) {   // 방패 아이템 줍기
    if (!it.taken && (it.x - P.x) ** 2 + (it.z - P.z) ** 2 < 0.95 * 0.95 && Math.abs(it.y - P.y) < 1) takeItem(it);
  }
  if (s.fall) { P.inFall = true; P.onLip = !!s.lip; }
  else if (P.inFall) { // 폭포 아래 착수: 첨벙!
    P.inFall = false;
    const va = P.vx * s.tx + P.vz * s.tz;
    let walled = true;   // 착지할 곳까지 양쪽 난간이 있을 때만 뜀 (난간 없는 곳에서 옆으로 날아가 떨어지지 않게)
    for (let k = P.idx; k < Math.min(S.length, P.idx + 30); k++) if (!S[k].wl || !S[k].wr || S[k].gap) { walled = false; break; }
    if (P.onLip && walled && !P.air && !s.gap && va > def.flow * 1.3) {   // 💦 큰 폭포 끝의 살짝 들린 턱: 빠르게 내려왔으면 붕~ 살짝 뛰었다 첨벙
      P.onLip = false;
      const vl = P.vx * s.nx + P.vz * s.nz; P.vx -= s.nx * vl * 0.7; P.vz -= s.nz * vl * 0.7;   // 옆으로 미끄러지던 속도는 줄여서 똑바로 뜀
      P.air = true; P.vy = 1.8 + Math.min(1.2, va * 0.1); P.y = s.y;
      Sfx.whoosh(); Sfx.quack(1.4);
      burst(P.x, P.y + 0.1, P.z, 22, 3, 0.1, 0.65);   // 턱에서 물보라가 확 튐
    } else {
      Sfx.splash(0.6); Sfx.quack(1.15);
      burst(P.x, P.y + 0.1, P.z, 18, 2.6, 0.1, 0.6);
    }
    P.onLip = false;
  }
  checkEnd();
}
function checkEnd() {
  if (world.epiD && P.prog >= world.epiD) startOutro();   // 🏁 레벨 60: 결승선 → 혼자 넓은 물길을 헤엄쳐 집으로
  else if (P.prog >= world.total - 0.2) startWin();
  else if (timeT >= world.limit) timeUp();
}

// 🪃 부메랑: 빠를수록 높이 (1.2 ~ BOOM_H), 높이 올라갈수록 오래 걸림
function startBoom(B, def) {
  const va = Math.max(def.flow, P.vx * B.tx + P.vz * B.tz);
  const h = clamp(1.5 + (va - 6) * 0.7, B.k < 0.5 ? 2.6 : 1.5, BOOM_H) * B.k;   // (🪃🪃 아주 작은 부메랑은 짧은 내리막이라 느려도 벽 반쯤은 올라가게)   // 그냥 내려오면 약 3.6 · 힘껏 밀면 꼭대기 4.5 (작은 부메랑은 크기만큼)
  P.bm = { B, t: 0, h, T: 1.2 + 0.36 * h, v: va, lat0: clamp(P.lat, -B.w + 0.45, B.w - 0.45) };
  P.idx = B.i0; P.slope = 0; P.boostT = 0;
  Sfx.whoosh(); Sfx.quack(1.4);
  if (!world.boomHint) { world.boomHint = true; quietToast(t('boomToast'), 1600); }
}
function boomStep(dt) {
  const b = P.bm, B = b.B, S = world.samples;
  b.t += dt / b.T;
  const tau = Math.min(1, b.t), p = boomPose(B, tau, b.h, b.lat0);
  if (dt > 0) { P.vx = (p.x - P.x) / dt; P.vz = (p.z - P.z) / dt; }
  P.x = p.x; P.y = p.y; P.z = p.z; b.yaw = p.yaw; b.pitch = p.ph > 0.02 ? p.pitch : 0; P.slope = 0;
  if (dt > 0 && Math.random() < dt * 40) spawnDrop(P.x + (Math.random() - 0.5) * 0.5, P.y + 0.1, P.z + (Math.random() - 0.5) * 0.5, -B.tx * 1.5 * Math.cos(Math.PI * tau), 1 + Math.random(), -B.tz * 1.5 * Math.cos(Math.PI * tau), 0.06, 0.4);
  if (tau < 1) return;
  const s = S[B.out], lat = clamp(b.lat0, -s.w + 0.45, s.w - 0.45), spd = Math.max(b.v * 0.9, LEVELS[levelIdx].flow * 1.3);
  P.bm = null; P.idx = B.out; P.lat = lat; P.prog = s.d;
  P.x = s.x + s.nx * lat; P.z = s.z + s.nz * lat; P.y = s.y; P.vx = s.tx * spd; P.vz = s.tz * spd; P.vy = 0;
  P.yaw = Math.atan2(-s.tx, -s.tz);
  Sfx.splash(0.5); burst(P.x, P.y + 0.1, P.z, 16, 2.4, 0.09, 0.55);
}
// 🌪️ 깔때기: ① 그릇 벽을 빙글빙글 돌며 가운데로 ② 구멍으로 쑥 (빙글 돌며) ③ 아래 관을 지나 나오는 물길로 슝
function funStep(dt) {
  const f = P.fn, F = f.F, S = world.samples, T1 = F.t1 || FUN_T1, T = T1 + FUN_T2 + FUN_T3;   // (작은 깔때기는 얕고 짧게 돎)
  f.t += dt;
  const px = P.x, pz = P.z;
  if (f.t < T1) {
    const p = funPose(F, f.t / T1, f.dth || 0), q = funPose(F, Math.min(1, (f.t + 0.05) / T1), f.dth || 0), ek = 1 - smooth01(f.t / 0.5);
    P.x = p.x + (f.ox || 0) * ek; P.y = p.y + (f.oy || 0) * ek; P.z = p.z + (f.oz || 0) * ek; f.yaw = Math.atan2(-(q.x - p.x), -(q.z - p.z));
    const wall = Math.atan(F.dep * 1.7 * Math.pow(clamp((p.r - F.rh) / (F.rb - F.rh), 0, 1), 0.7) / (F.rb - F.rh));   // 그릇 벽 기울기만큼 몸이 가운데로 기울어짐
    f.roll = F.sg * wall * 0.9; f.pitch = 0;
    if (dt > 0 && Math.random() < dt * 30) spawnDrop(P.x, P.y + 0.1, P.z, (Math.random() - 0.5) * 1.5, 0.8 + Math.random(), (Math.random() - 0.5) * 1.5, 0.05, 0.35);
  } else if (f.t < T1 + FUN_T2) {   // 구멍으로 쑥
    const u = (f.t - T1) / FUN_T2, p0 = funPose(F, 1, f.dth || 0);
    P.x = lerp(p0.x, F.cx, Math.min(1, u * 3)); P.z = lerp(p0.z, F.cz, Math.min(1, u * 3)); P.y = lerp(F.yBot, F.yOut, u * u);
    f.yaw = (f.yaw || 0) + F.sg * dt * 14; f.roll *= 0.8;
    if (!f.dropped) { f.dropped = true; Sfx.splash(0.4); }
  } else if (f.t < T) {   // 아래 관을 지나 슝
    const u = (f.t - T1 - FUN_T2) / FUN_T3, X = S[F.out];
    P.x = lerp(F.cx, X.x, u); P.z = lerp(F.cz, X.z, u); P.y = F.yOut; f.yaw = Math.atan2(-F.tx, -F.tz); f.roll = 0;
  } else {
    const X = S[F.out], spd = Math.max(LEVELS[levelIdx].flow * 1.9, f.v * 0.8);
    P.fn = null; P.idx = F.out; P.lat = 0; P.prog = X.d; P.x = X.x; P.z = X.z; P.y = X.y;
    P.vx = X.tx * spd; P.vz = X.tz * spd; P.vy = 0; P.yaw = Math.atan2(-X.tx, -X.tz); P.boostT = 0.6;
    Sfx.splash(0.6); burst(P.x, P.y + 0.1, P.z, 18, 2.6, 0.1, 0.6);
    return;
  }
  if (dt > 0) { P.vx = (P.x - px) / dt; P.vz = (P.z - pz) / dt; }
  P.slope = 0;
}
function startFall(keepVy) {
  buzz(140, 230);   // 📳 물길 밖으로 떨어짐
  state = 'falling';
  P.fallIdx = P.idx; stats.falls++;
  if (!keepVy) P.vy = 2.5;
  P.spin = (Math.random() < 0.5 ? -1 : 1) * 6;
  Sfx.fallOff();   // 🪂 꽈악~ 휘이잉~ (예전 높은 꽥꽥은 메신저 알림음처럼 들렸음)
}
// ---------- 미션: 레벨마다 3개, 성공한 미션 하나당 별 1개 ----------
// 한 번 성공한 미션은 저장되어 계속 별로 남음 (나머지는 다음 도전에서 채우면 됨)
const stats = { snow: 0, balloons: 0, coins: 0, boosts: 0, falls: 0, bumps: 0, logHits: 0, crabHits: 0, whirls: 0, items: 0, millHits: 0, jumpFails: 0, fountains: 0, gravel: 0, slows: 0, surfs: 0, crashes: 0, prey: 0, targets: 0 };
const FOUNTAIN_HOLD = 1.5;
let crabHeartT = -9;   // 🦀 마지막으로 꽃게 때문에 하트를 잃은 때 // 분수 위에 떠 있는 시간(초)
function resetStats() { for (const k in stats) stats[k] = 0; }
function missionsFor(n, W) {
  if (W.sled) return [{ id: 'place', v: 3 }, { id: 'snow', v: Math.max(5, Math.round(W.snowflakes.length * 0.4 / 5) * 5) }, { id: 'win' }];   // ❄️🛷 3등 안 / 눈송이 N개 / 1등
  if (W.waveRace) return [{ id: 'win' }, { id: 'surf', v: 4 }, { id: 'prey' }];   // 🏄🦅 1등 / 파도 4번 타기 / 독수리에게 한 번도 안 잡히기
  if (W.coinRace) {   // 🛝🪙 코인 슬라이드 레이스: 코인 1등 / 코인 N개 / 느려지는 장애물 N번 이하
    const nc = W.coins.length;
    return [{ id: 'win' }, { id: 'coins', v: Math.round(nc * 0.16 / 5) * 5 }, { id: 'slows', v: 2 }];
  }
  if (W.raceK) {   // 🏁 레이스: N등 안에 들기 / 아기 오리 데려가기 / 1등 (레이스 1은 가속 패드)
    const k = W.raceK, pv = Math.max(1, Math.ceil((k + 1) / 2)), list = [pv === 1 ? { id: 'win' } : { id: 'place', v: pv }];   // ('1등 안에 들기' → '1등 하기')
    if (W.babies.length) list.push({ id: 'babies', v: Math.ceil(W.babies.length * 0.8) });
    if (k === 1) list.push({ id: 'boost', v: 3 });
    else if (W.trackBalloons && W.trackBalloons.length) list.push({ id: 'balloons', v: Math.ceil(W.trackBalloons.length * 0.7) });   // 🎈 ('N등 안에'와 '1등'이 겹쳐서 → 풍선 날리기)
    else list.push({ id: 'win' });
    return list;
  }
  const list = [
    // ⏱ 시간 미션: 레벨 1~3은 제한 시간의 55·65·75%, 그 뒤로는 82% 안에 도착 (테스트 봇 최고 기록 기준으로 아슬아슬하게)
    // ⭐시간 미션: 레벨 1~3은 예전 시간 그대로, 그 뒤로는 (20% 줄인) 제한 시간의 90% 안에 도착
    { id: 'time', v: n <= 5 ? STAR_1_5[n - 1] : Math.ceil(W.limit * 0.9) },
    // 💗 한 번도 안 떨어지기 · 보통 난이도 레벨 30~44는 2번 이하, 45~는 3번 이하로 떨어지기 (코스가 길어서)
    n >= 30 && !isHard() ? { id: 'falls', v: n >= 45 ? 3 : 2 } : { id: 'nofall' },
  ];
  // 떨어질 곳(난간 없는 물가·점프 틈)이 하나도 없는 코스(레벨 1)는 '안 떨어지기'가 말이 안 되니 코인 미션으로
  if (W.boss) list[1] = { id: 'boss', v: W.boss.kind };   // 👹 보스 레벨: (그 보스 이름)에게 한 번도 안 잡히기
  else if (!W.samples.some(s => !s.wl || !s.wr || s.gap)) list[1] = W.coins.length ? { id: 'coins', v: Math.round(W.coins.length * 0.7) } : { id: 'bumps', v: 3 };
  const extra = [];                                  // 세 번째 미션은 레벨에 있는 것 중에서
  if (W.babies.length) extra.push({ id: 'babies', v: Math.ceil(W.babies.length * 0.7) });
  else {
    if (W.targets && W.targets.length) extra.push({ id: 'target' });   // 🎯 멀리뛰기 과녁에 착지
    else if (W.samples.some(s => s.gap)) extra.push({ id: 'jump' });
    if (W.crabs.length) extra.push({ id: 'crab' });
    if (W.whirls.length) extra.push({ id: 'whirl' });
    if (W.boosts.length) extra.push({ id: 'boost', v: Math.min(2, W.boosts.length) });   // (예전 '통나무 안 부딪히기'는 너무 어려워서 바꿈)
    if (n >= 12) extra.push({ id: 'prey' });   // 🦅🐊 천적(물속 천적 12~, 까마귀 20~, 독수리 30~)에게 한 번도 안 잡히기 → 이 미션이면 물속 천적이 꼭 나옴
    if (W.coins.length >= 10) extra.push({ id: 'coins', v: Math.round(W.coins.length * 0.7) });   // 🪙 길 위 코인의 70% ('방패 먹기'는 너무 쉬워서 뺌)
    if (n < 12 || !extra.length) extra.push({ id: 'bumps', v: 3 });   // 🧱 낮은 레벨은 코인·난간 미션이 번갈아 나오게
  }
  if (W.trackBalloons && W.trackBalloons.length >= 5 && !W.babies.length && n % 3 === 0) list.push({ id: 'balloons', v: Math.ceil(W.trackBalloons.length * 0.7) });   // 🎈 3의 배수 레벨: 길 위 풍선 날리기
  else list.push(extra[n % extra.length]);
  return list;
}
const missionText = m => t('m_' + m.id, m.v);
function missionDone(m, tm) {
  switch (m.id) {
    case 'snowmen': return (stats.balloons || 0) >= m.v;   // ⛄ 언 물길: 연꽃 대신 눈사람 꾸미기 (같은 수)
    case 'time': return tm <= m.v;
    case 'nofall': return stats.falls === 0;
    case 'falls': return stats.falls <= m.v;
    case 'prey': return stats.prey === 0;
    case 'target': return stats.targets > 0;
    case 'babies': return babyGot >= m.v;
    case 'crab': return stats.crabHits === 0;
    case 'mill': return stats.millHits === 0;
    case 'jump': return stats.jumpFails === 0;
    case 'whirl': return stats.whirls === 0;
    case 'boost': return stats.boosts >= m.v;
    case 'item': return stats.items > 0;
    case 'coins': return (stats.coinPick || 0) >= m.v;
    case 'balloons': return (stats.balloons || 0) >= m.v;
    case 'bumps': return stats.bumps <= m.v;
    case 'boss': return !(stats.bossHits > 0);
    case 'place': return (world.racePlace || 99) <= m.v;
    case 'win': return world.racePlace === 1;
    case 'slows': return stats.slows + stats.whirls + stats.gravel <= m.v;
    case 'surf': return (stats.surfs || 0) >= m.v;
    case 'snow': return (stats.snow || 0) >= m.v;
    case 'crash': return (stats.crashes || 0) <= m.v;
  }
  return false;
}
const starCount = mask => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
const starsHtml = (k, cls) => `<span class="stars ${cls || ''}">` + [0, 1, 2].map(i => `<b class="${i < k ? 'on' : ''}">★</b>`).join('') + '</span>';
function missionListHtml(results, savedMask) {
  return '<span class="mission-list">' + world.missions.map((m, i) => {
    const ok = results ? results[i] : (savedMask >> i) & 1;
    return `<span class="${ok ? 'ok' : ''}">${ok ? '⭐' : '☆'} ${missionText(m)}</span>`;
  }).join('') + '</span>';
}

// 🏁 레이스 결과: 순위 → 코인, 미션 별(레이스 별은 따로 저장: 꾸미기 별에는 안 들어감)
function coinStandHtml(mine) {   // 🛝🪙 코인 레이스 결과: 모은 코인 순 (같으면 내가 앞)
  const rows = [{ me: true, icon: '🐤', c: mine }, ...world.racers.map(r => ({ me: false, icon: r.icon, c: r.coins }))].sort((a, b) => b.c - a.c || b.me - a.me);
  return '<span class="coin-stand" style="display:block;margin:4px 0 6px">' + rows.map((q, i) =>
    `<span style="display:block${q.me ? ';font-weight:bold;color:#e8590c' : ''}">${i + 1}. ${q.icon} ${q.me ? t('meLabel') : ''} 🪙 ${q.c}</span>`).join('') + '</span>';
}
const raceRec = k => ((save.race || {})[k]) || { mask: 0, best: 0 };
function raceWin(tm) {
  const k = world.raceK, total = world.racers.length + 1, CR = world.coinRace, mine = world.myCoins || 0;
  const place = CR ? coinPlace() : 1 + world.racers.filter(r => r.done && !r.out).length;   // 🛝🪙 코인 레이스: 결승선을 지나는 순간 모은 코인 수로
  world.racePlace = place;
  const results = world.missions.map(m => missionDone(m, tm));
  const runMask = results.reduce((a, ok, i) => a | (ok ? 1 << i : 0), 0);
  save.race = save.race || {};
  const rec = raceRec(k), prevMask = rec.mask;
  save.race[k] = { mask: rec.mask | runMask, best: rec.best ? Math.min(rec.best, place) : place };
  const reward = ([0, 10 + 2 * k, 6 + k, 4][place] || 2) + (CR ? Math.floor(mine / 5) : 0);   // 코인 레이스: 모은 코인 5개당 +1
  save.coins = (save.coins || 0) + reward; stats.coins += reward; updateCoinsHud(true);
  let sledSnow = 0, crownNew = false;
  if (world.sled) {   // ❄️🛷 눈썰매 레이스: 순위만큼 눈송이 덤 + 처음 1등하면 👑 얼음 왕관
    sledSnow = [0, 10, 6, 3][place] || 1;
    save.snow = (save.snow || 0) + sledSnow; updateSnowHud(true);
    if (place === 1 && !(save.looksBought || {}).icecrown) { crownNew = true; (save.looksBought = save.looksBought || {}).icecrown = true; }
  }
  persist();
  $('#raceBar').classList.add('hidden');
  joyZone.classList.add('hidden'); joyReset();
  $('#hint').classList.add('hidden'); $('#btnControl').style.visibility = 'hidden'; $('#btnCalib').style.visibility = 'hidden';
  const savedMask = save.race[k].mask;
  const showResult = () => {
    if (state !== 'win') return;
    showPopup({
      icon: ['', '🥇', '🥈', '🥉'][place] || '🏁', title: t('raceDone', k),
      text: `<span class="race-place">${t('placeBig', place, total)}</span>` + starsHtml(starCount(runMask), 'big pop') +
        (CR ? coinStandHtml(mine) + `🪙 +${stats.coins}` : `${tm.toFixed(1)}s<br>🪙 +${stats.coins}`) + (world.sled ? ` · ❄️ +${stats.snow + sledSnow}` : '') + missionListHtml(results) +
        (savedMask !== runMask ? `<span class="saved-stars">${t('starsSaved')} ${starsHtml(starCount(savedMask), 'small')}</span>` : ''),
      buttons: [[t('playAgain'), () => startLevel(levelIdx)], [t('levels'), () => openLevels(), true]],
    });
  };
  if (crownNew) { const L = LOOKS.find(l => l.id === 'icecrown'); setTimeout(() => cardToast(() => lookThumb(L), t('sledCrownTitle'), t('sledCrownText'), 0, 4), 900); }
  setTimeout(() => {
    if (state !== 'win') return;
    const b = $('#btnFinalResult'); b.classList.remove('hidden');
    b.onclick = () => { Sfx.click(); b.classList.add('hidden'); showResult(); };
  }, 1500);
}
// 🐣 레벨 1 처음 이야기 (첫 화면 연못에서): 주인공은 화면 왼쪽에서 혼자 놀고, 가족은 하트 뿅뿅 → 가족이 화면 오른쪽으로 떠나 버림
//    → 뒤늦게 알아채고 두리번 → 주인공도 오른쪽으로 따라감 → 화면이 서서히 밝아지며 레벨 1 시작
const INTRO = { happy: 2.4, leave: 5.4, look: 7.4 };
let introCamT = 0, introT = 0, introLeavers = [], introSaid = false, introFadeT = -1, introRight = new THREE.Vector3(1, 0, 0);
let introPlay = null;   // 주인공이 혼자 노는 자리(화면 왼쪽) · 폴짝 타이머
const fadeEl = document.createElement('div'), storyEl = document.createElement('div');   // 화면 덮개(서서히 밝아짐) · 이야기 말풍선 (처음 쓸 때 화면에 붙임)
fadeEl.style.cssText = 'position:absolute;inset:0;background:#fffaf0;opacity:0;pointer-events:none;transition:opacity .55s ease;z-index:60';
storyEl.style.cssText = 'position:absolute;left:50%;bottom:20%;transform:translateX(-50%);max-width:86%;padding:10px 16px;border-radius:16px;background:rgba(255,255,255,.92);color:#5a4632;font-size:16px;text-align:center;opacity:0;pointer-events:none;transition:opacity .35s;z-index:55;box-shadow:0 3px 0 rgba(90,70,50,.15)';
let storyHideT = 0;
function storySay(text, ms) { storyEl.textContent = text; storyEl.style.opacity = '1'; clearTimeout(storyHideT); storyHideT = setTimeout(() => { storyEl.style.opacity = '0'; }, ms); }
function playTitleIntro() {
  Sfx.init(); Sfx.setSong(LEVELS[0].theme || themeFor(1)); Sfx.bgmStart();
  if (!fadeEl.parentNode) { $('#app').appendChild(fadeEl); $('#app').appendChild(storyEl); }
  if (!titleScene || !world) showTitleScene();
  show(null); $('#hud').classList.add('hidden'); joyZone.classList.add('hidden'); joyReset();
  state = 'intro'; introT = 0; introSaid = false; introFadeT = -1; introCamT = elapsed;
  const r = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion); r.y = 0; introRight = r.normalize();   // 화면 오른쪽
  introLeavers = titleWander.filter(w => !w.player).map((w, k) => ({ w, delay: w.mom ? 0 : 0.2 + k * 0.16, off: (k % 3 - 1) * 0.7, gone: false }));
  {   // 🐤 주인공이 혼자 놀 자리: 연못 가운데에서 화면 왼쪽으로, 살짝 카메라 쪽
    const c = world.pondC; let cx = camera.position.x - c.x, cz = camera.position.z - c.z; const L = Math.hypot(cx, cz) || 1;
    introPlay = { x: c.x - introRight.x * 1.0 + cx / L * 1.8, z: c.z - introRight.z * 1.0 + cz / L * 1.8, t: 0, hop: 0, nextHop: 0.9, there: false };
  }
  storySay(t('introSkip'), 2000);
  setTimeout(() => { if (state === 'intro') Sfx.quack(1.3); }, 300);
}
function updateIntro(dt) {
  introT += dt;
  if (introFadeT >= 0) {   // 화면이 밝아진 뒤 레벨 1 시작
    introFadeT += dt;
    if (introFadeT > 0.6) { introFadeT = -1; storyEl.style.opacity = '0'; startLevel(0, { skipIntro: true }); requestAnimationFrame(() => { fadeEl.style.opacity = '0'; }); }
    return;
  }
  const c = world.pondC, R = introRight, nx = -R.z, nz = R.x;
  if (introT < INTRO.leave) introSolo(dt);   // 🐤 주인공: 왼쪽에서 혼자 놀이 (가족이 떠나는 줄도 모름)
  if (introT < INTRO.happy) {   // 🥰 가족은 저희끼리 하트 뿅뿅
    const sx = P.x, sz = P.z, sy = P.y, syaw = P.yaw;
    wanderTitleDucks(dt);
    Object.assign(P, { x: sx, z: sz, y: sy, yaw: syaw });   // 주인공은 introSolo 가 움직임
    for (const L of introLeavers) if (Math.random() < dt * 0.8) { const q = L.w.d.position; spawnSprite(heartTex, q.x, q.y + 0.9 * L.w.d.scale.x + 0.3, q.z, 0, 0.7, 0, 0.3, 0.9); }
    return;
  }
  for (const L of introLeavers) {   // 가족: 화면 오른쪽으로 줄지어 헤엄쳐 사라짐
    const w = L.w; if (L.gone) continue;
    if (w.kid) cuteIdle(w.d, dt, elapsed + w.d.userData.ph);
    if (introT < INTRO.happy + L.delay) continue;
    const gx = c.x + R.x * 18 + nx * L.off, gz = c.z + R.z * 18 + nz * L.off;
    const dx = gx - w.x, dz = gz - w.z, D = Math.hypot(dx, dz), v = Math.min(D, (w.mom ? 2.6 : 2.9) * dt);
    w.x += dx / D * v; w.z += dz / D * v;
    let dy = Math.atan2(-dx, -dz) - w.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); w.yaw += dy * damp(5, dt);
    w.d.position.set(w.x, w.y + Math.abs(Math.sin(elapsed * 6 + w.ph)) * 0.04, w.z); w.d.rotation.y = w.yaw;
    if (w.d.userData.mark) w.d.userData.mark.visible = false;
    if (Math.hypot(w.x - c.x, w.z - c.z) > 15) { w.d.visible = false; L.gone = true; }
  }
  // 주인공: (혼자 놀다가) 뒤늦게 알아채고 두리번두리번 → 오른쪽으로 따라감
  if (introT < INTRO.leave) return;
  const toR = Math.atan2(-R.x, -R.z);
  let goal;
  if (introT < INTRO.look) {
    if (!introSaid) { introSaid = true; Sfx.quack(1.6); storySay(t('introLost'), 2400); }
    goal = toR + Math.sin((introT - INTRO.leave) * 3.4) * 1.1 + Math.sin((introT - INTRO.leave) * 1.2) * 1.3;
  } else {
    goal = toR;
    const v = Math.min(3.2, 1.2 + (introT - INTRO.look) * 2.4) * dt;
    P.x += R.x * v; P.z += R.z * v;
    if ((P.x - c.x) * R.x + (P.z - c.z) * R.z > 6 || introT > INTRO.look + 6) introFinish();   // 화면 오른쪽 밖으로 나가면
  }
  let dy = goal - P.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); P.yaw += dy * damp(introT > INTRO.leave && introT < INTRO.look ? 9 : 4, dt);
  P.y = c.y;
}
function introSolo(dt) {   // 🐤 화면 왼쪽으로 헤엄쳐 가서 → 작은 원을 그리며 뱅글뱅글, 가끔 폴짝 첨벙
  const S = introPlay, c = world.pondC;
  let tx = S.x, tz = S.z;
  if (S.there) {
    S.t += dt;
    const a = S.t * 1.7;
    tx = S.x + Math.cos(a) * 0.42; tz = S.z + Math.sin(a) * 0.42;
    S.nextHop -= dt;
    if (S.nextHop <= 0) {
      S.nextHop = 1.1 + Math.random() * 0.7; S.hop = 0.4;
      burst(P.x, c.y + 0.05, P.z, 6, 1.0, 0.05, 0.45); spawnRipple(P.x, c.y, P.z, duck.scale.x * 1.4);
      if (Math.random() < 0.5) Sfx.quack(1.5 + Math.random() * 0.3);
    }
  }
  const dx = tx - P.x, dz = tz - P.z, D = Math.hypot(dx, dz);
  if (!S.there && D < 0.55) { S.there = true; S.t = Math.atan2(P.z - S.z, P.x - S.x) / 1.7; }
  const v = Math.min(D, (S.there ? 1.3 : 2.4) * dt);
  if (D > 1e-4) {
    P.x += dx / D * v; P.z += dz / D * v;
    let dy = Math.atan2(-dx, -dz) - P.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); P.yaw += dy * damp(6, dt);
  }
  S.hop = Math.max(0, S.hop - dt);
  P.y = c.y + (S.hop > 0 ? Math.sin((1 - S.hop / 0.4) * Math.PI) * 0.35 : 0);
  const me = titleMe(); if (me) { me.x = P.x; me.z = P.z; }   // 가족과 부딪힘 계산용
}
function introFinish() {   // 화면이 서서히 밝아짐 → 다 밝아지면 레벨 1 시작 (updateIntro 에서)
  if (state !== 'intro' || introFadeT >= 0) return;
  introFadeT = 0; fadeEl.style.opacity = '1';
}
window.addEventListener('pointerdown', e => { if (state === 'intro' && !e.target.closest('button')) introFinish(); });   // 화면을 누르면 건너뛰기
// 🌸 레벨 60 끝자락: 결승선 조금 앞부터 눈이 서서히 그치고 → 벚꽃잎이 날리며 하늘·빛·물이 따뜻한 봄빛으로
const SPRING_WATER = new THREE.Color(0x7aa4d4);   // 결승 뒤 물길 물색 (조금 진한 봄 물빛)
const SPRING = { bg: new THREE.Color(0xc6e6ff), hemi: new THREE.Color(0xfff4e0), hemiG: new THREE.Color(0xa8d890), sun: new THREE.Color(0xffe2b8), lake: new THREE.Color(0x2f7fd0) };   // (바다: 예전 옅은 하늘색 0x86c5ee 는 옅은 섬·눈과 비슷해 구분이 안 됐음 → 짙은 파랑)
let springWater = null;
function updateSpring(dt) {
  const sp = world && world.spring;
  if (!sp) return;
  const u = smooth01((P.prog - (world.epiD - 70)) / 85);   // 결승선 70 앞부터 결승선 15 뒤까지 서서히
  if (!sp.base) {
    sp.base = { bg: scene.background.clone(), fog: scene.fog.color.clone(), hemi: hemi.color.clone(), hemiG: hemi.groundColor.clone(), hemiI: hemi.intensity, sun: sun.color.clone(), sunI: sun.intensity, lake: lakeMat.color.clone(), glow: duckGlow.intensity, fogN: scene.fog.near, fogF: scene.fog.far, snowN: weather.kind === 'snow' ? weather.n : 0 };
    const wm = waterMatFor(world.theme, true);
    springWater = { mat: wm, base: wm.color.clone() };
  }
  if (sp.u === undefined || Math.abs(u - sp.u) > 0.002) {
    sp.u = u; const B = sp.base;
    scene.background.copy(B.bg).lerp(SPRING.bg, u); scene.fog.color.copy(B.fog).lerp(SPRING.bg, u); scene.fog.near = lerp(B.fogN, 45, u); scene.fog.far = lerp(B.fogF, 240, u);   // 맑은 봄 하늘: 안개도 멀리
    hemi.color.copy(B.hemi).lerp(SPRING.hemi, u); hemi.groundColor.copy(B.hemiG).lerp(SPRING.hemiG, u); hemi.intensity = lerp(B.hemiI, 0.78, u);
    sun.color.copy(B.sun).lerp(SPRING.sun, u); sun.intensity = lerp(B.sunI, 0.8, u);   // 낮 레벨과 비슷한 밝기 (등불까지 더해져 하얗게 번지지 않게)
    lakeMat.color.copy(B.lake).lerp(SPRING.lake, u); duckGlow.intensity = lerp(B.glow, 0, u);
    springWater.mat.color.copy(springWater.base).lerp(SPRING_WATER, u);
    const pu = world.pond && world.pond.material.uniforms; if (pu) { if (!B.pondTint) B.pondTint = pu.tint.value.clone(); pu.tint.value.copy(B.pondTint).lerp(new THREE.Color(0xffffff), u); }   // 오리 집 연못 물도 밝은 봄빛
    if (u < 0.5) {   // ❄️ 눈이 점점 줄다가
      if (weather.kind === 'snow' && B.snowN) { weather.n = Math.round(B.snowN * (1 - u * 2)); wGeo.setDrawRange(0, weather.n); }
    } else {         // 🌸 벚꽃잎이 점점 많이
      if (weather.kind !== 'petals') { setWeather('petals', false); sp.petN = weather.n; }
      weather.n = Math.max(1, Math.round(sp.petN * (u * 2 - 1))); wGeo.setDrawRange(0, weather.n);
    }
  }
  // 🐸 개구리: 연잎 위에서 폴짝폴짝 (제자리에서 빙글 돌며 뛰기도)
  for (const f of sp.frogs) {
    if (Math.abs(f.x - P.x) + Math.abs(f.z - P.z) > 40) continue;
    if (f.hop > 0) {
      f.hop -= dt; const k = 1 - f.hop / 0.5;
      f.g.position.y = f.y + Math.sin(Math.PI * k) * 0.55; f.g.rotation.y = f.yaw + (f.spin ? k * Math.PI * 2 : 0);
      f.g.scale.set(1.3, 1.3 * (1 + Math.sin(Math.PI * k) * 0.15), 1.3);
      if (f.hop <= 0) { f.g.position.y = f.y; burst(f.x, f.y, f.z, 4, 0.9, 0.04, 0.3); }
    } else {
      f.t -= dt; f.g.scale.set(1.3, 1.3 * (1 + Math.sin(elapsed * 3 + f.x) * 0.05), 1.3);
      if (f.t <= 0) { f.hop = 0.5; f.spin = Math.random() < 0.35; f.t = 0.8 + Math.random() * 1.6; }
    }
  }
  // 🐟 물고기: 물 위로 포물선을 그리며 뛰어올랐다 퐁당
  const S = world.samples;
  for (const fi of sp.fish) {
    if (fi.air < 0) {
      fi.t -= dt;
      if (fi.t > 0) continue;
      const i = clamp(Math.max(sp.i0, P.idx) + 12 + Math.floor(Math.random() * 60), sp.i0, sp.i1 - 5), q = S[i];
      if (Math.abs(q.x - P.x) + Math.abs(q.z - P.z) > 30) { fi.t = 0.5; continue; }
      const lat = (Math.random() * 2 - 1) * (q.w - 0.7), dir = Math.random() * Math.PI * 2, L = 1.2 + Math.random() * 0.8;
      fi.a = { x: q.x + q.nx * lat, y: q.y, z: q.z + q.nz * lat }; fi.b = { x: fi.a.x + Math.cos(dir) * L, z: fi.a.z + Math.sin(dir) * L };
      fi.air = 0; fi.T = 0.75 + Math.random() * 0.25; fi.H = 0.7 + Math.random() * 0.5; fi.g.visible = true;
      burst(fi.a.x, fi.a.y + 0.05, fi.a.z, 6, 1.3, 0.05, 0.4); Sfx.plop && Math.random() < 0.3 && Sfx.splash(0.05);
    } else {
      fi.air += dt; const k = fi.air / fi.T;
      if (k >= 1) { fi.air = -1; fi.t = 0.6 + Math.random() * 1.4; fi.g.visible = false; burst(fi.b.x, fi.a.y + 0.05, fi.b.z, 7, 1.4, 0.05, 0.45); continue; }
      const x = lerp(fi.a.x, fi.b.x, k), z = lerp(fi.a.z, fi.b.z, k), y = fi.a.y + Math.sin(Math.PI * k) * fi.H;
      fi.g.position.set(x, y, z);
      fi.g.rotation.set(0, Math.atan2(-(fi.b.x - fi.a.x), -(fi.b.z - fi.a.z)), 0); fi.g.rotateX(lerp(0.9, -0.9, k));   // 머리를 들었다 내리며
    }
  }
}
// 🏁 레벨 60 마지막 이야기: 결승선을 지나면 조작 없이 넓은 물길을 혼자 10초쯤 헤엄쳐 → 새 보금자리(오리 집) 연못에 도착
let outroT = 0;
function startOutro() {
  state = 'outro'; outroT = 0;
  P.air = false; P.loop = null; P.cart = null; P.held = null;
  joyZone.classList.add('hidden'); joyReset();   // (상단 정보창은 그대로: 안내 문구가 그 안에 있음. 시간은 결승선에서 멈춤)
  $('#btnControl').style.visibility = 'hidden'; $('#btnCalib').style.visibility = 'hidden';
  Sfx.power(); setTimeout(() => Sfx.quack(1.2), 300);
  const h = $('#hint'); h.textContent = t('outroToast'); h.classList.remove('hidden');
  setTimeout(() => { if (state === 'outro') h.classList.add('hidden'); }, 4000);
}
function updateOutro(dt) {
  outroT += dt;
  const S = world.samples, v = 4.2 * Math.min(1, 0.45 + outroT * 0.5);
  P.prog = Math.min(world.total - 0.25, P.prog + v * dt);
  let i = Math.max(0, P.idx); while (i < S.length - 1 && S[i + 1].d <= P.prog) i++; P.idx = i;
  const s = S[i], s2 = S[Math.min(S.length - 1, i + 1)], f = clamp((P.prog - s.d) / ((s2.d - s.d) || 1), 0, 1);
  P.lat += (Math.sin(outroT * 0.55) * 0.35 * s.w - P.lat) * damp(1.2, dt);   // 넓은 물길을 이리저리 여유롭게
  const x = lerp(s.x, s2.x, f) + s.nx * P.lat, z = lerp(s.z, s2.z, f) + s.nz * P.lat;
  if (dt > 0) { P.vx = (x - P.x) / dt; P.vz = (z - P.z) / dt; }
  P.x = x; P.z = z; P.y = lerp(s.y, s2.y, f);
  if (P.prog >= world.total - 0.3) startWin();
}
let winT0 = 0, winA0 = 0;
const FINAL_ORBIT = 28;  // 도착하면 이 시간(초)에 한 바퀴씩, 계속 천천히 돌림 (예전의 절반 속도)
// 레벨 n을 깬 적이 있는지: 다음 레벨이 열렸거나(보통), 기록이 남아 있으면(마지막 60레벨은 다음이 없어서 기록으로 판단)
const levelCleared = n => save.unlocked > n || !!(save.best && save.best[n]) || !!(save.bestN && save.bestN[n]);
// 🏁 레이스 도착 연못: 도착한 순서대로 연못 앞쪽부터 줄 섬 (1등이 맨 앞 가운데, 그 뒤로 두 줄씩)
function raceSlotPos(k) {
  const c = world.pondC, S = world.samples, e = S[S.length - 1], row = k ? Math.floor((k + 1) / 2) : 0, side = k ? (k % 2 ? -1 : 1) : 0;
  const along = 2.4 - row * 1.3, lat = side * 0.8;
  return { x: c.x + e.tx * along + e.nx * lat, z: c.z + e.tz * along + e.nz * lat };
}
function startWin() {
  state = 'win'; celebrateT = 0; winT0 = elapsed;
  winA0 = Math.atan2(camera.position.x - world.pondC.x, camera.position.z - world.pondC.z);   // 지금 카메라 쪽에서 회전 시작
  Sfx.win(); setTimeout(() => Sfx.quack(1.1), 350);
  const tm = Math.round(timeT * 10) / 10;
  const kidsHome = world.babies.length ? recordBabies(world.raceK ? 'r' + world.raceK : levelIdx + 1) : 0;   // 🐥 데려온 아기 오리 → 내 집 연못으로
  if (!world.raceK && world.family.length) meet('mom', 1.2);
  if (world.raceK) {   // 내 자리: 지금까지 들어온 순서 다음
    const S = world.samples, e = S[S.length - 1];
    world.raceFwd = { x: e.tx, z: e.tz };
    const k = world.finishN || 0; world.finishN = k + 1; world.arrive = raceSlotPos(k);
    return raceWin(tm);
  }
  const n = levelIdx + 1;
  const bestMap = bestFor();
  const prevBest = bestMap[n];
  const record = !prevBest || tm < prevBest;
  if (record) bestMap[n] = tm;
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, n + 1));
  const results = world.missions.map(m => missionDone(m, tm));
  const runMask = results.reduce((a, ok, i) => a | (ok ? 1 << i : 0), 0);
  const savedMask = (save.missions[n] || 0) | runMask;
  const starsBefore = totalStars();
  save.missions[n] = savedMask;
  const starsAfter = totalStars();
  const newLooks = LOOKS.filter(l => l.need > starsBefore && l.need <= starsAfter && !(save.looksBought || {})[l.id]);   // 이번에 새로 열린 꾸미기
  persist();
  const isLast = levelIdx === LEVELS.length - 1;
  if (isLast) { $('#hud').classList.add('hidden'); joyZone.classList.add('hidden'); joyReset(); }   // 한 바퀴 도는 동안은 화면만
  const showResult = () => {
    if (state !== 'win') return;
    const last = levelIdx === LEVELS.length - 1;
    showPopup({
      icon: last ? '🏡' : '',   // 결과 화면 위 하트 아이콘은 뺌
      title: last ? t('winTitleLast') : t('winTitle'),
      text: starsHtml(starCount(runMask), 'big pop') +
        t('clearLine', n, tm.toFixed(1)) + (record ? '<br>' + t('newBest') : '') + (stats.coins ? `<br>🪙 +${stats.coins}` : '') + (kidsHome ? '<br>' + t('babiesHome', kidsHome) : '') +
        missionListHtml(results) +
        (savedMask !== runMask ? `<span class="saved-stars">${t('starsSaved')} ${starsHtml(starCount(savedMask), 'small')}</span>` : '') +
        newLooks.map(l => `<span class="new-look">${t('newLook', l.icon, lookName(l))}</span>`).join('') +
        (last ? '<br>' + t('allDone') : ''),
      buttons: last
        ? [[t('levels'), () => openLevels()], [t('playAgain'), () => startLevel(levelIdx), true], [`${t('wardrobe')} ⭐${totalStars()}`, () => { openLevels(); openWardrobe(); }, 'pill-btn wardrobe-btn']]
        : [[t('nextLevel'), () => startLevel(levelIdx + 1)], [t('playAgain'), () => startLevel(levelIdx), true], [t('levels'), () => openLevels(), true], [`${t('wardrobe')} ⭐${totalStars()}`, () => { openLevels(); openWardrobe(); }, 'pill-btn wardrobe-btn']],
    });
  };
  joyZone.classList.add('hidden'); joyReset();   // 도착하면 조이스틱·안내·조작 버튼은 숨김 (결과 보기 버튼 자리)
  $('#hint').classList.add('hidden'); $('#btnControl').style.visibility = 'hidden'; $('#btnCalib').style.visibility = 'hidden';
  setTimeout(() => {   // 모든 레벨: 도착 장면을 보다가 '결과 보기' 버튼을 누르면 결과 (마지막 레벨은 화면이 계속 돎)
    if (state !== 'win') return;
    const b = $('#btnFinalResult');
    b.classList.remove('hidden');
    b.onclick = () => { Sfx.click(); b.classList.add('hidden'); showResult(); };
  }, isLast ? 2500 : 1500);
}
function timeUp() { // 타임어택 실패
  state = 'failed';
  Sfx.fail();
  showPopup({ icon: '⏰', title: t('timeUpTitle'), text: t('timeUpText', world.limit),
    buttons: [[t('restartNow'), () => startLevel(levelIdx)], [t('levels'), () => openLevels(), true]] });
}
// 떨어지면 하트 1개를 잃고 떨어진 자리 근처에서 다시 출발. 하트가 0이 되면 레벨 처음부터.
function landInLake() {
  duck.visible = false;
  Sfx.plop();
  burst(P.x, LAKE_Y + 0.1, P.z, 26, 4.5, 0.18, 1.0);
  hearts = Math.max(0, hearts - 1);
  updateHeartsHud(true);
  if (hearts > 0) {
    state = 'respawning';
    quietToast(t('plopToast', hearts), 1400);
    setTimeout(() => { if (state === 'respawning') respawn(); }, 900);
    return;
  }
  outOfHearts();
}
function outOfHearts() {   // 하트를 모두 잃음 → 코인으로 이어하기 또는 처음부터
  state = 'failed';
  Sfx.fail();
  persist();
  const coins = save.coins || 0, can = coins >= CONTINUE_COST, rw = rwOffer();
  const adBtn = [t('adContBtn'), b => adContinue(b)];   // 📺 광고 보고 이어하기 (한 판에 1번)
  showPopup({ icon: '💔', title: t('noHeartsTitle'),
    text: can ? t('continueText', CONTINUE_COST, coins) : (rw ? t('adContText') : t('noHeartsText')) + `<br><span class="coin-need">${t('needCoins', CONTINUE_COST, coins)}</span>`,
    buttons: can ? [[t('continueBtn', CONTINUE_COST), () => continueRun()], ...(rw ? [[adBtn[0], adBtn[1], true]] : []), [t('restartNow'), () => startLevel(levelIdx), true], [t('levels'), () => openLevels(), true]]
                 : [...(rw ? [adBtn] : []), [t('restartNow'), () => startLevel(levelIdx), rw], [t('levels'), () => openLevels(), true]] });
  // (예전엔 2.6초 뒤 저절로 다시 시작했지만, 레벨 선택 버튼을 누를 수 있게 이제는 직접 고름)
}
// 🪙 이어하기: 코인을 내고 하트를 다시 가득 채워 떨어진 자리 근처에서 계속
const CONTINUE_COST = 50;
function adContinue(btn) {   // 📺 보상형 광고를 끝까지 보면 코인 없이 이어하기
  if (state !== 'failed' || ads.busy || !rwOffer()) return;
  const ok = showRewarded(got => {
    if (got) { ads.rwUsed = true; continueRun(true, true); }
    else showToast(t('adContNoReward'), 1800);
  });
  if (!ok) { showToast(t('adContLoading'), 1800); if (btn) { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 2500); } }
}
function continueRun(adDone, free) {
  if (state !== 'failed' || (!free && (save.coins || 0) < CONTINUE_COST) || ads.busy) return;
  if (!free && adDone !== true && adBeforeContinue()) return;   // 📺 이어하기 3번마다 전면 광고 (닫히면 이어서 출발) · 광고 보고 이어한 건 안 셈
  if (!free) { save.coins -= CONTINUE_COST; persist(); updateCoinsHud(true); }
  hearts = maxHearts(); updateHeartsHud(true);
  show(null); setControlMode(controlMode); lastT = performance.now();
  heartSpawns = HEART_MAX_PER_LEVEL;   // 이어한 뒤엔 하트 아이템은 더 안 나옴
  respawn();
  quietToast(t('continueToast'), 1500);
}
function updateCoinsHud(bump) {
  const el = $('#hudCoins'); el.textContent = `🪙 ${save.coins || 0}`;
  if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
}
function updateCoins() {
  if (!world || !world.coins) return;
  for (const c of world.coins) {
    if (c.taken) continue;
    c.m.rotation.y = elapsed * 3 + c.idx * 0.35;
    if (state !== 'playing' || Math.abs(c.idx - P.idx) > 6) continue;
    if ((c.x - P.x) ** 2 + (c.z - P.z) ** 2 < 0.7 * 0.7 && Math.abs(c.y - P.y) < (c.boom ? 0.35 : 1)) {   // (🪃 부메랑 벽 코인은 그 높이까지 올라가야)
      c.taken = true; c.m.visible = false;
      stats.coinPick = (stats.coinPick || 0) + 1;
      if (world.coinRace) world.myCoins = (world.myCoins || 0) + 1;   // 🛝🪙 코인 레이스: 점수로만 셈 (지갑엔 결과 보상으로)
      else { save.coins = (save.coins || 0) + 1; stats.coins++; updateCoinsHud(true); }
      Sfx.coin();
      for (let k = 0; k < 3; k++) spawnSprite(starTex, c.x, c.y + 0.5, c.z, (Math.random() - 0.5) * 2, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 2, 0.22, 0.5);
    }
  }
}
function respawn() {
  const S = world.samples;
  let i = Math.max(START_I, (P.fallIdx || START_I) - 10);
  if (S[P.fallIdx] && (S[P.fallIdx].gap || S[P.fallIdx].ramp || S[P.fallIdx].stone)) {   // 점프·징검다리 실패 → 그 앞에서 다시
    i = P.fallIdx; while (i > START_I && (S[i].gap || S[i].ramp || S[i].stone)) i--;
    i = Math.max(START_I, i - 16);
  }
  if (S[i].arena && world.arena) i = Math.min(S.length - 1, world.arena.i1 + 2);   // 🎈 공터 바로 뒤에서 떨어졌으면 공터 출구 앞에서 다시
  const s = S[i], flow = LEVELS[levelIdx].flow;
  Object.assign(P, { x: s.x, y: s.y, z: s.z, vx: s.tx * flow * 0.5, vz: s.tz * flow * 0.5, vy: 0, idx: i, lat: 0, prog: s.d, roll: 0, spin: 0, slope: 0, inFall: false, air: false, held: null, boostT: 0, forkSide: 0, inFast: false, bigAir: false, onSlide: false, hopAir: false, cliffAir: false, diveT: 0, skip: 0, loop: null, loopCool: 0, onGravel: false, vliftRun: false, postLiftT: 0, cart: null, cartCool: 0, bumpT: 0, pinchT: 0, onLip: false, dockHop: false, surfLift: 0, arena: false, bm: null, fn: null, web: null, onIce: false, bossFlipT: 0 });
  P.yaw = Math.atan2(-s.tx, -s.tz);
  duck.visible = true; duck.rotation.set(0, P.yaw, 0); duck.userData.bob.rotation.set(0, 0, 0);
  trail.length = 0;   // 따라오던 아기 오리들도 바로 뒤로
  let k = 0;
  for (const b of world.babies) if (b.state === 'follow') { k++; b.x = s.x - s.tx * k; b.z = s.z - s.tz * k; b.y = s.y; }
  shieldT = Math.max(shieldT, 1.5);   // 다시 출발 직후 잠깐 보호
  if (world.coaster && i < world.coaster.i0 + 2) coasterReset(world.coaster);
  if (world.boss && world.boss.on && !world.boss.done) { const B = world.boss; bossRestore(B); B.d = S[i].d - BOSS_GAP0 - 2; B.idx = i; B.cool = 2; B.inT = 0; }   // 👹 다시 출발하면 보스도 조금 뒤에서 다시 등장 (날려 버린 장애물도 제자리)   // 🎢 정거장 앞에서 다시 출발하면 수레도 제자리
  for (const k of world.carts || []) if (i < k.exitI) placeCartAt(k, Math.max(k.a + 4, Math.min(i, k.exitI - 1)), 0);   // 🚃 기차 앞에서 다시 출발하면 기차도 제자리
  burst(P.x, P.y + 0.2, P.z, 14, 2, 0.08, 0.5);
  Sfx.quack(1.3);
  state = 'playing';
  trySpawnHeart(0.25); heartTimer = HEART_CHECK;   // 하트가 3개 이하면 앞쪽에 하트 아이템이 나올 수도
}

// ---------- 하트 아이템: 하트가 3개 이하일 때 랜덤하게 앞쪽에 나타남 (먹으면 +1) ----------
const HEART_CHECK = 16;         // 몇 초마다 나올지 검사
const HEART_MAX_PER_LEVEL = 2;  // 한 레벨에 최대 몇 번까지 나올지
let heartItem = null, heartTimer = HEART_CHECK, heartSpawns = 0;
function trySpawnHeart(chance) {
  if (!world || heartItem || hearts > 3 || hearts >= maxHearts() || heartSpawns >= HEART_MAX_PER_LEVEL || Math.random() > chance) return;
  const S = world.samples, N = S.length;
  let i = P.idx + 40 + Math.floor(Math.random() * 25);   // 10~16 정도 앞
  while (i < N - 20 && (S[i].fall || S[i - 1].fall || S[i].gap || S[i].ramp || S[i].fork || S[i].stone || S[i].rail)) i += 4;
  if (i >= N - 20) return;
  const s = S[i], off = (Math.random() - 0.5) * 0.8 * s.w;
  const g = new THREE.Group();
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false }));
  spr.scale.setScalar(0.85); spr.position.y = 0.75; g.add(spr);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 24), new THREE.MeshBasicMaterial({ color: 0xff7fa0 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; g.add(ring);
  const x = s.x + s.nx * off, z = s.z + s.nz * off;
  const hy = s.y + (s.bank || 0) * off;
  g.position.set(x, hy, z); world.group.add(g);
  heartItem = { g, spr, ring, x, y: hy, z, idx: i }; heartSpawns++;
}
function removeHeartItem() { if (heartItem) { world.group.remove(heartItem.g); heartItem = null; } }
function updateHeartItem(dt) {
  if (state === 'playing') {
    heartTimer -= dt;
    if (heartTimer <= 0) { heartTimer = HEART_CHECK; trySpawnHeart(0.3); }
  }
  const h = heartItem;
  if (!h) return;
  h.spr.position.y = 0.75 + Math.sin(elapsed * 3) * 0.12;
  h.spr.scale.setScalar(0.85 + Math.sin(elapsed * 6) * 0.06);
  h.ring.rotation.z += dt * 2;
  if (state !== 'playing') return;
  if ((h.x - P.x) ** 2 + (h.z - P.z) ** 2 < 0.95 * 0.95 && Math.abs(h.y - P.y) < 1) {
    hearts = Math.min(maxHearts(), hearts + 1);
    updateHeartsHud(true);
    Sfx.heal();
    for (let k = 0; k < 7; k++) spawnSprite(heartTex, h.x, h.y + 0.7, h.z, (Math.random() - 0.5) * 2.5, 2 + Math.random() * 2, (Math.random() - 0.5) * 2.5, 0.35, 0.9);
    quietToast(t('heartToast'), 1300);
    removeHeartItem();
  } else if (P.idx > h.idx + 24) removeHeartItem();   // 지나쳐 버리면 사라짐
}
function takeItem(it) {
  it.taken = true; it.mesh.visible = false;
  shieldT = SHIELD_TIME; stats.items++;
  Sfx.power();
  for (let i = 0; i < 8; i++) spawnSprite(starTex, it.x, it.y + 0.6, it.z, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.35, 0.8);
  quietToast(t('shieldToast', SHIELD_TIME), 1600);
}
let toastTimer = null;
// 🔕 꼭 필요하지 않은 알림(보면 아는 일·잘했어요·맞았어요 같은 결과)은 끔: 하려던 행동을 알려 주는 경고·안내만 showToast 로 남김
//    (끈 알림은 지우지 않고 quietToast 로 바꿔 둠 → 다시 켜려면 showToast 로 되돌리면 됨)
function quietToast() {}
function showToast(text, ms) {
  const h = $('#hint'); h.textContent = text; h.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => h.classList.add('hidden'), ms);
}
function heartsHtml() {   // ❤️ 한 개 / 반 개(💔 대신 반쪽만 빨간 하트) / 🤍 빈 하트
  return Array.from({ length: maxHearts() }, (_, i) => hearts >= i + 1 ? '<span>❤️</span>' : hearts >= i + 0.5 ? '<span class="half-heart">🤍</span>' : '<span>🤍</span>').join('');
}
function updateHeartsHud(hit) {
  const el = $('#hudHearts');
  el.innerHTML = heartsHtml();
  if (hit) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
}

// ---------- 카메라 ----------
// 고정 방향 카메라: 항상 남쪽에서 북쪽(화면 위)을 바라봄.
// 물길이 남쪽(화면 아래)으로 꺾이면 오리가 카메라를 향해 와서 얼굴이 보임.
const CAM_UP = 9.5, CAM_BACK = 9.5;   // 멀리서 넓게 보기
const CAM_NORMAL = 1.15;   // 🙂 보통 난이도: 카메라를 15% 더 멀리 → 화면이 조금 더 넓게 보임 (어려움은 그대로)
const camZoom = () => (isHard() || (world && world.raceK) ? 1 : CAM_NORMAL);
const camTarget = new THREE.Vector3(), lookTarget = new THREE.Vector3(), lookCur = new THREE.Vector3();
const look = { x: 0, z: 0 };   // 진행 방향으로 미리 보여주는 오프셋
// ---------- 날씨: ❄️ 설원(51~60)은 눈, ⛰️ 산(21~30)은 낙엽이 흩날림 ----------
// 오리(카메라가 보는 곳) 주변 상자 안에서만 떨어지고, 상자 밖으로 나가면 반대편으로 되돌려서 계속 재사용 (가벼움)
const WX = 15, WY0 = -3, WY1 = 14;   // 상자: 좌우·앞뒤 ±15, 높이 -3 ~ +14
const W_MAX = 1000;
const wPos = new Float32Array(W_MAX * 3), wCol = new Float32Array(W_MAX * 3), wPh = new Float32Array(W_MAX), wSp = new Float32Array(W_MAX);
const wGeo = new THREE.BufferGeometry();
wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
wGeo.setAttribute('color', new THREE.BufferAttribute(wCol, 3));
const snowTex = canvasTex(32, 32, (g, w, h) => {
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.45, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
});
const leafTex = canvasTex(32, 32, (g) => {   // 하얀 잎 모양 (색은 낙엽마다 정점 색으로 입힘)
  g.translate(16, 16); g.rotate(-0.6);
  g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0, 0, 13, 7, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(120,70,30,0.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-13, 0); g.lineTo(12, 0); g.stroke();
});
const snowMat = new THREE.PointsMaterial({ size: 0.2, map: snowTex, transparent: true, depthWrite: false, vertexColors: true });
const leafMat = new THREE.PointsMaterial({ size: 0.6, map: leafTex, transparent: true, depthWrite: false, alphaTest: 0.25, vertexColors: true });
const weatherPts = new THREE.Points(wGeo, snowMat);
weatherPts.frustumCulled = false; weatherPts.visible = false; scene.add(weatherPts);
let weather = { kind: 'none', n: 0, fall: 1, sway: 0.5, init: false };

// 🌧️ 비 오는 레벨: 설원·첫 5레벨·마지막 레벨을 빼고 일부 레벨에 비 (레벨 번호로 정해져서 항상 같은 레벨)
//    → 12, 19, 26, 33, 40, 47
const isRainy = n => n >= 6 && n < 60 && biomeFor(n).id !== 'snow' && (n * 37 + 11) % 7 === 0;
function applyRainTint(theme) {   // 하늘·안개는 잿빛으로, 햇빛은 약하게, 구름은 회색
  const k = theme === 'night' ? 0.25 : 0.5, gray = new THREE.Color(theme === 'night' ? 0x2a3140 : 0x8794a3);
  scene.background.lerp(gray, k); scene.fog.color.lerp(gray, k);
  scene.fog.near *= 0.8; scene.fog.far *= 0.85;
  sun.intensity *= 0.55; hemi.intensity *= 0.88;
  cloudMat.color.lerp(new THREE.Color(0x8e98a3), 0.6);
  lakeMat.color.lerp(new THREE.Color(0x3c5268), 0.25);
}
const RAIN_MAX = 700;
const rPos = new Float32Array(RAIN_MAX * 6), rSp = new Float32Array(RAIN_MAX);
const rGeo = new THREE.BufferGeometry(); rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
const rainLines = new THREE.LineSegments(rGeo, new THREE.LineBasicMaterial({ color: 0xdfeeff, transparent: true, opacity: 0.55, depthWrite: false }));
rainLines.frustumCulled = false; rainLines.visible = false; scene.add(rainLines);
let rainInit = false;
function updateRain(dt) {
  if (!rainLines.visible) return;
  const cx = lookCur.x, cy = lookCur.y, cz = lookCur.z, span = WY1 - WY0, wind = 2.2;
  for (let i = 0; i < RAIN_MAX; i++) {
    const k = i * 6;
    if (!rainInit) { rPos[k] = cx + (Math.random() * 2 - 1) * WX; rPos[k + 1] = cy + WY0 + Math.random() * span; rPos[k + 2] = cz + (Math.random() * 2 - 1) * WX; rSp[i] = 15 + Math.random() * 6; }
    const vy = rSp[i];
    rPos[k] += wind * dt; rPos[k + 1] -= vy * dt;
    if (rPos[k + 1] < cy + WY0) rPos[k + 1] += span;
    if (rPos[k] < cx - WX) rPos[k] += WX * 2; else if (rPos[k] > cx + WX) rPos[k] -= WX * 2;
    if (rPos[k + 2] < cz - WX) rPos[k + 2] += WX * 2; else if (rPos[k + 2] > cz + WX) rPos[k + 2] -= WX * 2;
    // 빗줄기: 떨어지는 방향으로 짧은 선
    rPos[k + 3] = rPos[k] - wind * 0.045; rPos[k + 4] = rPos[k + 1] + vy * 0.045; rPos[k + 5] = rPos[k + 2];
  }
  rainInit = true;
  rGeo.attributes.position.needsUpdate = true;
  // 물 위에 톡톡 튀는 빗방울
  if (world && (state === 'playing' || state === 'countdown' || state === 'win') && Math.random() < dt * 40) {
    const S = world.samples, sm = S[Math.min(S.length - 1, Math.max(0, P.idx + Math.floor(Math.random() * 40) - 8))];
    const off = (Math.random() * 2 - 1) * sm.w * 0.9;
    spawnDrop(sm.x + sm.nx * off, sm.y + 0.05, sm.z + sm.nz * off, 0, 0.9 + Math.random() * 0.6, 0, 0.035, 0.22);
  }
}

// ---------- 🐟🐦 길가 이벤트: 물고기 점프 · 새 떼 · 🐸 개구리 (게임에는 영향 없음, 보는 재미) ----------
const fishPool = [];
for (const col of [0xff9f43, 0xb8c7d6]) {   // 주황 붕어, 은빛 물고기 (머리 = +z)
  const g = new THREE.Group(), m = toon(col);
  addOutlined(g, sphLow, m, V(0, 0, 0), V(0.12, 0.16, 0.34), true, 0.02);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.26, 4), m); tail.rotation.x = Math.PI / 2; tail.scale.set(0.3, 1, 1); tail.position.z = -0.42; g.add(tail);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 4), m); fin.scale.set(0.3, 1, 1); fin.position.set(0, 0.17, -0.02); g.add(fin);
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0x222222 })); e.scale.setScalar(0.03); e.position.set(sx * 0.1, 0.04, 0.2); g.add(e); }
  g.visible = false; scene.add(g);
  fishPool.push({ g, on: false, t: 0, T: 1, h: 1, a: null, b: null });
}
const flock = { g: new THREE.Group(), birds: [], on: false, t: 0, T: 1, a: null, b: null, y: 0 };
flock.g.visible = false; scene.add(flock.g);
[[0, 0], [-0.9, -0.8], [0.9, -0.8], [-1.8, -1.6], [1.8, -1.6]].forEach(([ox, oz], k) => {   // V자 편대 (머리 = +z)
  const b = new THREE.Group(); b.position.set(ox, Math.sin(k) * 0.2, oz);
  const body = new THREE.Mesh(sphLow, toon(0xffffff)); body.scale.set(0.13, 0.11, 0.3); body.castShadow = true; b.add(body);
  const head = new THREE.Mesh(sphLow, toon(0xffffff)); head.scale.setScalar(0.1); head.position.set(0, 0.06, 0.26); b.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 5), toon(0xffa94d)); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.05, 0.38); b.add(beak);
  const wings = [];
  for (const sx of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.set(sx * 0.08, 0.04, 0); b.add(pv);
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.2), toon(0xf1f3f5)); w.position.x = sx * 0.31; w.castShadow = true; pv.add(w);
    wings.push([pv, sx]);
  }
  flock.g.add(b); flock.birds.push({ b, wings, ph: k * 0.7 });
});
let fishT = 4, birdT = 8;
function resetAmbient() {
  for (const f of fishPool) { f.on = false; f.g.visible = false; }
  flock.on = false; flock.g.visible = false;
  fishT = 3 + Math.random() * 3; birdT = 6 + Math.random() * 6;
  if (world && world.frogs) for (const f of world.frogs) { f.state = 'sit'; f.g.visible = true; f.g.position.set(f.x, f.y, f.z); f.g.rotation.x = 0; }
}
const FISH_HIGH = 2.5;   // 물길이 호수보다 이만큼 넘게 높으면 물길 안에서만 튀어오름
function spawnFish() {
  const S = world.samples, N = S.length;
  const i = Math.min(N - 30, P.idx + 26 + Math.floor(Math.random() * 26));
  const sm = S[i], f = fishPool.find(q => !q.on);
  if (!sm || !f || sm.island || sm.y - LAKE_Y < 0.9) return;
  const sg = Math.random() < 0.5 ? 1 : -1, fw = (Math.random() * 2 - 1) * 1.5;
  if (sm.y - LAKE_Y > FISH_HIGH) {   // 물길이 높이 떠 있으면: 호수에서 날아오르지 않고 물길 안에서만 폴짝
    if (sm.fork || sm.fall || sm.lift || sm.gap || sm.ramp) return;
    const reach = Math.max(0.3, sm.w - 0.35), fw2 = fw * 0.4;
    f.a = { x: sm.x + sm.nx * sg * reach + sm.tx * fw2, z: sm.z + sm.nz * sg * reach + sm.tz * fw2 };
    f.b = { x: sm.x - sm.nx * sg * reach - sm.tx * fw2, z: sm.z - sm.nz * sg * reach - sm.tz * fw2 };
    f.base = sm.y + 0.02; f.h = 0.8 + Math.random() * 0.5;
  } else {
    const reach = sm.w + 2.2 + Math.random() * 1.5;
    f.a = { x: sm.x + sm.nx * sg * reach + sm.tx * fw, z: sm.z + sm.nz * sg * reach + sm.tz * fw };
    f.b = { x: sm.x - sm.nx * sg * reach - sm.tx * fw, z: sm.z - sm.nz * sg * reach - sm.tz * fw };
    f.base = LAKE_Y; f.h = sm.y - LAKE_Y + 1.2 + Math.random() * 0.7;
  }
  f.t = 0; f.T = 1.1 + f.h * 0.09; f.on = true; f.g.visible = true;
  burst(f.a.x, f.base + 0.05, f.a.z, 8, 1.6, 0.07, 0.5); Sfx.splash(0.1);
}
function spawnBirds() {
  const S = world.samples, sm = S[Math.min(S.length - 1, P.idx + 14)];
  let fx = lookCur.x - camera.position.x, fz = lookCur.z - camera.position.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  const sg = Math.random() < 0.5 ? 1 : -1, rx = -fz * sg, rz = fx * sg, D = 17;
  flock.a = { x: sm.x - rx * D, z: sm.z - rz * D }; flock.b = { x: sm.x + rx * D, z: sm.z + rz * D };
  flock.y = sm.y + 2.4 + Math.random() * 0.8; flock.t = 0; flock.T = (2 * D) / 4.6; flock.on = true; flock.g.visible = true;
  const n = 3 + Math.floor(Math.random() * 3);
  flock.birds.forEach((q, k) => { q.b.visible = k < n; });
}
function updateAmbient(dt) {
  if (world && state === 'playing') {
    fishT -= dt; birdT -= dt;
    // (🐟 길가 물고기 점프는 뺌)
    if (birdT <= 0) { birdT = 11 + Math.random() * 9; if (world.theme !== 'night' && !flock.on) spawnBirds(); }
  }
  for (const f of fishPool) if (f.on) {
    f.t += dt; const u = f.t / f.T;
    if (u >= 1) { f.on = false; f.g.visible = false; burst(f.b.x, f.base + 0.05, f.b.z, 8, 1.6, 0.07, 0.5); continue; }
    const at = v => [lerp(f.a.x, f.b.x, v), f.base + 4 * f.h * v * (1 - v), lerp(f.a.z, f.b.z, v)];
    const p0 = at(u), p1 = at(Math.min(1, u + 0.02));
    f.g.position.set(p0[0], p0[1], p0[2]); f.g.lookAt(p1[0], p1[1], p1[2]); f.g.rotateY(Math.sin(elapsed * 22) * 0.18);   // 꼬리 살랑
  }
  if (flock.on) {
    flock.t += dt; const u = flock.t / flock.T;
    if (u >= 1) { flock.on = false; flock.g.visible = false; }
    else {
      flock.g.position.set(lerp(flock.a.x, flock.b.x, u), flock.y + Math.sin(u * 6) * 0.25, lerp(flock.a.z, flock.b.z, u));
      flock.g.lookAt(flock.b.x, flock.g.position.y, flock.b.z);
      for (const q of flock.birds) for (const [pv, sx] of q.wings) pv.rotation.z = sx * Math.sin(elapsed * 9 + q.ph) * 0.65;
    }
  }
  if (world && world.frogs) for (const f of world.frogs) {
    if (f.state === 'sit') {
      f.g.scale.set(1.4, 1.4 * (1 + Math.sin(elapsed * 3 + f.phase) * 0.05), 1.4);   // 숨쉬기
      const ahead = f.idx - P.idx;
      if (state === 'playing' && ahead < 17 && ahead > -6) {   // 오리가 다가오면 바깥 호수로 폴짝
        f.state = 'jump';
        f.vx = f.s.nx * f.sg * 2.1 + f.s.tx * 0.4; f.vz = f.s.nz * f.sg * 2.1 + f.s.tz * 0.4; f.vy = 3.8;
        f.g.rotation.y = Math.atan2(f.vx, f.vz) + Math.PI;   // 뛰는 쪽을 바라봄 (앞 = -z)
        burst(f.x, f.y + 0.05, f.z, 5, 1.2, 0.05, 0.35);
      }
    } else if (f.state === 'jump') {
      f.vy -= 9 * dt;
      const q = f.g.position; q.x += f.vx * dt; q.y += f.vy * dt; q.z += f.vz * dt;
      f.g.rotation.x = clamp(-f.vy * 0.12, -0.5, 0.5);
      f.g.scale.set(1.4, 1.6, 1.4);
      if (q.y < LAKE_Y + 0.05) { f.state = 'gone'; f.g.visible = false; burst(q.x, LAKE_Y + 0.05, q.z, 7, 1.4, 0.06, 0.45); }
    }
  }
}
function setWeather(kind, heavy) {
  weather = { kind, n: kind === 'snow' ? (heavy ? 1000 : 520) : kind === 'leaves' ? 280 : kind === 'petals' ? 260 : 0, fall: kind === 'snow' ? (heavy ? 1.7 : 1.15) : kind === 'petals' ? 0.7 : 0.9, sway: kind === 'snow' ? 0.5 : kind === 'petals' ? 1.7 : 1.4, init: false };
  rainLines.visible = kind === 'rain'; rainInit = false;
  weatherPts.visible = weather.n > 0;
  if (!weather.n) return;
  weatherPts.material = kind === 'snow' ? snowMat : leafMat;
  snowMat.size = heavy ? 0.32 : 0.26;
  const leafCols = [[0.95, 0.55, 0.15], [0.9, 0.3, 0.15], [0.98, 0.78, 0.25], [0.75, 0.45, 0.2]];
  const petalCols = [[1, 0.72, 0.8], [1, 0.85, 0.9], [1, 0.62, 0.74], [1, 0.95, 0.97]];   // 🌸 벚꽃잎: 연분홍·흰색
  for (let i = 0; i < weather.n; i++) {
    const c = kind === 'snow' ? [1, 1, 1] : kind === 'petals' ? petalCols[i % petalCols.length] : leafCols[i % leafCols.length];
    wCol[i * 3] = c[0]; wCol[i * 3 + 1] = c[1]; wCol[i * 3 + 2] = c[2];
    wPh[i] = Math.random() * 10; wSp[i] = 0.7 + Math.random() * 0.6;
  }
  wGeo.attributes.color.needsUpdate = true;
  wGeo.setDrawRange(0, weather.n);
}
function updateWeather(dt) {
  if (!weather.n) return;
  const cx = lookCur.x, cy = lookCur.y, cz = lookCur.z;
  if (!weather.init) {   // 처음엔 상자 안에 골고루 뿌림
    for (let i = 0; i < weather.n; i++) {
      wPos[i * 3] = cx + (Math.random() * 2 - 1) * WX; wPos[i * 3 + 1] = cy + WY0 + Math.random() * (WY1 - WY0); wPos[i * 3 + 2] = cz + (Math.random() * 2 - 1) * WX;
    }
    weather.init = true;
  }
  const t = elapsed, span = WY1 - WY0;
  for (let i = 0; i < weather.n; i++) {
    const k = i * 3, ph = wPh[i], sp = wSp[i];
    wPos[k + 1] -= weather.fall * sp * dt;
    wPos[k] += (Math.sin(t * 1.3 * sp + ph) * weather.sway + (weather.kind === 'leaves' || weather.kind === 'petals' ? 0.5 : 0.15)) * dt;   // 살랑살랑 + 바람
    wPos[k + 2] += Math.cos(t * 1.1 * sp + ph * 1.7) * weather.sway * 0.6 * dt;
    if (wPos[k + 1] < cy + WY0) wPos[k + 1] += span;
    if (wPos[k + 1] > cy + WY1) wPos[k + 1] -= span;
    if (wPos[k] < cx - WX) wPos[k] += WX * 2; else if (wPos[k] > cx + WX) wPos[k] -= WX * 2;
    if (wPos[k + 2] < cz - WX) wPos[k + 2] += WX * 2; else if (wPos[k + 2] > cz + WX) wPos[k + 2] -= WX * 2;
  }
  wGeo.attributes.position.needsUpdate = true;
}

function lookAheadGoal() {
  if (coasterBusy()) return { x: 0, z: -2.5 };   // 🎢 수레 탈 땐 오리가 화면 가운데쯤
  const S = world.samples, a = S[Math.min(S.length - 1, P.idx + 12)];
  // 세로 화면이라 좌우는 조금만, 앞뒤는 더 많이 미리 보여 줌. 오리는 화면 가운데보다 살짝 아래
  return { x: a.tx * 1.6, z: a.tz * 3 - 3 };
}
// 📷 다른 물길이 오리를 가리는지: 오리 → 카메라 사이 몇 점(카메라 자리 포함)에 다른 구간의 물길(바닥~난간 높이)이 있으면 가림
function segBlocked(cx, cy, cz) {
  const S = world && world.samples; if (!S) return false;
  if (!world.sgrid) {   // 샘플 위치를 2칸 격자에 담아 둠 (빨리 찾기)
    const gmap = new Map();
    S.forEach((q, i) => { if (q.gap) return; const key = Math.floor(q.x / 2) + ',' + Math.floor(q.z / 2); if (!gmap.has(key)) gmap.set(key, []); gmap.get(key).push(i); });
    world.sgrid = gmap;
  }
  const ox = P.x, oy = P.y + 0.5, oz = P.z;
  for (let k = 1; k <= 10; k++) {
    const t = k / 10, qx = ox + (cx - ox) * t, qy = oy + (cy - oy) * t, qz = oz + (cz - oz) * t;
    const gx = Math.floor(qx / 2), gz = Math.floor(qz / 2);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = world.sgrid.get((gx + a) + ',' + (gz + b)); if (!list) continue;
      for (const i of list) {
        if (Math.abs(i - P.idx) < 40) continue;   // 오리가 있는 근처 구간은 빼고
        const q = S[i];
        if (qy < q.y - BASE_D - 0.25 || qy > q.y + WALL_H + 0.3) continue;
        if ((qx - q.x) ** 2 + (qz - q.z) ** 2 < (q.w + WALL_T + 0.25) ** 2) return true;
      }
    }
  }
  return false;
}
let camLow = 0, camLowHold = 0, camLowUp = 2.4, camLowBack = 4.6, camLowSide = 0;   // 0 = 평소 높은 카메라, 1 = 윗길 아래로 낮게 내려온 카메라
function cameraGoal() {
  const lx = P.x + look.x, lz = P.z + look.z;
  // 🌀 360° 회전길 아래처럼 윗길이 오리를 가리면: 카메라가 천천히 낮고 가까이 내려와 윗길 밑으로 비춤 (벗어나면 다시 올라감)
  const live = state === 'playing' || state === 'countdown' || state === 'falling';
  const cz0 = camZoom();
  if (world && world.arena && P.arena && live) { arenaCamGoal(world.arena); return; }   // 🎈🧩 공터: 화면은 멈추고 오리만 움직임
  if (live && segBlocked(lx, P.y + CAM_UP * cz0, lz + CAM_BACK * cz0)) {
    camLowHold = 0.6;
    const sc = duck.scale.x;   // 낮은 자리 후보 중 오리가 트여 보이는 첫 자리 (뒤쪽 → 옆쪽)
    for (const [u, bk, sx] of [[2.2, 4.4, 0], [1.6, 3.6, 0], [1.2, 3.0, 0], [1.6, 3.2, 2.4], [1.6, 3.2, -2.4], [1.0, 2.4, 0]]) {
      const cu = u + 0.6 * sc, cb = bk + 0.8 * sc;
      if (!segBlocked(P.x + sx, P.y + cu, P.z + cb)) { camLowUp = cu; camLowBack = cb; camLowSide = sx; break; }
    }
  } else camLowHold -= 1 / 60;
  camLow += ((camLowHold > 0 ? 1 : 0) - camLow) * 0.05;
  // 🎢 루프 근처(가속 물살부터 나온 직후까지): 보는 방향은 그대로 두고 카메라만 살짝 뒤로 물러나 오리를 따라감 (시점 전환 없음)
  const Lz = world && world.loops && world.loops.length ? (P.loop ? P.loop.L : world.loops.find(q => P.idx > q.idx - 60 && P.idx < q.idx + 30)) : null;
  if (Lz) {
    const z = 1.75 * cz0, cx = P.x, cy = P.y + 0.5, cz = P.z;   // 보는 각도는 그대로, 오리를 따라 같이 움직임 (멈춰 있으면 심심해서)
    camTarget.set(cx, cy + CAM_UP * z, cz + CAM_BACK * z);
    lookTarget.set(cx, cy, cz);
    return;
  }
  const k = camLow * camLow * (3 - 2 * camLow);
  // 🏁 레벨 60 마지막 물길 끝: 집 연못에 닿기 전부터 카메라가 서서히 뒤로·위로 물러나 넓게 보여 줌
  const oz = state === 'outro' && world ? 1 + 0.8 * smooth01(1 - (world.total - P.prog) / 18) : 1, CU = CAM_UP * oz * cz0, CB = CAM_BACK * oz * cz0;
  camTarget.set(lx + (P.x + camLowSide - lx) * k, P.y + CU + (camLowUp - CU) * k, lz + CB + (P.z + camLowBack - lz - CB) * k);
  lookTarget.set(lx + (P.x - lx) * k, P.y + 0.4 * k, lz + (P.z - lz) * k);
  if (state === 'outro' && world && world.homeAt) outroHomeCam();
}
// 🏡 레벨 60 결승선 뒤: 카메라가 서서히 돌아가 오리 집을 정면에서 조금 비스듬히 보여 줌 (헤엄쳐 오는 오리도 함께 보이게)
const OUTRO_SKEW = 0.26, OUTRO_D = 12.5, OUTRO_H = 7.2;
function outroHomeCam() {
  const c = world.pondC, h = world.homeAt;
  let fx = c.x - h.x, fz = c.z - h.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;   // 집 → 연못 (문이 바라보는 쪽)
  const cs = Math.cos(OUTRO_SKEW), sn = Math.sin(OUTRO_SKEW), dx = fx * cs - fz * sn, dz = fx * sn + fz * cs;
  // 집에 가까워질수록 서서히 (멀 때부터 돌면 오리가 화면 밖으로 나감): 집에서 34 → 13 사이에 넘어감 (연못 입구에 닿을 때쯤 집 시점)
  const dH = Math.hypot(P.x - h.x, P.z - h.z), w = smooth01((34 - dH) / 21) * smooth01(outroT / 1.5);
  const hx = h.x + fx * 1.2, hz = h.z + fz * 1.2;   // 집 문 앞
  const lx = lerp(P.x, hx, 0.45), lz = lerp(P.z, hz, 0.45);   // 오리와 집 문 앞 사이 (집 쪽에 가깝게) → 둘 다 화면에
  const cx = lx + dx * OUTRO_D, cy = c.y + OUTRO_H, cz = lz + dz * OUTRO_D;   // 그 점을 집 정면(살짝 비스듬)에서 바라봄
  camTarget.set(lerp(camTarget.x, cx, w), lerp(camTarget.y, cy, w), lerp(camTarget.z, cz, w));
  lookTarget.set(lerp(lookTarget.x, lx, w), lerp(lookTarget.y, c.y + 0.8, w), lerp(lookTarget.z, lz, w));
}
function snapCamera() {
  const g = lookAheadGoal(); look.x = g.x; look.z = g.z;
  if (chaseOn()) { const s = world.samples[P.idx]; chaseDir.x = s.tx; chaseDir.z = s.tz; chaseGoal(1); }
  else cameraGoal();
  camera.position.copy(camTarget); lookCur.copy(lookTarget); camera.lookAt(lookCur);
}
// 🛝🪙 코인 슬라이드 레이스: 카메라가 늘 오리 바로 뒤·위에서 따라가며 내리막 앞쪽을 내려다봄
// (화면 아래 = 높은 출발 쪽, 화면 위 = 낮은 도착 쪽). 조작 방향(camF)도 카메라를 따라 바뀜
const chaseDir = { x: 1, z: 0 };
const chaseOn = () => !!(world && (world.coinRace || world.waveRace || world.sled)) && (state === 'playing' || state === 'countdown' || state === 'falling' || state === 'respawning' || state === 'paused');
function chaseGoal(dt) {
  const S = world.samples, N = S.length, sc = duck.scale.x;
  let tx = 0, tz = 0;
  if (P.bm) { tx = P.bm.B.tx; tz = P.bm.B.tz; }   // 🪃 벽 타는 동안은 벽을 정면으로
  else for (let k = 2; k <= 26; k += 4) { const q = S[Math.min(N - 1, P.idx + k)]; if (q.boom) break; tx += q.tx; tz += q.tz; }
  if (!tx && !tz) { tx = S[P.idx].tx; tz = S[P.idx].tz; }   // 조금 앞쪽 물길 방향의 평균 (커브에서 미리 돌아봄)
  let l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
  const a = Math.min(1, dt * 2.2);
  chaseDir.x += (tx - chaseDir.x) * a; chaseDir.z += (tz - chaseDir.z) * a;
  l = Math.hypot(chaseDir.x, chaseDir.z) || 1; chaseDir.x /= l; chaseDir.z /= l;
  // 수평을 기준으로 멀리 앞(훨씬 아래쪽) 물길을 봄 → 물길이 화면 위쪽으로 갈수록 뚝 떨어져 내려가고, 그 아래로 땅·호수가 보여서 가파름이 느껴짐
  if (world.waveRace) {   // 🏄🦅 레이스 6: 뒤쪽 높이서 내려다봄 → 오리는 화면 가운데, 화면 아래쪽(뒤)에서 파도·독수리가 다가오는 게 보임
    const Bw = 10 + sc, Uw = 13 + sc, LAw = 4;   // (멀리서 넓게: 앞뒤가 많이 보이게)
    camTarget.set(P.x - chaseDir.x * Bw, P.y + Uw, P.z - chaseDir.z * Bw);
    lookTarget.set(P.x + chaseDir.x * LAw, P.y, P.z + chaseDir.z * LAw);
    camF.x = chaseDir.x; camF.z = chaseDir.z;
    return;
  }
  const B = 4.2 + 0.8 * sc, U = 4.4 + 0.8 * sc, LA = 12;   // 높이 떠서 따라감 → 난간 너머 저 아래 땅·기둥까지 보임
  const back = S[Math.max(0, P.idx - Math.round(B / 0.25))], ahead = S[Math.min(N - 1, P.idx + Math.round(LA / 0.25))];
  const cy = Math.max(P.y + U, back.y + U * 0.6);
  camTarget.set(P.x - chaseDir.x * B, cy, P.z - chaseDir.z * B);
  lookTarget.set(P.x + chaseDir.x * LA, Math.min(P.y, ahead.y) - 1.0, P.z + chaseDir.z * LA);
  camF.x = chaseDir.x; camF.z = chaseDir.z;
}
let viewOff = 0;
// 꾸미기 창 윗부분이 화면 위에서 몇 % 위치인지 (창이 없으면 1)
function wdTopFrac() {
  const sh = document.querySelector('#wardrobe .panel'), a = appEl.getBoundingClientRect();
  if (!sh || !a.height || $('#wardrobe').classList.contains('hidden')) return 1;
  return Math.min(1, Math.max(0, (sh.getBoundingClientRect().top - a.top) / a.height));
}
// 오리가 바라보는 물길 앞쪽 방향 (카메라가 있을 쪽)
function wardrobeDir() {
  const S = world && world.samples;
  if (!S) return { x: 0, z: -1 };
  const c = world.pondC;
  if (c && (P.x - c.x) ** 2 + (P.z - c.z) ** 2 < 4.8 ** 2 && Math.abs(P.y - c.y) < 1) {   // 도착 연못에서: 엄마(또는 집) 반대쪽에서 보기 → 가리지 않게
    const m = world.family[0] ? world.family[0].duck.position : world.homeAt || c;
    let dx = P.x - m.x, dz = P.z - m.z, l = Math.hypot(dx, dz);
    if (l < 0.3) { dx = P.x - c.x; dz = P.z - c.z; l = Math.hypot(dx, dz) || 1; }
    return { x: dx / l, z: dz / l };
  }
  const a = S[Math.min(S.length - 1, P.idx + 4)];
  const l = Math.hypot(a.tx, a.tz) || 1;
  return { x: a.tx / l, z: a.tz / l };
}
function updateCamera(dt) {
  if ((state === 'playing' || state === 'countdown' || state === 'outro') && !cartBoarding()) {
    const g = lookAheadGoal(), k = damp(1.8, dt);
    look.x = lerp(look.x, g.x, k); look.z = lerp(look.z, g.z, k);
  }
  if (state === 'wardrobe') {   // 꾸미기 화면: 물길 앞쪽(트인 쪽)에서 오리 얼굴을 정면으로. 벽에 가리지 않게 살짝 위에서
    const sc = duck.scale.x, f = wardrobeDir();
    const visH = Math.max(0.25, wdTopFrac());                       // 꾸미기 창 위로 보이는 화면 비율
    const ang = THREE.MathUtils.degToRad(camera.fov) * visH;
    const dist = Math.max(1.6 * sc, (1.35 * sc / 0.68) / (2 * Math.tan(ang / 2)));   // 모자까지 포함해 보이는 칸의 60% 정도 크기
    const el = 0.38, cy = P.y + 0.68 * sc;
    camTarget.set(P.x + f.x * dist * Math.cos(el), cy + dist * Math.sin(el), P.z + f.z * dist * Math.cos(el));
    lookTarget.set(P.x, cy, P.z);
  } else if (state === 'shop' && world.homeAt) {   // 🛍️ 상점: 내 집 연못가를 빙 둘러 보여 줌
    shopCam();
  } else if ((state === 'title' || state === 'levels' || state === 'intro') && titleScene) {   // 첫 화면(과 그 위에 뜬 레벨 화면, 레벨 1 이야기): 연못에서 가족과 함께
    titleCam();
  } else if (state === 'title' || state === 'levels') {
    const t = elapsed * 0.15;
    camTarget.set(P.x + Math.sin(t) * 6, P.y + 3.5, P.z + Math.cos(t) * 6);
    lookTarget.set(P.x, P.y + 0.5, P.z);
  } else if (state === 'falling' || state === 'failed' || state === 'respawning') {
    lookTarget.set(P.x, Math.max(P.y, world.lakeY + 1), P.z);
  } else if (state === 'win') {   // 도착: 연못(가족·집) 둘레를 천천히 계속 돎. 도착 순간의 카메라 방향에서 출발
    const c = world.pondC, last = levelIdx === LEVELS.length - 1;
    const h = last ? (world.homeAt || c) : (world.family[0] ? world.family[0].duck.position : c);
    const mx = c.x + (h.x - c.x) * 0.25, mz = c.z + (h.z - c.z) * 0.25;   // 연못 가운데 오리 중심, 집·가족도 함께 보이게
    const tt = elapsed - winT0, a = winA0 + Math.PI * 2 * (tt < 2 ? tt * tt / 4 : tt - 1) / FINAL_ORBIT;   // 처음 2초는 살살 출발
    const R = last ? 10 : 9, H = last ? 6 : 5.5;
    camTarget.set(mx + Math.sin(a) * R, c.y + H, mz + Math.cos(a) * R);
    lookTarget.set(mx, c.y + 0.7, mz);
  } else if (chaseOn()) chaseGoal(dt);
  else cameraGoal();
  { // 🚪💥 보스 레벨 끝: 결승 수문이 쾅 닫히고 보스가 부딪히는 동안은 카메라가 수문 앞쪽 높이 물러나 수문·보스를 함께 보여 줌
    const B = world && world.boss, on = !!(B && B.done && B.gate && (state === 'win' || state === 'outro') && B.doneT < 5 && (B.crashT == null || B.crashT < 2.2));
    if (on) {
      const G = B.gate, nx = G.tz, nz = -G.tx;
      camTarget.set(G.x + G.tx * 6.5 + nx * 2.2, G.y + 5.6, G.z + G.tz * 6.5 + nz * 2.2);
      lookTarget.set(G.x - G.tx * 1.4, G.y + 0.7, G.z - G.tz * 1.4);
      world.bossCam = true;
    } else if (world && world.bossCam) {   // 끝나면 원래 장면으로 (도착 연못 둘레 돌기는 지금 카메라 자리에서 다시 시작)
      world.bossCam = false;
      if (state === 'win' && world.pondC) { winT0 = elapsed; winA0 = Math.atan2(camera.position.x - world.pondC.x, camera.position.z - world.pondC.z); }
    }
  }
  if (chaseOn()) {   // 🛝 빠른 슬라이드라 뒤처지지 않게 바짝 따라감 (방향은 chaseDir 이 부드럽게 바꿈)
    camera.position.lerp(camTarget, damp(10, dt));
    lookCur.lerp(lookTarget, damp(10, dt));
  } else if (!cartBoarding()) {   // 🚃 기차로 뛰어오르는 동안엔 화면을 그대로 멈춰 둠 → 타고 나면 부드럽게 다시 따라감
    camera.position.lerp(camTarget, damp(state === 'win' ? 2.5 : 4, dt));
    lookCur.lerp(lookTarget, damp(5, dt));
  }
  camera.lookAt(lookCur);
  // 꾸미기 화면에서는 화면을 위로 밀어 오리가 꾸미기 창 위 빈 공간 가운데에 오게
  const W = appEl.clientWidth, H = appEl.clientHeight;
  const offGoal = state === 'wardrobe' ? H * (1 - wdTopFrac()) / 2 : state === 'shop' ? H * (1 - shopTopFrac()) / 2 : 0;
  viewOff = lerp(viewOff, offGoal, damp(5, dt));
  if (Math.abs(viewOff) > 0.5) camera.setViewOffset(W, H, 0, viewOff, W, H);
  else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  // 그림자 범위를 그림자 텍셀 간격에 맞춰 옮김 → 오리가 움직여도 그림자 가장자리가 지글거리지 않음
  const TX = 48 / 1024 * 4, sx = Math.round(P.x / TX) * TX, sz = Math.round(P.z / TX) * TX, sy = Math.round(P.y / TX) * TX;
  sun.position.set(sx + sunOff.x, sy + sunOff.y, sz + sunOff.z); sun.target.position.set(sx, sy, sz);
  duckGlow.position.set(P.x, P.y + 1.6, P.z + 0.6);
}

// ---------- 오리 애니메이션 ----------
function animateDuck(dt) {
  const u = duck.userData;
  if (u.prop) u.prop.rotation.y += dt * (state === 'playing' ? 16 + Math.hypot(P.vx, P.vz) * 2 : 9);   // 🚁 빠를수록 더 빨리 돎
  if (u.angel) for (const a of u.angel) { const f = Math.sin(elapsed * 5.5); a.w.rotation.z = a.sx * (0.55 + f * 0.18); a.w.rotation.y = a.sx * (-0.5 + f * 0.08); }   // 🪽 살짝 펄럭
  cuteIdle(duck, dt, elapsed);
  if (duck.userData.gold && duck.visible && Math.random() < dt * 6) {   // ✨ 황금 오리 주위 반짝이
    const sc = duck.scale.x, a = Math.random() * Math.PI * 2;
    spawnSprite(starTex, P.x + Math.cos(a) * 0.55 * sc, P.y + (0.3 + Math.random() * 0.8) * sc, P.z + Math.sin(a) * 0.55 * sc, 0, 0.6, 0, 0.22 * sc, 0.7);
  }
  const sp = Math.hypot(P.vx, P.vz);
  if (state === 'playing' || state === 'countdown' || state === 'win' || state === 'outro') {
    if (sp > 0.3) {
      const target = Math.atan2(-P.vx, -P.vz);
      let d = target - P.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      P.yaw += d * damp(6, dt);
    }
    // 통통 + 갸우뚱
    P.roll = lerp(P.roll, -input.x * 0.28 + Math.sin(elapsed * 3.1) * 0.08, damp(6, dt));
    if (world.frozen) {   // ❄️ 언 물길: 눈 위에선 썰매 · 연못 앞 물에 닿으면 썰매를 내려놓고 퐁당
      const snow = frozenSnowAt();
      if (sledMine && sledMine.visible !== snow) { sledMine.visible = snow; if (!snow) { burst(P.x, P.y + 0.2, P.z, 10, 1.6, 0.08, 0.5); Sfx.plop(); } }
      frozenLift = snow ? FROZEN_LIFT : Math.max(0, frozenLift - dt * 0.8);
      if (snow && frozenLift < FROZEN_LIFT) frozenLift = FROZEN_LIFT;
    } else frozenLift = 0;
    duck.position.set(P.x, P.y + (P.surfLift || 0) + frozenLift, P.z);   // (🏄 큰 파도가 지나가면 들썩 · ❄️ 언 물길은 썰매가 눈 위에)
    duck.rotation.order = 'YXZ';
    duck.rotation.set(P.loop ? P.loop.th : P.bm ? P.bm.pitch || 0 : 0, P.loop ? Math.atan2(-P.loop.L.tx, -P.loop.L.tz) : P.bm ? P.bm.yaw ?? P.yaw : P.fn ? P.fn.yaw ?? P.yaw : P.yaw, P.fn ? P.fn.roll || 0 : 0);   // 🌪️ 깔때기: 벽 쪽으로 기울어짐   // 🪃 부메랑: 벽 기울기만큼 젖힘   // 🎢 루프: 앞으로 한 바퀴 뒤집힘
    u.bob.position.y = Math.abs(Math.sin(elapsed * 4.2)) * 0.06;
    u.bob.rotation.z = P.roll;
    u.bob.rotation.x = -input.y * 0.12 + Math.sin(elapsed * 4.2) * 0.04 - Math.atan(P.slope || 0) * 0.9;
    if (P.bumpT > 0) {   // 🪵 엉덩방아: 통 튀어 올라 뒤로 젖혀졌다가 → 엉덩이부터 쿵 (납작) → 원래대로
      const k = 1 - P.bumpT / BUMP_T, up = Math.sin(Math.min(1, k / 0.6) * Math.PI);
      u.bob.position.y += k < 0.6 ? up * 0.42 : 0;
      u.bob.rotation.x += k < 0.6 ? -up * 0.55 : -Math.sin((k - 0.6) / 0.4 * Math.PI) * 0.2;
      const sq = k >= 0.6 ? Math.sin((k - 0.6) / 0.4 * Math.PI) * 0.18 : 0;   // 착지할 때 살짝 납작
      u.bob.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6); u.bumpSq = true;
    } else if (u.bumpSq) { u.bumpSq = false; u.bob.scale.set(1, 1, 1); }
    if (P.pinchT > 0) {   // 🦀 꼬집혔을 때: 아야! 펄쩍 뛰어오르며 부들부들 + 날개 파닥
      P.pinchT = Math.max(0, P.pinchT - dt);
      const k = 1 - P.pinchT / PINCH_T, up = Math.sin(Math.min(1, k / 0.55) * Math.PI);
      u.bob.position.y += k < 0.55 ? up * 0.38 : 0;
      u.bob.rotation.z += Math.sin(elapsed * 55) * 0.22 * (1 - k);
      u.bob.rotation.x += -up * 0.25;
    }
    if (P.bossFlipT > 0) {   // 👹💫 보스에 받혀 붕: 앞으로 한 바퀴 데굴 (공중에서)
      P.bossFlipT = P.air ? Math.max(0, P.bossFlipT - dt) : 0;
      const k = 1 - P.bossFlipT / BOSS_FLIP_T;
      u.bob.rotation.x += k * Math.PI * 2; u.bob.rotation.z += Math.sin(k * Math.PI) * 0.4;
    }   // 엉덩방아가 끝나면 원래 크기로 (다른 말랑 효과는 건드리지 않음)
    if (state === 'countdown' && slingBusy()) {   // 🎯 새총에 앉아 뒤로 당겨지는 중: 몸을 뒤로 젖히고 부들부들
      const ch = world.sling.ch;
      u.bob.position.y = 0.03;
      u.bob.rotation.x = -0.05 - ch * 0.16;   // 살짝 뒤로 기대고
      u.bob.rotation.z = Math.sin(elapsed * 38) * 0.035 * ch;   // 팽팽할수록 부들부들
    } else if (state === 'countdown' && world && !world.raceK && !coasterBusy()) {   // 🏊 출발 전: 물살을 거슬러 제자리에서 열심히 헤엄 (앞뒤·좌우로 살랑, 발차기 물보라)
      const s0 = world.samples[P.idx], sc = duck.scale.x;
      const fw = Math.sin(elapsed * 1.4) * 0.22 * sc, lt = Math.sin(elapsed * 0.9 + 1) * 0.16 * sc;
      duck.position.set(P.x + s0.tx * fw + s0.nx * lt, P.y + frozenLift, P.z + s0.tz * fw + s0.nz * lt);   // (❄️ 언 물길: 썰매가 눈 위에)
      u.bob.position.y = Math.abs(Math.sin(elapsed * 7)) * 0.05;
      u.bob.rotation.x = 0.1 + Math.sin(elapsed * 7) * 0.05;   // 앞으로 살짝 숙이고 콕콕
      u.bob.rotation.z = Math.sin(elapsed * 0.9 + 1) * 0.1;
      ripT -= dt;
      if (ripT <= 0) {   // 물결이 물길 밖(난간·땅 위)까지 퍼지지 않게, 오리에서 물가까지 거리에 맞춰 크기를 줄임 (좁은 길: 레벨 60 어려움)
        ripT = 0.5;
        const edge = Math.max(0.2, s0.w - Math.abs((P.lat || 0) + lt) - 0.05);
        spawnRipple(duck.position.x, P.y, duck.position.z, Math.min(sc * 1.3, edge / 1.3));
      }
    }
    if (state === 'win' || P.air || P.held) {   // 점프 중엔 파닥파닥
      const flap = Math.sin(elapsed * 22) * 0.8;
      u.wingL.rotation.z = -flap; u.wingR.rotation.z = flap; u.wingL.rotation.x = u.wingR.rotation.x = 0;
    } else {   // 🪽 헤엄칠 때: 날개를 살짝살짝 들썩 + 앞뒤로 젓듯이 (빠를수록 조금 더 크고 빠르게, 양쪽이 살짝 엇박자)
      const k = clamp(Math.hypot(P.vx, P.vz) / 5, 0, 1), f = 7 + 5 * k, a = 0.2 + 0.2 * k;
      u.wingL.rotation.z = -(0.1 + (Math.sin(elapsed * f) * 0.5 + 0.5) * a);
      u.wingR.rotation.z = 0.1 + (Math.sin(elapsed * f + 0.9) * 0.5 + 0.5) * a;
      u.wingL.rotation.x = Math.sin(elapsed * f + 1.2) * 0.14 * (0.5 + k); u.wingR.rotation.x = Math.sin(elapsed * f + 2.1) * 0.14 * (0.5 + k);
    }
    if (P.pinchT > 0) { const k = 1 - P.pinchT / PINCH_T, fl = Math.sin(elapsed * 40) * 0.9 * (1 - k); u.wingL.rotation.z = -0.4 - fl; u.wingR.rotation.z = 0.4 + fl; }   // 🦀 아야! 날개 파닥파닥
    updateHitFlash(dt);

    // 물보라 이펙트
    splashT -= dt;
    if (splashT <= 0 && !P.air && !P.cart && !(state === 'countdown' && slingBusy())) {
      splashT = state === 'countdown' ? 0.12 : 0.07;   // 출발 전엔 발차기 물보라만 조금
      const dp = duck.position, bx = dp.x + Math.sin(P.yaw) * 0.45, bz = dp.z + Math.cos(P.yaw) * 0.45;
      const rx = Math.cos(P.yaw) * 0.32, rz = -Math.sin(P.yaw) * 0.32;
      const fx = save.equip.fx, fxL = fx && LOOKS.find(l => l.id === fx), fxOn = !!(fxL && lookUnlocked(fxL)), fs = fxOn ? 1.5 : 1;   // 🌈💕 꾸미기 물보라는 1.5배 크게
      for (const sg of [-1, 1]) spawnDrop(bx + rx * sg, P.y + 0.1, bz + rz * sg, rx * sg * 1.6 * fs + (Math.random() - 0.5) * 0.4, (1.4 + Math.random()) * (fxOn ? 1.2 : 1), rz * sg * 1.6 * fs, (0.06 + Math.random() * 0.03) * fs, fxOn ? 0.5 : 0.4,
        fxOn && fx === 'rainbow' ? rainbowMats[(rainbowI++) % rainbowMats.length] : fxOn && fx === 'hearts' ? heartFxMats[(rainbowI++) % heartFxMats.length] : fxOn && fx === 'snowfx' ? snowFxMats[(rainbowI++) % snowFxMats.length] : null);   // 🌈 무지개 / 💕 하트빛 물보라
    }
    if (coasterBusy()) coasterDuckPose(u);   // 🎢 수레에 앉아 있는 동안
    if (P.web) { u.bob.rotation.z = Math.sin(elapsed * 26) * 0.22; u.wingL.rotation.z = -0.6 - Math.sin(elapsed * 30) * 0.5; u.wingR.rotation.z = 0.6 + Math.sin(elapsed * 30) * 0.5; }   // 🕸️ 버둥버둥
  } else if (state === 'falling') {
    duck.position.set(P.x, P.y, P.z);
    duck.rotation.y += P.spin * dt; u.bob.rotation.z += P.spin * 0.4 * dt;
    u.wingL.rotation.z = -Math.sin(elapsed * 30) * 0.9; u.wingR.rotation.z = Math.sin(elapsed * 30) * 0.9; u.wingL.rotation.x = u.wingR.rotation.x = 0;
  } else { // title / levels / wardrobe: 제자리 둥실
    duck.position.set(P.x, P.y, P.z);
    if (state === 'wardrobe') {   // 카메라를 보고 좌우로 천천히 몸을 돌려 옆모습까지 보여 줌
      const f = wardrobeDir(), face = Math.atan2(-f.x, -f.z);
      duck.rotation.set(0, face + Math.sin(elapsed * 0.8) * 0.8, 0);
    } else duck.rotation.set(0, P.yaw, 0);
    u.bob.position.y = Math.abs(Math.sin(elapsed * 2.6)) * 0.05;
    u.bob.rotation.z = Math.sin(elapsed * 1.7) * 0.12;
  }
}

// ---------- 아기 오리 모으기 (5의 배수 레벨) ----------
let ripT = 0;        // 출발 전 물결 고리 간격
const trail = [];     // 주인공 오리가 지나간 길 (따라오는 아기 오리용)
let babyGot = 0;
function recordTrail() {
  const l = trail[trail.length - 1];
  if (!l || (l.x - P.x) ** 2 + (l.z - P.z) ** 2 > 0.01) {
    trail.push({ x: P.x, y: P.y, z: P.z });
    if (trail.length > 500) trail.shift();
  }
}
function trailPoint(dist) { // 오리 뒤로 dist 만큼 떨어진 길 위의 점
  let acc = 0, px = P.x, py = P.y, pz = P.z;
  for (let i = trail.length - 1; i >= 0; i--) {
    const t = trail[i], d = Math.hypot(t.x - px, t.z - pz);
    if (acc + d >= dist) { const k = (dist - acc) / (d || 1); return { x: lerp(px, t.x, k), y: lerp(py, t.y, k), z: lerp(pz, t.z, k) }; }
    acc += d; px = t.x; py = t.y; pz = t.z;
  }
  return { x: px, y: py, z: pz };
}
function updateBabyHud() {
  const el = $('#hudBabies'), n = world.babies.length;
  el.classList.toggle('hidden', !n);
  el.textContent = `🐥 ${babyGot}/${n}`;
  updateLotusHud();
}
function updateLotusHud(bump) {   // 🪷 길 위 연꽃이 있는 레벨: 피운 연꽃 수 / 전체 (아기 오리 수처럼, 둘 다 있으면 그 아래)
  const el = $('#hudLotus'), L = (world && world.trackBalloons) || [];
  el.classList.toggle('hidden', !L.length);
  if (!L.length) return;
  el.classList.toggle('below', world.babies.length > 0);
  el.textContent = `${world.frozen ? '⛄' : '🪷'} ${L.filter(b => b.up).length}/${L.length}`;
  if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
}
function pickBaby(b) {
  b.state = 'follow'; b.mark.visible = false; babyGot++; meet('baby', 0.8);
  Sfx.quack(1.7); setTimeout(() => Sfx.beep(true), 120);
  for (let i = 0; i < 6; i++) spawnSprite(heartTex, b.x, b.y + 0.8, b.z, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.35, 0.9);
  updateBabyHud();
  const el = $('#hudBabies'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
}
function updateBabies(dt) {
  if (!world || !world.babies.length) return;
  let k = 0;
  for (const b of world.babies) {
    const u = b.duck.userData;
    cuteIdle(b.duck, dt, elapsed + b.phase);
    if (b.state === 'wait') { // 제자리에서 통통 + 날개 파닥 (여기 있어요!)
      b.duck.position.y = b.y + Math.abs(Math.sin(elapsed * 3 + b.phase)) * 0.1;
      b.mark.position.y = 1.9 + Math.sin(elapsed * 4 + b.phase) * 0.15;
      const w = Math.sin(elapsed * 12 + b.phase) * 0.6;
      u.wingL.rotation.z = -w; u.wingR.rotation.z = w;
      if (state === 'playing' && (b.x - P.x) ** 2 + (b.z - P.z) ** 2 < 0.95 * 0.95 && Math.abs(b.y - P.y) < 1) pickBaby(b);
    } else {                   // 줄줄이 따라오기
      k++;
      const tp = trailPoint(0.95 * k + 0.25);
      const dx = tp.x - b.x, dz = tp.z - b.z, f = damp(9, dt);
      b.x += dx * f; b.z += dz * f; b.y = lerp(b.y, tp.y, f);
      if (dx * dx + dz * dz > 1e-4) {
        let d = Math.atan2(-dx, -dz) - b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        b.yaw += d * damp(8, dt);
      }
      const party = state === 'win';
      b.duck.position.set(b.x, b.y + Math.abs(Math.sin(elapsed * (party ? 9 : 6) + b.phase)) * (party ? 0.4 : 0.05), b.z);
      b.duck.rotation.y = b.yaw;
      const w = Math.sin(elapsed * (party ? 20 : 7) + b.phase) * (party ? 0.9 : 0.15);
      u.wingL.rotation.z = -w; u.wingR.rotation.z = w;
    }
  }
}

function animateFamily(dt) {
  if (!world) return;
  if ((state === 'title' || state === 'levels') && titleScene) wanderTitleDucks(dt);
  updateTitleSky(); updateTitleIslands();
  const party = state === 'win';
  for (const f of world.family) {
    const u = f.duck.userData;
    cuteIdle(f.duck, dt, elapsed + f.phase);
    const t = elapsed * (party ? (f.mom ? 5 : 9) : 2.2) + f.phase;   // 엄마는 천천히·살짝만 들썩 (아기들은 신나게 폴짝)
    f.duck.position.y = f.baseY + (party ? Math.abs(Math.sin(t)) * (f.mom ? 0.08 : 0.55) : Math.abs(Math.sin(t)) * 0.05);    u.bob.rotation.z = Math.sin(t * 0.5) * (party ? (f.mom ? 0.12 : 0.3) : 0.1);
    const flap = party ? Math.sin(elapsed * (f.mom ? 10 : 20) + f.phase) * (f.mom ? 0.45 : 0.9) : Math.sin(t) * 0.1;
    u.wingL.rotation.z = -flap; u.wingR.rotation.z = flap;
  }
  if (party) {
    celebrateT += dt;
    if (celebrateT < 3.5 && Math.random() < dt * 14) {
      const c = world.pondC, a = Math.random() * Math.PI * 2, r = Math.random() * 3;
      spawnSprite(Math.random() < 0.55 ? heartTex : starTex, c.x + Math.cos(a) * r, 1 + Math.random(), c.z + Math.sin(a) * r,
        (Math.random() - 0.5) * 2, 3 + Math.random() * 3, (Math.random() - 0.5) * 2, 0.5 + Math.random() * 0.4, 1.4);
    }
  }
}

// ---------- 메인 루프 ----------
let lastT = performance.now(), acc = 0;
const FIXED = 1 / 120;
// 📱 게임 중 화면 꺼짐 방지: 기울기로 조종하면 화면을 안 만져서 폰이 어두워지거나 꺼질 수 있음
// 게임(카운트다운·플레이·떨어짐) 중에만 Screen Wake Lock 을 켜고, 일시정지·메뉴·결과 화면에선 끔
let wakeLock = null, wakeBusy = false, wakeRetryT = 0;
// 📳 진동: 앱(안드로이드)에선 네이티브 Buzz 플러그인(build-apk.sh 가 넣음), 브라우저에선 navigator.vibrate. 설정에서 끌 수 있음
const VIB_KEY = 'duckwaterway.vibrate';
let vibOn = true, buzzT = 0;
try { vibOn = localStorage.getItem(VIB_KEY) !== '0'; } catch (e) {}
function setVibrate(on) { vibOn = on; try { localStorage.setItem(VIB_KEY, on ? '1' : '0'); } catch (e) {} if (on) buzz(40, 160); }
function buzz(ms, amp = 180) {   // ms: 길이, amp: 세기(1~255)
  if (!vibOn) return;
  const now = performance.now(); if (now - buzzT < 90) return; buzzT = now;   // 한꺼번에 여러 번 울리지 않게
  const B = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Buzz;
  try { if (B && B.vibrate) B.vibrate({ ms: Math.round(ms), amp: Math.round(amp) }).catch(() => {}); else if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(Math.round(ms)); } catch (e) {}   // (브라우저: 화면을 한 번도 안 눌렀으면 막혀서 콘솔 경고만 쌓임)
}
let nativeAwake = null;   // 앱(안드로이드)에서는 네이티브로 화면 켜 둠 (KeepAwake 플러그인 · build-apk.sh 가 넣음)
function updateWakeLock() {
  const want = !document.hidden && (state === 'playing' || state === 'countdown' || state === 'falling' || state === 'respawning');
  const KA = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.KeepAwake;
  if (KA && KA.set) { if (want !== nativeAwake) { nativeAwake = want; KA.set({ on: want }).catch(() => {}); } return; }
  if (wakeBusy || !navigator.wakeLock || want === !!wakeLock || (want && performance.now() < wakeRetryT)) return;
  wakeBusy = true;
  if (want) navigator.wakeLock.request('screen').then(l => { wakeLock = l; l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; }); }).catch(() => { wakeRetryT = performance.now() + 5000; }).finally(() => { wakeBusy = false; });   // 안 되면 5초 뒤 다시
  else { const l = wakeLock; wakeLock = null; l.release().catch(() => {}).finally(() => { wakeBusy = false; }); }
}
// 📺 전면 광고 (AdMob · 앱에서만, build-apk.sh 가 플러그인과 window.DUCK_ADS 를 넣음). 브라우저에선 광고 없이 바로 진행
//   레벨 6부터 판을 시작할 때 5판마다 한 번 + 코인 이어하기 3번마다 한 번. 게임 도중엔 절대 안 띄우고, 판과 판 사이(버튼을 누른 뒤)에만
const AD_KEY = 'duckwaterway.ads', AD_FROM_LEVEL = 6, AD_EVERY_PLAYS = 5, AD_EVERY_CONT = 3;
const ads = { plays: 0, conts: 0, ready: false, loading: false, busy: false, on: false, cfg: null, A: null, shown: 0, rwReady: false, rwLoading: false, rwUsed: false, privacyReq: false };   // rw*: 📺 보상형 광고 (보고 이어하기, 한 판에 1번)
try { const a = JSON.parse(localStorage.getItem(AD_KEY) || '{}'); ads.plays = a.plays | 0; ads.conts = a.conts | 0; } catch (e) {}
function adSave() { try { localStorage.setItem(AD_KEY, JSON.stringify({ plays: ads.plays, conts: ads.conts })); } catch (e) {} }
function adLoad() {   // 다음 광고를 미리 받아 둠 (보여 줄 때 기다리지 않게)
  if (!ads.on || ads.ready || ads.loading) return;
  ads.loading = true;
  ads.A.prepareInterstitial({ adId: ads.cfg.interstitial, isTesting: !!ads.cfg.testing })
    .then(() => { ads.ready = true; }).catch(() => { setTimeout(adLoad, 30000); })   // 인터넷이 없으면 30초 뒤 다시
    .finally(() => { ads.loading = false; });
}
function rwLoad() {   // 📺 보상형 광고 미리 받아 두기
  if (!ads.on || !ads.cfg.rewarded || ads.rwReady || ads.rwLoading) return;
  ads.rwLoading = true;
  ads.A.prepareRewardVideoAd({ adId: ads.cfg.rewarded, isTesting: !!ads.cfg.testing })
    .then(() => { ads.rwReady = true; }).catch(() => { setTimeout(rwLoad, 30000); })
    .finally(() => { ads.rwLoading = false; });
}
const rwOffer = () => !!(ads.on && ads.cfg && ads.cfg.rewarded && !ads.rwUsed);   // 실패 화면에 '광고 보고 이어하기'를 보여 줄지
function showRewarded(go) {   // 광고를 끝까지 보면 go(true), 중간에 닫거나 못 띄우면 go(false)
  if (!ads.on || ads.busy) return false;
  if (!ads.rwReady) { rwLoad(); return false; }
  ads.busy = true; ads.rwReady = false;
  const hs = [];
  let done = false, got = false;
  const finish = () => {
    if (done) return; done = true; ads.busy = false;
    hs.forEach(h => h.then(x => x.remove()).catch(() => {}));
    Sfx.resume(); lastT = performance.now();
    rwLoad(); go(got);
  };
  hs.push(ads.A.addListener('onRewardedVideoAdReward', () => { got = true; }),
    ads.A.addListener('onRewardedVideoAdDismissed', finish), ads.A.addListener('onRewardedVideoAdFailedToShow', finish));
  Sfx.suspend();
  ads.A.showRewardVideoAd().then(r => { if (r) got = true; ads.shown++; }).catch(finish);   // (끝까지 보면 보상 이벤트 또는 결과로 알려 줌)
  return true;
}
(async () => {
  const A = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob, cfg = window.DUCK_ADS;
  if (!A || !cfg || !cfg.interstitial) return;
  ads.A = A; ads.cfg = cfg;
  try {
    await A.initialize({ initializeForTesting: !!cfg.testing, tagForChildDirectedTreatment: !!cfg.childDirected, tagForUnderAgeOfConsent: !!cfg.childDirected, maxAdContentRating: 'General' });
    try {   // 🇪🇺 개인정보 동의 (필요한 지역에서만 Google 동의 창이 뜸)
      const ci = await A.requestConsentInfo({ tagForUnderAgeOfConsent: !!cfg.childDirected });
      if (ci.status === 'REQUIRED' && ci.isConsentFormAvailable) await A.showConsentForm();
      const c2 = await A.requestConsentInfo({ tagForUnderAgeOfConsent: !!cfg.childDirected });   // 동의를 고른 뒤 다시 물어봄
      ads.privacyReq = (c2 || ci).privacyOptionsRequirementStatus === 'REQUIRED';   // 🇪🇺 유럽 사용자만: 설정에 '개인정보 옵션' 버튼
    } catch (e) {}
    ads.on = true; adLoad(); rwLoad();
  } catch (e) {}
})();
function showAd(go) {   // 광고를 보여 주고, 닫히면(또는 못 띄우면) go()
  if (!ads.on || !ads.ready || ads.busy) { if (ads.on) adLoad(); return false; }
  ads.busy = true; ads.ready = false;
  const hs = [];
  let done = false;
  const finish = () => {
    if (done) return; done = true; ads.busy = false;
    hs.forEach(h => h.then(x => x.remove()).catch(() => {}));
    Sfx.resume(); lastT = performance.now();
    adLoad(); go();
  };
  hs.push(ads.A.addListener('interstitialAdDismissed', finish), ads.A.addListener('interstitialAdFailedToShow', finish));
  Sfx.suspend();   // 광고 소리와 배경음악이 겹치지 않게
  ads.A.showInterstitial().then(() => { ads.shown++; }).catch(finish);
  return true;
}
function adBeforeLevel(i) {   // 판 시작 전: true 면 광고가 뜨고, 닫힌 뒤 알아서 시작함
  if (i + 1 < AD_FROM_LEVEL) return false;
  ads.plays++; adSave();
  if (ads.plays < AD_EVERY_PLAYS) return false;
  if (!showAd(() => startLevel(i, { adDone: true }))) return false;   // (광고가 아직 준비 안 됐으면 다음 판에 다시 시도: 횟수는 그대로)
  ads.plays = 0; adSave();
  return true;
}
function adBeforeContinue() {   // 이어하기 전: 3번째 이어하기마다
  ads.conts++; adSave();
  if (ads.conts < AD_EVERY_CONT) return false;
  if (!showAd(() => continueRun(true))) return false;
  ads.conts = 0; adSave();
  return true;
}
function frame(now) {
  requestAnimationFrame(frame);
  updateWakeLock();
  perfWatch((now - lastT) / 1000);   // 📱 자동 화질
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  tick(dt);
  updateShopDecor();
  lake.position.x = camera.position.x; lake.position.z = camera.position.z;   // 🌊 호수가 카메라를 따라감 → 코스가 멀리 가도(레벨 48 등) 바다 끝이 안 보임
  renderer.render(scene, camera);
}
function tick(dt) {
  if (state === 'paused') return;
  elapsed += dt;
  readInput();

  if (state === 'countdown' && world && world.sling && world.sling.st === 'flop') slingFlop(dt);   // 💦 힘없이 날아가 퐁당 → 다시
  else if (state === 'countdown' && world && world.sling && world.sling.st === 'aim') slingAim(dt);   // 🎯 새총: 숫자 대신 당겼다 놓으면 출발
  else if (state === 'countdown') {
    const prev = Math.ceil(countT);
    countT -= dt;
    const cur = Math.ceil(countT);
    if (countT <= 0) {
      state = 'playing'; calibrate();
      if (world && !world.raceK) {   // 헤엄치던 자리에서 그대로 출발 (물살을 타고 살짝 앞으로)
        const s0 = world.samples[P.idx];
        P.x = duck.position.x; P.z = duck.position.z;
        P.vx = s0.tx * LEVELS[levelIdx].flow * 0.4; P.vz = s0.tz * LEVELS[levelIdx].flow * 0.4;
      }
      showCount(t('go'), true); Sfx.beep(true);
      setTimeout(() => $('#countdown').classList.add('hidden'), 600);
    } else if (cur !== prev) { showCount(String(cur), false); Sfx.beep(false); }
  }

  if (state === 'intro') updateIntro(dt);
  if (state === 'outro') updateOutro(dt);
  if (state === 'playing') {
    const hold = updateRace(dt);   // 🏁 레이스 카운트다운 중엔 오리도 시간도 멈춤
    if (!hold) {
      timeT += dt;
      acc += dt;
      while (acc >= FIXED && state === 'playing') { physicsStep(FIXED); acc -= FIXED; }
    } else acc = 0;
    updateHud();
  } else acc = 0;
  if (world && world.race && world.race.st === 'run' && state !== 'playing' && state !== 'paused') endRace(false, true);
  if (world && world.sling) updateSlingBands(world.sling, dt);
  updateRacers(dt); updateSurfRace(dt); updateWaveZone(dt); updateFeatures(dt); updateArena(dt); updateTrackBalloons(dt); updateGifts(dt); updateSnowflakes(dt); updateHomeKids(dt); stickerScan(dt); updateRings(dt); updateWaves(dt); updateIcebergs(dt); updateEagle(dt); updateLurker(dt); updateSpring(dt); updateGimmicks(dt); updateBoss(dt);   // 레이스 중 물에 빠지면 진 걸로

  if (state === 'falling' || state === 'respawning') timeT += dt;   // 떨어진 동안에도 시간은 흐름
  if (state === 'playing' || state === 'falling' || state === 'respawning') {   // ⏱ 누적 플레이 시간 (10초마다 저장)
    save.playTime = (save.playTime || 0) + dt;
    if ((playSaveT += dt) >= 10) { playSaveT = 0; persist(); }
  }
  // 방패: 남은 시간 줄이기 + 벽 보이기 (끝나기 1.5초 전부터 깜빡)
  if (state === 'playing' && shieldT > 0) shieldT = Math.max(0, shieldT - dt);
  updateHeartItem(dt);
  updateCoins();
  {   // 🛝 슬라이드 속도감: 시야가 넓어지고 양옆으로 물보라
    const on = state === 'playing' && P.onSlide;
    const goal = on ? 9 : 0; fovBoost += (goal - fovBoost) * damp(on ? 3 : 2, dt);
    const f = baseFov + fovBoost; if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
    if (on && Math.random() < dt * 30) spawnDrop(P.x + (Math.random() - 0.5) * 0.8, P.y + 0.1, P.z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 2, 1.5 + Math.random(), (Math.random() - 0.5) * 2, 0.07, 0.4);
    if (world && world.targets) for (const tg of world.targets) tg.g.userData.center.scale.setScalar(1 + Math.sin(elapsed * 5) * 0.08);   // 과녁 가운데가 콩닥
  }
  if (world) {
    const on = shieldT > 0 && (state === 'playing' || state === 'countdown');
    for (const m of world.shieldWalls) m.visible = on;
    shieldMat.opacity = shieldT < 1.5 ? (Math.sin(elapsed * 20) > 0 ? 0.2 : 0.6) : 0.55;
    const sh = $('#hudShield');
    sh.classList.toggle('hidden', !on);
    if (on) sh.textContent = `🛡️ ${Math.ceil(shieldT)}`;
    for (const L of world.logs) {
      if (!L.rock) L.g.position.y = L.y + 0.12 + Math.sin(elapsed * 2 + L.phase) * 0.04;   // 통나무 둥실 (🪨 바위는 가만히)
      else if (L.snowman && L.wob > 0) {   // ⛄ 부딪힌 눈사람: 잠깐 흔들흔들
        L.wob = Math.max(0, L.wob - dt * 1.4);
        for (const c of L.g.children) c.rotation.z = Math.sin(elapsed * 22) * 0.2 * L.wob;
      }
    }
    for (const w of world.whirls) w.m.rotation.z += dt * 3.2;
    for (const B of world.booms || []) for (const c of B.critters || []) updateCritter(c, dt);   // 🐰 작은 부메랑 위 토끼
    for (const m of world.mills) { m.theta = m.phase + elapsed * m.omega; m.wheel.rotation.x = m.theta; }   // 물레방아 회전                                         // 소용돌이 회전
    fountainTex.offset.y -= dt * 2.2;   // 물기둥 무늬가 위로 흘러감
    patchMat.uniforms.time.value = elapsed;   // 🌊 50번대 짙은 물 얼룩이 천천히 흘러감
    {   // 🪵💦 통나무 장애물: 흘러온 물이 통나무에 부딪혀 물이 살짝 튀고 잔물결이 생김 (화면 근처만, 조금만)
      const S = world.samples, f = LEVELS[levelIdx].flow * 0.25;
      const splashAt = (q, x, z, y) => {
        spawnDrop(x, y + 0.07, z, -q.tx * f + (Math.random() - 0.5) * 0.6, 0.7 + Math.random() * 0.8, -q.tz * f + (Math.random() - 0.5) * 0.6, 0.035 + Math.random() * 0.025, 0.28 + Math.random() * 0.12);
        if (Math.random() < 0.15) spawnRipple(x, y, z, 0.3);
      };
      for (const L of world.logs) {   // 물길을 막는 굵은 통나무: 물살이 오는 쪽(위쪽) 면에서
        if (Math.abs(L.idx - P.idx) > 120 || Math.random() > dt * 7) continue;
        const q = S[L.idx], u = Math.random(), r = (L.r || 0.3) + 0.04;
        splashAt(q, L.ax + (L.bx - L.ax) * u - q.tx * r, L.az + (L.bz - L.az) * u - q.tz * r, L.y);
      }
      for (const L of world.bumpLogs || []) {   // 낮은 통나무: 물이 넘어가며 살짝
        if (Math.abs(L.idx - P.idx) > 120 || Math.random() > dt * 5) continue;
        const q = S[L.idx], lat = L.lo + Math.random() * (L.hi - L.lo);
        splashAt(q, q.x + q.nx * lat - q.tx * 0.2, q.z + q.nz * lat - q.tz * 0.2, L.y + (q.bank || 0) * lat);
      }
    }
    for (const gv of world.gravels) {   // 🪨💦 자갈밭: 흘러온 물이 자갈에 부딪혀 여기저기 톡톡 튐 (화면 근처 자갈밭만)
      if (Math.abs(gv.idx - P.idx) > 140 || Math.random() > dt * 22) continue;
      const S = world.samples, k = gv.i0 + Math.floor(Math.random() * (gv.i1 - gv.i0 + 1)), q = S[k];
      const edge = gv.inner[k - gv.i0], room = q.w - edge;
      if (room < 0.2) continue;
      const lat = gv.side * (edge + Math.pow(Math.random(), 1.8) * room * 0.8);   // 물과 자갈이 만나는 경계 쪽에 더 많이
      const x = q.x + q.nx * lat, z = q.z + q.nz * lat, y = q.y + (q.bank || 0) * lat + 0.06, f = LEVELS[levelIdx].flow * 0.35;
      spawnDrop(x, y, z, q.tx * f + (Math.random() - 0.5) * 0.8, 0.9 + Math.random() * 1.1, q.tz * f + (Math.random() - 0.5) * 0.8, 0.04 + Math.random() * 0.03, 0.3 + Math.random() * 0.15);
      if (Math.random() < 0.18) spawnRipple(x, y - 0.04, z, 0.35);
    }
    boostTex.offset.y -= dt * 2.4;      // ⚡ 화살표가 앞으로 흘러감
    backTex.offset.y += dt * 2.0;       // 🔺 역류 화살표는 거꾸로
    if (world.bulbs && world.bulbs.length) { const ph = Math.floor(elapsed * 5); world.bulbs.forEach((b, j) => { b.visible = (j + ph) % 4 !== 0; }); }   // 💡 놀이동산 전구 반짝반짝 (줄지어 흘러가듯)
    for (const b of world.bumps || []) b.g.position.y = b.y + 0.08 + Math.sin(elapsed * 2.4 + b.ph) * 0.03;   // 통나무 턱 둥실
    updateSwimBirds(dt);
    boostTexSparse.offset.y -= dt * 2.4 * 1.1 / 3.3;   // 같은 속도로 (타일이 3배 길어서)
    boostMat.opacity = boostMatSparse.opacity = boostFadeMat.opacity = boostSparseFadeMat.opacity = 0.78 + Math.sin(elapsed * 6) * 0.14;
    if (state === 'playing' && P.boostT > 0.05 && !P.air && Math.random() < dt * 35)   // 빨라진 동안 뒤로 물보라
      spawnDrop(P.x + Math.sin(P.yaw) * 0.45 + (Math.random() - 0.5) * 0.4, P.y + 0.08, P.z + Math.cos(P.yaw) * 0.45 + (Math.random() - 0.5) * 0.4, 0, 1 + Math.random(), 0, 0.06, 0.35);
    for (const f of world.fountains) {   // ⛲ 쉬기 → 보글보글(예고) → 솟구침 → 쉬기 (시간은 매번 랜덤)
      f.t -= dt;
      if (f.t <= 0) {
        if (f.phase === 'idle') { f.phase = 'warn'; f.t = 0.9; }
        else if (f.phase === 'warn') { f.phase = 'erupt'; f.t = 1.4 + Math.random() * 0.8; Sfx.splash(0.4); }
        else { f.phase = 'idle'; f.t = 2.5 + Math.random() * 3.5; }
      }
      const want = f.phase === 'erupt' ? f.H : 0;
      f.h += (want - f.h) * damp(f.phase === 'erupt' ? 9 : 5, dt);
      const up = f.h > 0.05;
      f.col.visible = f.cap.visible = f.core.visible = up;
      if (up) {   // 물기둥: 굵기가 꿀렁꿀렁, 안쪽 심은 더 빠르게 흔들림
        const wob = 1 + Math.sin(elapsed * 13 + f.x) * 0.07 + Math.sin(elapsed * 7.3) * 0.04;
        f.col.scale.set(wob, f.h, wob); f.col.position.y = f.h / 2;
        f.core.scale.set(2 - wob, f.h * 1.04, 2 - wob); f.core.position.y = f.h * 0.52;
        f.cap.position.y = f.h; f.cap.rotation.y += dt * 4;
        f.cap.children.forEach((b, k) => { b.scale.setScalar(b.userData.base * (1 + Math.sin(elapsed * 11 + k * 1.9) * 0.3)); b.position.y = Math.abs(Math.sin(elapsed * 9 + k)) * 0.12; });
      }
      // 구멍 안 물이 끓는 듯: 거품이 부풀었다가 톡 터지고 다른 자리에서 다시 생김 (예고 땐 크고 빠르게)
      const boilK = f.phase === 'warn' ? 2.6 : f.phase === 'erupt' ? 1.6 : 1;
      for (const b of f.boil) {
        b.ph += dt * b.sp * boilK;
        if (b.ph >= 1) { b.ph -= 1; const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * (f.R - 0.15); b.m.position.x = Math.cos(a) * rr; b.m.position.z = Math.sin(a) * rr; }
        const sz = Math.sin(b.ph * Math.PI) * (f.phase === 'warn' ? 0.13 : 0.08);
        b.m.scale.set(sz, sz * 0.6, sz); b.m.visible = sz > 0.01;
      }
      f.ring.scale.setScalar(f.phase === 'warn' ? 1 + Math.abs(Math.sin(elapsed * 14)) * 0.12 : 1);
      const rpSp = f.phase === 'warn' ? 1.6 : f.phase === 'erupt' ? 1.2 : 0.5;   // 물결 고리: 구멍에서 바깥으로 퍼지며 흐려짐 (예고·솟구칠 땐 빠르게)
      for (const r of f.ripples) {
        r.ph = (r.ph + dt * rpSp) % 1;
        r.m.scale.setScalar(f.R * (0.7 + r.ph * 1.3));
        r.m.material.opacity = Math.sin(r.ph * Math.PI) * (f.phase === 'idle' ? 0.35 : 0.6);
      }
      if (f.phase === 'warn' && Math.random() < dt * 35) spawnDrop(f.x + (Math.random() - 0.5) * f.R, f.y + 0.1, f.z + (Math.random() - 0.5) * f.R, 0, 1.4 + Math.random(), 0, 0.06, 0.3);   // 보글보글 예고
      else if (f.phase === 'idle' && Math.random() < dt * 4) spawnDrop(f.x + (Math.random() - 0.5) * f.R, f.y + 0.08, f.z + (Math.random() - 0.5) * f.R, 0, 0.6, 0, 0.04, 0.25);   // 평소에도 살짝 보글
      if (f.phase === 'erupt' && f.h > 0.5 && Math.random() < dt * 30) {
        const a = Math.random() * Math.PI * 2;
        spawnDrop(f.x, f.y + f.h, f.z, Math.cos(a) * 2, 1.5 + Math.random() * 1.8, Math.sin(a) * 2, 0.08, 0.7);
      }
    }
    for (const c of world.crabs) {                                                                    // 꽃게 옆걸음
      c.lat = (c.c || 0) + Math.sin(elapsed * c.speed + c.phase) * c.amp;
      c.x = c.s.x + c.s.nx * c.lat; c.z = c.s.z + c.s.nz * c.lat;
      const hop = Math.abs(Math.sin(elapsed * 9 + c.phase)) * 0.05;
      c.g.position.set(c.x, c.y + (c.s.bank || 0) * c.lat + 0.02 + hop, c.z);
      if (c.g.userData.sh) c.g.userData.sh.position.y = 0.03 - hop;   // 그림자는 몸이 통통 튀어도 물 위에 가만히 (위아래로 떨리면 깜빡여 보임)
      c.snapT = Math.max(0, (c.snapT || 0) - dt);
      if (c.baseYaw === undefined) c.baseYaw = c.g.rotation.y;
      c.pinchT = Math.max(0, (c.pinchT || 0) - dt);
      const pk = c.pinchT > 0 ? Math.sin(Math.min(1, (PINCH_T - c.pinchT) / 0.12) * Math.PI / 2) * Math.min(1, c.pinchT / 0.15) : 0;   // 꼬집기 세기 (홱 → 끝날 때 스르르)
      let dyw = (c.pinchYaw ?? c.baseYaw) - c.baseYaw; dyw = Math.atan2(Math.sin(dyw), Math.cos(dyw));
      c.g.rotation.y = c.baseYaw + dyw * pk;   // 오리 쪽으로 홱 돌아봄
      if (pk > 0) c.g.position.y += Math.abs(Math.sin(elapsed * 30)) * 0.06 * pk;   // 부르르 신나서 들썩
      for (const ch of c.g.children) if (ch.userData.sx) {
        const sx = ch.userData.sx;
        ch.rotation.z = sx * Math.sin(elapsed * 7 + c.phase) * 0.35 * (1 - pk) - sx * 0.35 * pk;   // 꼬집을 땐 집게를 치켜듦
        ch.rotation.y = -sx * 0.55 * pk;   // 두 집게를 앞으로 모아 뻗음
        ch.userData.jaw.rotation.x = pk > 0 ? 0.05 + Math.max(0, Math.sin(elapsed * 38 + sx)) * 0.5 : c.snapT > 0 ? 0.05 : 0.15 + Math.max(0, Math.sin(elapsed * 9 + c.phase * 2)) * 0.45;   // 딱딱딱 빠르게 집음
      }
    }
    if (world.clock && !world.clock.taken) {   // 시계 둥실 + 좌우로 살랑 + 분침 빙글
      const c = world.clock;
      const sc = c.popT ? Math.min(1, (elapsed - c.popT) / 0.4) : 1; c.g.scale.setScalar(sc * (1 + Math.sin(Math.min(1, sc) * Math.PI) * 0.3));   // 나타날 때 뿅
      c.face.position.y = 0.8 + Math.sin(elapsed * 3) * 0.1;
      c.face.rotation.y = Math.sin(elapsed * 1.6) * 0.5;
      c.hand.rotation.z = -elapsed * 4;
      c.ring.rotation.z += dt * 1.5;
    }
    for (const it of world.items) if (!it.taken) {   // 아이템 둥실둥실 + 빙글
      it.mesh.position.y = it.y + 0.6 + Math.sin(elapsed * 3 + it.x) * 0.12;
      it.gem.rotation.y += dt * 2.5;
      it.ring.rotation.z += dt * 1.5;
    }
  }

  if (state === 'falling') {
    P.vy -= GRAVITY * dt;
    P.x += P.vx * 0.7 * dt; P.z += P.vz * 0.7 * dt; P.y += P.vy * dt;
    if (P.y < LAKE_Y) landInLake();
  }
  if (state === 'win') { // 엄마 곁으로 헤엄쳐 가기
    const a = world.arrive;
    const k = damp(1.6, dt);
    P.vx = (a.x - P.x) * 1.6; P.vz = (a.z - P.z) * 1.6;
    pondAvoid(a, duck.scale.x * 0.45 + 0.1);   // 🛟 가려는 곳이 분수 위면 그 옆으로
    P.x = lerp(P.x, a.x, k); P.z = lerp(P.z, a.z, k);
    pondAvoid(P, duck.scale.x * 0.45);   // 분수·보트를 뚫지 않고 가장자리를 따라 돌아감
    if (Math.hypot(P.vx, P.vz) < 0.4) { // 다 오면 엄마 쪽 보기
      const m = world.homeAt || (world.family[0] ? world.family[0].duck.position : world.raceK ? { x: P.x + world.raceFwd.x * 3, z: P.z + world.raceFwd.z * 3 } : world.pondC);   // 엄마(또는 내 집) 쪽 보기 · 레이스는 연못 앞쪽
      P.vx = (m.x - P.x) * 0.5; P.vz = (m.z - P.z) * 0.5;
    }
  }

  racePondBump(dt);
  animateDuck(dt);
  animateFamily(dt);
  if ((state === 'playing' || state === 'win' || state === 'countdown' || state === 'outro') && !coasterBusy()) recordTrail();   // (🎢 레일 위는 안 따라감)
  updateBabies(dt);
  updateParticles(dt);
  waterTex.offset.y -= (world ? LEVELS[levelIdx].flow : 2) * dt / 4;
  if (world && world.coaster && world.coaster.slideTex) world.coaster.slideTex.offset.y -= dt * 1.6;   // 🛟 미끄럼통 물이 흘러내림
  fallTex.offset.y -= dt * 2.2;
  cascadeTex.offset.y -= dt * 2.6;   // ⛰️ 절벽 물줄기가 쏟아져 내림
  if (world && world.funnels && world.funnels.length) {   // 🌪️💧 깔때기 물이 빙글빙글 돌며 가운데로 (그릇마다 도는 방향은 첫 그릇 기준)
    const sgF = world.funnels[0].sg; funFlowTex.offset.x -= sgF * dt * 0.45; funFlowTex.offset.y += dt * 0.32;
    for (const F of world.funnels) if (F.churn) { F.churn.rotation.z += F.sg * dt * 3; const k = 1 + Math.sin(elapsed * 7) * 0.06; F.churn.scale.set(k, k, 1); }
  }
  foamTex.offset.y -= dt * 0.8; foamTex.offset.x = Math.sin(elapsed * 1.3) * 0.05;
  if (world) for (const f of world.falls) { // 폭포 아래 물보라 (가까울 때만)
    if ((f.x - P.x) ** 2 + (f.z - P.z) ** 2 > 900 || Math.random() > dt * 18) continue;
    const o = (Math.random() - 0.5) * 2 * f.s.w;
    spawnDrop(f.x + f.s.nx * o, f.y + 0.05, f.z + f.s.nz * o, (Math.random() - 0.5) * 0.8, 1.5 + Math.random() * 1.5,
      (Math.random() - 0.5) * 0.8, 0.07 + Math.random() * 0.06, 0.6);
  }
  if (world && world.cliffSplash) for (const c of world.cliffSplash) {   // ⛰️ 절벽 아래 물보라
    if ((c.x - P.x) ** 2 + (c.z - P.z) ** 2 > 1600) continue;
    for (const b of c.blobs) {   // 거품 무늬가 빙글빙글 돌며 부글부글 (숨쉬듯 커졌다 작아짐)
      const k = 1 + Math.sin(elapsed * 6 + b.ph) * 0.07 + Math.sin(elapsed * 10.3 + b.ph * 2) * 0.04;
      b.m.rotation.z += b.dir * dt * 1.6; b.m.scale.set(b.s * 1.25 * k, b.s * 0.95 * (2 - k), 1);
    }
    c.ring.material.opacity = 0.4 + Math.sin(elapsed * 5) * 0.08;
    for (const r of c.rings) {
      r.t = (r.t + dt / 1.4) % 1;
      r.m.scale.setScalar(c.w * (0.5 + r.t * 1.6)); r.m.material.opacity = 0.6 * (1 - r.t) * Math.min(1, r.t * 6);
    }
    const lat = () => (Math.random() - 0.5) * 2 * c.w * 0.9;
    let n = dt * 70; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) {   // 높이 튀어 오르는 물방울 (앞·옆으로 퍼짐)
      const o = lat(), sp = 0.8 + Math.random() * 1.6;
      spawnDrop(c.x + c.nx * o + c.tx * 0.3, c.y + 0.1, c.z + c.nz * o + c.tz * 0.3,
        c.tx * sp * (0.4 + Math.random()) + c.nx * (Math.random() - 0.5) * 1.6, 2.6 + Math.random() * 3.2, c.tz * sp * (0.4 + Math.random()) + c.nz * (Math.random() - 0.5) * 1.6,
        0.07 + Math.random() * 0.1, 0.7 + Math.random() * 0.5);
    }
    if (Math.random() < dt * 16) {   // 피어오르는 하얀 물안개
      const o = lat();
      spawnSprite(steamTex, c.x + c.nx * o + c.tx * 0.4, c.y + 0.3, c.z + c.nz * o + c.tz * 0.4, c.tx * 0.5 + (Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.6, c.tz * 0.5 + (Math.random() - 0.5) * 0.4, 1.4 + Math.random() * 1.2, 1.4, -0.3);
    }
  }
  if (world) {
    world.pond.rotation.z += dt * 0.04;   // 연못 물결이 천천히 돎
    if (world.pond.material.uniforms) world.pond.material.uniforms.time.value = elapsed;
    if (world0Shore) world0Shore.material.opacity = 0.28 + Math.sin(elapsed * 1.6) * 0.1;   // 물가 물결 테가 숨쉬듯
  }
  updatePondRipples(dt);
  for (const c of clouds) { c.position.x += c.userData.speed * dt; if (c.position.x > 90) c.position.x = -90; }
  // ❄️ 눈은 updateWeather()에서 하얀 눈송이로 내림 (예전 노르스름한 빛 눈은 지움)
  if (world && world.theme === 'night') {   // 🌙 별빛 반짝 + 오리 주변 반딧불 (눈 오는 설원엔 반딧불 없음)
    if (world.lakeStars) world.lakeStars.material.opacity = 0.6 + Math.sin(elapsed * 2.3) * 0.25;
    if (world.biome !== 'snow' && !rainLines.visible && Math.random() < dt * 5) {   // 눈·비 오는 날엔 반딧불 없음
      const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 4;
      spawnSprite(fireflyTex, P.x + look.x + Math.cos(a) * r, P.y + 0.4 + Math.random() * 1.6, P.z + look.z + Math.sin(a) * r,
        (Math.random() - 0.5) * 0.4, 0.15 + Math.random() * 0.2, (Math.random() - 0.5) * 0.4, 0.3, 2.6, 0);
    }
  }
  updateCamera(dt);
  updateWeather(dt);
  updateRain(dt);
  updateAmbient(dt);
}

// ---------- UI ----------
function show(id) {
  $('#btnFinalResult').classList.add('hidden');
  for (const s of ['#title', '#levels', '#popup', '#wardrobe', '#shop', '#book']) $(s).classList.toggle('hidden', s !== id);
  $('#hudHearts').style.visibility = id === '#popup' && (state === 'paused' || state === 'win') ? 'hidden' : '';   // 일시정지·결과 화면에선 남은 하트 숨김
  $('#raceBar').style.visibility = id ? 'hidden' : '';   // 팝업·메뉴 화면 위로 레이스 상태바가 나오지 않게
}
// ---------- 🏁 레이스 스테이지: 상대 오리들 ----------
// 🏁 레이스 도착 연못: 자리로 헤엄쳐 가는 오리들이 서로 뚫고 지나가지 않게 몸으로 밀어냄
//    (나는 조금, 상대 오리는 많이 밀림 → 밀려난 오리는 다시 자기 자리로 헤엄쳐 감)
function racePondBump(dt) {
  if (!world || !world.raceK || !world.pondC || !world.racers) return;
  const B = [];
  if (state === 'win') B.push({ me: true, x: P.x, z: P.z, rad: 0.42 * duck.scale.x, w: 0.25 });
  for (const r of world.racers) if (r.done && !r.out && r.slot !== undefined) B.push({ r, x: r.px, z: r.pz, rad: 0.42 * r.g.scale.x, w: 0.75 });
  if (B.length < 2) return;
  for (let it = 0; it < 2; it++) for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], c = B[j], dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz), minD = a.rad + c.rad;
    if (d >= minD) continue;
    const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0, o = minD - d, wa = a.w / (a.w + c.w), wc = c.w / (a.w + c.w);
    a.x -= ux * o * wa; a.z -= uz * o * wa; c.x += ux * o * wc; c.z += uz * o * wc;
    if (o > 0.08 && Math.random() < dt * 6) spawnRipple((a.x + c.x) / 2, world.pondC.y, (a.z + c.z) / 2, 0.5);
  }
  for (const b of B) {
    if (b.me) { P.x = b.x; P.z = b.z; continue; }
    const r = b.r; r.px = b.x; r.pz = b.z; r.x = b.x; r.z = b.z; r.g.position.x = b.x; r.g.position.z = b.z;
  }
}
function updateRacers(dt) {
  if (!world || !world.racers || !world.racers.length) return;
  const S = world.samples, total = world.total, flow = LEVELS[levelIdx].flow;
  const moving = state === 'playing' || state === 'falling' || state === 'respawning' || state === 'win';
  let order = world.racers.filter(r => r.done).length;
  // 🎢 코인 레이스 롤러코스터: 오리마다 기차 한 대 (승강장 옆에 줄지어 서 있다가 탄 오리부터 한 대씩 출발)
  const TK = world.coinRace && world.carts.length && world.carts[0].cars ? world.carts[0] : null;
  if (TK) trainCarsStep(TK, moving ? dt : 0);
  for (const r of world.racers) {
    if (r.out) continue;   // 🦅 독수리에게 잡혀간 오리 (updateSurfRace 가 다룸)
    if (r.done && world.pondC) {   // 🏁 도착: 들어온 순서대로 연못 앞쪽부터 자기 자리로 헤엄쳐 가서 앞을 봄
      if (r.slot === undefined) { r.slot = world.finishN || 0; world.finishN = r.slot + 1; r.px = r.g.position.x; r.pz = r.g.position.z; }
      const tp = raceSlotPos(r.slot), e = S[S.length - 1], k = Math.min(1, dt * 1.6);
      r.px += (tp.x - r.px) * k; r.pz += (tp.z - r.pz) * k;
      r.x = r.px; r.z = r.pz; r.y = world.pondC.y; r.g.position.set(r.px, r.y, r.pz);
      let dy = Math.atan2(-e.tx, -e.tz) - r.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.g.rotation.y += dy * Math.min(1, dt * 5);
      cuteIdle(r.g, dt, elapsed + r.ph);
      const u = r.g.userData, fl = Math.sin(elapsed * 8 + r.ph) * 0.6; u.wingL.rotation.z = -fl; u.wingR.rotation.z = fl;
      continue;
    }
    if (moving && !r.done && world.coinRace && !r.onRail) {   // 🛝🪙 코인 레이스: 나와 비슷한 빠르기로 (순위는 코인이라 너무 앞서가지 않게)
      const sc = S[r.idx], base = sc.slide ? flow * SLIDE_RACE_FLOW + FALL_BOOST * Math.max(0, sc.slope) / WATER_DRAG + 1.4 : r.vel || flow + 0.6;   // 짧은 평지(승강장 앞 등)에선 나처럼 달려온 속도 유지   // 가파를수록 빨라짐 (나와 같은 식)
      const mul = clamp(1 + (P.prog - r.d) * 0.1, 0.75, 1.25) * (0.97 + 0.06 * Math.sin(elapsed * 0.3 + r.ph));   // 고무줄: 내 앞뒤 몇 걸음 안에서 같이 내려감
      let zm = 1;
      for (const z of world.slowZones) if (r.idx >= z.i0 && r.idx <= z.i1 && r.lat >= z.lo - 0.3 && r.lat <= z.hi + 0.3) zm = Math.min(zm, z.mul);
      if (!(sc.ramp || sc.gap)) r.vel = lerp(r.vel || base, base * mul * zm, Math.min(1, dt * (zm < 1 ? 4 : 1.5)));   // 점프 중엔 그 속도 그대로
      r.d += r.vel * dt;
      if (r.d >= total - 0.3) { r.done = true; r.d = total - 0.3; r.lane = ((order % 3) - 1) * 0.55 * S[S.length - 1].w; order++; }
    } else if (moving && !r.done) {
      const mul = world.waveRace ? clamp(1 + (P.prog - r.d) * 0.015, 0.92, 1.06) : clamp(1 + (P.prog - r.d) * 0.04, 0.9, 1.2);   // 고무줄: 뒤처지면 힘껏 따라옴 (🏄🦅 레이스 6은 약하게: 꼴찌가 독수리를 피해 순간이동하지 않게)
      const sc = S[r.idx];   // 구간마다 오리처럼: 슬라이드·폭포·가속 경사로에선 빨라짐
      const zone = sc.slide ? 1.55 : sc.jet || sc.gap ? 1.45 : sc.slope > 0 ? 1.3 : sc.lift ? 1.15 : 1;
      if (r.slowT > 0) r.slowT -= dt;
      if (r.surfT > 0) { r.surfT -= dt; r.d += r.surfV * dt; }   // 🏄 파도를 타고 쌩~
      else if (world.waveRace) {   // 🏄🦅 가파른 슬라이드: 떠내려가는 빠르기 + 오리마다 차이 (느린 오리는 독수리에게 잡힘)
        const base = sc.slide ? (r.wbase = flow * SLIDE_RACE_FLOW + FALL_BOOST * Math.max(0, sc.slope) / WATER_DRAG) : r.wbase || flow + 2;   // 점프대·평지에선 달려오던 빠르기 그대로
        let zm = 1; for (const z of world.slowZones) if (r.idx >= z.i0 && r.idx <= z.i1 && r.lat >= z.lo - 0.3 && r.lat <= z.hi + 0.3) zm = Math.min(zm, z.mul);   // 자갈·통나무
        r.vel = lerp(r.vel || base, (base + 1.0 + (r.extra - 1.7) * 1.4) * mul * zm * (r.slowT > 0 ? 0.55 : 1), Math.min(1, dt * (zm < 1 ? 5 : 2)));
        r.d += r.vel * dt;
      }
      else r.d += (flow + r.extra) * mul * zone * (r.slowT > 0 ? 0.45 : 1) * dt;   // 파도 맞으면 잠깐 느려짐
      if (r.d >= total - 0.3) { r.done = true; r.d = total - 0.3; r.lane = ((order % 3) - 1) * 0.55 * S[S.length - 1].w; order++; }
    }
    let i = r.idx; while (i < S.length - 1 && S[i + 1].d <= r.d) i++; while (i > 0 && S[i].d > r.d) i--; r.idx = i;
    const s = S[i];
    if (s.boom && world.booms && !r.done) {   // 🪃 상대 오리도 부메랑 벽을 타고 올라갔다 반대로 (솜씨만큼 높이)
      const B = world.booms.find(q => i >= q.i0 && i <= q.i1);
      if (B) {
        if (r.bmLat === undefined) r.bmLat = clamp(r.lat, -B.w + 0.5, B.w - 0.5);
        const tau = clamp((r.d - S[B.i0].d) / ((S[B.i1].d - S[B.i0].d) || 1), 0, 1), p = boomPose(B, tau, B.hm * (0.72 + 0.28 * (r.skill ?? 0.6)), r.bmLat);
        r.x = p.x; r.y = p.y; r.z = p.z; r.g.position.set(p.x, p.y, p.z); r.g.rotation.order = 'YXZ'; r.g.rotation.set(p.pitch, p.yaw, 0);
        r.lat = r.lane = r.bmLat;
        if (state === 'playing') for (const c of world.coins) {
          if (c.taken || !c.boom || (c.x - r.x) ** 2 + (c.z - r.z) ** 2 + (c.y - r.y) ** 2 > 0.6 * 0.6) continue;
          c.taken = true; c.m.visible = false; r.coins = (r.coins || 0) + 1; spawnSprite(starTex, c.x, c.y + 0.5, c.z, 0, 1.5, 0, 0.2, 0.4);
        }
        cuteIdle(r.g, dt, elapsed + r.ph);
        continue;
      }
    }
    if (r.bmLat !== undefined) { r.bmLat = undefined; r.g.rotation.x = 0; }
    // 🎢 롤러코스터 (옆에서 타고 옆으로 내림, 멈추지 않고 이어서 달림):
    //    승강장 도착 → 맨 앞 빈 기차를 찜(wait) → 그 옆까지 헤엄쳐 와서 폴짝(hop, 기차는 그 속도로 바로 출발) → 타고 감(ride)
    //    → 내리는 곳에서 달리는 그대로 옆 물길로 폴짝(hopOff) → 그 속도로 계속 헤엄(off). 빈 기차는 혼자 서서히 멈춤
    r.onRail = false;
    if (TK && !r.done && r.trainSt !== 'off') {
      if (!r.trainSt && moving && i >= TK.a - 6) {
        const c = trainFree(TK);
        if (c) { c.st = 'claimed'; c.who = r; r.car = c; c.side = Math.random() < r.skill + 0.15 ? TK.coinSide : -TK.coinSide; r.trainSt = 'wait'; }
      }
      const car = r.car;
      if (r.trainSt === 'wait' && r.d >= car.d - 1.2 && trainClear(TK, car)) {   // 기차 옆 + 앞 기차가 떠났으면 → 폴짝, 기차는 달려오던 속도로 바로 출발
        r.trainSt = 'hop'; r.hopT = 0; r.hop0 = r.g.position.clone(); car.st = 'board'; car.v = Math.max(flow * 2.4, r.vel || 0); Sfx.quack(1.3);
      }
      if (r.trainSt === 'ride' && S[car.i].dock && car.i > (TK.a + TK.b) / 2) {   // 내리는 곳: 달리는 그대로 옆 물길로
        const fv = clamp(car.v, flow * 1.6, flow * 3.2);
        r.trainSt = 'hopOff'; r.hopT = 0; r.hop0 = r.g.position.clone(); r.offLat = S[car.i].dockOff - DOCK_IN - 0.8 - (world.racers.indexOf(r) % 2) * 1.1;
        r.offD = car.d + fv * 0.4; r.offV = fv; car.st = 'coast'; car.who = null; Sfx.quack(1.4);
      }
      if (r.trainSt === 'hop' || r.trainSt === 'ride' || r.trainSt === 'hopOff') {
        r.onRail = true;
        const tp = car.m.position;
        let tx = tp.x, ty = tp.y + CART_Y, tz = tp.z;
        if (r.trainSt === 'hopOff') {   // 내릴 자리: 조금 앞 옆 물 위 (달리던 만큼 앞으로)
          let k2 = car.i; while (k2 < S.length - 2 && S[k2 + 1].d <= r.offD) k2++;
          const q = S[k2]; tx = q.x + q.nx * r.offLat; ty = q.y; tz = q.z + q.nz * r.offLat;
        }
        if (r.trainSt !== 'ride') {
          r.hopT = Math.min(1, r.hopT + dt / (r.trainSt === 'hop' ? 0.3 : 0.4));
          const u = r.hopT, e = u * u * (3 - 2 * u);
          r.g.position.set(lerp(r.hop0.x, tx, e), lerp(r.hop0.y, ty, e) + Math.sin(Math.PI * u) * 0.8, lerp(r.hop0.z, tz, e));
          if (u >= 1) {
            if (r.trainSt === 'hop') { r.trainSt = 'ride'; car.st = 'ride'; Sfx.clack(); }   // 쿵! 안착 (기차는 이미 달리는 중)
            else {   // 풍덩! 옆 물길에 내려서 달리던 속도로 계속 헤엄
              r.trainSt = 'off'; r.onRail = false;
              r.d = r.offD; r.lat = r.lane = r.offLat; r.vel = r.offV;
              Sfx.splash(0.4); burst(tx, ty + 0.1, tz, 10, 1.8, 0.07, 0.45);
            }
          }
        } else r.g.position.set(tx, ty, tz);
        if (r.onRail) {
          if (r.trainSt !== 'hopOff') { r.d = car.d; r.idx = car.i; }
          r.x = r.g.position.x; r.y = r.g.position.y; r.z = r.g.position.z;
          if (r.trainSt === 'ride' && state === 'playing') for (const c of world.coins) {   // 🪙 코인 레일 코인도 먹음
            if (c.taken || Math.abs(c.idx - car.i) > 4 || (c.x - r.x) ** 2 + (c.z - r.z) ** 2 > 0.7 * 0.7) continue;
            c.taken = true; c.m.visible = false; r.coins++;
            spawnSprite(starTex, c.x, c.y + 0.5, c.z, 0, 1.5, 0, 0.2, 0.4);
          }
          let dy = (r.trainSt === 'hopOff' ? Math.atan2(-S[car.i].tx, -S[car.i].tz) : car.m.rotation.y) - r.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.g.rotation.y += dy * Math.min(1, dt * 10);
          cuteIdle(r.g, dt, elapsed + r.ph);
          const u2 = r.g.userData, fl = r.trainSt === 'ride' ? Math.sin(elapsed * 16 + r.ph) * 0.9 : Math.sin(elapsed * 20 + r.ph) * 0.8;   // 타고 가며 파닥파닥 (신나서)
          u2.wingL.rotation.z = -fl; u2.wingR.rotation.z = fl;
          continue;
        }
      }
      if (r.trainSt === 'wait') {   // 옆 물길을 따라 찜한 기차까지 서둘러 헤엄 (기차를 지나치지 않음)
        r.lane = (S[i].dockOff || 0) - DOCK_IN - 0.7; r.vel = lerp(r.vel || flow, Math.max(r.vel || 0, flow * 2.4), Math.min(1, dt * 2));
        r.d = Math.min(r.d, car.d + 0.2);
      }
    }
    if (world.coinRace && !r.done && moving) {   // (레일 위에선 줄 바꾸기·비켜 가기 없음 · 출발 전엔 출발선에 가만히)   // 🛝🪙 앞에 보이는 코인 쪽으로 줄을 바꿈 (오리마다 솜씨가 달라 가끔은 놓침)
      r.think = (r.think || 0) - dt;
      const c = r.aim >= 0 ? world.coins[r.aim] : null;
      if ((!c || c.taken || c.idx < i) && r.think <= 0) {
        r.aim = -1; r.think = 0.2 + Math.random() * 0.3;   // 잠깐씩 쉬었다가 다시 찾기
        if (Math.random() < r.skill) { let best = -1; for (let j = 0; j < world.coins.length; j++) { const q = world.coins[j]; if (!q.taken && q.lat !== undefined && q.idx > i + 6 && q.idx < i + 40 && (best < 0 || q.idx < world.coins[best].idx)) best = j; } r.aim = best; }
        else r.lane = (Math.random() * 2 - 1) * 0.5 * s.w;
      }
      if (r.aim >= 0) r.lane = world.coins[r.aim].lat;
    } else if (!r.done && moving && !world.coinRace && Math.random() < dt * 0.25) r.lane = (Math.random() * 2 - 1) * 0.55 * s.w;   // 가끔 줄을 바꿈
    if (!r.done && moving && world.waves) for (const w of world.waves) {
      if (w.on && w.d > r.d && w.d - r.d < 4 && r.lane * w.side > 0 && ((r.ph * 10) | 0) % 3) r.lane = -w.side * 0.45 * s.w;   // 셋 중 둘은 피함
    }
    if (!r.done && moving) for (const o of world.raceObs) {   // 앞에 통나무·소용돌이가 있으면 비어 있는 쪽으로 비켜 감
      if (o.idx <= i || o.idx > i + 16 || r.lane < o.lo - 0.6 || r.lane > o.hi + 0.6) continue;
      r.lane = (o.lo + o.hi) / 2 > 0 ? o.lo - 0.75 : o.hi + 0.75;
    }
    if (moving || r.done) {   // 🏁 출발 전(카운트다운)엔 출발선 자리 그대로
      r.lat += (r.lane + (r.done ? 0 : Math.sin(elapsed * 0.6 + r.ph) * (world.coinRace ? 0.04 : 0.12) * s.w) - r.lat) * Math.min(1, dt * (world.coinRace ? 3 : 2));
      r.lat = clamp(r.lat, -s.w + 0.55, s.w - 0.55);
      if (s.rail) r.lat = Math.min(r.lat, s.dockOff - DOCK_IN - 0.4);   // 🎢 레일 옆 물길: 레일 쪽 돌턱 너머로는 안 감
    }
    // 샘플(0.25 간격) 사이를 이어서 부드럽게 (그냥 샘플 위치에 두면 뚝뚝 끊겨 보임)
    const s2 = S[Math.min(S.length - 1, i + 1)], fr = s2 === s ? 0 : clamp((r.d - s.d) / ((s2.d - s.d) || 1), 0, 1);
    const cx = lerp(s.x, s2.x, fr), cz = lerp(s.z, s2.z, fr), nx = lerp(s.nx, s2.nx, fr), nz = lerp(s.nz, s2.nz, fr);
    let y = lerp(s.y, s2.y, fr);
    if (s.gap) { const g = world.gapArcs.find(q => i >= q.a && i <= q.b); if (g) { const u = clamp((r.d - g.d0) / (g.d1 - g.d0), 0, 1); y = lerp(g.y0, g.y1, u) + Math.sin(u * Math.PI) * 0.9; } }
    r.x = cx + nx * r.lat; r.z = cz + nz * r.lat; r.y = y;
    r.g.position.set(r.x, y, r.z);
    if (world.coinRace && !r.done && state === 'playing') for (const c of world.coins) {   // 상대 오리도 코인을 먹음 (먹은 코인은 사라짐)
      if (c.taken || Math.abs(c.idx - i) > 4 || (c.x - r.x) ** 2 + (c.z - r.z) ** 2 > 0.6 * 0.6) continue;
      c.taken = true; c.m.visible = false; r.coins++;
      spawnSprite(starTex, c.x, c.y + 0.5, c.z, 0, 1.5, 0, 0.2, 0.4);
    }
    let dy = Math.atan2(-s.tx, -s.tz) - r.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.g.rotation.y += dy * Math.min(1, dt * 8);
    cuteIdle(r.g, dt, elapsed + r.ph);
    const u = r.g.userData, fl = r.done ? Math.sin(elapsed * 8 + r.ph) * 0.6 : Math.sin(elapsed * 18 + r.ph) * 0.6; u.wingL.rotation.z = -fl; u.wingR.rotation.z = fl;
  }
  for (let a = 0; a < world.racers.length; a++) for (let b = a + 1; b < world.racers.length; b++) {   // 상대 오리끼리 겹치지 않게
    const A = world.racers[a], B = world.racers[b];
    if (A.onRail || B.onRail || A.out || B.out) continue;   // 🎢 롤러코스터 칸에 탄 오리는 밀지 않음
    if (Math.abs(A.d - B.d) < 0.8 && Math.abs(A.lat - B.lat) < 0.75) { const p = (0.75 - Math.abs(A.lat - B.lat)) / 2, sg = A.lat >= B.lat ? 1 : -1; A.lat += sg * p; B.lat -= sg * p; }
  }
  if (state === 'playing' && !P.air && !P.cart) for (const r of world.racers) {   // 나와 부딪히면 서로 살짝 밀어냄 (하트는 안 줄어듦)
    if (r.onRail || r.out) continue;
    const dx = P.x - r.x, dz = P.z - r.z, dd = Math.hypot(dx, dz);
    if (dd < 0.75 && Math.abs(P.y - r.y) < 0.8) {
      const s = world.samples[P.idx], side = (dx * s.nx + dz * s.nz) >= (r.lat - P.lat) * 0 ? 1 : -1, push = 0.75 - dd;
      P.x += s.nx * side * push * 0.6; P.z += s.nz * side * push * 0.6; r.lat -= side * push * 0.5;
      if (elapsed - (r.bumpT || -9) > 0.5) { r.bumpT = elapsed; Sfx.duckBump(); }
    }
  }
}
// 🎢 롤러코스터 기차들 (코인 슬라이드 레이스): 상대 오리가 탄 기차는 나와 똑같이 달림 (체인 오르막 → 내리막 가속 → ⚡ 빠른 레일 / 🪙 코인 레일)
//    같은 레일에선 앞뒤로 한 대 + 조금 간격 (뒤 기차가 브레이크). 내리는 곳에선 도착한 순서대로 맨 앞 자리부터 멈춤
// 바로 앞(같은 승강장 레일)에 아직 출발하지 않은 기차(서 있음·누가 타는 중)가 있으면 그 한 칸 뒤까지만 갈 수 있음
// 이 기차 앞에 아직 떠나지 않은 기차(빈 기차·찜한 기차)가 없는지 → 타자마자 바로 출발할 수 있는지
const trainClear = (k, car) => !k.cars.some(c => c !== car && (c.st === 'park' || c.st === 'claimed') && c.d > car.d);
const trainRailKey = (k, i, side) => { const q = k.samples[i]; return q.rlane > 0.05 || q.rlaneW > 0.05 ? (side === k.coinSide ? 'coin' : 'fast') : 'main'; };
// 맨 앞 빈 기차 (도착한 오리가 찜함)
function trainFree(k) {
  let c0 = null;
  for (const c of k.cars) if (c.st === 'park' && (!c0 || c.d > c0.d)) c0 = c;
  return c0;
}
function trainBlockD(k, me, d) {
  let lim = Infinity;
  for (const c of k.cars) if (c !== me && (c.st === 'park' || c.st === 'claimed') && c.d > d - 0.01) lim = Math.min(lim, c.d - TRAIN_GAP);
  return lim;
}
function trainCarsStep(k, dt) {
  const S = world.samples, flow = LEVELS[levelIdx].flow;
  for (const c of k.cars) {
    if (!dt || !((c.st === 'ride' || c.st === 'board') && c.who !== 'me') && c.st !== 'coast') continue;   // 상대 오리 기차 + 사람이 내린 빈 기차(coast)
    const s0 = S[c.i], s1 = S[Math.min(c.i + 1, k.b)], dyy = (s1.y - s0.y) / Math.max(0.05, s1.d - s0.d);
    const coinRail = c.side === k.coinSide, onFast = !coinRail && c.i >= k.sp && c.i <= k.ep && s0.rlane > 0.3;
    c.v += -dyy * 16 * dt; if (onFast) c.v += 10 * dt;
    if (s0.chain) c.v += (5 - c.v) * Math.min(1, 3 * dt);
    const vMin = s0.chain ? 5 : flow * 2.4;
    if (c.v < vMin) c.v += (vMin - c.v) * Math.min(1, 2.5 * dt);
    c.v = clamp(c.v, s0.chain ? 3 : flow * 1.6, onFast ? 28 : 21);
    if (c.st === 'coast') {   // 빈 기차: 내리는 곳 끝에서부터 차례로 서서히 멈춤
      if (c.slotD === undefined) c.slotD = S[k.exitI].d - (k.unloadN++) * TRAIN_GAP;
      const left = Math.max(0, c.slotD - c.d);
      c.v = Math.min(c.v, Math.sqrt(2 * 7 * left));
      if (left < 0.04) { c.v = 0; c.d = c.slotD; c.st = 'empty'; }
    }
    const lk = coinRail ? 'rlaneW' : 'rlane', dl = (s1[lk] - s0[lk]) / Math.max(0.05, s1.d - s0.d);
    const coinSlow = coinRail ? 1 - 0.2 * clamp((s0.rlaneW - 0.3) / 1.5, 0, 1) : 1;
    c.d += c.v * coinSlow * dt / Math.sqrt(1 + dl * dl);
    const lim = trainBlockD(k, c, c.d);
    if (c.d > lim) { c.d = Math.max(lim, c.d - c.v * dt); c.v = Math.min(c.v, 2); }   // 앞 기차가 아직 승강장에 있으면 뒤에서 기다림
  }
  // 같은 레일(옆 위치가 가까운 것)끼리 앞뒤 간격: 나는 기준(밀지 않음) · 내 앞 기차는 조금 앞으로, 뒤 기차는 브레이크
  const riding = k.cars.filter(c => c.st === 'ride' || c.st === 'board' || c.st === 'coast');
  if (riding.length > 1 && dt) {
    const step = 14 * dt, groups = [];
    for (const c of riding) {   // 같은 레일끼리: 갈림 구간이면 🪙/⚡ 레일별, 아니면 모두 한 레일
      const key = trainRailKey(k, c.i, c.side), g = groups.find(g => g.key === key);
      if (g) g.items.push(c); else groups.push({ key, items: [c] });
    }
    for (const { items } of groups) {
      if (items.length < 2) continue;
      items.sort((x, y) => y.d - x.d);
      for (let i = 1; i < items.length; i++) {   // 앞 기차부터: 뒤 기차는 브레이크 (내 기차는 cartStep 에서 같은 규칙)
        if (items[i].who === 'me') continue;
        const need = items[i - 1].d - TRAIN_GAP;
        if (items[i].d > need) { items[i].d = Math.max(need, items[i].d - step); items[i].v = Math.min(items[i].v, items[i - 1].v); }
      }
    }
  }
  for (const c of k.cars) if (!(c.who === 'me' && (c.st === 'ride' || c.st === 'board'))) placeTrainCar(k, c, c.st === 'park' || c.st === 'claimed' || c.st === 'empty' ? 0 : dt);
}
// ---------- 🏄🦅 레이스 6 피날레: 가파른 내리막 + 뒤에서 큰 파도 + 거대 독수리 ----------
// 큰 파도: 몇 초마다 맨 뒤 오리 뒤에서 밀려와 모두를 지나감 (지나가는 오리는 파도에 실려 들썩). 닿을 때 앞으로 힘껏 밀고 있으면 올라타서 쌩~, 아니면 덮쳐서 느려짐
// 거대 독수리: 꼴찌만이 아니라 가끔은 앞서가는 나도 노림. 노릴 땐 안내·⚠️로 미리 알려 주고, 힘껏 헤엄치면 늘 따돌릴 수 있는 빠르기
const SURF = { every: 4.6, add: 7, ride: 1.4, warn: 13, H: 1.8, eagleWait: 7, eagleBack: 20 };   // H: 물이 부풀어 오르는 높이 (오리 키의 2배쯤)
function sampleAtD(d) {
  const S = world.samples; let lo = 0, hi = S.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m].d <= d) lo = m; else hi = m; }
  return lo;
}
const surfCruise = () => LEVELS[levelIdx].flow * SLIDE_RACE_FLOW + FALL_BOOST * (LEVELS[levelIdx].slope || 0.45) / WATER_DRAG;   // 슬라이드에서 그냥 떠내려가는 빠르기 (약 10.7)
function surfRearmost() {   // 아직 잡히지 않고 달리는 오리 중 맨 뒤 (나 포함)
  const U = world.surf; let best = null;
  if (!U.meOut && state === 'playing') best = { me: true, d: P.prog, lat: P.lat };
  for (const r of world.racers) if (!r.out && !r.done && (!best || r.d < best.d)) best = { r, d: r.d, lat: r.lat };
  return best;
}
// 🌊 레이스 6 물길: 가로로도 잘게 나눈 물 표면. 큰 파도가 지나가면 물 표면 자체가 부풀어 오르고(너울) 다시 가라앉음
//    → 따로 얹은 파도 물체가 아니라서 물길과 경계 없이 자연스럽게 이어짐
const DENSE_M = 10;   // 물길 가로 칸 수
function denseWater(samples, a, b, mat) {
  const M = DENSE_M, n = b - a + 1, cnt = n * (M + 1);
  const pos = new Float32Array(cnt * 3), uv = new Float32Array(cnt * 2), nor = new Float32Array(cnt * 3), col = new Float32Array(cnt * 3), idx = [];
  const base = mat.color.clone();
  for (let i = 0; i < n; i++) {
    const s = samples[a + i];
    for (let j = 0; j <= M; j++) {
      const f = -1 + 2 * j / M, lat = f * s.w, k = i * (M + 1) + j;
      pos[k * 3] = s.x + s.nx * lat; pos[k * 3 + 1] = s.y + 0.02 + (s.bank || 0) * lat; pos[k * 3 + 2] = s.z + s.nz * lat;
      uv[k * 2] = 1 - j / M; uv[k * 2 + 1] = s.d / 4;   // (ribbon 과 같은 방향: 왼쪽 끝이 0)
      nor[k * 3 + 1] = 1;
      col[k * 3] = base.r; col[k * 3 + 1] = base.g; col[k * 3 + 2] = base.b;
      if (i < n - 1 && j < M) idx.push(k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2);   // (위를 보는 면이 앞면이 되게: 반대로 감으면 뒷면 조명이라 물이 어둡게 보였음)
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const m2 = mat.clone(); m2.color.set(0xffffff); m2.vertexColors = true;   // 물빛은 꼭짓점 색으로 (물마루 거품은 하얗게, 앞면은 짙게)
  const mesh = new THREE.Mesh(g, m2);
  mesh.userData.dense = { a, b, M, baseY: Float32Array.from({ length: n }, (_, i) => samples[a + i].y + 0.02), bank: Float32Array.from({ length: n }, (_, i) => samples[a + i].bank || 0), base, dirty: [Infinity, -Infinity] };
  return mesh;
}
// 물마루에서 u 만큼 앞(+)/뒤(-) 물 표면 높이: 뒤로 길고 완만한 너울 → 앞은 조금 가파르게 내려옴
function waveLift(u) {
  if (u <= -6 || u >= 1.8) return 0;
  const ss = x => x * x * (3 - 2 * x);
  return u < 0 ? SURF.H * ss((u + 6) / 6) : SURF.H * (1 - ss(u / 1.8));
}
const snowCol = new THREE.Color(0xf4f8ff), foamCol = new THREE.Color(0xffffff), faceCol = new THREE.Color(0x3d86c6), backCol = new THREE.Color(0xc4e2f6), tmpCol = new THREE.Color();
function updateDenseWater(W, U) {
  const S = W.samples, waves = U.waves.filter(w => w.grow > 0.001), t = elapsed;
  for (const mesh of U.waters) {
    const D = mesh.userData.dense, M = D.M, pos = mesh.geometry.attributes.position.array, col = mesh.geometry.attributes.color.array;
    // 이번에 움직일 구간: 파도 근처 + 지난번에 움직였던 구간 (원래대로 되돌림)
    let lo = Infinity, hi = -Infinity;
    for (const w of waves) { const dr = w.dir || 1, i0 = sampleAtD(dr > 0 ? w.d - 6.5 : w.d - 2.2), i1 = sampleAtD(dr > 0 ? w.d + 2.2 : w.d + 6.5); lo = Math.min(lo, i0); hi = Math.max(hi, i1); }   // dir -1: 앞에서 다가오는 파도
    const a = Math.max(D.a, Math.min(lo, D.dirty[0])), b = Math.min(D.b, Math.max(hi, D.dirty[1]));
    D.dirty = [Math.max(D.a, lo), Math.min(D.b, hi)];
    if (a > b) continue;
    for (let si = a; si <= b; si++) {
      const s = S[si], i = si - D.a, near = [];
      for (const w of waves) {   // 이 줄에 걸친 파도들: 높이·거품·앞면·뒷면 세기
        const u = (s.d - w.d) * (w.dir || 1);
        if (u <= -6 || u >= 1.8) continue;
        near.push({ side: w.side, lat: w.lat, lw: w.lw, lh: waveLift(u) * w.grow * (w.amp || 1),
          fo: u > -0.9 && u < 0.5 ? (1 - Math.abs(u + 0.2) / 0.7) * w.grow : 0,
          fa: u >= 0.2 ? Math.sin((u - 0.2) / 1.6 * Math.PI) * w.grow : 0,
          bk: u < -0.6 ? Math.sin((u + 6) / 5.4 * Math.PI) * 0.5 * w.grow : 0 });
      }
      for (let j = 0; j <= M; j++) {
        const f = -1 + 2 * j / M, k = (i * (M + 1) + j);
        let h = 0, foam = 0, face = 0, back = 0;
        // (물속 보스는 lat/lw 로 몸 둘레만 불룩)
        for (const q of near) { const mk = q.lat != null ? Math.exp(-Math.pow((f * s.w - q.lat) / q.lw, 2)) : waveMask(q.side, f); h = Math.max(h, q.lh * mk); foam = Math.max(foam, q.fo * mk); face = Math.max(face, q.fa * mk); back = Math.max(back, q.bk * mk); }
        // 출렁출렁: 물마루가 가로로 너울지고 (높은 곳일수록 크게), 난간 쪽은 물이 막혀 조금 낮음
        const wob = h > 0.01 ? 1 + 0.14 * Math.sin(f * 4.3 + t * 3.6 + s.d * 0.3) + 0.08 * Math.sin(f * 9.1 - t * 5.2) : 1;
        const edge = 1 - 0.35 * Math.pow(Math.abs(f), 4);
        pos[k * 3 + 1] = D.baseY[i] + D.bank[i] * f * s.w + h * wob * edge;
        const fo = clamp(foam * (0.75 + 0.35 * Math.sin(f * 11 + t * 7 + s.d)), 0, 1);
        tmpCol.copy(D.base).lerp(backCol, back).lerp(faceCol, face * 0.75).lerp(foamCol, fo);
        if (U.snow) tmpCol.lerp(snowCol, clamp(h / 0.35, 0, 1));   // ❄️ 눈사태: 솟은 곳은 하얀 눈
        col[k * 3] = tmpCol.r; col[k * 3 + 1] = tmpCol.g; col[k * 3 + 2] = tmpCol.b;
      }
    }
    mesh.geometry.attributes.position.needsUpdate = true; mesh.geometry.attributes.color.needsUpdate = true;
  }
}
// 반쪽 파도: side = 0 이면 물길 폭 가득, ±1 이면 그쪽 절반만 (가운데에서 부드럽게 줄어듦). f = 물길 가운데 기준 옆 위치 (-1 ~ 1, + = 왼쪽)
function waveMask(side, f) { if (!side) return 1; const x = clamp((f * side + 0.3) / 0.6, 0, 1); return x * x * (3 - 2 * x); }
function surfLiftAt(d, f = 0) { let h = 0; for (const w of world.surf.waves) h = Math.max(h, waveLift(d - w.d) * w.grow * waveMask(w.side, f)); return h; }
function updateSurfRace(dt) {
  const W = world;
  if (!W || !W.waveRace) return;
  const S = W.samples, cruise = surfCruise(), WV = cruise + SURF.add;
  if (!W.surf) {
    const e = makeBird('eagle'); e.scale.setScalar(2.6); e.visible = false; W.group.add(e);
    const warn = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTex('⚠️'), transparent: true, depthTest: false, depthWrite: false }));
    warn.renderOrder = 9; warn.visible = false; W.group.add(warn);
    const waters = W.group.children.filter(o => o.userData && o.userData.dense);   // 부풀어 오를 물 표면들
    W.surf = { waves: [], t: 3.5, eagle: { g: e, st: 'wait', t: 0, d: 0, lat: 0, y: 0, tgt: null, next: 6 }, warn, waters, meOut: false, surfT: 0, crashT: 0, raceT: 0 };
  }
  const U = W.surf, E = U.eagle, playing = state === 'playing';
  if (playing) U.raceT += dt;
  // 🌊 큰 파도
  if (playing && U.raceT > 2) {
    U.t -= dt;
    if (U.t <= 0) {
      U.t = SURF.every + Math.random() * 1.4;
      const rear = surfRearmost();
      if (rear) {
        U.waves.push({ side: Math.random() < 0.4 ? (Math.random() < 0.5 ? 1 : -1) : 0, d: Math.max(S[2].d, rear.d - 16), prevD: 0, age: 0, grow: 0, hit: new Set(), hitMe: false, warned: false });
        Sfx.whoosh();
      }
    }
  }
  let lead = P.prog; for (const r of W.racers) if (!r.out) lead = Math.max(lead, r.d);
  for (const w of U.waves) {
    if (playing) { w.prevD = w.d; w.d += WV * dt; w.age += dt; }
    const i = sampleAtD(w.d), q = S[i];
    if (playing && (w.d > lead + 10 || w.d > S[S.length - 1].d - 12)) w.fade = Math.max(0, (w.fade ?? 1) - dt / 1.6);   // 다 지나가면 서서히 가라앉아 물길에 스며듦
    else if (state === 'win' || state === 'failed') w.fade = Math.max(0, (w.fade ?? 1) - dt / 0.8);   // 레이스가 끝나면 남은 파도도 가라앉아 사라짐
    w.grow = Math.min(1, w.age / 1.0) * (w.fade ?? 1) * (2 - (w.fade ?? 1)) * clamp((S[S.length - 1].d - w.d) / 8, 0, 1);
    if (playing && w.grow > 0.2) {   // 꼭대기에서 앞으로 튀는 물보라
      const n = Math.floor(dt * 140 * w.grow) + (Math.random() < (dt * 140 * w.grow) % 1 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const o = w.side ? w.side * Math.random() * q.w * 0.95 : (Math.random() - 0.5) * 2 * q.w * 0.95, f = 0.6 + Math.random() * 0.8;
        spawnDrop(q.x + q.nx * o - q.tx * f, q.y + SURF.H * w.grow * (0.85 + Math.random() * 0.2), q.z + q.nz * o - q.tz * f, -q.tx * (WV * 0.5) + (Math.random() - 0.5), 2 + Math.random() * 3, -q.tz * (WV * 0.5) + (Math.random() - 0.5), 0.12 + Math.random() * 0.08, 0.7);
      }
    }
    if (!playing) continue;
    // 나: 뒤에서 다가오면 알림 → 닿는 순간 앞으로 밀고 있거나 빠르면 올라탐, 아니면 덮침
    if (!U.meOut && !w.hitMe) {
      const gap = P.prog - w.d;
      if (!w.warned && gap > 0 && gap < SURF.warn) { w.warned = true; showToast(t(w.side ? (w.side > 0 ? 'surfWarnL' : 'surfWarnR') : 'surfWarn'), 1400); }
      if (w.prevD < P.prog && w.d >= P.prog && !P.air && waveMask(w.side, P.lat / (S[P.idx].w || 1)) > 0.5) {   // (반쪽 파도는 그쪽에 있을 때만)
        w.hitMe = true;
        const s = S[P.idx], va = P.vx * s.tx + P.vz * s.tz;
        if (input.y > 0.35 || va > cruise + 3) {
          U.surfT = SURF.ride; U.surfW = w; U.crashT = 0; stats.surfs = (stats.surfs || 0) + 1;
          Sfx.whoosh(); Sfx.quack(1.4); burst(P.x, P.y + 1, P.z, 18, 2.6, 0.1, 0.5); quietToast(t('surfToast'), 1100);
        } else {
          U.crashT = 0.8; U.surfT = 0; stats.crashes = (stats.crashes || 0) + 1;
          if (va > 0) { P.vx -= s.tx * va * 0.45; P.vz -= s.tz * va * 0.45; }
          P.boostT = 0; Sfx.splash(0.95); burst(P.x, P.y + 0.6, P.z, 34, 3.6, 0.13, 0.8); quietToast(t('crashToast'), 1300);
        }
      }
    }
    for (const r of W.racers) {   // 상대 오리도: 솜씨 좋은 오리일수록 잘 올라탐
      if (r.out || r.done || w.hit.has(r) || !(w.prevD < r.d && w.d >= r.d) || waveMask(w.side, r.lat / (S[r.idx].w || 1)) < 0.5) continue;
      w.hit.add(r);
      if (Math.random() < (r.skill || 0.4) + 0.2) { r.surfT = SURF.ride; r.surfV = WV - 0.5; }
      else r.slowT = 0.9;
    }
  }
  for (let k = U.waves.length - 1; k >= 0; k--) {
    const w = U.waves[k];
    if (w.fade === 0 || w.d > S[S.length - 1].d - 1) { U.waves.splice(k, 1); if (U.surfW === w) U.surfW = null; }
  }
  updateDenseWater(W, U);   // 물 표면을 파도 모양대로
  // 나: 파도를 타는 동안 파도 앞면에 실려 쌩~ / 덮친 뒤엔 잠깐 느릿느릿
  if (playing && !P.air) {
    const s = S[P.idx], va = P.vx * s.tx + P.vz * s.tz;
    if (U.surfT > 0) {
      U.surfT -= dt;
      const tv = WV - 0.4; if (va < tv) { const kk = (tv - va) * Math.min(1, 8 * dt); P.vx += s.tx * kk; P.vz += s.tz * kk; }
      if (Math.random() < dt * 40) spawnDrop(P.x + (Math.random() - 0.5) * 0.6, P.y + 0.3 + (P.surfLift || 0), P.z + (Math.random() - 0.5) * 0.6, -s.tx * 2, 1.5, -s.tz * 2, 0.07, 0.4);
    } else if (U.crashT > 0) {
      U.crashT -= dt;
      const cap = cruise * 0.7; if (va > cap) { const kk = (va - cap) * Math.min(1, 4 * dt); P.vx -= s.tx * kk; P.vz -= s.tz * kk; }
    }
  }
  // 파도가 지나가는 오리는 들썩 (나는 duck 그릴 때 P.surfLift 만큼 위로)
  P.surfLift = U.meOut ? 0 : surfLiftAt(P.prog, P.lat / (S[P.idx].w || 1));
  for (const r of W.racers) if (!r.out && !r.onRail) r.g.position.y += surfLiftAt(r.d, r.lat / (S[r.idx].w || 1));
  // 🦅 거대 독수리: 앞쪽 하늘에서 나타나 물길을 거슬러 낮게 날아옴. 한 오리를 노려 그 줄로 날아오다가 가까워지면 줄을 고정 → 옆으로 피하면 휙 지나감
  //    부딪히면: 나는 하트 1개를 잃고 (방패가 있으면 막음), 상대 오리는 잠깐 느려짐
  const EV = 8;   // 오리 쪽으로 날아오는 빠르기 (오리도 앞으로 가니 실제로는 훨씬 빨리 가까워짐)
  if (playing) E.t += dt;
  const alive = r => r && !r.done;
  if (E.st === 'wait' && playing && E.t > (E.next || 6)) {
    const meOk = state === 'playing' && P.prog < W.total - 45;
    const rv = W.racers.filter(r => alive(r) && r.d < W.total - 45);
    E.tgt = meOk && (Math.random() < 0.6 || !rv.length) ? 'me' : rv.length ? rv[Math.floor(Math.random() * rv.length)] : null;
    if (E.tgt) {
      const td = E.tgt === 'me' ? P.prog : E.tgt.d;
      E.st = 'come'; E.t = 0; E.d = td + 42; U.gMe = undefined; for (const r of W.racers) r.eGap = undefined; E.prevD = E.d; E.y = 7; E.lat = E.tgt === 'me' ? P.lat : E.tgt.lat; E.lock = false; E.g.visible = true;
      Sfx.swoop(); if (E.tgt === 'me') showToast(t('eagleFrontWarn'), 1800);
    } else E.t = 0;
  }
  if (E.st === 'come' && playing) {
    const tme = E.tgt === 'me', td = tme ? P.prog : E.tgt.d, tl = tme ? P.lat : E.tgt.lat, gap = E.d - td;
    if (!E.lock) { E.lat += (tl - E.lat) * Math.min(1, dt * 2.5); if (gap < 26) { E.lock = true; if (tme) Sfx.swoop(); } }   // 가까워지면 줄 고정 (약 1초 전: 그때 옆으로 피하면 됨)
    E.prevD = E.d; E.d -= EV * dt;
    E.y += ((gap < 10 ? 0.75 : 5) - E.y) * Math.min(1, dt * 3);
    // 지나가는 순간 같은 줄에 있으면 쾅 (노린 오리가 아니어도)
    const gMe = E.d - P.prog, crossMe = U.gMe !== undefined && U.gMe > 0 && gMe <= 0; U.gMe = gMe;   // 둘 다 빨라서 한 프레임에 엇갈릴 수 있음 → 거리 부호가 바뀌는 순간
    if (!U.meHit && crossMe) {
      if (Math.abs(E.lat - P.lat) < 0.95 && !P.air) {
        U.meHit = true;
        const s = S[P.idx], sg = P.lat >= E.lat ? 1 : -1;
        P.vx = P.vx * 0.55 + s.nx * sg * 2; P.vz = P.vz * 0.55 + s.nz * sg * 2;
        Sfx.swoop(); Sfx.bump(); Sfx.quack(1.5); hitFlash(); buzz(160, 255); burst(P.x, P.y + 0.5, P.z, 16, 2.6, 0.1, 0.6);
        for (let i = 0; i < 10; i++) spawnDrop(P.x, P.y + 0.7, P.z, (Math.random() - 0.5) * 2.5, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2.5, 0.06, 0.9, toon(0x8a5a2b));   // 깃털
        if (shieldT > 0) quietToast(t('eagleBlock'), 1400);
        else {
          stats.prey++;
          hearts = Math.max(0, hearts - 1); updateHeartsHud(true);
          if (hearts <= 0) { P.fallIdx = P.idx; outOfHearts(); return; }
          quietToast(t('eagleFrontHit', hearts), 1500);
        }
      } else if (tme && !U.meHit) quietToast(t('eagleFrontMiss'), 1200);
    }
    for (const r of W.racers) {
      const g = E.d - r.d, cross = r.eGap !== undefined && r.eGap > 0 && g <= 0; r.eGap = g;
      if (!alive(r) || r.eHit === E || !cross) continue;
      if (Math.abs(E.lat - r.lat) < 0.95) { r.eHit = E; r.slowT = 1.6; burst(r.x, r.y + 0.5, r.z, 12, 2.2, 0.09, 0.5); Sfx.bump(); }
    }
    if (gap < -6) { E.st = 'leave'; E.t = 0; }
  }
  if (E.st === 'leave') {
    E.t += dt; E.d -= EV * dt; E.y += 6 * dt;
    if (E.t > 1.4) { E.st = 'wait'; E.t = 0; E.next = 4 + Math.random() * 3; E.g.visible = false; U.meHit = false; for (const r of W.racers) if (r.eHit === E) r.eHit = null; }
  }
  if (E.g.visible) {
    const i = sampleAtD(E.d), q = S[i];
    E.g.position.set(q.x + q.nx * E.lat, q.y + E.y, q.z + q.nz * E.lat);
    E.g.rotation.set(0.15, Math.atan2(q.tx, q.tz), 0);   // 오리들 쪽(물길 반대 방향)을 보고 날아옴
    for (const { pv, sx } of E.g.userData.wings) pv.rotation.z = sx * Math.sin(elapsed * 9) * 0.6;
  }
  // ⚠️ 독수리가 노리는 오리 머리 위에서 깜빡깜빡
  const tg = E.st === 'come' ? E.tgt : null, show = tg && Math.sin(elapsed * 10) > -0.3;
  U.warn.visible = !!show;
  if (show) {
    const p = tg === 'me' ? duck.position : tg.g.position, sc = tg === 'me' ? duck.scale.x : tg.g.scale.x;
    U.warn.position.set(p.x, p.y + 2.1 * sc, p.z); U.warn.scale.setScalar(0.9 + 0.1 * Math.sin(elapsed * 8));
  }
}
function updateRings(dt) {   // 💫 점프 링: 반짝 돌다가 날아서 통과하면 코인
  if (!world || !world.rings || !world.rings.length) return;
  for (const R of world.rings) {
    if (R.taken) { R.g.scale.multiplyScalar(1 + dt * 4); R.g.children.forEach(m => { m.material.transparent = true; m.material.opacity = Math.max(0, m.material.opacity - dt * 2.5); }); continue; }
    R.g.children[1].material.opacity = 0.25 + Math.sin(elapsed * 6) * 0.15;
    if (state !== 'playing' || !P.air || Math.abs(P.idx - R.idx) > 14) continue;
    const dx = P.x - R.x, dz = P.z - R.z, along = dx * R.tx + dz * R.tz, lat = dx * R.nx + dz * R.nz, up = P.y + 0.35 - R.y;
    if (Math.abs(along) < 0.4 && Math.hypot(lat, up) < 1.1) {
      R.taken = true; stats.rings = (stats.rings || 0) + 1;
      if (world.coinRace) world.myCoins = (world.myCoins || 0) + 3;   // 🛝🪙 코인 레이스: 고리 = 코인 3개 점수
      else { save.coins = (save.coins || 0) + 2; stats.coins += 2; updateCoinsHud(true); }
      Sfx.power(); setTimeout(() => Sfx.coin(), 120);
      for (let k = 0; k < 12; k++) spawnSprite(starTex, R.x, R.y, R.z, (Math.random() - 0.5) * 4, (Math.random() - 0.3) * 3, (Math.random() - 0.5) * 4, 0.3, 0.8);
      quietToast(t(world.coinRace ? 'ringToastC' : 'ringToast'), 1100);
    }
  }
}
// 🌊 파도: 오리가 가까이 오면 앞쪽에서 물길 한쪽 절반을 따라 밀려옴 → 맞으면 확 느려짐 (반대쪽으로 피하면 됨)
const WAVE_V = 3.2;
// 🌊 일반 레벨의 파도 구간: 구간에 들어서면 바로 뒤에서 너울이 밀려옴 (레이스 6보다 낮고, 하나~둘만)
//    닿는 순간 앞으로 밀고 있거나 빠르면 올라타서 잠깐 쌩~, 아니면 덮쳐서 잠깐 느려짐 (하트는 안 잃음)
const ZWAVE = { amp: 0.6, add: 6.5, ride: 1.3, behind: 6 };   // (behind: 조금 더 뒤에서 생겨 다가오는 게 보이게)
function updateWaveZone(dt) {   // (한 레벨에 파도 구간이 둘일 수 있음: 구간마다 돌리고 오리 들썩임은 가장 큰 것)
  const zs = world && world.waveZones;
  if (!zs || !zs.length) return;
  let h = 0;
  for (const Z of zs) h = Math.max(h, updateOneWaveZone(Z, dt));
  P.surfLift = state === 'playing' ? h : 0;
}
function updateOneWaveZone(Z, dt) {
  const W = world, S = W.samples, flow = LEVELS[levelIdx].flow, WV = flow + ZWAVE.add, playing = state === 'playing';
  if (playing && P.prog < Z.d0 - 2 && !Z.waves.length) Z.spawned = 0;   // 구간 앞에서 다시 시작하면 파도도 다시
  if (playing && Z.spawned < Z.count && !P.air) {
    Z.gapT -= dt;
    if (P.prog >= Z.d0 + 3 && P.prog < Z.d1 - 12 && Z.gapT <= 0 && Z.waves.every(w => w.hitMe)) {
      Z.waves.push({ side: 0, amp: ZWAVE.amp, d: Math.max(Z.d0 + 0.5, P.prog - ZWAVE.behind), prevD: 0, age: 0, grow: 0, hitMe: false });
      Z.spawned++; Z.gapT = 2.2;
      Sfx.whoosh(); if (!W.surfWarned) { W.surfWarned = true; showToast(t('surfWarn'), 1400); }   // (안내는 레벨마다 처음 한 번만: 파도가 많아져서)
    }
  }
  for (const w of Z.waves) {
    if (playing) { w.prevD = w.d; w.d += WV * dt; w.age += dt; }
    if (!playing || w.d > P.prog + 5 || w.d > Z.d1 - 3) w.fade = Math.max(0, (w.fade ?? 1) - dt / 0.6);   // 지나가면 · 구간 끝에서 가라앉음
    const fd = w.fade ?? 1;
    w.grow = smooth01(w.age / 1.1) * fd * (2 - fd) * clamp((Z.d1 - w.d) / 5, 0, 1) * clamp((w.d - Z.d0) / 3 + 0.35, 0, 1);   // 뒤에서 천천히 부풀어 오르고 · 구간 끝에선 잦아듦 (갑자기 솟지 않게)
    const q = S[sampleAtD(w.d)];
    if (playing && w.grow > 0.2) {   // 꼭대기에서 앞으로 튀는 물보라
      const n = Math.floor(dt * 70 * w.grow) + (Math.random() < (dt * 70 * w.grow) % 1 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const o = (Math.random() - 0.5) * 2 * q.w * 0.95, f = 0.6 + Math.random() * 0.8;
        spawnDrop(q.x + q.nx * o - q.tx * f, q.y + SURF.H * w.amp * w.grow * (0.85 + Math.random() * 0.2), q.z + q.nz * o - q.tz * f, -q.tx * (WV * 0.5) + (Math.random() - 0.5), 1.5 + Math.random() * 2.5, -q.tz * (WV * 0.5) + (Math.random() - 0.5), 0.1 + Math.random() * 0.07, 0.6);
      }
    }
    if (!playing || w.hitMe || P.air) continue;
    if (w.prevD < P.prog && w.d >= P.prog) {
      w.hitMe = true;
      const s = S[P.idx], va = P.vx * s.tx + P.vz * s.tz;
      const fx = camF.x, fz = camF.z, push = (-fz * input.x + fx * input.y) * s.tx + (fx * input.x + fz * input.y) * s.tz;   // 물길 앞쪽으로 미는 정도 (조작은 카메라 기준)
      if (push > 0.35 || va > flow + 3) {
        Z.surfT = ZWAVE.ride; Z.crashT = 0; stats.surfs = (stats.surfs || 0) + 1;
        Sfx.whoosh(); Sfx.quack(1.4); burst(P.x, P.y + 1, P.z, 18, 2.6, 0.1, 0.5); quietToast(t('surfToast'), 1100);
      } else {
        Z.crashT = 0.7; Z.surfT = 0; stats.crashes = (stats.crashes || 0) + 1;
        if (va > 0) { P.vx -= s.tx * va * 0.4; P.vz -= s.tz * va * 0.4; }
        P.boostT = 0; Sfx.splash(0.85); burst(P.x, P.y + 0.6, P.z, 28, 3.2, 0.12, 0.7); quietToast(t('crashToast'), 1300);
      }
    }
  }
  for (let k = Z.waves.length - 1; k >= 0; k--) if (Z.waves[k].fade === 0) Z.waves.splice(k, 1);
  updateDenseWater(W, Z);
  if (!playing) { Z.surfT = Z.crashT = 0; return 0; }
  if (!P.air) {
    const s = S[P.idx], va = P.vx * s.tx + P.vz * s.tz;
    if (Z.surfT > 0) {   // 파도 앞면에 실려 쌩~
      Z.surfT -= dt;
      const tv = WV - 0.4; if (va < tv) { const kk = (tv - va) * Math.min(1, 8 * dt); P.vx += s.tx * kk; P.vz += s.tz * kk; }
      const vn = P.vx * s.nx + P.vz * s.nz, kn = vn * Math.min(1, 6 * dt); P.vx -= s.nx * kn; P.vz -= s.nz * kn;   // 파도가 물길을 따라 실어 감 (빠른 채로 커브 밖으로 미끄러져 떨어지지 않게)
      if (Math.random() < dt * 40) spawnDrop(P.x + (Math.random() - 0.5) * 0.6, P.y + 0.3 + (P.surfLift || 0), P.z + (Math.random() - 0.5) * 0.6, -s.tx * 2, 1.5, -s.tz * 2, 0.07, 0.4);
    } else if (Z.crashT > 0) {   // 덮친 뒤 잠깐 느릿느릿
      Z.crashT -= dt;
      const cap = flow * 0.7; if (va > cap) { const kk = (va - cap) * Math.min(1, 4 * dt); P.vx -= s.tx * kk; P.vz -= s.tz * kk; }
    }
  }
  let h = 0; for (const w of Z.waves) h = Math.max(h, waveLift(P.prog - w.d) * w.grow * w.amp);
  return h;   // 파도가 지나가면 오리도 들썩
}
// ===== 🌬️ 바람 · 🚪 수문 (레벨 42~) =====
const WIND_ACC = 2.4;   // 옆바람 세기 (조작 최대 7.5. 옆 물살까지 겹치므로 너무 세지 않게)
const windLeafTex = canvasTex(32, 32, g => {   // 바람에 날리는 초록 잎 (이모지 대신 직접 그림)
  g.translate(16, 16); g.rotate(-0.6);
  g.fillStyle = '#6cc46d'; g.beginPath(); g.ellipse(0, 0, 12, 6, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#3f8f45'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-11, 0); g.lineTo(11, 0); g.stroke();
});
// 🌬️ 바람 줄기: 물길 위에 눕힌 가느다란 곡선 리본이 바람 부는 쪽으로 슝~ 지나감
//    (머리는 진하고 꼬리는 흐릿, 지나가며 길게 늘어났다가 끝이 살짝 말리며 사라짐). 카메라를 보는 판이 아니라 실제로 바람 방향으로 누움
const windLineTex = canvasTex(128, 8, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, w, 0);
  grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.45)'); grd.addColorStop(0.9, 'rgba(255,255,255,0.95)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
});
function windLineGeo(L, curl, wav) {   // 길이 L, 끝이 말리는 정도 curl, 물결 wav (+x 가 바람 가는 쪽)
  const M = 24, pos = [], uv = [], idx = [], W2 = 0.05;
  for (let j = 0; j <= M; j++) {
    const u = j / M, x = u * L, z = Math.sin(u * Math.PI * 1.3) * wav + Math.pow(Math.max(0, u - 0.75) / 0.25, 2) * curl;   // 살짝 굽이치다 끝이 말림
    const w = W2 * (0.3 + 0.7 * Math.sin(u * Math.PI));   // 가운데가 굵고 양끝이 가늘게
    pos.push(x, 0, z - w, x, 0, z + w); uv.push(u, 0, u, 1);
    if (j < M) { const q = j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
function spawnWindLine(W, s, sg, lat, h, gust) {
  if (!W.windLines) {   // 레벨마다 한 번: 모양이 조금씩 다른 줄기 32개를 미리 만들어 돌려 씀
    W.windLines = [];
    for (let j = 0; j < 32; j++) {
      const m = new THREE.Mesh(windLineGeo(1.6 + (j % 4) * 0.5, (j % 3 - 1) * 0.35, 0.06 + (j % 5) * 0.03), new THREE.MeshBasicMaterial({ map: windLineTex, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide }));
      m.visible = false; m.renderOrder = 4; W.group.add(m); W.windLines.push({ m, life: 0, t: 0 });
    }
  }
  const L = W.windLines.find(q => q.life <= 0); if (!L) return;
  const dx = s.nx * sg, dz = s.nz * sg, sp = (7 + Math.random() * 4) * (0.7 + 0.4 * gust);
  L.life = 0.7 + Math.random() * 0.5; L.t = 0; L.vx = dx * sp + s.tx * 0.6; L.vz = dz * sp + s.tz * 0.6;   // 물살 따라 조금 앞으로도
  L.x = s.x + s.nx * lat - dx * 1.2; L.y = s.y + h; L.z = s.z + s.nz * lat - dz * 1.2; L.ph = Math.random() * 6;
  L.m.rotation.set(0, Math.atan2(-dz, dx), 0); L.m.visible = true;
}
function updateWindLines(W, dt) {
  if (!W.windLines) return;
  for (const L of W.windLines) {
    if (L.life <= 0) continue;
    L.t += dt;
    const u = L.t / L.life;
    if (u >= 1) { L.life = 0; L.m.visible = false; continue; }
    L.x += L.vx * dt; L.z += L.vz * dt;
    L.m.position.set(L.x, L.y + Math.sin(L.t * 6 + L.ph) * 0.06, L.z);
    L.m.scale.set(0.35 + 0.85 * smooth01(u / 0.45), 1, 1 + 0.6 * u);   // 처음엔 짧게 → 쭉 늘어나며 지나감
    L.m.material.opacity = Math.sin(Math.PI * Math.min(1, u * 1.15)) * 0.9;
  }
}
function windGust() { return 0.75 + 0.25 * Math.sin(elapsed * 1.7) * Math.sin(elapsed * 0.63 + 1); }
// 물리: 바람이 옆으로 밀고, 닫힌 수문은 막음 (physicsStep 에서 부름)
function featurePhysics(s, dt) {
  if (s.wd && !P.air) {
    const a = WIND_ACC * (levelIdx < 29 ? 0.75 : 1) * windGust() * s.wd;   // (레벨 12~29 는 조금 약하게)
    P.vx += s.nx * a * dt; P.vz += s.nz * a * dt;
  }
  for (const G of world.gates) {
    if (Math.abs(P.y - G.y) > 1.5) continue;
    const rel = P.prog - G.d;
    if (rel < -3) G.passed = false;
    if (G.u < 0.55 && rel > -0.75 && rel < 0.4) {   // 닫힌 문에 쿵
      const to = rel > -0.15 ? 0.45 : -0.75;           // (문 바로 밑에 있었으면 앞으로 쏙 빠져나감)
      P.x += G.tx * (to - rel); P.z += G.tz * (to - rel);
      const va = P.vx * G.tx + P.vz * G.tz;
      if (to < 0 && va > 0) {
        P.vx -= G.tx * va * 1.4; P.vz -= G.tz * va * 1.4;
        if (va > 1 && elapsed - lastBump > 0.3) { lastBump = elapsed; Sfx.bump(); buzz(40, 150); burst(P.x + G.tx * 0.4, P.y + 0.3, P.z + G.tz * 0.4, 8, 1.6, 0.08, 0.5); }
        if (!world.gateSaid) { world.gateSaid = true; showToast(t('gateToast'), 1600); }
      }
    } else if (!G.passed && rel >= 0 && rel < 1.2 && G.u >= 0.55) {   // 열린 문을 통과: 고였던 물이 쏴~
      G.passed = true; P.boostT = Math.max(P.boostT, 0.8); Sfx.whoosh(); Sfx.splash(0.4);
      burst(G.x, G.y + 0.3, G.z, 14, 2.4, 0.09, 0.5);
      if (!world.gateGoSaid) { world.gateGoSaid = true; quietToast(t('gateGo'), 1200); }
    }
  }
}
const angDiff = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;   // 가장 짧게 도는 각도 차이
// 🐰 토끼: 잠깐 쉬었다가(코·귀 씰룩) 근처 풀밭으로 폴짝 (가끔 두세 번 이어서)
function updateCritter(c, dt) {
  if (c.wait > 0) {
    c.wait -= dt; c.body.position.y = 0; c.body.scale.set(1, 1 + Math.sin(elapsed * 9 + c.l0) * 0.03, 1);
    if (c.wait <= 0) {   // 다음 자리 고르기 (풀밭 안, 0.4~1.1 거리)
      const ang = Math.random() * 6.28, d = 0.4 + Math.random() * 0.7;
      c.a = [c.lat, c.f]; c.b = [clamp(c.lat + Math.cos(ang) * d, c.l0, c.l1), clamp(c.f + Math.sin(ang) * d, c.f0, c.f1)]; c.t = 0;
      const [ax, , az] = c.P3(c.a[0], c.a[1], 0), [bx, , bz] = c.P3(c.b[0], c.b[1], 0);
      c.yaw = Math.atan2(-(bx - ax), -(bz - az));
    }
    c.g.rotation.y += angDiff(c.yaw, c.g.rotation.y) * damp(10, dt);
    return;
  }
  c.t = Math.min(1, c.t + dt / 0.38);
  c.lat = lerp(c.a[0], c.b[0], c.t); c.f = lerp(c.a[1], c.b[1], c.t);
  const [x, y, z] = c.P3(c.lat, c.f, c.topY(c.lat, c.f));
  c.g.position.set(x, y, z); c.g.rotation.y += angDiff(c.yaw, c.g.rotation.y) * damp(14, dt);
  const h = Math.sin(Math.PI * c.t); c.body.position.y = h * 0.28; c.body.scale.set(1 - h * 0.08, 1 + h * 0.15, 1 + h * 0.1);   // 폴짝 (몸이 쭉 늘어남)
  if (c.t >= 1) c.wait = Math.random() < 0.35 ? 0.05 : 0.6 + Math.random() * 1.8;   // 가끔 연달아 폴짝
}
function updateFeatures(dt) {
  const W = world;
  if (!W || (!W.winds.length && !W.gates.length)) return;
  const live = state === 'playing' || state === 'falling' || state === 'respawning' || state === 'countdown';
  // 🌬️ 바람: 바람 자루 펄럭 + 바람 줄기·나뭇잎 (오리 근처에서만)
  for (const w of W.winds) {
    for (const sk of w.socks) { sk.rotation.z = -0.15 + Math.sin(elapsed * 9 + sk.id) * 0.08 * windGust(); sk.rotation.x = Math.sin(elapsed * 13 + sk.id) * 0.12; }
    if (!live || P.prog < w.d0 - 12 || P.prog > w.d1 + 4) continue;
    if (!w.said && P.idx >= w.i0 - 24) { w.said = true; showToast(t(w.sg > 0 ? 'windToastL' : 'windToastR'), 1700); Sfx.whoosh(); }   // 들어가기 조금 전에 미리 알려 줌
    const gust = windGust();
    if (Math.random() < dt * (6 + 14 * gust)) {   // 바람이 셀 때 더 많이 · 슝~
      const k = clamp((P.idx | 0) + Math.round((Math.random() * 2 - 0.5) * 22), w.i0, w.i1), s = W.samples[k];
      spawnWindLine(W, s, w.sg, -w.sg * (s.w + 0.6 + Math.random() * 0.8), 0.25 + Math.random() * 1.5, gust);
      if (W.biome !== 'snow' && Math.random() < 0.12) { const o = -w.sg * (s.w + 1), v = (5 + Math.random() * 3) * w.sg; spawnSprite(windLeafTex, s.x + s.nx * o, s.y + 0.5 + Math.random(), s.z + s.nz * o, s.nx * v, 0.6, s.nz * v, 0.3, 1.1, 0.4); }   // 가끔 나뭇잎 (눈 풍경엔 없음)
    }
    if (gust > 0.97 && elapsed - (W.windSfxT || -9) > 2.4 && P.prog > w.d0 - 4) { W.windSfxT = elapsed; Sfx.whoosh(); }   // 센 바람이 지나갈 때 휘이잉
  }
  updateWindLines(W, dt);
  // 🚪 수문: 열림(위) → 닫힘(아래) 반복. 닫히기 전엔 문이 덜덜 + 빨간불
  for (const G of W.gates) {
    const T = G.T, ph = (elapsed + G.off) % G.per;
    let u, warn = false;
    if (ph < T.open) { u = 1; warn = ph > T.open - 0.9; }
    else if (ph < T.open + T.close) u = 1 - smooth01((ph - T.open) / T.close);
    else if (ph < T.open + T.close + T.shut) u = 0;
    else u = smooth01((ph - T.open - T.close - T.shut) / T.rise);
    G.u = u;
    G.panel.position.y = -0.3 + u * (G.PANEL_H + 0.65) + (warn ? Math.sin(elapsed * 60) * 0.03 : 0);   // 닫히면 물속 -0.3, 열리면 오리 머리 위
    G.lamp.material.color.setHex(u >= 0.55 && !warn ? 0x5be36b : (Math.sin(elapsed * 14) > 0 || u < 0.55 ? 0xff3b30 : 0x7a1a14));
    if (u > 0.3 && Math.abs(P.prog - G.d) < 20 && Math.random() < dt * 30 * u) {   // 문 밑으로 물이 콸콸
      const o = (Math.random() * 2 - 1) * G.w;
      spawnDrop(G.x + G.nx * o + G.tx * 0.3, G.y + 0.1, G.z + G.nz * o + G.tz * 0.3, G.tx * 2.5, 0.8 + Math.random(), G.tz * 2.5, 0.06, 0.45);
    }
  }
}
function updateWaves(dt) {
  if (!world || !world.waves || !world.waves.length) return;
  const S = world.samples;
  for (const w of world.waves) {
    const near = w.d0 - P.prog;
    if (!w.on) {
      w.t -= dt;
      if (state === 'playing' && near > 2 && near < 16 && w.t <= 0) {
        w.on = true; w.d = w.d0; w.hit = false;
        w.big = Math.random() < 0.3;   // 🌊 가끔 두 배 크기 큰 파도
        if (w.big && near < 14) Sfx.whoosh();
      }
      continue;
    }
    if (state === 'playing') w.d -= WAVE_V * (w.big ? 0.85 : 1) * dt;   // 물살을 거슬러 앞에서 다가옴 (큰 파도는 조금 느리게, 묵직하게)
    if (w.d < w.d1) { w.on = false; w.t = 1.2 + Math.random() * 1.5; w.grow = 0; continue; }
    let i = w.idx; while (i < S.length - 1 && S[i + 1].d <= w.d) i++; while (i > 0 && S[i].d > w.d) i--;
    const s = S[i], lat = w.side * s.w / 2, grow = Math.min(1, (w.d0 - w.d) / 1.5) * Math.min(1, (w.d - w.d1) / 1.5);
    const B = w.big ? 2 : 1;   // 큰 파도: 높이 2배
    w.grow = grow; w.amp = (w.big ? 0.42 : 0.22) * (1 + 0.08 * Math.sin(elapsed * 5 + w.ph));   // (물마루가 살짝 넘실)
    // 물보라: 꼭대기에서 앞쪽(오리 쪽)으로 튐. 큰 파도는 훨씬 많이
    const sprayN = (w.big ? 40 : 18) * dt * grow;
    for (let n = Math.floor(sprayN) + (Math.random() < sprayN % 1 ? 1 : 0); n > 0; n--) {
      const o = (Math.random() - 0.5) * s.w * 0.9;
      spawnDrop(s.x + s.nx * (lat + o * 0.5), s.y + SURF.H * w.amp * grow * 0.9, s.z + s.nz * (lat + o * 0.5), -s.tx * (1.5 + Math.random()) + (Math.random() - 0.5) * 0.6, 1.2 + Math.random() * 1.5 * B, -s.tz * (1.5 + Math.random()) + (Math.random() - 0.5) * 0.6, w.big ? 0.09 : 0.065, 0.45);
    }
    // 나와 부딪힘: 파도가 있는 쪽 절반에서 앞뒤로 가까우면
    if (state === 'playing' && !P.air && grow > 0.5 && P.lat * w.side > (w.big ? 0 : 0.15) && Math.abs(P.prog - w.d) < 0.5 * B && elapsed - w.hitT > 0.8) {
      w.hitT = elapsed;
      const va = P.vx * s.tx + P.vz * s.tz, cut = va * (w.big ? 0.95 : 0.65);   // 보통 파도 -65%, 큰 파도는 거의 멈춤 + 뒤로 밀림
      P.vx -= s.tx * cut; P.vz -= s.tz * cut; P.boostT = 0;
      if (w.big) { P.vx -= s.tx * 1.6; P.vz -= s.tz * 1.6; Sfx.bump(); buzz(60, 180); }
      Sfx.splash(w.big ? 0.9 : 0.5); burst(P.x, P.y + 0.3, P.z, w.big ? 28 : 14, w.big ? 3.2 : 2.2, 0.09, 0.6);
      if (w.big) quietToast(t('bigWaveToast'), 1400);
      else if (!world.waveHint) { world.waveHint = true; showToast(t('waveToast'), 1500); }
    }
    for (const r of world.racers) {   // 상대 오리도 맞으면 잠깐 느려짐
      if (r.done || r.lat * w.side < 0.15 || Math.abs(r.d - w.d) > 0.5 || elapsed - (r.waveT || -9) < 0.8) continue;
      r.waveT = elapsed; r.slowT = w.big ? 1.4 : 0.7;
    }
  }
  // 🌊 물 표면 출렁 (물 덩어리마다 한 번에) + 지나가는 파도에 오리도 들썩
  const byMesh = new Map();
  for (const w of world.waves) if (w.mesh) { if (!byMesh.has(w.mesh)) byMesh.set(w.mesh, []); if (w.on && w.grow > 0.001) byMesh.get(w.mesh).push({ d: w.d, side: w.side, grow: w.grow, amp: w.amp, dir: -1 }); }
  for (const [mesh, list] of byMesh) updateDenseWater(world, { waters: [mesh], waves: list });
  if (!world.waveRace && !(world.waveZones && world.waveZones.length)) {
    let h = 0; const f = P.lat / (S[P.idx].w || 1);
    for (const w of world.waves) if (w.on && w.grow > 0) h = Math.max(h, waveLift((P.prog - w.d) * -1) * w.grow * w.amp * waveMask(w.side, f));
    P.surfLift = P.air ? 0 : h;
  }
}
// 🧊 설원 레벨(51~): 가끔 뒤에서 작은 빙산이 빠르게 미끄러져 와 앞질러 감. 부딪히면 하트 반 개
// ---------- 🦅 독수리 (레벨 30~): 판마다 랜덤하게 한 번, 뒤에서 날아와 쫓아옴 ----------
// 천천히 가면 따라잡혀서 한 번 치고 날아감 (하트 반 개). 열심히 앞으로 헤엄치면 따돌림
// 💥 충격 효과: 새에게 채이면 오리가 노랗게 번쩍번쩍 + 만화 같은 노란 '팡!' 별이 터지고 오리가 부르르 떨림
const impactTex = canvasTex(128, 128, (g, w, h) => {
  const spikes = 11, cx = w / 2, cy = h / 2;
  const star = (R, r) => { g.beginPath(); for (let i = 0; i < spikes * 2; i++) { const a = i / (spikes * 2) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r : R * (0.85 + 0.15 * ((i * 7) % 3) / 2); g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); };
  star(62, 30); g.fillStyle = '#ff9a1f'; g.fill();
  star(52, 25); g.fillStyle = '#ffe14d'; g.fill();
  g.beginPath(); g.arc(cx, cy, 17, 0, Math.PI * 2); g.fillStyle = '#fffbe0'; g.fill();
});
const impactSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: impactTex, transparent: true, depthTest: false, depthWrite: false }));
impactSprite.renderOrder = 10; impactSprite.visible = false; scene.add(impactSprite);
const HIT_FLASH = 0.6;
let hitFlashT = 0;
function hitFlash() {
  hitFlashT = HIT_FLASH;
  const u = duck.userData;
  if (!u.hitGlow) {   // 오리를 감싸는 노란 빛 (처음 한 번만 만듦)
    u.hitGlow = new THREE.Mesh(sph, new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    u.hitGlow.scale.set(0.55, 0.6, 0.65); u.hitGlow.position.y = 0.5; u.bob.add(u.hitGlow);
  }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; spawnSprite(starTex, P.x, P.y + 0.7, P.z, Math.cos(a) * 2.2, 1.6 + Math.random(), Math.sin(a) * 2.2, 0.26, 0.6); }   // 별이 사방으로 튐
}
function updateHitFlash(dt) {
  const u = duck.userData;
  if (hitFlashT <= 0) { if (u.hitGlow) u.hitGlow.material.opacity = 0; impactSprite.visible = false; return; }
  hitFlashT = Math.max(0, hitFlashT - dt);
  const k = hitFlashT / HIT_FLASH, on = Math.sin((1 - k) * Math.PI * 9) > -0.2;   // 번쩍번쩍 깜빡임
  u.hitGlow.material.opacity = on ? 0.75 * k + 0.15 : 0.05;
  const shake = 0.07 * k;   // 부르르
  duck.position.x += (Math.random() - 0.5) * shake * 2; duck.position.z += (Math.random() - 0.5) * shake * 2;
  const p = 1 - k, sp = k > 0.45;   // '팡!' 별: 앞쪽 0.33초 동안 커지며 사라짐
  impactSprite.visible = sp;
  if (sp) {
    const sc = (0.8 + p * 2.4) * duck.scale.x;
    impactSprite.scale.set(sc, sc, 1); impactSprite.position.set(P.x, P.y + 0.6 * duck.scale.x, P.z);
    impactSprite.material.opacity = Math.min(1, (k - 0.45) / 0.25); impactSprite.material.rotation = p * 0.6;
  }
}

// 🦅 독수리(레벨 30~) · 🐦 까마귀(레벨 20~)
// 이야기: 물길 옆 기둥 위에 앉아 있다가 → 오리가 다가오면 고개를 돌려 쳐다보고
//        → 오리가 지나가면 날아올라 뒤를 쫓아옴. 천천히 가면 덮침 (독수리: 하트 -½, 까마귀: 코인을 훔쳐 감)
const EAGLE_FROM = 30, CROW_FROM = 20, EAGLE_CHANCE = 0.7, EAGLE_START = 9;   // 쫓기 시작하는 거리 (예전 11 → 더 가까이서)
const BIRD = {
  eagle: { perchH: 1.0, giveup: 8.5, speed: 3.0, warn: 'eagleWarn', miss: 'eagleMiss', block: 'eagleBlock', look: 'eagleLook', feather: 0x8a5a2b },
  crow:  { perchH: 0.9, giveup: 8, speed: 3.2, warn: 'crowWarn',  miss: 'crowMiss',  block: 'crowBlock',  look: 'crowLook',  feather: 0x2b2b33 },
};
const PERCH_PITCH = -0.12, LEG = 0.44;   // 앉아 있을 때 몸 기울기 · 발~몸 가운데
let eagle = null;
const eagleTmp = new THREE.Vector3(), eagleTmp2 = new THREE.Vector3();
function makeBird(kind) {
  const crow = kind === 'crow';
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const brown = toon(crow ? 0x1c1a24 : 0x6b4423), dark = toon(crow ? 0x0b0b0e : 0x47290f), white = toon(crow ? 0x2a2633 : 0xf7f3ea), beakC = toon(crow ? 0x2a2a30 : 0xf2b705);
  addOutlined(body, sph, brown, V(0, 0, 0), V(0.34, 0.3, 0.72));
  addOutlined(body, sph, white, V(0, 0.16, -0.68), V(0.25, 0.24, 0.27));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(crow ? 0.08 : 0.09, crow ? 0.38 : 0.26, 8), beakC); beak.rotation.x = -Math.PI / 2 - (crow ? 0.28 : 0.35); beak.position.set(0, 0.1, crow ? -1.0 : -0.97); body.add(beak);
  if (crow) {   // 끝이 아래로 휜 갈고리 부리 + 머리 위 뾰족 깃털
    const hook = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 6), beakC); hook.rotation.x = -Math.PI * 0.8; hook.position.set(0, 0.02, -1.17); body.add(hook);
    for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.26 - k * 0.03, 5), toon(0x0b0b0e)); sp.position.set((k - 1.5) * 0.06, 0.42 - k * 0.02, -0.6 + k * 0.1); sp.rotation.x = 0.6 + k * 0.15; sp.rotation.z = (k - 1.5) * 0.25; body.add(sp); }
  }
  for (const sx of [-1, 1]) {
    if (crow) {   // 😈 까마귀: 빨갛게 빛나는 눈 + 잔뜩 찌푸린 굵은 눈썹
      const glow = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.35, depthWrite: false })); glow.scale.setScalar(0.1); glow.position.set(sx * 0.14, 0.23, -0.82); body.add(glow);
      const eye = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0xff3b1f })); eye.scale.set(0.06, 0.045, 0.04); eye.position.set(sx * 0.14, 0.23, -0.86); body.add(eye);
      const pupil = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0x1a0000 })); pupil.scale.set(0.014, 0.036, 0.02); pupil.position.set(sx * 0.14, 0.23, -0.895); body.add(pupil);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.045, 0.06), toon(0x0b0b0e)); brow.position.set(sx * 0.12, 0.29, -0.84); brow.rotation.z = sx * 0.62; body.add(brow);
    } else {
      const eye = new THREE.Mesh(sphLow, toon(0x1a1a1a)); eye.scale.setScalar(0.045); eye.position.set(sx * 0.14, 0.24, -0.84); body.add(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.05), dark); brow.position.set(sx * 0.13, 0.3, -0.83); brow.rotation.z = sx * 0.35; body.add(brow);
    }
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.22, 6), beakC); leg.position.set(sx * 0.13, -0.32, 0.12); body.add(leg);
    const claw = new THREE.Mesh(sphLow, beakC); claw.scale.set(0.07, 0.04, 0.1); claw.position.set(sx * 0.13, -0.44, 0.08); body.add(claw);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.4), crow ? dark : white); tail.position.set(0, 0.02, 0.84); tail.rotation.x = -0.15; body.add(tail);
  const wings = [];
  for (const sx of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.set(sx * 0.26, 0.1, -0.05); body.add(pv);
    addOutlined(pv, sph, brown, V(sx * 0.62, 0, 0), V(0.66, 0.05, 0.32));
    addOutlined(pv, sph, dark, V(sx * 1.12, 0, 0.08), V(0.32, 0.04, 0.22));
    if (crow) for (let k = 0; k < 4; k++) {   // 너덜너덜 날카로운 날개 끝 깃털
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.42, 4), dark); f.rotation.z = -sx * Math.PI / 2; f.rotation.y = sx * (k - 1.5) * 0.28;
      f.position.set(sx * (1.38 + (k % 2) * 0.05), 0, 0.02 + (k - 1.5) * 0.12); f.scale.y = 1 - Math.abs(k - 1.5) * 0.18; pv.add(f);
    }
    wings.push({ pv, sx });
  }
  const shadow = new THREE.Mesh(blobGeo, birdShadowMat); shadow.rotation.order = 'YXZ'; shadow.rotation.x = -Math.PI / 2;   // 🦅 새 모양 그림자 (나는 방향으로 돌림)
  g.userData = { body, wings, shadow, sc: crow ? 0.88 : 0.95 };
  g.scale.setScalar(g.userData.sc);
  return g;
}
// 기둥을 세울 자리: 코스 at 지점부터, 앞뒤로 점프·절벽·루프·기차·갈림길·폭포가 없고 평평한 직선 물길
function findPerch(at, needWall) {   // needWall: 🐦‍⬛ 까마귀는 난간이 있는 자리만 (난간 위에 서 있으니까)
  const S = world.samples, N = S.length;
  const bad = q => q.gap || q.cliff || q.loopZone || q.ramp || q.rail || q.fork || q.stone || q.fall || q.slide || q.lift || q.jet || q.island || q.pool || q.epi || Math.abs(q.bank || 0) > 0.02;
  const okAt = i => {
    for (let k = i - 12; k < i + 44; k++) if (k < 0 || k >= N || bad(S[k])) return false;   // 기둥 앞뒤 (쳐다보고 날아오를 때까지)
    if (needWall && !S[i].wl && !S[i].wr) return false;
    return Math.abs(S[i + 8].tx * S[i].nx + S[i + 8].tz * S[i].nz) < 0.2;   // 거의 곧은 곳
  };
  const i0 = S.findIndex(q => q.d >= at * world.total);
  for (let i = i0; i > 0 && i < N * 0.75; i += 3) if (okAt(i)) return i;
  for (let i = Math.round(N * 0.15); i < i0; i += 3) if (okAt(i)) return i;   // 그 뒤에 없으면 앞쪽에서
  return -1;
}
function resetEagle() {   // 판 시작마다: 이번 판에 나올지, 어떤 새인지, 어디 기둥에 앉아 있을지
  if (eagle) { world.group.remove(eagle.g); world.group.remove(eagle.g.userData.shadow); if (eagle.post) world.group.remove(eagle.post); eagle = null; }
  const n = levelIdx + 1;
  if (!world || world.raceK || n < CROW_FROM || Math.random() > EAGLE_CHANCE) return;
  const kind = Math.random() < (n < EAGLE_FROM ? 0.5 : 0.4) ? 'crow' : 'eagle';   // (레벨 20~29 도 까마귀·독수리 반반)
  const g = makeBird(kind); g.visible = false; g.userData.shadow.visible = false;
  world.group.add(g); world.group.add(g.userData.shadow);
  eagle = { kind, cfg: BIRD[kind], g, phase: 'wait', at: 0.22 + Math.random() * 0.4, dist: EAGLE_START, t: 0, flap: 0, lat: 0, pitch: PERCH_PITCH, yaw: 0 };
  let pi = kind === 'crow' ? findPerch(eagle.at, true) : -1;
  if (pi < 0) pi = findPerch(eagle.at);
  if (pi < 0) return;   // 앉을 데가 없으면 예전처럼 하늘에서 갑자기 나타남
  const S = world.samples, s = S[pi];
  // 🐦‍⬛ 까마귀는 물길 옆 난간(벽) 위에 그대로 서 있음 (예전 나뭇가지는 허공에 떠 보였음). 난간 있는 쪽을 고름
  const walls = [1, -1].filter(sd => sd > 0 ? s.wl : s.wr), onWall = kind === 'crow' && walls.length > 0;
  const side = onWall ? walls[Math.floor(Math.random() * walls.length)] : Math.random() < 0.5 ? 1 : -1;
  const lat = side * (onWall ? s.w + WALL_T / 2 : s.w + 0.45), PERCH_H = onWall ? WALL_H : eagle.cfg.perchH;   // 난간 위 / 난간 바로 바깥 기둥
  const post = new THREE.Group();
  if (!onWall) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, PERCH_H + BASE_D, 10), toon(0x8a5a2b));
    pole.position.y = (PERCH_H - BASE_D) / 2; post.add(pole);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.06, 10), toon(0x6b4423)); cap.position.y = PERCH_H; post.add(cap);
  }
  post.position.set(s.x + s.nx * lat, s.y, s.z + s.nz * lat);
  post.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  world.group.add(post);
  Object.assign(eagle, { phase: 'perch', post, pi, side, feet: new THREE.Vector3(post.position.x, s.y + PERCH_H + 0.03, post.position.z), yaw: Math.atan2(side * s.nx, side * s.nz) });
  g.visible = true;
}
function eagleBehind(dist) {   // 오리 뒤로 물길을 따라 dist만큼 떨어진 곳
  const S = world.samples, i = Math.max(0, P.idx - Math.round(dist / 0.25)), s = S[i];
  return { s, x: s.x + s.nx * P.lat, z: s.z + s.nz * P.lat };
}
function chaseOk() {   // 지금 쫓아오기 시작해도 되는지 (점프·절벽·루프·기차 앞이면 다음에)
  if (state !== 'playing' || P.air || P.loop || P.bm || P.fn || P.held || P.diveT > 0 || P.cart || P.arena) return false;
  const S = world.samples;
  for (let i = P.idx; i < Math.min(S.length, P.idx + 48); i++) if (S[i].gap || S[i].cliff || S[i].loopZone || S[i].ramp || S[i].rail || S[i].wz || S[i].gt || S[i].sd || S[i].cz || S[i].ice) return false;
  return true;
}
function startChase(e) {
  e.phase = 'chase'; e.t = 0;
  Sfx[e.kind](); showToast(t(e.cfg.warn), 1800);   // (📒 도감은 실제로 덮쳤을 때 등록)
}
function updatePerch(e, dt) {   // 🪵 기둥 위: 앉아 있기 → 쳐다보기 → 날아오르기
  const g = e.g, ud = g.userData, S = world.samples, ps = S[e.pi], sc = ud.sc;
  const ahead = ps.d - P.prog;   // 오리가 기둥까지 남은 거리 (지나가면 음수)
  if (e.phase === 'perch' && ahead < 7 && ahead > -3 && state === 'playing') {   // 👀 오리를 휙 쳐다봄
    e.phase = 'look'; e.t = 0; quietToast(t(e.cfg.look), 1400);
  } else if (e.phase === 'look' && ahead > 12) e.phase = 'perch';   // 오리가 뒤로 떨어져 다시 출발하면 다시 가만히 앉아 있음
  if (e.phase === 'look') {
    e.t += dt;
    if (ahead < -2 && P.prog / world.total < 0.82 && chaseOk() && !lurkBusy()) { e.phase = 'takeoff'; e.t = 0; Sfx.whoosh(); }   // 물속 천적이 쫓는 중이면 기다림
  }
  let pitchGoal = PERCH_PITCH, yawGoal = Math.atan2(e.side * ps.nx, e.side * ps.nz);
  if (e.phase === 'perch') {   // 기둥 위에 가만히 앉아 물길 쪽을 보며 살짝살짝 고개를 끄덕임
    pitchGoal = PERCH_PITCH + Math.sin(elapsed * 1.6) * 0.05;
  } else {   // 고개를 들고 오리를 바라봄 (고개 갸웃)
    pitchGoal = 0.12 + Math.sin(elapsed * 1.7) * 0.05;
    yawGoal = Math.atan2(-(P.x - e.feet.x), -(P.z - e.feet.z));
  }
  e.pitch += (pitchGoal - e.pitch) * damp(e.phase === 'perch' ? 5 : 9, dt);
  let dy = yawGoal - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); e.yaw += dy * damp(6, dt);
  // 발을 기둥 위에 붙인 채로 몸을 숙임: 몸 가운데 = 발 + (숙인 만큼 앞·위)
  const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw), up = LEG * Math.cos(e.pitch) * sc, fwd = -LEG * Math.sin(e.pitch) * sc;
  let lift = 0;
  if (e.phase === 'takeoff') {   // 🪽 퍼덕이며 위로 → 쫓아오기
    e.t += dt; lift = e.t * e.t * 3.2 + e.t * 1.5;
  }
  g.position.set(e.feet.x + fx * fwd, e.feet.y + up + lift, e.feet.z + fz * fwd);
  g.rotation.y = e.yaw; ud.body.rotation.x = e.phase === 'takeoff' ? e.pitch * Math.max(0, 1 - e.t) - 0.2 * e.t : e.pitch;
  const fly = e.phase === 'takeoff';
  for (const w of ud.wings) { w.pv.rotation.y = fly ? 0 : -w.sx * 1.5; w.pv.rotation.z = fly ? w.sx * Math.sin(e.flap * 13) * 0.7 : -w.sx * 0.12; }   // 앉아 있을 땐 날개를 뒤로 접음
  ud.shadow.visible = false;
  if (fly && (e.t > 0.6 || !chaseOk())) { e.dist = clamp(P.prog - ps.d, 4, EAGLE_START); startChase(e); }
}
function updateEagle(dt) {
  const e = eagle;
  if (!e || !world) return;
  const g = e.g, sh = g.userData.shadow, S = world.samples, flow = LEVELS[levelIdx].flow, cfg = e.cfg;
  if (state === 'paused') return;
  e.flap += dt;
  if (e.phase === 'perch' || e.phase === 'look' || e.phase === 'takeoff') { g.updateMatrixWorld(true); updatePerch(e, dt); if (e.phase !== 'chase') return; }
  if (e.phase === 'wait') {
    if (P.prog / world.total < e.at || !chaseOk() || lurkBusy()) return;   // 하늘·물속 천적은 동시에 안 나옴
    if (P.prog / world.total > 0.82) { e.phase = 'done'; return; }
    e.dist = EAGLE_START;
    const b = eagleBehind(e.dist); g.position.set(b.x, b.s.y + 7, b.z); g.visible = true; sh.visible = true;
    startChase(e);
  }
  if (e.phase === 'done') return;
  const ud = g.userData;
  if (e.phase === 'chase') {
    sh.visible = true;
    for (const w of ud.wings) w.pv.rotation.y = 0;
    if (state === 'falling' || state === 'respawning' || state === 'failed' || state === 'win' || P.arena) { e.phase = 'leave'; e.t = 0; }   // (🎈 공터에 들어가면 날아감)
    else if (state === 'playing' && !P.air && !P.loop && !P.held && !(P.diveT > 0)) {
      const s = S[P.idx], va = P.vx * s.tx + P.vz * s.tz;
      e.t += dt;
      e.dist = clamp(e.dist - (flow + cfg.speed - va) * dt, 0, EAGLE_START + 3);   // 새는 물살보다 조금 빠름 → 그냥 떠가면 따라잡힘
      if (e.dist <= 0.5) {   // 덮침!
        e.phase = 'leave'; e.t = 0; e.hit = true; meet(e.kind, 1.7);   // 📒 닿았을 때만 도감에 등록 (알림이 지나간 뒤에 카드)
        const sg = P.lat > 0 ? -1 : 1;   // 가운데 쪽으로 툭 (벽 없는 길에서 떨어지지 않게)
        P.vx = P.vx * 0.55 + s.nx * sg * 1.6; P.vz = P.vz * 0.55 + s.nz * sg * 1.6;
        Sfx.swoop(); Sfx.bump(); Sfx.quack(1.5); hitFlash(); buzz(160, 255);   // 📳 천적에게 잡힘
        burst(P.x, P.y + 0.5, P.z, 14, 2.4, 0.09, 0.6);
        for (let i = 0; i < 10; i++) spawnDrop(P.x, P.y + 0.7, P.z, (Math.random() - 0.5) * 2.5, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2.5, 0.06, 0.9, toon(cfg.feather));   // 깃털
        const steal = e.kind === 'crow' ? Math.min(10, save.coins || 0) : 0;   // (이번 판에 모은 것과 상관없이 가진 코인에서 10개)
        if (shieldT <= 0) stats.prey++;
        if (shieldT > 0) quietToast(t(cfg.block), 1400);
        else if (steal > 0) {   // 🐦 까마귀: 가진 코인을 10개 훔쳐 감
          save.coins -= steal; stats.coins = Math.max(0, stats.coins - steal); updateCoinsHud(true); persist();
          showToast(t('crowSteal', steal), 1600);
        } else {
          hearts = Math.max(0, hearts - 0.5); updateHeartsHud(true);
          if (hearts <= 0) { P.fallIdx = P.idx; outOfHearts(); }
          else quietToast(t(e.kind === 'crow' ? 'crowHit' : 'eagleHit', hearts), 1500);
        }
      } else if (e.t > cfg.giveup) {   // 따돌림 성공
        e.phase = 'leave'; e.t = 0; Sfx[e.kind](); quietToast(t(cfg.miss), 1500);
      }
    }
    const b = eagleBehind(e.dist), k = e.dist / EAGLE_START;
    const gy = b.s.y + 0.55 + 6.4 * k * k + Math.sin(e.flap * 3) * 0.15;
    // 화면 밖이면 오리 쪽으로 당겨서 화면 가장자리에 보이게 (카메라는 고정된 각도라 '뒤'가 화면 밖일 때가 많음)
    const tgt = eagleTmp.set(b.x, gy, b.z), py = P.y + 0.4;
    for (let f = 1; f > 0.2; f -= 0.08) {
      eagleTmp2.set(P.x + (b.x - P.x) * f, py + (gy - py) * f, P.z + (b.z - P.z) * f).project(camera);
      if (Math.abs(eagleTmp2.x) < 0.82 && eagleTmp2.y < 0.7 && eagleTmp2.y > -0.75) { tgt.set(P.x + (b.x - P.x) * f, py + (gy - py) * f, P.z + (b.z - P.z) * f); break; }
    }
    g.position.x += (tgt.x - g.position.x) * damp(8, dt); g.position.z += (tgt.z - g.position.z) * damp(8, dt);
    g.position.y += (tgt.y - g.position.y) * damp(6, dt);
    const dx = P.x - g.position.x, dz = P.z - g.position.z;
    g.rotation.y = Math.atan2(-dx, -dz);
    ud.body.rotation.x = -0.15 - 0.5 * (1 - k);   // 다가올수록 아래로 내리꽂음
  } else if (e.phase === 'leave') {   // 앞·위로 휙 날아가 사라짐
    e.t += dt;
    const fx = -Math.sin(g.rotation.y), fz = -Math.cos(g.rotation.y);
    g.position.x += fx * 11 * dt; g.position.z += fz * 11 * dt; g.position.y += (2 + e.t * 6) * dt;
    ud.body.rotation.x += (0.35 - ud.body.rotation.x) * damp(4, dt);
    if (e.t > 2.4) { e.phase = 'done'; g.visible = false; sh.visible = false; return; }
  }
  const tuck = e.phase === 'chase' && e.dist < 3 ? 0.35 : 1;   // 내리꽂을 땐 날개를 접듯이
  for (const w of ud.wings) w.pv.rotation.z = w.sx * (Math.sin(e.flap * (e.kind === 'crow' ? 14 : 11)) * 0.6 * tuck + (tuck < 1 ? 0.45 : 0.05));
  const si = nearestIdx(g.position.x, g.position.z, P.idx), ss = S[si], hgt = Math.max(0, g.position.y - ss.y);
  sh.position.set(g.position.x, ss.y + 0.06, g.position.z);
  const shs = clamp(2.6 - hgt * 0.22, 0.8, 2.4), wingOpen = 0.78 + 0.22 * Math.cos(e.flap * (e.kind === 'crow' ? 14 : 11)) * tuck;   // 날개를 접으면 그림자도 좁아짐
  sh.scale.set(shs * 1.6 * wingOpen, shs, 1); sh.rotation.set(-Math.PI / 2, g.rotation.y, 0); sh.material = birdShadowMat;
}

// 🫧 물속 천적: 🐟 메기(레벨 12~) · 🐊 악어(38~)
//   이야기: 뒤에서 물속 그림자가 스르륵 헤엄쳐 다가옴 → 오리가 천천히 가면 물을 박차고 튀어올라 한 대 치고(하트 -½, 방패면 막음)
//           → 앞쪽 물속으로 첨벙 들어가 사라짐. 빨리 헤엄쳐 따돌리면 그림자가 가라앉으며 사라짐
const LURK_CHANCE = 0.6, LURK_START = 6.5, LURK_LEAP_T = 0.75;   // 쫓기 시작하는 거리 (예전 9 → 바짝 붙어서 긴장감 있게)
const LURK = {
  catfish: { from: 12, speed: 2.2, len: 1.6, giveup: 6.5, sc: 0.95 },
  croc:    { from: 38, speed: 2.5, len: 2.4, giveup: 6.0, sc: 0.85 },
};
let lurker = null;
// 물속 그림자 무늬: 위에서 내려다본 천적 모양 (머리가 그림 위쪽). 물속이라 흐릿하게 번짐
//   64×128 그림 둘레에 LURK_PAD 만큼 여백을 둬서 번진 가장자리가 그림 끝에서 잘리지 않게
const LURK_PAD = 16, LURK_TW = 64 + LURK_PAD * 2, LURK_TH = 128 + LURK_PAD * 2;
const lurkTexCache = {};
function lurkShadowTex(kind) {
  if (lurkTexCache[kind]) return lurkTexCache[kind];
  return (lurkTexCache[kind] = canvasTex(LURK_TW, LURK_TH, g => {
    g.translate(LURK_PAD, LURK_PAD);
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round';
    if ('filter' in g) g.filter = 'blur(5px)'; else { g.shadowColor = '#fff'; g.shadowBlur = 14; }
    const ell = (x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); };
    const poly = pts => { g.beginPath(); pts.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
    if (kind === 'catfish') {   // 넓적한 머리 → 가늘어지는 몸 → 꼬리지느러미, 양옆 수염과 가슴지느러미
      ell(32, 26, 15, 14);
      poly([[18, 30], [46, 30], [36, 98], [28, 98]]);
      poly([[32, 92], [44, 122], [32, 114], [20, 122]]);
      ell(15, 44, 8, 4, 0.7); ell(49, 44, 8, 4, -0.7);
      g.lineWidth = 1.6;
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(32 + sx * 10, 16); g.quadraticCurveTo(32 + sx * 24, 14, 32 + sx * 28, 30); g.stroke(); g.beginPath(); g.moveTo(32 + sx * 8, 13); g.quadraticCurveTo(32 + sx * 18, 4, 32 + sx * 24, 8); g.stroke(); }
    } else {   // 악어: 긴 주둥이 + 머리 + 몸통 + 다리 넷 + 길게 가늘어지는 꼬리
      poly([[27, 6], [37, 6], [40, 30], [24, 30]]);
      ell(32, 34, 10, 8);
      ell(32, 62, 12, 24);
      ell(17, 48, 7, 4, -0.5); ell(47, 48, 7, 4, 0.5); ell(17, 78, 7, 4, 0.5); ell(47, 78, 7, 4, -0.5);
      poly([[23, 78], [41, 78], [33, 126], [31, 126]]);
    }
  }));
}
function makeLurker(kind) {   // 얼굴은 로컬 -z 쪽 (새들과 같음)
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  let tail = null;
  if (kind === 'catfish') {   // 🐟 메기: 넓적한 머리 + 긴 수염 + 꼬리지느러미
    const skin = toon(0x6b6650), belly = toon(0xcfc6a2), dark = toon(0x3e3a2c);
    addOutlined(body, sph, skin, V(0, 0, 0.05), V(0.36, 0.27, 0.85));
    addOutlined(body, sph, belly, V(0, -0.1, 0), V(0.3, 0.16, 0.7), false);
    addOutlined(body, sph, skin, V(0, 0.02, -0.62), V(0.44, 0.24, 0.38));   // 넓적한 머리
    const mouth = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0x2a1a14 })); mouth.scale.set(0.3, 0.07, 0.08); mouth.position.set(0, -0.06, -0.97); body.add(mouth);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0xf2e6a0 })); eye.scale.setScalar(0.06); eye.position.set(sx * 0.27, 0.12, -0.78); body.add(eye);
      const pu = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0x111111 })); pu.scale.setScalar(0.032); pu.position.set(sx * 0.29, 0.13, -0.82); body.add(pu);
      for (const k of [0, 1]) {   // 수염 (긴 것·짧은 것)
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.006, k ? 0.45 : 0.75, 5), dark);
        wh.geometry.translate(0, -(k ? 0.45 : 0.75) / 2, 0); wh.position.set(sx * 0.18, -0.04 - k * 0.04, -0.93);
        wh.rotation.set(-1.2 + k * 0.3, 0, sx * (1.1 + k * 0.35)); body.add(wh);
      }
    }
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 5), dark); dorsal.position.set(0, 0.32, -0.1); dorsal.rotation.x = 0.5; body.add(dorsal);
    tail = new THREE.Group(); tail.position.set(0, 0, 0.82); body.add(tail);
    addOutlined(tail, sph, skin, V(0, 0, 0.15), V(0.16, 0.18, 0.28));
    addOutlined(tail, sph, dark, V(0, 0, 0.45), V(0.04, 0.3, 0.22));   // 꼬리지느러미
  } else {   // 🐊 악어: 긴 주둥이 + 하얀 이빨 + 등 돌기 + 긴 꼬리
    const skin = toon(0x4f7a3a), dark = toon(0x355a26), belly = toon(0xd8d49a), tooth = toon(0xffffff);
    addOutlined(body, sph, skin, V(0, 0, 0.1), V(0.4, 0.25, 1.0));
    addOutlined(body, sph, belly, V(0, -0.11, 0.05), V(0.33, 0.12, 0.85), false);
    addOutlined(body, sph, skin, V(0, 0.02, -0.9), V(0.3, 0.2, 0.32));   // 머리
    addOutlined(body, sph, skin, V(0, -0.02, -1.35), V(0.2, 0.11, 0.52));   // 긴 주둥이
    for (let k = 0; k < 5; k++) for (const sx of [-1, 1]) {   // 이빨
      const th = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 4), tooth); th.rotation.x = Math.PI; th.position.set(sx * (0.17 - k * 0.012), -0.1, -1.05 - k * 0.15); body.add(th);
    }
    for (const sx of [-1, 1]) {
      addOutlined(body, sph, skin, V(sx * 0.14, 0.2, -0.95), V(0.09, 0.08, 0.1));   // 눈두덩
      const eye = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0xffd23b })); eye.scale.setScalar(0.05); eye.position.set(sx * 0.15, 0.25, -1.0); body.add(eye);
      const pu = new THREE.Mesh(sphLow, new THREE.MeshBasicMaterial({ color: 0x111111 })); pu.scale.set(0.012, 0.045, 0.02); pu.position.set(sx * 0.155, 0.25, -1.045); body.add(pu);
      for (const fz of [-0.5, 0.55]) { const lg = addOutlined(body, sph, dark, V(sx * 0.42, -0.14, fz), V(0.16, 0.08, 0.13)); lg.rotation.y = sx * 0.3; }   // 다리
    }
    for (let k = 0; k < 6; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 4), dark); sp.position.set(0, 0.26 - k * 0.01, -0.45 + k * 0.22); body.add(sp); }   // 등 돌기
    tail = new THREE.Group(); tail.position.set(0, 0, 1.0); body.add(tail);
    const tl = addOutlined(tail, new THREE.ConeGeometry(1, 1, 8), skin, V(0, 0, 0.55), V(0.22, 1.2, 0.16)); tl.rotation.x = Math.PI / 2;
  }
  // 물속 그림자: 길쭉한 짙은 그림자 (헤엄칠 때 보이는 건 이것뿐)
  const shMat = new THREE.MeshBasicMaterial({ map: lurkShadowTex(kind), color: 0x0a2440, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const shGeo = new THREE.PlaneGeometry(1, 1, 1, 16);   // 세로로 잘게 나눠서 몸을 S자로 휠 수 있게
  shGeo.userData.base = Float32Array.from(shGeo.attributes.position.array);
  const shadow = new THREE.Mesh(shGeo, shMat); shadow.renderOrder = 3;
  g.userData = { body, tail, shadow, sc: LURK[kind].sc };
  g.scale.setScalar(g.userData.sc);
  return g;
}
// 🐟 물속 그림자가 헤엄치는 몸짓: 머리(판 위쪽 +y)에서 꼬리(-y)로 물결이 흘러가며 꼬리 쪽일수록 크게 휨
function lurkSwimBend(sh, swim, amp) {
  const pos = sh.geometry.attributes.position, base = sh.geometry.userData.base;
  if (!base) return;
  for (let v = 0; v < pos.count; v++) {
    const y = base[v * 3 + 1], u = 0.5 - y;   // 0 = 머리 끝, 1 = 꼬리 끝
    const bend = Math.sin(swim * 7 - u * 5.5) * amp * (0.15 + u * u * 1.6);
    pos.array[v * 3] = base[v * 3] + bend;
  }
  pos.needsUpdate = true;
}
// 그림자 판을 물 표면에 딱 붙임: 코너에선 물이 옆으로 기울고(bank), 내리막에선 앞뒤로 기울어서
// 평평한 판이면 한쪽 끝이 물속으로 파묻혀 잘려 보였음 → 표면 기울기대로 판을 눕힘
const lurkM4 = new THREE.Matrix4(), lurkX = new THREE.Vector3(), lurkY = new THREE.Vector3(), lurkZ = new THREE.Vector3();
function lurkOrient(sh, yaw, S, i) {
  const s = S[i], a = S[Math.max(0, i - 2)], b = S[Math.min(S.length - 1, i + 2)];
  const gs = (b.y - a.y) / Math.max(0.25, Math.hypot(b.x - a.x, b.z - a.z)), gb = s.bank || 0;   // 앞뒤 기울기, 옆 기울기
  lurkZ.set(-(gb * s.nx + gs * s.tx), 1, -(gb * s.nz + gs * s.tz)).normalize();   // 물 표면의 위쪽 방향
  lurkX.set(Math.cos(yaw), 0, -Math.sin(yaw)); lurkX.addScaledVector(lurkZ, -lurkX.dot(lurkZ)).normalize();
  lurkY.crossVectors(lurkZ, lurkX);
  sh.quaternion.setFromRotationMatrix(lurkM4.makeBasis(lurkX, lurkY, lurkZ));
}
function resetLurker() {   // 판 시작마다: 이번 판에 나올지, 어떤 천적인지, 코스 어디쯤에서 나올지
  if (lurker) { world.group.remove(lurker.g); world.group.remove(lurker.g.userData.shadow); lurker = null; }
  const n = levelIdx + 1;
  const mustCome = world && world.missions && world.missions.some(m => m.id === 'prey');   // 🦅 '천적에게 안 잡히기' 미션이면 꼭 나옴
  if (!world || world.raceK || world.coinRace || world.waveRace || world.frozen || (!mustCome && Math.random() > LURK_CHANCE)) return;
  let kinds = Object.keys(LURK).filter(k => n >= LURK[k].from);
  if (world.biome === 'snow') kinds = kinds.filter(k => k === 'catfish');   // ❄️ 눈 덮인 곳엔 메기만
  if (!kinds.length) return;
  // 나올 자리: 쫓아오는 동안 지나갈 물길(앞 LURK_AHEAD)에 점프대·끊긴 길이 없는 곳. 정한 자리 뒤에서 찾고, 없으면 앞쪽에서, 그래도 없으면 이번 판엔 안 나옴
  const S = world.samples, N = S.length, at = 0.25 + Math.random() * 0.45;
  const i0 = Math.max(0, S.findIndex(q => q.d >= at * world.total));
  let startI = -1;
  for (let i = i0; i < N * 0.78 && startI < 0; i += 3) if (lurkClear(i, LURK_AHEAD)) startI = i;
  for (let i = Math.round(N * 0.15); i < i0 && startI < 0; i += 3) if (lurkClear(i, LURK_AHEAD)) startI = i;
  if (startI < 0) return;
  const kind = kinds[Math.floor(Math.random() * kinds.length)], g = makeLurker(kind);
  g.visible = false; world.group.add(g); world.group.add(g.userData.shadow);
  lurker = { kind, cfg: LURK[kind], g, phase: 'wait', startI, dist: LURK_START, t: 0, swim: 0, alpha: 0, yaw: 0 };
}
// 물속 천적이 쫓아오는 중인지 (하늘 천적과 동시에 안 나오게)
function lurkBusy() { return !!lurker && (lurker.phase === 'stalk' || lurker.phase === 'leap' || lurker.phase === 'dive' || lurker.phase === 'sink'); }
// 물속 그림자가 다닐 수 없는 곳 (물이 끊기거나, 물길이 아닌 곳)
const lurkBad = q => q.gap || q.ramp || q.cliff || q.loopZone || q.rail || q.fall || q.slide || q.lift || q.pool || q.stone || q.fork || q.epi || q.jet || q.wz || q.gt;
const LURK_AHEAD = 100;   // 쫓아오는 동안(최대 6.5초) 오리가 갈 거리 ≈ 25 → 이만큼 앞까지 점프대·끊긴 길이 없어야 시작
function lurkClear(i, ahead) {
  const S = world.samples;
  if (i - 44 < 0 || i + ahead >= S.length) return false;
  for (let k = i - 44; k <= i + ahead; k++) if (lurkBad(S[k])) return false;
  return true;
}
function lurkOk() {   // 지금 다가오기 시작해도 되는지: 오리 앞뒤가 평범한 물길이고, 새가 나와 있지 않을 때
  if (!chaseOk() || (eagle && (eagle.phase === 'chase' || eagle.phase === 'takeoff' || eagle.phase === 'look' || eagle.phase === 'leave'))) return false;
  return lurkClear(P.idx, 30);
}
function lurkerHit(L) {   // 💥 튀어오른 천적에게 한 대 맞음
  L.hit = true; meet(L.kind, 1.7);   // 📒 닿았을 때만 도감에 등록 (공터 천적도 여기로)
  const s = world.samples[P.idx], sg = P.lat > 0 ? -1 : 1;   // 가운데 쪽으로 툭 (벽 없는 길에서 떨어지지 않게)
  P.vx = P.vx * 0.5 + s.nx * sg * 1.5; P.vz = P.vz * 0.5 + s.nz * sg * 1.5; P.boostT = 0;
  Sfx.bump(); Sfx.quack(1.6); hitFlash(); buzz(180, 255);   // 📳 물속 천적에게 한 대
  burst(P.x, P.y + 0.4, P.z, 20, 2.8, 0.1, 0.65);
  if (shieldT > 0) { quietToast(t('lurkBlock'), 1400); return; }
  stats.prey++;
  hearts = Math.max(0, hearts - 0.5); updateHeartsHud(true);
  if (hearts <= 0) { P.fallIdx = P.idx; outOfHearts(); }
  else quietToast(t('lurkHit', L.kind, hearts), 1600);
}
function updateLurker(dt) {
  const L = lurker;
  if (!L || !world || state === 'paused' || L.phase === 'done') return;
  const g = L.g, ud = g.userData, sh = ud.shadow, S = world.samples, flow = LEVELS[levelIdx].flow, cfg = L.cfg;
  L.swim += dt;
  if (L.phase === 'wait') {
    if (state !== 'playing') return;
    if (P.prog / world.total > 0.82) { L.phase = 'done'; return; }
    if (P.idx < L.startI || !lurkOk()) return;
    if (!lurkClear(P.idx, LURK_AHEAD * 0.7)) return;   // 늦게 시작하게 됐는데 바로 앞에 점프대가 있으면 그 뒤로 미룸
    L.phase = 'stalk'; L.t = 0; L.dist = LURK_START; L.alpha = 0; sh.visible = false;
    Sfx.lurk(); showToast(t('lurkWarn'), 1800);   // (📒 도감은 실제로 튀어올라 닿았을 때 등록: lurkerHit)
  }
  if (L.phase === 'stalk' || L.phase === 'sink') {   // 🫧 물속 그림자가 오리 뒤를 따라 헤엄침
    if (L.phase === 'stalk') {
      if (state === 'falling' || state === 'respawning' || state === 'failed' || state === 'win' || state === 'outro') { L.phase = 'sink'; L.t = 0; }
      else if (P.air || P.loop || P.cart || P.arena || S.slice(P.idx, P.idx + 16).some(lurkBad)) { L.phase = 'sink'; L.t = 0; L.quick = true; }   // 바로 앞에 점프대·끊긴 길: 물이 없는 곳까지는 못 따라옴 → 조용히 가라앉음
      else if (state === 'playing' && !P.held && !(P.diveT > 0)) {
        const s = S[P.idx], va = P.vx * s.tx + P.vz * s.tz;
        L.t += dt;
        L.dist = clamp(L.dist - (flow + cfg.speed - va) * dt, 0, LURK_START + 1.5);   // 물살보다 조금 빠름 → 그냥 떠가면 따라잡힘 (힘껏 달아나도 멀리 떨어지지 않고 바로 뒤에서 따라옴)
        if (L.dist <= 1.3) {   // 🐊 물을 박차고 튀어오름!
          L.phase = 'leap'; L.t = 0; L.hit = false;
          L.from = new THREE.Vector3(sh.position.x, s.y - 0.55, sh.position.z);
          g.visible = true; Sfx.chomp(); Sfx.splash(0.5);
          burst(L.from.x, s.y + 0.1, L.from.z, 24, 3.2, 0.1, 0.7);
          spawnRipple(L.from.x, s.y, L.from.z, 1.6);
        } else if (L.t > cfg.giveup) { L.phase = 'sink'; L.t = 0; quietToast(t('lurkMiss'), 1500); }
      }
      L.alpha += (0.78 - L.alpha) * damp(2.5, dt);
    } else {   // 따돌림: 그림자가 깊이 가라앉으며 사라짐
      L.t += dt; L.dist += 1.5 * dt;
      L.alpha = Math.max(0, L.alpha - dt * (L.quick ? 2.5 : 0.8));
      if (L.alpha <= 0.01) { L.phase = 'done'; sh.visible = false; return; }
    }
    if (L.phase === 'stalk' || L.phase === 'sink') {
      // 오리 뒤로 물길을 따라 L.dist 만큼 떨어진 곳. 화면 밖이면 (카메라가 고정이라 뒤쪽이 화면 밖일 때가 많음)
      // 직선으로 당기지 않고 물길을 따라 거리만 줄여서 → 코너에서도 그림자가 늘 물길 위로만 다님
      const wig = Math.sin(L.swim * 3.2) * 0.22, len = cfg.len * ud.sc * 1.3;
      let s = S[P.idx], x = P.x, z = P.z, lat = 0, si = P.idx;
      const hk = Math.max(1, Math.round(len * 0.5 / 0.25));   // 몸 길이 절반만큼의 샘플 수
      for (let f = 1; f > 0.2; f -= 0.08) {
        si = Math.max(0, P.idx - Math.round(L.dist * f / 0.25)); s = S[si];
        // 몸이 물길 밖으로 삐져나오지 않게. 코너에선 곧은 그림자의 머리·꼬리가 바깥쪽으로 더 나가므로 (활꼴 높이 L²/8R) 그만큼 더 안쪽으로
        const sa = S[Math.max(0, si - hk)], sb = S[Math.min(S.length - 1, si + hk)];
        const bend = Math.abs(Math.atan2(sa.tx * sb.tz - sa.tz * sb.tx, sa.tx * sb.tx + sa.tz * sb.tz)) / Math.max(0.25, (Math.min(S.length - 1, si + hk) - Math.max(0, si - hk)) * 0.25);
        const room = Math.max(0, s.w - len * 0.28 - 0.15 - len * len * bend / 8);
        lat = clamp(P.lat * 0.7 + wig, -room, room);
        x = s.x + s.nx * lat; z = s.z + s.nz * lat;
        eagleTmp2.set(x, s.y, z).project(camera);
        if (Math.abs(eagleTmp2.x) < 0.85 && eagleTmp2.y < 0.75 && eagleTmp2.y > -0.8) break;
      }
      if (!sh.visible) { sh.position.set(x, s.y, z); L.yaw = Math.atan2(-s.tx, -s.tz); }   // 처음 나타날 땐 그 자리에서
      sh.visible = true;
      sh.position.x += (x - sh.position.x) * damp(10, dt); sh.position.z += (z - sh.position.z) * damp(10, dt); sh.position.y = s.y + (s.bank || 0) * lat + 0.06;
      let dyaw = Math.atan2(-s.tx, -s.tz) - L.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw)); L.yaw += dyaw * damp(6, dt);   // 물길이 휘는 대로 몸을 부드럽게 돌림
      lurkOrient(sh, L.yaw + Math.sin(L.swim * 3.2 + 1) * 0.06, S, si);   // 코너에서 기운 물 표면에 맞춰 눕힘
      lurkSwimBend(sh, L.swim, L.kind === 'croc' ? 0.13 : 0.17);   // 🐟 꼬리를 좌우로 흔들며 헤엄 (머리는 덜, 꼬리는 크게)
      sh.scale.set(len * 0.5 * (LURK_TW / 64) * (1 + Math.sin(L.swim * 6.4) * 0.04), len * (LURK_TH / 128), 1);
      if (lurkBad(s)) L.alpha = 0;   // 그림자 자리가 물이 없는 곳(점프대 뒤 끊긴 길 등)이면 안 보이게
      sh.material.opacity = L.alpha * (0.85 + Math.sin(L.swim * 5) * 0.15);
      if (L.phase === 'stalk' && Math.random() < dt * 6) spawnDrop(sh.position.x + (Math.random() - 0.5) * 0.4, s.y + 0.05, sh.position.z + (Math.random() - 0.5) * 0.4, 0, 0.5 + Math.random() * 0.4, 0, 0.035, 0.3);   // 보글보글 거품
      if (L.phase === 'stalk' && Math.random() < dt * 1.5) spawnRipple(sh.position.x, s.y, sh.position.z, 0.8);
    }
    return;
  }
  if (L.phase === 'leap') {   // 🐊 오리 뒤에서 튀어올라 오리 위를 지나며 한 대 치고 → 앞쪽 물속으로
    L.t += dt;
    const u = Math.min(1, L.t / LURK_LEAP_T), s = S[P.idx];
    const to = eagleTmp.set(P.x + s.tx * 1.6, s.y - 0.4, P.z + s.tz * 1.6);
    const x = L.from.x + (to.x - L.from.x) * u, z = L.from.z + (to.z - L.from.z) * u;
    const y = L.from.y + (to.y - L.from.y) * u + Math.sin(Math.PI * u) * 1.75;
    g.position.set(x, y, z);
    g.rotation.y = Math.atan2(-(to.x - L.from.x), -(to.z - L.from.z));
    ud.body.rotation.x = 0.9 * (0.5 - u) * 2;   // 코를 들고 솟았다가 → 코부터 내리꽂음
    if (ud.tail) ud.tail.rotation.y = Math.sin(L.swim * 14) * 0.5;
    sh.material.opacity = Math.max(0, L.alpha * (1 - u * 2));
    if (Math.random() < dt * 40) spawnDrop(x, y, z, (Math.random() - 0.5) * 1.5, Math.random() * 1.2, (Math.random() - 0.5) * 1.5, 0.06, 0.45);   // 몸에서 떨어지는 물방울
    if (!L.hit && u >= 0.45) {
      if (state === 'playing' && !P.air && Math.hypot(P.x - x, P.z - z) < 2.2) lurkerHit(L);
      else L.hit = true;   // 그사이 점프·추락 등으로 비켜났으면 헛침
    }
    if (u >= 1) {
      L.phase = 'dive'; L.t = 0;
      Sfx.splash(0.55); burst(x, s.y + 0.1, z, 20, 2.6, 0.1, 0.6); spawnRipple(x, s.y, z, 1.8);
    }
    return;
  }
  if (L.phase === 'dive') {   // 첨벙! 물속으로 쏙 들어가 사라짐
    L.t += dt;
    g.position.y -= (1.6 + L.t * 4) * dt;
    ud.body.rotation.x += (-1.1 - ud.body.rotation.x) * damp(6, dt);
    if (L.t > 0.55) { L.phase = 'done'; g.visible = false; sh.visible = false; }
  }
}

let iceberg = null, iceT = 6;
const iceOutlineMat = new THREE.MeshBasicMaterial({ color: 0x1d4f78, side: THREE.BackSide });
const iceShadowMat = new THREE.MeshBasicMaterial({ map: blobTex, color: 0x4a6a90, transparent: true, opacity: 0.85, depthWrite: false });
const ICE_TOP = new THREE.Color(0xf4fcff), ICE_SIDE = new THREE.Color(0x8cc6ec), ICE_LOW = new THREE.Color(0x3a84c2);
function shadeIce(geo) {   // 면마다 색: 위를 보는 면은 하얗게, 옆은 하늘색, 아래쪽은 짙은 파랑 (면 방향에 살짝 무늬도)
  const pos = geo.attributes.position, n = pos.count, col = new Float32Array(n * 3), c = new THREE.Color();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  for (let f = 0; f < n; f += 3) {
    a.fromBufferAttribute(pos, f); b.fromBufferAttribute(pos, f + 1); d.fromBufferAttribute(pos, f + 2);
    const ny = b.clone().sub(a).cross(d.clone().sub(a)).normalize().y;
    if (ny > 0.35) c.copy(ICE_SIDE).lerp(ICE_TOP, Math.min(1, (ny - 0.35) / 0.4));
    else c.copy(ICE_LOW).lerp(ICE_SIDE, Math.max(0, (ny + 0.6) / 0.95));
    if ((f / 3) % 2) c.multiplyScalar(0.93);   // 이웃한 면끼리 살짝 다르게 → 각진 얼음 느낌
    for (let k = 0; k < 3; k++) { col[(f + k) * 3] = c.r; col[(f + k) * 3 + 1] = c.g; col[(f + k) * 3 + 2] = c.b; }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
function makeIceberg() {
  // 🧊 눈 덮인 하얀 물길에서도 잘 보이게: 면마다 밝고 어두운 파랑 음영 + 짙은 파랑 윤곽선 + 물 위 그림자
  const g = new THREE.Group();
  const part = (geo, color, pos, scl, rot) => {
    shadeIce(geo);
    const m = new THREE.Mesh(geo, toon(color, { flatShading: true, vertexColors: true })); m.position.copy(pos); if (scl) m.scale.copy(scl); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); g.add(m);
    const o = new THREE.Mesh(geo, iceOutlineMat); o.scale.setScalar(1.12); m.add(o);   // 윤곽선
    return m;
  };
  part(new THREE.IcosahedronGeometry(0.55, 0), 0xffffff, V(0, 0.18, 0), V(1.1, 0.85, 1));
  part(new THREE.OctahedronGeometry(0.3, 0), 0xffffff, V(0.1, 0.62, 0.05), null, [0.3, 0.5, 0.2]);
  part(new THREE.IcosahedronGeometry(0.42, 0), 0xffffff, V(-0.3, 0.05, -0.15));
  const sh = new THREE.Mesh(blobGeo, iceShadowMat); sh.rotation.x = -Math.PI / 2; sh.scale.setScalar(1.9); sh.position.y = 0.03; g.add(sh);   // 물 위 그림자
  return g;
}
// 🪵🪨 레벨 4~50: 빙산처럼 뒤에서 통나무·바위가 데굴데굴 굴러옴 (부딪히면 하트는 안 잃고 앞으로 밀려남)
const ROLL_FROM = 4;
const PINCH_T = 0.7;   // 🦀 꽃게 꼬집기 길이(초)
const BUMP_T = 0.55;   // 🪵 낮은 통나무 엉덩방아 길이(초)
const rollerShadowMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.7, depthWrite: false });
function makeRoller(kind, len) {
  const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin);   // spin: 바위는 굴러가는 방향(로컬 x축)으로 회전, 통나무는 물결에 갸우뚱
  if (kind === 'log') {   // 🪵 물에 반쯤 잠겨 떠내려오는 통나무 (길이 = 물길 폭의 약 1/3)
    const R = 0.28, L = len || 1.1;
    const log = addOutlined(spin, new THREE.CylinderGeometry(1, 1, 1, 14), toon(0x8a5a32), V(0, 0, 0), V(R, L, R), true, 0.03);
    log.rotation.z = Math.PI / 2;   // 로컬 x 방향으로 눕힘
    for (const e of [-1, 1]) {   // 나이테 단면
      const cap = new THREE.Mesh(new THREE.CircleGeometry(R * 0.92, 14), toon(0xe8c38e, { side: THREE.DoubleSide })); cap.position.x = e * (L / 2 + 0.003); cap.rotation.y = Math.PI / 2; spin.add(cap);
      const ring = new THREE.Mesh(new THREE.RingGeometry(R * 0.38, R * 0.48, 14), new THREE.MeshBasicMaterial({ color: 0xb98a55, side: THREE.DoubleSide })); ring.position.x = e * (L / 2 + 0.006); ring.rotation.y = Math.PI / 2; spin.add(ring);
    }
    const leaf = new THREE.Mesh(sphLow, toon(0x7fd17a)); leaf.scale.set(0.16, 0.05, 0.1); leaf.position.set(L * 0.18, R * 0.95, 0); spin.add(leaf);   // 위에 얹힌 풀잎
    spin.position.y = R * 0.3; g.userData = { spin, R, L, float: true };   // 반쯤 물에 잠김
  } else {
    // 🪨 물에 반쯤 잠겨 떠내려오는 돌 (예전 굴러오던 바위의 약 2/3 크기)
    const R = 0.29;
    const rock = addOutlined(spin, new THREE.DodecahedronGeometry(1, 0), toon(0x9a9186, { flatShading: true }), V(0, 0, 0), V(R, R * 0.85, R), true, 0.03);
    const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), toon(0x7fbf6a, { flatShading: true })); moss.scale.set(R * 0.6, R * 0.3, R * 0.55); moss.position.set(0.02, R * 0.68, 0.02); spin.add(moss);   // 위에 이끼 한 점
    const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), toon(0x7d746b, { flatShading: true })); chip.scale.setScalar(R * 0.4); chip.position.set(-R * 0.65, -R * 0.1, R * 0.5); spin.add(chip);
    spin.position.y = R * 0.35; g.userData = { spin, R, L: R * 2, hitR: R + 0.06, float: true };   // 반쯤 물에 잠김
  }
  const sh = new THREE.Mesh(blobGeo, rollerShadowMat); sh.rotation.x = -Math.PI / 2; sh.scale.setScalar(kind === 'log' ? 1.6 : 1.0); sh.position.y = 0.03; g.add(sh);
  return g;
}
const ICE_SPEED = 0.8;   // 빙산·통나무·돌이 떠내려오는 빠르기 (예전의 80%)
function updateIcebergs(dt) {
  if (!world || world.raceK || world.coinRace || world.frozen) return;   // (❄️ 언 물길엔 떠내려오는 통나무·빙산 없음)
  const n = levelIdx + 1, kindAt = n >= 51 ? (world.biome === 'snow' ? 'ice' : null) : n >= ROLL_FROM ? 'roll' : null;
  if (!kindAt) return;
  const S = world.samples;
  if (!iceberg) {
    if (state !== 'playing' || P.cart || P.loop || P.bm || P.fn || P.arena) return;   // 🚃 기차·루프 타는 중·🎈 공터 안에선 안 옴
    iceT -= dt;
    if (iceT > 0) return;
    iceT = kindAt === 'ice' ? 7 + Math.random() * 7 : 10 + Math.random() * 8;   // 낮은 레벨은 조금 더 드물게
    const startI = P.idx - 44, endI = P.idx + 110;   // (느려진 만큼 따라잡는 데 더 오래 걸려서 앞쪽도 더 길게 확인)
    if (startI < 5 || endI >= S.length - 10) return;
    for (let i = startI; i < endI; i++) if (S[i].gap || S[i].ramp || S[i].fork || S[i].stone || S[i].rail || S[i].loopZone || S[i].wz || S[i].gt) return;   // 끊어진 곳·갈림길·기차 레일·루프가 있으면 이번엔 안 옴
    const kind = kindAt === 'ice' ? 'ice' : Math.random() < 0.55 ? 'log' : 'rock';
    const g = kind === 'ice' ? makeIceberg() : makeRoller(kind, Math.max(0.8, S[P.idx].w * 2 / 3)); world.group.add(g);
    const lane = [-0.55, 0, 0.55][Math.floor(Math.random() * 3)];
    iceberg = { g, kind, d: S[startI].d, idx: startI, lane, v: ICE_SPEED * (kind === 'ice' ? LEVELS[levelIdx].flow * 2.3 + 2 : LEVELS[levelIdx].flow * 1.9 + 1.3), warned: false, hit: false, spin: (Math.random() - 0.5) * 2, roll: 0, yaw: (Math.random() - 0.5) * 0.8, ph: Math.random() * 6 };
    return;
  }
  const B = iceberg;
  if (state === 'playing' || state === 'falling' || state === 'respawning') B.d += B.v * dt;
  let i = B.idx; while (i < S.length - 1 && S[i + 1].d <= B.d) i++; B.idx = i;
  if (S[i].rail || S[i].gap || S[i].loopZone) {   // 물길이 끝나는 곳(기차 레일 등)에 닿으면 첨벙 하고 사라짐
    burst(B.g.position.x, B.g.position.y + 0.2, B.g.position.z, 14, 2.2, 0.08, 0.5);
    world.group.remove(B.g); iceberg = null; return;
  }
  const s = S[i], s2 = S[Math.min(S.length - 1, i + 1)], fr = clamp((B.d - s.d) / ((s2.d - s.d) || 1), 0, 1);
  // 🔀 갈림길: 가운데 섬을 뚫고 지나가지 않게, 섬 앞에서부터 한쪽 물길(오리가 있는 쪽) 가운데로 비켜 감
  let latGoal = B.lane * s.w;
  for (let k = i; k < Math.min(S.length, i + 20); k++) {
    const q = S[k];
    if (q.ih > 0.02) {
      if (!B.fs) B.fs = Math.abs((B.lat ?? latGoal) - q.ic) > 0.2 ? Math.sign((B.lat ?? latGoal) - q.ic) : (P.lat - q.ic >= 0 ? 1 : -1);
      const ih = Math.max(q.ih, S[Math.min(S.length - 1, k + 8)].ih);   // 섬이 넓어지는 만큼 미리
      latGoal = B.fs > 0 ? (q.ic + ih + q.w) / 2 : (q.ic - ih - q.w) / 2;
      break;
    }
  }
  if (!S[i].ih && B.fs && !S.slice(i, i + 20).some(q => q.ih > 0.02)) B.fs = 0;   // 갈림길을 지나면 다시 원래 줄로
  B.lat = B.lat === undefined ? latGoal : B.lat + (latGoal - B.lat) * damp(4, dt);
  const lat = B.lat, x = lerp(s.x, s2.x, fr) + s.nx * lat, z = lerp(s.z, s2.z, fr) + s.nz * lat;
  // 🪵🪨 물길의 장애물(막는 통나무·바위·낮은 통나무)을 만나면 그 위로 타고 넘어감 (예전엔 그냥 뚫고 지나갔음)
  const half = B.kind === 'log' ? B.g.userData.L / 2 : B.kind === 'ice' ? 0.55 : 0.3, REACH = B.kind === 'ice' ? 1.1 : 0.85;
  let lift = 0, liftSlope = 0;
  for (const L of world.bumpLogs ? world.logs.concat(world.bumpLogs) : world.logs) {
    const dd = B.d - S[L.idx].d;
    if (Math.abs(dd) >= REACH) continue;
    const ov = Math.min(L.hi, lat + half) - Math.max(L.lo, lat - half);   // 옆으로 겹치는 만큼 (조금만 걸치면 조금만 올라감)
    if (ov <= 0) continue;
    const H = (L.top || 0.3) * clamp(ov / 0.35, 0, 1), k = Math.PI / 2 / REACH, c = Math.cos(k * dd), h = H * c * c;
    if (h > lift) { lift = h; liftSlope = -H * k * Math.sin(2 * k * dd); }
  }
  B.lift = (B.lift || 0) + (lift - (B.lift || 0)) * damp(14, dt);   // 살짝 부드럽게
  B.tilt = (B.tilt || 0) + (-Math.atan(liftSlope) * 0.8 - (B.tilt || 0)) * damp(10, dt);   // 오를 땐 앞이 들리고, 내려갈 땐 앞으로 숙임
  const y = lerp(s.y, s2.y, fr) + dipY(s, lat) + B.lift;   // (⤵️ 꺼진 물길을 따라)
  const ice = B.kind === 'ice', moving = state === 'playing' || state === 'falling' || state === 'respawning';
  if (ice) { B.g.position.set(x, y + Math.sin(elapsed * 6) * 0.03, z); B.g.rotation.y += B.spin * dt; B.g.rotation.x = B.tilt; }
  else {   // 🪵🪨 물살에 실려 둥실둥실 떠내려옴: 천천히 빙그르 돌고, 위아래로 출렁, 좌우로 갸우뚱 (돌은 더 빨리 뱅글)
    const u = B.g.userData, rock = B.kind === 'rock';
    if (moving) B.yaw += B.spin * (rock ? 0.9 : 0.35) * dt;
    B.g.rotation.y = Math.atan2(s.tx, s.tz) + B.yaw;
    u.spin.rotation.x = Math.sin(elapsed * 2.2 + B.ph) * (rock ? 0.2 : 0.12) * (1 - Math.min(1, B.lift * 3)) + B.tilt;   // (장애물 타고 넘을 땐 기울기 우선)
    u.spin.rotation.z = Math.sin(elapsed * 1.6 + B.ph) * (rock ? 0.15 : 0.06);
    B.g.position.set(x, y + Math.sin(elapsed * 2.6 + B.ph) * (rock ? 0.03 : 0.04), z);
    if (moving && Math.random() < dt * 2.2) spawnRipple(x, y, z, rock ? 0.9 : u.L * 0.9);   // 둘레로 물결 고리
  }
  if (Math.random() < dt * (ice ? 20 : 26)) spawnDrop(x + (Math.random() - 0.5) * 0.6, y + 0.1, z + (Math.random() - 0.5) * 0.6, -s.tx * 1.5, 0.8 + Math.random(), -s.tz * 1.5, 0.06, 0.35);
  const warnKey = ice ? 'icebergWarn' : B.kind === 'log' ? 'rollLogWarn' : 'rollRockWarn', hitKey = ice ? 'icebergHit' : B.kind === 'log' ? 'rollLogHit' : 'rollRockHit';
  if (!B.warned && P.prog - B.d < 7) { B.warned = true; Sfx.whoosh(); showToast(t(warnKey), 1300); }   // 다가오면 경고
  // 부딪힘: 통나무는 길쭉하니 막대(선분)까지의 거리로, 빙산·바위는 둥글게
  let hx = x, hz = z, hitR = ice ? 0.6 : B.g.userData.hitR;
  if (B.kind === 'log') {
    const u = B.g.userData, ry = B.g.rotation.y, ax = Math.cos(ry), az = -Math.sin(ry);   // 로컬 x축 = 통나무 방향
    const tt = clamp((P.x - x) * ax + (P.z - z) * az, -u.L / 2, u.L / 2);
    hx = x + ax * tt; hz = z + az * tt; hitR = u.R + 0.04;
  }
  if (!B.hit && state === 'playing' && !P.air && Math.hypot(P.x - hx, P.z - hz) < hitR + DUCK_R && Math.abs(P.y - y) < 1) {
    B.hit = true;
    const nx = P.x - hx, nz = P.z - hz, L = Math.hypot(nx, nz) || 1;
    // 🧊 하트는 안 잃는 대신 쾅! 하고 앞쪽으로 크게 밀려남 (옆으로는 조금만 → 바로 떨어지진 않게)
    P.vx += nx / L * 2.2 + s.tx * 7; P.vz += nz / L * 2.2 + s.tz * 7; P.boostT = 0;
    Sfx.bump(); buzz(110, 240); Sfx.splash(0.5); Sfx.quack(1.5); burst(P.x, P.y + 0.4, P.z, 22, 3.2, 0.1, 0.6);
    quietToast(t(hitKey), 1400);
  }
  if (B.d > P.prog + 26 || i >= S.length - 12) { world.group.remove(B.g); iceberg = null; }
}
const coinPlace = () => 1 + world.racers.filter(r => r.coins > (world.myCoins || 0)).length;   // 🛝🪙 코인 레이스 순위 (같으면 내가 앞)
const racePlaceNow = () => world.racePlace || (world.coinRace ? coinPlace() : 1 + world.racers.filter(r => !r.out && (r.done || r.d > P.prog)).length);   // (🦅 잡혀간 오리는 빼고)   // 들어온 뒤엔 그 순위 고정
function setupRaceBar() {
  const bar = $('#raceBar');
  $('#hint').classList.toggle('in-race', !!world.raceK);   // 레이스 땐 알림을 상태바 아래로
  if (!world.raceK) { bar.classList.add('hidden'); return; }
  bar.querySelector('.rb-track').innerHTML = world.racers.map((r, j) => `<span class="rb-icon rb-r" data-j="${j}">${r.icon}</span>`).join('') +
    '<span id="rbMe" class="rb-icon rb-me">🐤</span><span class="rb-flag"></span>';
  bar.classList.remove('hidden');
}
function updateRaceBar2() {
  const S = world.samples, d0 = S[START_I].d, d1 = world.total, f = v => clamp((v - d0) / (d1 - d0), 0, 1) * 100 + '%';
  const me = $('#rbMe'); if (me) me.style.left = f(P.prog);
  for (const el of document.querySelectorAll('#raceBar .rb-r')) { const r = world.racers[+el.dataset.j]; el.style.left = f(r.d); el.style.opacity = r.out ? 0.25 : ''; }
}
// ---------- 🏁 라이벌 레이스 ----------
const RIVAL_ICON = { kid: '🐥', bolt: '😎', champ: '👑' };
function updateRace(dt) {
  const R = world && world.race;
  if (!R || R.st === 'done' && R.gone) return false;
  const S = world.samples, sb = S[R.b];
  const place = () => {   // 라이벌 위치: 물길을 따라 거리 R.d 만큼
    let i = clamp(R.a + Math.round((R.d - S[R.a].d) / 0.25), 0, S.length - 1);
    while (i < S.length - 1 && S[i + 1].d <= R.d) i++; while (i > 0 && S[i].d > R.d) i--;
    const s = S[i]; R.idx = i;
    R.lat = clamp(R.lat, -s.w + 0.5, s.w - 0.5);
    const x = s.x + s.nx * R.lat, z = s.z + s.nz * R.lat;
    R.rival.position.set(x, s.y, z);
    let dy = Math.atan2(-s.tx, -s.tz) - R.rival.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); R.rival.rotation.y += dy * Math.min(1, dt * 8);
    cuteIdle(R.rival, dt, elapsed);
    const u = R.rival.userData, fl = Math.sin(elapsed * (R.st === 'run' ? 20 : 6)) * (R.st === 'run' ? 0.7 : 0.12); u.wingL.rotation.z = -fl; u.wingR.rotation.z = fl;
  };
  if (R.st === 'wait') {
    place();
    if (P.idx >= R.a - 3) {   // 출발선 도착 → 3, 2, 1, 출발!
      R.st = 'count'; R.t = 0; R.lat = (P.lat >= 0 ? -1 : 1) * 0.5 * S[R.a].w; R.d = S[R.a].d - 0.3;
      P.vx = P.vz = 0; Sfx.quack(0.9); showToast(t('raceReady', t('rival_' + R.kind)), 2100);
      $('#raceBar').classList.remove('hidden'); $('#rbRival').textContent = RIVAL_ICON[R.kind];
      showCount('3', false); Sfx.beep(false); R.shown = 3;
    }
    return false;
  }
  if (R.st === 'count') {
    R.t += dt; P.vx = P.vz = 0; place();
    const k = 3 - Math.floor(R.t / 0.75);
    if (k >= 1 && k < R.shown) { R.shown = k; showCount(String(k), false); Sfx.beep(false); }
    if (R.t >= 2.25) {
      R.st = 'run'; showCount(t('go'), true); Sfx.beep(true); Sfx.whoosh();
      setTimeout(() => $('#countdown').classList.add('hidden'), 600);
    }
    updateRaceBar(R);
    return true;
  }
  if (R.st === 'run') {
    const gap = P.prog - R.d;   // 내가 앞서면 +
    const mul = clamp(1 + gap * 0.05, 0.86, 1.18);   // 고무줄: 너무 벌어지지 않게 (끝까지 엎치락뒤치락)
    R.d += (LEVELS[levelIdx].flow + R.extra) * mul * dt;
    R.lat += (Math.sin(elapsed * 0.7 + 1) * 0.3 * S[R.idx || R.a].w - R.lat) * Math.min(1, dt * 0.8);
    place();
    const dx = P.x - R.rival.position.x, dz = P.z - R.rival.position.z, dd = Math.hypot(dx, dz);   // 부딪히면 서로 살짝 밀어냄
    if (dd < 0.75 && Math.abs(P.y - R.rival.position.y) < 1) {
      const s = S[P.idx], side = (dx * s.nx + dz * s.nz) >= 0 ? 1 : -1, push = (0.75 - dd);
      P.x += s.nx * side * push * 0.6; P.z += s.nz * side * push * 0.6; R.lat -= side * push * 0.4;
      if (elapsed - R.bumpT > 0.5) { R.bumpT = elapsed; Sfx.duckBump(); }
    }
    updateRaceBar(R);
    if (P.prog >= sb.d) endRace(true);
    else if (R.d >= sb.d) endRace(false);
    return false;
  }
  if (R.st === 'done') {   // 끝난 뒤: 라이벌은 조금 더 가다가 작아지며 사라짐
    R.t += dt; R.d += LEVELS[levelIdx].flow * 0.8 * dt; place();
    const k = clamp(1 - (R.t - 2) / 0.6, 0, 1); R.rival.scale.setScalar(growScale(levelIdx + 1) * k);
    if (k <= 0) { R.rival.visible = false; R.gone = true; }
  }
  return false;
}
function updateRaceBar(R) {
  const S = world.samples, d0 = S[R.a].d, d1 = S[R.b].d, f = v => clamp((v - d0) / (d1 - d0), 0, 1) * 100 + '%';
  $('#rbMe').style.left = f(P.prog); $('#rbRival').style.left = f(R.d);
}
function endRace(win, fell) {
  const R = world.race;
  R.st = 'done'; R.t = 0; R.won = win;
  setTimeout(() => $('#raceBar').classList.add('hidden'), 1200);
  if (win) {
    save.coins = (save.coins || 0) + R.reward; stats.coins += R.reward; updateCoinsHud(true);
    for (let k = 0; k < 4; k++) setTimeout(() => Sfx.coin(), k * 110);
    Sfx.power();
    for (let k = 0; k < 16; k++) spawnSprite(starTex, P.x, P.y + 0.8, P.z, (Math.random() - 0.5) * 5, 3 + Math.random() * 3, (Math.random() - 0.5) * 5, 0.32, 1.1);
    showToast(t('raceWin', R.reward), 2200);
  } else if (!fell) { Sfx.quack(0.8); showToast(t('raceLose'), 2000); }
}
function showCount(txt, go) {
  const el = $('#countdown'); el.textContent = txt; el.classList.remove('hidden', 'go');
  void el.offsetWidth; el.classList.add('go');
}
function updateHud() {
  const p = clamp((P.prog - world.samples[START_I].d) / (world.total - world.samples[START_I].d), 0, 1);
  $('#progFill').style.width = (p * 100) + '%';
  $('#progDuck').style.left = (p * 100) + '%';
  const el = $('#hudTime');
  if (world.raceK) {   // 🏁 레이스: 지금 순위
    el.textContent = (world.coinRace ? `🪙${world.myCoins || 0} · ` : '') + t('placeHud', racePlaceNow(), world.racers.length + 1); el.classList.remove('urgent'); el.classList.add('race');
    updateRaceBar2();
    return;
  }
  el.classList.remove('race');
  const left = Math.max(0, world.limit - timeT);   // 타임어택: 남은 시간
  el.textContent = Math.ceil(left);   // 초 단위만
  el.classList.toggle('urgent', left < 5);
}
function showPopup({ icon, title, text, buttons }) {
  $('#popIcon').textContent = icon || ''; $('#popIcon').style.display = icon ? '' : 'none';   // 아이콘 없으면 자리도 비우지 않음
  $('#popTitle').textContent = title; $('#popText').innerHTML = text;
  const box = $('#popButtons'); box.innerHTML = '';
  for (const [label, fn, secondary] of buttons) {
    const b = document.createElement('button'); b.textContent = label;
    if (secondary) b.className = typeof secondary === 'string' ? secondary : 'secondary';   // 문자열이면 그 클래스 그대로
    b.onclick = () => { Sfx.click(); fn(b); };
    box.appendChild(b);
  }
  joyZone.classList.add('hidden'); joyReset();
  show('#popup');
}

// 레벨 선택: 20개씩 페이지로 나눠 보여줌
const PAGE_SIZE = 20;
let levelPage = 0;
// 열린 레벨이 있는 페이지까지만 보여 줌 (다음 페이지는 그 첫 레벨이 열려야 나타남)
const pageCount = () => ALL_OPEN ? Math.ceil(LEVELS.length / PAGE_SIZE) : Math.min(Math.ceil(LEVELS.length / PAGE_SIZE), Math.floor((Math.max(1, save.unlocked) - 1) / PAGE_SIZE) + 1);   // (?unlock=1 테스트 땐 모든 페이지·레이스)
function openLevels() {
  state = 'levels';
  $('#hud').classList.add('hidden'); joyZone.classList.add('hidden');
  // 지금(이번에) 하던 레벨·레이스가 있는 페이지부터. 아직 아무것도 안 했으면 진행 중인 페이지
  const cur = lastStarted == null ? save.unlocked - 1 : lastStarted;
  const pg = cur >= 100 ? Math.floor((cur - 100) / 2) : Math.floor(cur / PAGE_SIZE);   // 레이스 k 는 페이지마다 2개씩 (1·2 → 첫 페이지)
  levelPage = clamp(pg, 0, pageCount() - 1);
  $('#btnWardrobe').textContent = `${t('wardrobe')} ⭐${totalStars()}`;
  renderLevelPage();
  show('#levels');   // 뒤 배경은 그대로 (첫 화면 연못 / 하던 코스 위에 레벨 화면이 뜸)
  if (!world) loadLevel(save.unlocked - 1);
}
// 최고 기록: 어려움은 save.best (예전 기록 그대로), 보통은 save.bestN
function bestFor() { if (isHard()) return save.best; return save.bestN || (save.bestN = {}); }
function renderDiff() {
  for (const b of document.querySelectorAll('#diffToggle button')) b.classList.toggle('on', b.dataset.d === (isHard() ? 'hard' : 'normal'));
}
for (const b of document.querySelectorAll('#diffToggle button')) b.onclick = () => {
  const d = b.dataset.d;
  if ((d === 'hard') === isHard()) return;
  Sfx.click(); save.diff = d; persist(); renderDiff(); renderLevelPage();
  if (world && !inGame() && !suspended && state !== 'levels') loadLevel(levelIdx);   // 이어할 게임이 있으면 코스는 그대로 (다음 판부터 적용)
};
// ▶ 이어하기: 일시정지 → 레벨 선택으로 나온 경우, 멈춰 둔 그 게임을 그 자리에서 계속
let suspended = null;
function resumeSuspended() {
  if (!suspended || !world) return;
  const prev = suspended.prev; suspended = null;
  $('#hud').classList.remove('hidden');
  show(null); state = prev; lastT = performance.now(); setControlMode(controlMode);
}
function renderRaceRow() {   // 🏁 이 페이지의 레이스 (레벨 10·20 … 을 깨면 열림)
  const row = $('#raceRow'); row.innerHTML = '';
  for (const k of [levelPage * 2 + 1, levelPage * 2 + 2]) {
    if (k > 6) continue;
    const open = ALL_OPEN || levelCleared(10 * k), rec = raceRec(k);
    const b = document.createElement('button');
    b.className = 'race-btn' + (open ? '' : ' locked');
    b.innerHTML = `<span class="rn">${t('raceName', k).replace('🏁', '').trim()}</span>` + (open   // (레벨 선택 버튼엔 🏁 깃발 없이)
      ? `<span class="rs">${starsHtml(starCount(rec.mask), 'small')}${rec.best ? ' ' + t('raceBest', rec.best) : ''}</span>`
      : `<span class="rs">🔒 ${t('raceLocked', 10 * k)}</span>`);
    if (open) b.onclick = () => { Sfx.click(); startLevel(99 + k); };
    row.appendChild(b);
  }
  // ❄️🛷 눈썰매 레이스 (레이스 7): 겨울(12~2월)에만, 어느 페이지에서나. 레벨 5만 깨면 열림
  const sr = $('#sledRow'); sr.innerHTML = '';
  sr.classList.toggle('hidden', !isWinter());
  if (isWinter()) {
    const k = SLED_RACE, open = ALL_OPEN || levelCleared(SLED_OPEN), rec = raceRec(k);
    const b = document.createElement('button');
    b.className = 'race-btn sled-btn' + (open ? '' : ' locked');
    b.innerHTML = `<span class="rn">${t('raceName', k)}</span>` + (open
      ? `<span class="rs">${starsHtml(starCount(rec.mask), 'small')}${rec.best ? ' ' + t('raceBest', rec.best) : ''}</span>`
      : `<span class="rs">🔒 ${t('raceLocked', SLED_OPEN)}</span>`);
    if (open) b.onclick = () => { Sfx.click(); startLevel(99 + k); };
    sr.appendChild(b);
  }
}
const SLED_RACE = 7, SLED_OPEN = 5;
function renderLevelPage() {
  renderDiff(); renderRaceRow();
  $('#btnContinue').classList.toggle('hidden', !suspended);
  if (suspended) $('#btnContinue').textContent = t('continuePlay', levelIdx + 1);
  const from = levelPage * PAGE_SIZE, to = Math.min(LEVELS.length, from + PAGE_SIZE);
  $('#pgLabel').textContent = `${from + 1} ~ ${to}`;
  $('#pgPrev').disabled = levelPage === 0;
  $('#pgNext').disabled = levelPage >= pageCount() - 1;
  $('#pgPrev').style.visibility = levelPage === 0 ? 'hidden' : '';
  $('#pgNext').style.visibility = levelPage >= pageCount() - 1 ? 'hidden' : '';   // 아직 안 열린 페이지는 화살표도 숨김
  const grid = $('#levelGrid'); grid.innerHTML = '';
  for (let i = from; i < to; i++) {
    const n = i + 1, locked = !ALL_OPEN && n > save.unlocked;   // (테스트 APK · ?unlock=1 이면 모든 레벨 열림)
    const b = document.createElement('button');
    const ice = isWinter() && FROZEN_LEVELS.includes(n);   // ❄️ 겨울 한정 언 물길 레벨
    b.className = 'level-btn' + (locked ? ' locked' : '') + (ice ? ' frozen' : '');
    b.innerHTML = (ice ? '<span class="ice-tag">❄️</span>' : '') + `<span class="num">${locked ? '🔒' : n}</span>` +
      (locked ? '' : starsHtml(starCount(save.missions[n] || 0), 'small')) +
      `<span class="best">${bestFor()[n] ? bestFor()[n].toFixed(1) + 's' : (locked ? '' : '-')}</span>`;
    b.onclick = () => { Sfx.click(); startLevel(i); };
    grid.appendChild(b);
  }
}
$('#btnContinue').onclick = () => { Sfx.click(); resumeSuspended(); };
$('#pgPrev').onclick = () => { if (levelPage > 0) { Sfx.click(); levelPage--; renderLevelPage(); } };
$('#pgNext').onclick = () => { if (levelPage < pageCount() - 1) { Sfx.click(); levelPage++; renderLevelPage(); } };

const levelLabel = () => world && world.raceK ? t('raceName', world.raceK) : `Level ${levelIdx + 1}`;
let lastStarted = null;   // 이번에 마지막으로 시작한 레벨 (레벨 선택을 열면 그 페이지부터)
function startLevel(i, opts = {}) {
  if (ads.busy) return;   // (광고가 뜨는 사이 버튼을 또 누른 것)
  if (!opts.adDone && adBeforeLevel(i)) return;   // 📺 5판마다 전면 광고 (닫히면 이 판이 시작됨)
  lastStarted = i;
  ads.rwUsed = false;   // 📺 광고 보고 이어하기는 판마다 1번
  if (i === 0 && !opts.skipIntro && (state === 'levels' || state === 'title')) { playTitleIntro(); return; }   // 🐣 레벨 1: 첫 화면 연못 이야기부터
  $('#btnControl').style.visibility = ''; $('#btnCalib').style.visibility = '';   // 도착 때 숨긴 조작 버튼 되살림
  Sfx.init(); Sfx.setSong(LEVELS[i].theme || themeFor(i + 1)); Sfx.bgmStart();
  loadLevel(i);
  $('#raceBar').classList.add('hidden'); setupRaceBar();
  particles.slice().forEach(p => { p.life = 0; });
  show(null);
  $('#hud').classList.remove('hidden');
  const L = LEVELS[i];
  $('#hudLevel').textContent = `${levelLabel()} · ${t(isHard() ? 'diffHard' : 'diffNormal')}`; updateCoinsHud();
  updateHud();
  beginCountdown(i);
  setControlMode(controlMode);   // (state 가 countdown 이 된 뒤에 → 조이스틱 보이기. 예전엔 레벨 선택·첫 화면에서 시작하면 아직 게임 중이 아니라서 조이스틱이 숨은 채였음)
}
function beginCountdown(i) {
  const L = LEVELS[i];
  state = 'countdown'; countT = 3;
  if (world.frozen) setTimeout(() => { if (state === 'countdown' || state === 'playing') showToast(t('frozenToast'), 3200); }, 400);   // ❄️ 겨울 한정 안내
  snapCamera();
  showCount('3', false); Sfx.beep(false);
  setTimeout(() => Sfx.quack(), 200);
  const hint = $('#hint');
  if (world.sling && world.sling.st === 'aim') {   // 🎯 새총 레벨: 3·2·1 대신 당겼다 놓으면 출발 (안내는 발사할 때 숨김)
    $('#countdown').classList.add('hidden');
    slingHint(world.sling);
  } else if (L.race) {
    hint.textContent = L.sled ? t('hintSled', L.rivals + 1) : L.coinRace ? t('hintCoinRace', L.race + 1) : L.waveRace ? t('hintWaveRace', L.race + 1) : t('hintRace', L.race + 1);
    hint.classList.remove('hidden');
    setTimeout(() => hint.classList.add('hidden'), 3500);
  } else if (i === 0) {
    hint.textContent = controlMode === 'gyro' ? t('hintGyro') : t('hintJoy');
    hint.classList.remove('hidden');
    setTimeout(() => hint.classList.add('hidden'), 6000);
  } else if (L.pieces.some(p => p.walls === 'none') && i === 1) {
    hint.textContent = t('hintCross');
    hint.classList.remove('hidden');
    setTimeout(() => hint.classList.add('hidden'), 5000);
  } else if (i + 1 === LEVELS.length) {   // (🔕 '오리가 자랐어요' 안내는 10레벨마다 반복돼서 뺌: 마지막 레벨 안내만)
    hint.textContent = t('hintFinal');
    hint.classList.remove('hidden');
    setTimeout(() => hint.classList.add('hidden'), 5000);
  } else if ([7, 8, 13, 16, 20, 21, 25, 30, 35].includes(i + 1)) {
    hint.textContent = t({ 7: 'hintLog', 8: 'hintBoost', 13: 'hintWhirl', 16: 'hintFork', 20: 'hintMill', 21: 'hintClock', 25: 'hintFountain', 30: 'hintCrab', 35: 'hintJump' }[i + 1]);
    hint.classList.remove('hidden');
    setTimeout(() => hint.classList.add('hidden'), 5000);
  } else if (i + 1 === 5) {   // 🐥 아기 오리 안내는 처음 나오는 레벨 5에서만 (예전엔 5레벨마다)
    hint.textContent = t('hintBabies', world.babies.length);
    hint.classList.remove('hidden');
    setTimeout(() => hint.classList.add('hidden'), 5000);
  } else if (L.pieces.some(p => p.t === 'F') && i + 1 === 6) {   // 폭포 수 안내도 처음 한 번만 (예전엔 5레벨마다)
    const nf = L.pieces.filter(p => p.t === 'F').length;
    hint.textContent = t('hintFalls', nf);
    hint.classList.remove('hidden');
    setTimeout(() => hint.classList.add('hidden'), 5000);
  } else hint.classList.add('hidden');
}

let playSaveT = 0;
function pauseGame() {
  if (state !== 'playing' && state !== 'countdown') return;
  const prev = state; state = 'paused';
  persist();
  showPauseMenu(prev);
}
function showPauseMenu(prev) {
  showPopup({
    icon: '', title: t('pauseTitle'), text: `${levelLabel()} · ${t(isHard() ? 'diffHard' : 'diffNormal')}` + missionListHtml(null, world.raceK ? raceRec(world.raceK).mask : save.missions[levelIdx + 1] || 0),
    buttons: [
      [t('resume'), () => { show(null); state = prev; lastT = performance.now(); setControlMode(controlMode); }],
      [t('restart'), () => startLevel(levelIdx), true],
      [t('levels'), () => { suspended = { prev }; openLevels(); }, true],   // 하던 게임은 멈춘 채로 보관 → 레벨 화면에서 이어하기
      [t('settings'), () => openSettings(() => showPauseMenu(prev)), true],   // ⚙️ 언어·소리·조작·라이선스는 설정 화면에서
    ],
  });
}
const musicLabel = () => Sfx.isMusicOn() ? t('musicOn') : t('musicOff');
// ---------- ⚙️ 설정: 첫 화면(왼쪽 위 ⚙️)과 일시정지 메뉴에서 열림 ----------
let setBack = null, setView = 'main';
const escHtml = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function openSettings(onClose) {
  setBack = onClose || null; setView = 'main';
  renderSettings();
  $('#settings').classList.remove('hidden');
  joyZone.classList.add('hidden'); joyReset();
}
function closeSettings() {
  $('#settings').classList.add('hidden');
  const f = setBack; setBack = null;
  if (f) f();
}
function setQualityMode(m) {
  qualityMode = m;
  try { localStorage.setItem(QUALITY_MODE_KEY, m); } catch (e) {}
  if (m === 'auto') {   // 자동: 자동이 예전에 정해 둔 화질(없으면 높음)로 돌아가서 다시 재기 시작
    let q = 2; try { const s = localStorage.getItem(QUALITY_KEY); if (s === '0' || s === '1') q = +s; } catch (e) {}
    setQuality(q, false); Object.assign(perf, { bad: 0, good: 0, upTried: false, skip: 4 }); return;
  }
  setQuality(+m, false);   // 직접 고른 화질 (자동 화질 저장값은 건드리지 않음)
}
function renderSettings() {
  const body = $('#setBody'); body.innerHTML = '';
  const lic = setView === 'lic';
  $('#setTitle').textContent = lic ? t('licTitle') : t('settings');
  $('#btnSetClose').textContent = lic ? t('setBack') : t('close');
  if (lic) {   // 📄 오픈소스 라이선스: 항목을 누르면 전문이 펼쳐짐
    const p = document.createElement('p'); p.className = 'lic-intro'; p.textContent = t('licIntro'); body.appendChild(p);
    for (const L of LICENSES) {
      const d = document.createElement('details'); d.className = 'lic';
      d.innerHTML = `<summary><b>${escHtml(L.name)}</b><span>${escHtml(L.use[LANG] || L.use.en)} · ${escHtml(L.lic)}</span><small>${escHtml(L.copy)}</small></summary><pre>${escHtml(L.text)}</pre>`;
      body.appendChild(d);
    }
    $('.settings-panel').scrollTop = 0;
    return;
  }
  const row = (label, opts, cur, fn) => {   // 이름 + 고르는 버튼 묶음
    const r = document.createElement('div'); r.className = 'set-row';
    r.innerHTML = `<span>${label}</span>`;
    const seg = document.createElement('div'); seg.className = 'set-seg';
    for (const [v, txt] of opts) {
      const b = document.createElement('button'); b.textContent = txt; b.className = v === cur ? 'on' : '';
      b.onclick = () => { fn(v); Sfx.click(); renderSettings(); };
      seg.appendChild(b);
    }
    r.appendChild(seg); body.appendChild(r);
  };
  row(t('language'), [['ko', '한국어'], ['en', 'English']], LANG, v => {   // 바꾸면 화면의 모든 글자가 바로 바뀜
    setLang(v); setControlMode(controlMode); joyZone.classList.add('hidden');
  });
  row(t('setSfx'), [[true, t('setOn')], [false, t('setOff')]], !Sfx.isMuted(), v => { Sfx.init(); Sfx.setMuted(!v); syncMute(); });
  row(t('setMusic'), [[true, t('setOn')], [false, t('setOff')]], Sfx.isMusicOn(), v => Sfx.setMusic(v));
  row(t('setVibrate'), [[true, t('setOn')], [false, t('setOff')]], vibOn, v => setVibrate(v));
  row(t('setQuality'), [['auto', t('qAuto')], ['2', t('qHigh')], ['0', t('qLow')]], qualityMode, v => setQualityMode(v));   // 🖼️ 화질 (보통은 자동이 알아서 씀)
  if (gyroAvailable) row(t('setControl'), [['gyro', t('ctrlTilt')], ['joy', t('ctrlStick')]], controlMode, v => { setControlMode(v); joyZone.classList.add('hidden'); });   // (기울기를 못 쓰는 기기에선 조이스틱만이라 안 보임)
  const pt = document.createElement('div');   // ⏱ 누적 플레이 시간
  pt.className = 'play-time'; pt.textContent = t('playTime', save.playTime || 0); body.appendChild(pt);
  const links = document.createElement('div'); links.className = 'set-links';
  const lb = document.createElement('button'); lb.textContent = t('licenses');
  lb.onclick = () => { Sfx.click(); setView = 'lic'; renderSettings(); };
  const pp = document.createElement('a');   // 🔒 개인정보처리방침 (앱에선 휴대폰 브라우저로 열림)
  pp.className = 'privacy-link'; pp.href = PRIVACY_URL; pp.target = '_blank'; pp.rel = 'noopener'; pp.textContent = t('privacy');
  const rate = document.createElement('a');   // ⭐ 평점·리뷰: 플레이 스토어 앱 페이지로
  rate.className = 'rate-link'; rate.href = STORE_URL; rate.target = '_blank'; rate.rel = 'noopener'; rate.textContent = t('rateApp');
  rate.onclick = () => Sfx.click();
  const rn = document.createElement('div'); rn.className = 'set-note rate-note'; rn.textContent = t('rateNote');
  links.append(rate, rn, lb, pp);
  if (ads.privacyReq && ads.A && ads.A.showPrivacyOptionsForm) {   // 🇪🇺 광고 개인정보 동의를 다시 고르는 버튼 (GDPR 지역에서만 보임)
    const po = document.createElement('button'); po.textContent = t('privacyOptions');
    po.onclick = () => { Sfx.click(); Sfx.suspend(); ads.A.showPrivacyOptionsForm().catch(() => {}).then(() => { Sfx.resume(); lastT = performance.now(); }); };
    links.appendChild(po);
  }
  body.appendChild(links);
  const ver = document.createElement('div'); ver.className = 'app-ver';   // ℹ️ 앱 버전 (앱에선 안드로이드가 알려 주는 versionName·versionCode)
  ver.textContent = appVersion ? t('appVersion', appVersion.version, appVersion.build) : t('appVersionWeb');
  body.appendChild(ver);
}
let appVersion = null;
(() => {   // 앱이면 버전을 한 번 읽어 둠 (@capacitor/app)
  const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (App && App.getInfo) App.getInfo().then(i => { appVersion = { version: i.version, build: i.build }; if (setView === 'main' && !$('#settings').classList.contains('hidden')) renderSettings(); }).catch(() => {});
})();
$('#btnSetClose').onclick = () => { Sfx.click(); if (setView === 'lic') { setView = 'main'; renderSettings(); } else closeSettings(); };
$('#btnSettings').onclick = () => { Sfx.init(); Sfx.click(); openSettings(); };

$('#btnStart').onclick = async () => {
  Sfx.init(); Sfx.click(); Sfx.quack();
  gyroAvailable = await detectGyro();
  controlMode = gyroAvailable ? 'gyro' : 'joy';   // PRD 4: 자이로 기본, 미지원/거부 시 조이스틱
  try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {}); } catch (e) {}
  openLevels();
};
// 🎨 메인 화면 테마 선택 (앱에서도 보임). 기본은 시스템 = 실제 시각에 따라 낮·노을·밤
(() => {
  const box = $('#themeTest');
  const cur = () => { try { return localStorage.getItem('duckwaterway.titleTheme') || ''; } catch (e) { return ''; } };
  const mark = () => { for (const b of box.querySelectorAll('button')) b.classList.toggle('on', b.dataset.t === cur()); };
  for (const b of box.querySelectorAll('button')) b.onclick = () => {
    try { if (b.dataset.t) localStorage.setItem('duckwaterway.titleTheme', b.dataset.t); else localStorage.removeItem('duckwaterway.titleTheme'); } catch (e) {}
    Sfx.click(); mark();
    if (state === 'title') { titleScene = false; showTitleScene(); }   // 바로 다시 그림
  };
  mark();
})();
$('#btnBackTitle').onclick = () => { Sfx.click(); state = 'title'; showTitleScene(); show('#title'); };

// ---------- 꾸미기 화면 ----------
let wdFromTitle = false;
function openWardrobe() {
  wdFromTitle = titleScene;
  state = 'wardrobe';
  if (titleScene) loadLevel(save.unlocked - 1);   // 꾸미기는 코스 위에서 (오리 정면 카메라)
  renderWardrobe();
  show('#wardrobe');
}
function renderWardrobe() {
  const total = totalStars();
  $('#wdStars').textContent = t('starsTotal', total, 60 * 3 + 6 * 3) + `  ·  🪙 ${save.coins || 0}` + (isWinter() || save.snow ? `  ·  ❄️ ${save.snow || 0}` : '');   // 레벨 60개 + 레이스 6개, 각 별 3개
  const next = [...LOOKS].filter(l => Number.isFinite(l.need)).sort((a, b) => a.need - b.need).find(l => l.need > total && !lookUnlocked(l));
  $('#wdNext').textContent = TEST_UNLOCK ? t('testUnlock') : next ? t('nextUnlock', next.icon, lookName(next), next.need - total) : t('allUnlocked');
  const grid = $('#wdGrid'); grid.innerHTML = '';
  // 리본·튜브·모자·안경·목도리는 분류 버튼 하나씩 → 누르면 3가지가 팝업. 특별 아이템은 버튼 하나씩 그대로
  for (const cat of LOOK_CATS.filter(c => c !== 'special')) {
    const items = LOOKS.filter(x => x.cat === cat), opened = items.filter(lookUnlocked);
    if (cat === 'winter' && !isWinter() && !opened.length) continue;   // ❄️ 겨울 꾸미기: 시즌이 아니면 가진 게 있을 때만
    const worn = items.find(l => save.equip[l.slot] === l.id && lookUnlocked(l));
    const pick = worn || opened[0];
    const b = document.createElement('button');
    b.className = 'look-btn cat-btn' + (opened.length ? '' : ' locked') + (worn ? ' on' : '');
    b.innerHTML = `<span class="look-icon">${pick ? lookIconHtml(pick) : '🔒'}</span><span class="look-name">${t('cat_' + cat)}</span>` +
      `<span class="look-sub">${worn ? lookName(worn) : opened.length ? `${opened.length}/${items.length}` : cat === 'winter' ? (isWinter() ? '❄️ ' + Math.min(...items.filter(l => l.snow).map(l => l.snow)) : t('winterOnly')) : '⭐ ' + Math.min(...items.map(l => l.need))}</span>`;
    b.onclick = () => { Sfx.click(); openLookPop(cat); };
    grid.appendChild(b);
  }
  for (const l of LOOKS.filter(x => x.cat === 'special')) grid.appendChild(lookButton(l));
  if (wdPopCat) renderLookPop();
}
// 🖼️ 꾸미기 아이콘: 이모지 대신 실제로 오리에 입혀지는 3D 꾸미기를 그대로 그려서 씀 (한 번 그리면 저장해 둠)
//   잠긴 것(코인으로 살 수 있는 것)은 흐리게 + 자물쇠
const LOOK_TH = 160, lookThumbCache = {};
let thumbKit = null;
function lookThumb(l) {
  if (lookThumbCache[l.id] !== undefined) return lookThumbCache[l.id];
  try {
    let obj, dir = V(0.45, 0.35, -1);   // 기본: 오리 얼굴 쪽(-z)에서 살짝 옆·위
    if (l.slot === 'color') obj = makeDuck({ scale: 1, body: 0xe39b17, wing: 0xb87708, bill: 0xff6f1a });   // ✨ 황금 오리
    else if (l.slot === 'fx') {   // 🌈💕 물보라: 실제 물방울 색으로 부채꼴 물보라
      obj = new THREE.Group();
      const mats = l.id === 'rainbow' ? rainbowMats : l.id === 'snowfx' ? snowFxMats : heartFxMats;
      for (let k = 0; k < 15; k++) {
        const a = -1.1 + (k % 5) * 0.55, r = 0.35 + Math.floor(k / 5) * 0.32, m = new THREE.Mesh(sphLow, mats[k % mats.length]);
        m.scale.setScalar(0.11 - Math.floor(k / 5) * 0.022); m.position.set(Math.sin(a) * r, Math.cos(a) * r * 0.9, 0); obj.add(m);
      }
      dir = V(0, 0, -1);
    }
    if (!obj) {   // 오리 없이 꾸미기 아이템만 그대로 (게임에서 오리에 입혀지는 바로 그 3D 모양)
      obj = makeAccessory(l.id);
      if (l.slot === 'back') dir = V(0.25, 0.3, 1);   // 🪽 날개는 등 쪽에서 (두 날개가 다 보이게)
      else if (l.slot === 'body') dir = V(0.25, 0.75, -1);   // 🛟 튜브는 위에서 비스듬히 (고리 모양이 보이게)
      else if (l.slot === 'neck') dir = V(0.2, 0.35, -1);   // 목걸이는 앞·위에서 (둥근 모양이 보이게)
      else if (l.slot === 'face') dir = V(0.25, 0.15, -1);   // 안경은 거의 정면
      else dir = V(0.45, 0.4, -1);   // 머리 장식·모자: 앞에서 살짝 옆·위
    }
    return (lookThumbCache[l.id] = renderThumb(obj, dir));
  } catch (e) { return (lookThumbCache[l.id] = null); }   // 그리기에 실패하면 예전 이모지로
}
// 🖼️ 3D 물체 하나를 투명 배경 PNG(dataURL)로: dir 쪽에서 바라보고 칸에 꽉 차게 (꾸미기·📒 친구 도감 스티커)
function renderThumb(obj, dir) {
  if (!thumbKit) {
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0xb8d8c0, 0.8));
    const dl = new THREE.DirectionalLight(0xfff4e0, 0.75); dl.position.set(-1.5, 3, -3); sc.add(dl);
    const cv = document.createElement('canvas'); cv.width = cv.height = LOOK_TH;
    thumbKit = { sc, cam: new THREE.PerspectiveCamera(28, 1, 0.01, 60), rt: new THREE.WebGLRenderTarget(LOOK_TH, LOOK_TH), buf: new Uint8Array(LOOK_TH * LOOK_TH * 4), cv };
  }
  const { sc, cam, rt, buf, cv } = thumbKit;
  sc.add(obj); obj.updateMatrixWorld(true);
  const box = new THREE.Box3(), tb = new THREE.Box3();   // 보이는 메쉬만으로 테두리 상자 (숨긴 것까지 넣으면 가운데가 어긋남)
  obj.traverseVisible(o => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(tb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } });
  if (box.isEmpty()) box.setFromObject(obj);
  const ctr = box.getCenter(V(0, 0, 0));
  dir.normalize();
  // 상자 꼭짓점 8개를 카메라 방향으로 투영해서 가장 넓게 퍼진 쪽까지 칸 안에 들어오는 거리 (예전엔 대각선의 70% 만 맞춰서 리본·안경처럼 옆으로 넓은 것은 양옆이 잘렸음)
  const right = V(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right), tn = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * 0.9;   // 0.9: 가장자리에 살짝 여백
  let dist = 0.1;
  for (let k = 0; k < 8; k++) {
    const q = V(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).sub(ctr);
    dist = Math.max(dist, Math.max(Math.abs(q.dot(right)), Math.abs(q.dot(up))) / tn + q.dot(dir));
  }
  cam.position.copy(ctr).addScaledVector(dir, dist); cam.lookAt(ctr); cam.near = dist / 50; cam.far = dist * 4; cam.updateProjectionMatrix();
  const prevRT = renderer.getRenderTarget(), prevCol = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
  renderer.readRenderTargetPixels(rt, 0, 0, LOOK_TH, LOOK_TH, buf);
  renderer.setRenderTarget(prevRT); renderer.setClearColor(prevCol, prevA);
  sc.remove(obj);
  const g = cv.getContext('2d'), img = g.createImageData(LOOK_TH, LOOK_TH), row = LOOK_TH * 4;
  for (let y = 0; y < LOOK_TH; y++) img.data.set(buf.subarray((LOOK_TH - 1 - y) * row, (LOOK_TH - y) * row), y * row);   // 위아래 뒤집기
  g.clearRect(0, 0, LOOK_TH, LOOK_TH); g.putImageData(img, 0, 0);
  return cv.toDataURL('image/png');
}
// ---------- 📒 친구 도감: 코스에서 처음 만난 친구·천적·보스를 스티커로 모음 (새 스티커마다 코인 +3) ----------
// from: 처음 나오는 레벨 (못 만난 스티커에 "레벨 N~" 힌트), mk: 스티커 그림으로 그릴 3D 모델
const STICKERS = [
  { id: 'mom', grp: 'friend', from: 1, icon: '🦆', mk: () => makeDuck({ scale: 1, bow: true, body: 0xfff3c4, wing: 0xf5dc8c }) },
  { id: 'baby', grp: 'friend', from: 5, icon: '🐥', mk: () => makeDuck({ scale: 1 }) },
  { id: 'grebe', grp: 'friend', from: SWIM_FROM.grebe, icon: '🐦', mk: () => makeSwimBird('grebe') },
  { id: 'swan', grp: 'friend', from: SWIM_FROM.swan, icon: '🦢', mk: () => makeSwimBird('swan') },
  { id: 'goose', grp: 'friend', from: SWIM_FROM.goose, icon: '🪿', mk: () => makeSwimBird('goose') },
  { id: 'mandarin', grp: 'friend', from: SWIM_FROM.mandarin, icon: '🦆', mk: () => makeSwimBird('mandarin') },
  { id: 'frog', grp: 'friend', from: 4, icon: '🐸', mk: () => makeFrog() },
  { id: 'butterfly', grp: 'friend', top: true, from: 12, icon: '🦋', mk: () => makeButterfly(1) },   // (물길 연꽃 봉오리: BUG_FROM 이후 첫 연꽃 레벨)
  { id: 'firefly', grp: 'friend', from: 40, icon: '✨', night: true, mk: () => makeFirefly() },
  { id: 'catfish', grp: 'foe', top: true, from: 12, icon: '🐟', mk: () => makeLurker('catfish') },
  { id: 'crow', grp: 'foe', top: true, from: 20, icon: '🐦‍⬛', mk: () => makeBird('crow') },
  { id: 'eagle', grp: 'foe', top: true, from: 20, icon: '🦅', mk: () => makeBird('eagle') },
  { id: 'crab', grp: 'foe', top: true, from: 16, icon: '🦀', mk: () => makeCrab() },
  { id: 'vulture', grp: 'foe', top: true, from: 31, icon: '🦅', mk: () => makeVulture() },
  { id: 'croc', grp: 'foe', top: true, from: 38, icon: '🐊', mk: () => makeLurker('croc') },
  ...['catfish', 'flood', 'boulder', 'eagle', 'croc', 'glacier'].map((k, i) => ({ id: 'boss_' + k, grp: 'boss', from: (i + 1) * 10, icon: BOSS_ICON[k], top: k === 'catfish' || k === 'croc' || k === 'eagle', mk: () => makeBossVisual(k, 1.4) })),
];
const STICKER_GRPS = ['friend', 'foe', 'boss'];
const stickerThumbCache = {};
function stickerThumb(st) {
  if (stickerThumbCache[st.id] !== undefined) return stickerThumbCache[st.id];
  try {
    const obj = st.mk();
    obj.traverse(o => { if (o.isSprite) o.visible = false; });   // (그림자·빛 번짐 스프라이트는 빼고 몸만)
    return (stickerThumbCache[st.id] = renderThumb(obj, st.top ? V(1, 1.1, -0.55) : V(0.75, 0.4, -1)));   // 얼굴(-z) 쪽에서 비스듬히 (납작한 물고기·새는 위에서 내려다보게)
  } catch (e) { return (stickerThumbCache[st.id] = null); }
}
const stickerHas = id => !!(save.stickers && save.stickers[id]);
let stickerQ = [], stickerShowT = 0, stickerNew = {};
// 처음 만나면 스티커를 붙이고 위에서 카드가 쏙 (보스처럼 이름 배너가 먼저 뜨는 건 delay 만큼 늦게)
function meet(id, delay = 0) {
  if (stickerHas(id)) return;
  const st = STICKERS.find(s => s.id === id); if (!st) return;
  (save.stickers = save.stickers || {})[id] = Date.now();
  save.coins = (save.coins || 0) + 3; persist(); updateCoinsHud(true);
  stickerNew[id] = true;
  cardToast(() => stickerThumb(st), t('stkNew'), stickerName(st) + '  🪙+3', delay, 2.6, st.icon);
}
// 위에서 쏙 내려오는 카드 (📒 새 스티커 · 🎅 선물): 차례로 하나씩
function cardToast(src, title, text, delay = 0, dur = 2.6, icon = '') { stickerQ.push({ src, title, text, at: elapsed + delay, dur, icon }); }
function stickerName(st) { return t('stk_' + st.id); }
function updateStickerToast(dt) {
  const el = $('#stickerToast');
  if (stickerShowT > 0) { stickerShowT -= dt; if (stickerShowT <= 0) el.classList.add('hidden'); return; }
  const q = stickerQ[0]; if (!q || elapsed < q.at) return;
  stickerQ.shift();
  const src = q.src(), img = el.querySelector('img');
  img.style.display = src ? '' : 'none'; if (src) img.src = src;
  el.querySelector('b').textContent = q.title;
  el.querySelector('span').textContent = (src || !q.icon ? '' : q.icon + ' ') + q.text;
  el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  stickerShowT = q.dur;
  Sfx.power(); setTimeout(() => Sfx.beep(true), 140);
}
// 가까이 지나가면 만난 걸로 치는 친구들 (개구리·꽃게·물새): 0.3초마다 둘러봄
let stickerScanT = 0;
function stickerScan(dt) {
  updateStickerToast(dt);
  if (state !== 'playing' || !world || (stickerScanT -= dt) > 0) return;
  stickerScanT = 0.3;
  const near = (o, r) => (o.x - P.x) ** 2 + (o.z - P.z) ** 2 < r * r;
  for (const f of world.frogs || []) if (f.g && near(f.g.position, 5)) { meet('frog'); break; }
  for (const c of world.crabs || []) if (c.g && near(c.g.position, 5)) { meet('crab'); break; }
  for (const b of world.swimBirds || []) if (b.g && near(b.g.position, 5.5)) meet(b.kind === 'mandarinF' ? 'mandarin' : b.kind);
}
// 📒 도감 화면
function openBook() {
  renderBook(); show('#book');
  $('#book .book-panel').scrollTop = 0;
}
function renderBook() {
  const got = STICKERS.filter(s => stickerHas(s.id)).length;
  $('#bookSub').innerHTML = t('bookSub', got, STICKERS.length) + `<br><span class="book-kids">${t('bookKids', babyTotal())}</span>`;
  const box = $('#bookList'); box.innerHTML = '';
  for (const grp of STICKER_GRPS) {
    const h = document.createElement('div'); h.className = 'book-cat'; h.textContent = t('bookGrp_' + grp); box.appendChild(h);
    const grid = document.createElement('div'); grid.className = 'book-grid'; box.appendChild(grid);
    for (const st of STICKERS.filter(s => s.grp === grp)) {
      const has = stickerHas(st.id), src = stickerThumb(st), d = document.createElement('div');
      d.className = 'stk' + (has ? ' got' : '') + (stickerNew[st.id] ? ' new' : '');
      d.innerHTML = (src ? `<img src="${src}" alt="">` : `<span class="stk-emo">${st.icon}</span>`) +
        `<span class="stk-name">${has ? stickerName(st) : '???'}</span>` +
        `<span class="stk-sub">${has ? t('stkGot') : t('stkFrom', st.from) + (st.night ? ' · ' + t('stkNight') : '')}</span>`;
      grid.appendChild(d);
    }
  }
  stickerNew = {};
}
// ---------- 🐥 구해 준 아기 오리들이 마지막 레벨 내 집 연못에 모여 놂 ----------
const babyTotal = () => Object.values(save.babyBest || {}).reduce((a, v) => a + (v || 0), 0);
const HOME_KIDS_MAX = 12;   // (많아도 연못에는 이만큼만: 4마리씩 3줄. 모은 수는 집 앞 팻말에)
function recordBabies(key) {   // 이번 판에 데려온 아기 수가 그 레벨 최고 기록보다 많으면 늘어난 만큼 집으로
  if (!babyGot) return 0;
  const B = save.babyBest = save.babyBest || {}, was = B[key] || 0;
  if (babyGot <= was) return 0;
  B[key] = babyGot; persist();
  return babyGot - was;
}
function buildHomeKids(w) {
  w.homeKids = [];
  const ctx = w.homeCtx; if (!ctx || !ctx.home) return;
  const total = babyTotal(), n = Math.min(HOME_KIDS_MAX, total); if (!n) return;
  w.group.add(makeKidsSign(ctx, total));   // 🪧 집 앞 팻말: 🐥 × 모은 수
  const groups = Math.ceil(n / 4);   // 네 마리씩 한 줄로 연못을 빙글빙글 (줄마다 다른 반지름·빠르기·방향)
  for (let k = 0; k < n; k++) {
    const gi = k % groups, pos = Math.floor(k / groups);
    const d = makeDuck({ scale: 0.44 }); w.group.add(d);
    const r = Math.min(ctx.PR - 0.8, 1.7 + (gi % 3) * 0.95);
    w.homeKids.push({ d, r, w: (0.17 + (gi % 4) * 0.035) * (gi % 2 ? -1 : 1), a0: gi * 2.1 - pos * 0.6 / r * (gi % 2 ? -1 : 1), ph: k * 0.9, x: null, z: null, yaw: 0 });
  }
}
function makeKidsSign(ctx, total) {   // 🪧 나무 팻말 (말뚝 + 판, 앞뒤에 "🐥 × N")
  const g = new THREE.Group(), a = ctx.momA + 0.36, r = ctx.PR + 0.5;
  g.position.set(ctx.c.x + Math.cos(a) * r, ctx.EY, ctx.c.z + Math.sin(a) * r);
  g.rotation.y = Math.atan2(ctx.c.x - g.position.x, ctx.c.z - g.position.z);   // 연못 쪽을 바라봄
  g.scale.setScalar(1.4);   // (집과 같은 크기 비율)
  sm(g, decoGeo.cyl, 0x7a4a26, 0, 0.42, 0, 0.05, 0.84, 0.05);
  addOutlined(g, BOX, toon(0xd9a066), V(0, 0.88, 0), V(0.86, 0.42, 0.06), true, 0.02);
  const tex = canvasTex(256, 128, (c, W, H) => {
    c.fillStyle = '#e8b878'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(120,70,30,.35)'; c.lineWidth = 3; for (let y = 30; y < H; y += 34) { c.beginPath(); c.moveTo(6, y); c.lineTo(W - 6, y); c.stroke(); }   // 나뭇결
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 74px sans-serif'; c.fillStyle = '#5a3a1a';
    c.fillText('🐥×' + total, W / 2, H / 2 + 4);
  });
  for (const sd of [1, -1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.38), new THREE.MeshBasicMaterial({ map: tex }));
    m.position.set(0, 0.88, sd * 0.032); if (sd < 0) m.rotation.y = Math.PI; g.add(m);
  }
  return g;
}
function updateHomeKids(dt) {
  const K = world && world.homeKids; if (!K || !K.length) return;
  const c = world.pondC;
  for (const h of K) {
    const a = h.a0 + elapsed * h.w, r = h.r + Math.sin(elapsed * 0.7 + h.ph) * 0.15;
    const tg = pondAvoid({ x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r }, 0.3);
    if (h.x === null) { h.x = tg.x; h.z = tg.z; }
    const px = h.x, pz = h.z, f = damp(3, dt);
    h.x += (tg.x - h.x) * f; h.z += (tg.z - h.z) * f;
    const vx = h.x - px, vz = h.z - pz;
    if (vx * vx + vz * vz > 1e-9) { let d = Math.atan2(-vx, -vz) - h.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); h.yaw += d * damp(5, dt); }
    h.d.position.set(h.x, c.y, h.z); h.d.rotation.y = h.yaw;
    cuteIdle(h.d, dt, elapsed + h.ph);
  }
}
function lookIconHtml(l, locked) {
  const src = lookThumb(l);
  if (!src) return l.icon;
  return `<img class="look-img${locked ? ' dim' : ''}" src="${src}" alt="">` + (locked ? '<span class="look-lock">🔒</span>' : '');
}
// 꾸미기 버튼 하나
function lookButton(l) {
  if ((l.snow || l.sledOnly) && !lookUnlocked(l)) return winterLookButton(l);
  const open = lookUnlocked(l), on = save.equip[l.slot] === l.id;
  const b = document.createElement('button');
  b.className = 'look-btn' + (open ? '' : ' locked') + (on ? ' on' : '') + (l.slot === 'home' ? ' reward' : '');
  b.innerHTML = `<span class="look-icon">${open || lookBuyable(l) ? lookIconHtml(l, !open) : '🔒'}</span><span class="look-name">${lookName(l)}</span>` +
    `<span class="look-sub">${!open ? '⭐ ' + l.need : l.slot === 'home' ? t('homeReward') : on ? t('equipped') : ''}</span>` +
    (!open && lookBuyable(l) ? `<span class="look-buy">${t('lookBuy', lookPrice(l))}</span>` : '');
  if (!open && lookBuyable(l)) {   // 🪙 아직 안 열린 꾸미기: 코인으로 바로 사기
    b.classList.add('buy'); if ((save.coins || 0) < lookPrice(l)) b.classList.add('poor');
    b.onclick = () => {
      const price = lookPrice(l), have = save.coins || 0;
      if (have < price) { Sfx.bump(); showToast(t('lookPoor', price - have), 1400); return; }
      save.coins = have - price; (save.looksBought = save.looksBought || {})[l.id] = true;
      if (l.slot !== 'home') save.equip[l.slot] = l.id;   // 산 건 바로 입어 봄
      persist(); updateCoinsHud(true); applyLook(); renderWardrobe();
      Sfx.coin(); setTimeout(() => Sfx.power(), 120); Sfx.quack(1.2); burst(P.x, P.y + 0.8, P.z, 14, 2, 0.07, 0.6);
      showToast(t('lookBought', l.icon, lookName(l)), 1500);
    };
  }
  if (open && l.slot !== 'home') b.onclick = () => {
    Sfx.click();
    save.equip[l.slot] = on ? null : l.id;   // 같은 걸 다시 누르면 벗기
    persist(); applyLook(); renderWardrobe();
    if (!on) { Sfx.quack(1.2); burst(P.x, P.y + 0.8, P.z, 10, 1.8, 0.07, 0.6); }
  };
  return b;
}
// ❄️ 아직 없는 겨울 꾸미기: 눈송이로 바꾸기 (겨울에만) · 🛷 얼음 왕관은 눈썰매 레이스 1등 상품
function winterLookButton(l) {
  const b = document.createElement('button'), price = l.snow, have = save.snow || 0, season = isWinter();
  b.className = 'look-btn locked buy' + (l.sledOnly || !season || have < price ? ' poor' : '');
  b.innerHTML = `<span class="look-icon">${lookIconHtml(l, true)}</span><span class="look-name">${lookName(l)}</span>` +
    `<span class="look-sub">${l.sledOnly ? t('sledPrize') : season ? '' : t('winterOnly')}</span>` +
    (l.sledOnly ? '' : `<span class="look-buy">${t('snowBuy', price)}</span>`);
  b.onclick = () => {
    if (l.sledOnly) { Sfx.bump(); showToast(t('sledPrizeHint'), 1800); return; }
    if (!season) { Sfx.bump(); showToast(t('winterOnlyHint'), 1600); return; }
    if (have < price) { Sfx.bump(); showToast(t('snowPoor', price - have), 1600); return; }
    save.snow = have - price; (save.looksBought = save.looksBought || {})[l.id] = true;
    save.equip[l.slot] = l.id;   // 바꾼 건 바로 입어 봄
    persist(); updateSnowHud(true); applyLook(); renderWardrobe();
    Sfx.coin(); setTimeout(() => Sfx.power(), 120); Sfx.quack(1.2); burst(P.x, P.y + 0.8, P.z, 14, 2, 0.07, 0.6);
    showToast(t('lookBought', l.icon, lookName(l)), 1500);
  };
  return b;
}
// 분류 팝업: 그 분류의 3가지 중에서 고르기 (고른 뒤에도 열려 있어서 바로 비교 가능)
let wdPopCat = null;
function openLookPop(cat) { wdPopCat = cat; renderLookPop(); $('#wdPop').classList.remove('hidden'); }
function closeLookPop() { wdPopCat = null; $('#wdPop').classList.add('hidden'); }
function renderLookPop() {
  $('#wdPopTitle').textContent = t('cat_' + wdPopCat);
  const box = $('#wdPopItems'); box.innerHTML = '';
  for (const l of LOOKS.filter(x => x.cat === wdPopCat)) box.appendChild(lookButton(l));
}
$('#wdPop').onclick = e => { if (e.target.id === 'wdPop') { Sfx.click(); closeLookPop(); } };
$('#btnWdPopClose').onclick = () => { Sfx.click(); closeLookPop(); };
$('#btnWardrobe').onclick = () => { Sfx.click(); openWardrobe(); };
$('#btnShop').onclick = () => { Sfx.click(); openShop(); };
$('#btnBook').onclick = () => { Sfx.click(); openBook(); };
$('#btnBookBack').onclick = () => { Sfx.click(); openLevels(); };
$('#btnShopBack').onclick = () => closeShop();
$('#btnWardrobeBack').onclick = () => { Sfx.click(); closeLookPop(); if (wdFromTitle) { state = 'levels'; showTitleScene(); } openLevels(); };
$('#btnPause').onclick = () => { Sfx.click(); pauseGame(); };
$('#btnControl').onclick = () => { Sfx.click(); if (gyroAvailable) setControlMode(controlMode === 'gyro' ? 'joy' : 'gyro'); };
$('#btnCalib').onclick = () => { Sfx.click(); calibrate(); };
const muteBtn = $('#btnMute');
const syncMute = () => { muteBtn.textContent = Sfx.isMuted() ? '🔇' : '🔊'; };
muteBtn.onclick = () => { Sfx.init(); Sfx.setMuted(!Sfx.isMuted()); syncMute(); };
syncMute();

// 📱 안드로이드 뒤로 가기 버튼 (앱에서만): 게임 중엔 일시정지, 메뉴에선 한 단계 뒤로, 첫 화면에서만 앱 종료
(() => {
  const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (!App || !App.addListener) return;
  App.addListener('backButton', () => {
    if (!$('#settings').classList.contains('hidden')) { $('#btnSetClose').click(); return; }   // ⚙️ 설정 → 한 단계 뒤로
    if (state === 'playing' || state === 'countdown') { pauseGame(); return; }
    if (state === 'paused') { const b = document.querySelector('#popButtons button'); if (b) b.click(); return; }   // 계속하기
    if (state === 'wardrobe') { if (wdPopCat) closeLookPop(); else $('#btnWardrobeBack').click(); return; }
    if (state === 'shop') { closeShop(); return; }
    if (!$('#book').classList.contains('hidden')) { $('#btnBookBack').click(); return; }
    if (state === 'levels') { $('#btnBackTitle').click(); return; }
    if (state === 'title') App.exitApp();
    // 도착·실패 화면에선 아무것도 안 함 (실수로 앱이 꺼지지 않게)
  });
})();

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pauseGame(); Sfx.suspend(); } else Sfx.resume();
});

let baseFov = 72, fovBoost = 0;
const appEl = $('#app');
function resize() {
  const w = appEl.clientWidth, h = appEl.clientHeight;   // 앱 프레임 크기 기준
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  baseFov = w / h < 0.8 ? 72 : 56; camera.fov = baseFov + fovBoost;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
applyLang();   // 저장된 언어로 첫 화면 글자 채우기
applyLook();   // 저장된 꾸미기 입히기
resize();

// 타이틀 배경: 레벨 1 연못에서 가족과 함께
showTitleScene();
requestAnimationFrame(frame);

// 디버그/테스트용 훅
if (DEV_BUILD) window.__duck = { P, get state() { return state; }, get noSave() { return noSave; }, set noSave(v) { noSave = !!v; }, startLevel, LEVELS, input, keys, tick, respawn, get heartItem() { return heartItem; }, get hearts() { return hearts; }, get shieldT() { return shieldT; }, get world() { return world; }, get duck() { return duck; }, camera, renderer, scene, THREE, applyLook, get save() { return save; }, get iceberg() { return iceberg; }, get eagle() { return eagle; }, get lurker() { return lurker; }, resetLurker, setIceT(v) { iceT = v; }, get quality() { return quality; }, setQuality, perf, meet, xmasGreet, openBook, openShop, isXmas, get babyGot() { return babyGot; }, set babyGot(v) { babyGot = v; }, recordBabies, ads, outOfHearts, slingLaunch };
})();
