// =====================================================================
// Duckling's Journey - 레벨 데이터
// S(길이, 벽, 폭?)          : 직선 구간
// C(각도, 반지름, 벽, 폭?)   : 코너 (각도 + = 좌회전, - = 우회전)
// flow = 유속, width = 물길 폭, cross = 좌우로 흔드는 옆 물살 세기
// 벽: 'both' | 'none' | 'L' | 'R'  ('none' = 추락 위험 구간)
// F(낙차, 길이?)            : 폭포 (양쪽 난간, 타면 빨라짐). 낙차가 크면 길이도 길게
// PRD 3.1: 레벨 N 에는 코너가 정확히 N 개 (레벨 6~25. 입문 레벨 1~5는 손으로 만든 코스, 26~ 는 한 판 길이 상한 → cornersFor)
// 폭포: 레벨 6~10 = 1개, 11~15 = 2개, ... 56~60 = 11개 (5레벨마다 1개씩 추가)
// 제한 시간(타임어택)은 코스 길이와 유속으로 game.js 에서 자동 계산
// =====================================================================
function S(len, walls, w) { return { t: 'S', len, walls, w }; }
function C(angle, radius, walls, w) { return { t: 'C', angle, radius, walls, w }; }
function F(drop, len) { return { t: 'F', len: len || Math.max(1.8, drop * 1.25), drop, walls: 'both' }; }
// J: 점프대 (경사로 2.0 → 끊어진 물길 3.8). 속도를 내서 날아가야 건너감
function J() { return { t: 'J', len: 5.8, ramp: 2.0, gap: 3.8, h: 0.7, walls: 'both' }; }
// 🎯 멀리뛰기: 가속 경사로(ramp) → 넓은 빈 공간(gap)을 날아서 → 아래쪽 넓은 착지 수영장(과녁)에 착수
function LJ(gap, drop) { return { t: 'L', len: +(3 + gap).toFixed(2), ramp: 3, h: 1.0, gap: +gap.toFixed(2), drop: +drop.toFixed(2), walls: 'both' }; }
// 🛝 급류 워터슬라이드: 좌우로 굽이치며 쭉 내려가는 빠른 미끄럼틀 (drop 만큼 내려감)
function SL(angle, radius, drop) { return { t: 'C', angle, radius, walls: 'both', slide: true, drop: +drop.toFixed(2) }; }
// 물 엘리베이터 오르막 (나선 슬라이드로 내려간 만큼 다시 올라옴)
// ⛰️ 절벽: 물길이 뚝 끊기고 drop 만큼 아래의 넓고 깊은 웅덩이(pool)로 떨어짐
function CL(drop, w) { return { t: 'CL', len: 9.2, gap: 1.2, poolLen: 8, drop: +drop.toFixed(2), walls: 'both', w: +w.toFixed(2) }; }
// 🎢 세로 한 바퀴(루프): 넓은 직선 위에서 가속 물살을 타고 들어가 관을 따라 한 바퀴 빙 돌고 옆 줄로 나옴
function LP(w) { return { t: 'S', len: 16, walls: 'both', w: +w.toFixed(2), loop: true }; }
// 🪃 부메랑 미끄럼틀: 가파른 빨강·주황 미끄럼틀(bmIn)로 drop 만큼 쭉 내려가 → 끝의 크게 휜 벽을 타고 올라갔다가
//    뒤로 미끄러져 내려와 → 옆 물길로 왔던 방향 반대로 (180° 짧은 U턴 조각 = boom, 오리는 game.js boomStep 이 벽 위로 태움)
function BOOM(sg, w, drop, R, inLen = 9) {
  return [{ t: 'S', len: inLen, walls: 'both', w: +w.toFixed(2), slide: true, drop: +drop.toFixed(2), bmIn: true },
    { t: 'C', angle: sg * 180, radius: +R.toFixed(2), walls: 'both', w: +w.toFixed(2), boom: true },
    { t: 'S', len: 3, walls: 'both', w: +w.toFixed(2) }];
}
const BOOM_LEVELS = [32, 36, 39, 46, 54];
const SMALL_BOOM_LEVELS = [13, 19, 24];   // 🪃 작은 부메랑 (레벨 10~30 도 볼거리가 있게: 벽 크기 0.65배 · 낮게 내려감)
// 🪃🪃 아주 작은 부메랑 줄줄이 (벽 크기 0.42배): 놀이기구처럼 2~3개를 지그재그로 이어 탐
//    부메랑 → 나온 길 아래에서 U턴 → 옆에서 다시 올라가 다음 부메랑 … (벽은 위쪽에 나란히, U턴은 아래쪽에 나란히 → 코스 방향은 그대로)
const TINY_BOOM_LEVELS = [8, 18, 27, 44];
const TINY_BOOM_K = 0.42;
// 🌪️ 깔때기(토네이도) 미끄럼틀: 미끄럼틀(fnIn)로 큰 그릇 가장자리에 들어가 → 그릇 벽을 빙글빙글 돌며 가운데로 → 가운데 구멍으로 쑥 빠져
//    → 그릇 아래 관을 지나 drop 만큼 낮은 물길로 나옴 (fun 조각: 곧은 길, 오리는 game.js funStep 이 태움). rb = 그릇 반지름, sg = 도는 방향
function FUN(w, rb, drop, sg) {
  return [{ t: 'S', len: 8, walls: 'both', w: +w.toFixed(2), slide: true, drop: 1, fnIn: true },
    { t: 'S', len: +(rb * 2 + 1.5).toFixed(2), walls: 'both', w: +w.toFixed(2), fun: true, rb, sg, drop: +drop.toFixed(2) },
    { t: 'S', len: 3, walls: 'both', w: +w.toFixed(2) }];
}
const FUN_LEVELS = [34, 41, 49, 57];
const SMALL_FUN_LEVELS = [16, 22, 28];   // 🌪️ 작은 깔때기 (그릇 반지름 3.6 · 얕고 짧게 돎)
const TINY_FUN_LEVELS = [7, 12, 31, 52];   // 🌪️ 아주 작은 깔때기 (그릇 반지름 2.4: 물 위에서 빙글 돌다 구멍으로 쏙 → 바로 아래 물길로)   // 🌪️ 깔때기 미끄럼틀이 나오는 레벨   // 🪃 부메랑 미끄럼틀이 나오는 레벨 (+ 슬라이드 레이스 2·4)
// 🚃 광산 기차: 물길이 끝나고 승강장 → 기차 1칸을 타고 오르내리는 레일 → 갈림 레일(🪙 코인 / ⚡ 빠른 길) → 다시 물길로 풍덩
const MC_LEN = 90;   // 레일 길이 (예전 30의 3배)
// 레일 모양: 좌우로 굽이치는 S자 (조각마다 [길이, 각도]). 큰 커브부터 시도하고, 겹치면 더 완만한 모양으로
const MC_SHAPES = [
  [[22, 70], [46, -120], [22, 70]],
  [[25, 60], [40, -90], [25, 60]],
  [[25, 40], [40, -60], [25, 40]],
  [[30, 30], [30, -30], [30, 30]],
  [[90, 30]],
];
function MC(shape, sg) {   // cu0~cu1: 레일 전체에서 이 조각이 차지하는 구간 (언덕·갈림 레일 모양을 레일 전체 기준으로)
  let at = 0;
  return shape.map(([len, ang]) => {
    const p = { t: 'C', angle: sg * ang, radius: +(len / (Math.abs(ang) * Math.PI / 180)).toFixed(2), walls: 'none', w: 8.0, cart: true, cu0: +(at / MC_LEN).toFixed(4), cu1: +((at + len) / MC_LEN).toFixed(4) };
    at += len; return p;
  });
}
function UP(rise) { return { t: 'S', len: +(rise * 3.3 + 2).toFixed(2), walls: 'both', liftUp: true, rise: +rise.toFixed(2), drop: -rise }; }
// 🪨 징검다리: 돌(stone) ↔ 빈 틈(hop) 번갈아. 돌은 좌우로 조금씩 엇갈림(so)
function STONES(count, rnd) {
  const out = [];
  for (let k = 0; k < count; k++) {
    out.push({ t: 'S', len: 1.0, walls: 'none', w: 2.2, hopGap: true });
    out.push({ t: 'S', len: 1.6, walls: 'none', w: 2.2, stone: true, so: +((k % 2 ? 1 : -1) * (0.45 + rnd() * 0.45)).toFixed(2) });
  }
  out.push({ t: 'S', len: 1.0, walls: 'none', w: 2.2, hopGap: true });
  return out;
}
// K: 갈림길 (가운데 섬이 물길을 둘로 나눔). side 쪽(1=왼쪽, -1=오른쪽)은 ⚡빠른 물살 + 바깥 난간 없음, 반대쪽은 느리지만 안전
// V: 깊은 골짜기 폭포 (깊이 쑥 떨어졌다가 물 엘리베이터를 타고 다시 원래 높이로 올라옴)
// 떨어지는 쪽은 짧고 가파르게(스릴), 올라오는 쪽은 예전처럼 길게
function V(depth) {
  const drop = depth * 0.5 + 1.2, rise = depth * 2.15 + 1.95, len = +(drop + rise).toFixed(2);
  return { t: 'V', len, depth, A: +(drop / len).toFixed(3), walls: 'both' };
}
// fv = 갈림길 종류, ns = 빠른 쪽이 좁아지기 시작하는 곳(0~1), sq = 섬이 빠른 쪽으로 밀리는 정도
// 빠른 길 쪽에도 벽이 있음 (예전엔 빠른 쪽 난간이 없어서 떨어지기 쉬웠음)
function K(len, side, w, ih, fv = 'classic', ns = 0.38, sq = 0.65) { return { t: 'S', len, walls: 'both', w, fork: true, fside: side, ih, fv, ns, sq }; }
// 🔀 갈림길 종류: 기본 / 긴 섬(장애물 3개, 빠른 길에 코인) / 짧은 섬(꽃게 1마리, 빠른 길에 코인) / 넓은 섬(꽃게 2마리)
const FORK_KINDS = ['classic', 'long', 'short', 'wide'];
// 🔀↪ 굽은 갈림길: 같은 길이로 bend(도)만큼 휘어짐. 빠른 쪽이 커브 바깥
function curveFork(k, bend) {
  const a = Math.abs(bend) * Math.PI / 180;
  return { ...k, t: 'C', angle: -k.fside * Math.abs(bend), radius: +(k.len / a).toFixed(2) };
}
function forkPiece(kind, fs, fw, ih, r) {
  if (kind === 'long') return K(+(30 + r * 4).toFixed(1), fs, fw, ih, kind, 0.28, 0.8);
  if (kind === 'short') return K(+(15 + r * 2).toFixed(1), fs, fw, ih, kind, 0.3, 0.55);
  if (kind === 'wide') return K(+(22 + r * 3).toFixed(1), fs, +(fw + 1).toFixed(2), +(ih * 1.7).toFixed(2), kind, 0.38, 0.65);
  return K(+(20 + r * 4).toFixed(1), fs, fw, ih);
}

// 🎈🧩 공터(AR): 길을 지나면 화면을 가득 채우는 넓은 네모 공터가 나옴 (화면은 멈추고 오리만 움직임)
//   입구 = 아래 한쪽 구석, 출구 = 대각선 반대편 위 구석. 공터는 늘 화면 위쪽(북쪽)을 향하게 들어감 (앞에 방향 맞추는 커브)
//   'balloon': 물이 흐르는(좌우 물살 lr / 큰 회오리 whirl) 공터에 떠 있는 풍선을 모두 건드려 하늘로 날려 보내면 출구가 열림
//   'maze'   : 작은 미로를 지나 출구로
//   샘플은 입구 → 출구 대각선으로 이어짐 (방향 t 는 그대로 앞쪽). 공터 안은 game.js 의 arenaStep 이 자유롭게 움직임
const AR_W = 10, AR_D = 20, AR_CELL = 2.0;   // 풍선 공터: 가로 10 × 세로 20 (세로 화면을 꽉 채우게 세로로 길쭉). AR_CELL = 입구·출구 폭 = 미로 칸 크기
const AR_MAZE_W = 14, AR_MAZE_D = 28;        // 미로 공터는 더 크게: 가로 7칸 × 세로 14칸 (화면엔 오리가 조금 작게 보임)
const ARENA_LEVELS = { 40: ['balloon', 'whirl'], 42: ['maze'], 45: ['balloon', 'lr'], 47: ['maze'], 50: ['balloon', 'whirl2'], 52: ['maze'], 55: ['balloon', 'whirl3'], 57: ['maze'] };   // 루프·광산 기차 없는 뒤쪽 레벨
function AR(kind, sg, fk) {
  const aw = kind === 'maze' ? AR_MAZE_W : AR_W, ad = kind === 'maze' ? AR_MAZE_D : AR_D;   // aw = 가로, ad = 세로(앞쪽)
  return { t: 'AR', len: +Math.hypot(ad, aw - AR_CELL).toFixed(3), walls: 'both', arena: kind, sg, fk: fk || '', aw, ad };
}   // sg = 1: 출구가 오른쪽 위, -1: 왼쪽 위

// 레벨 1~5 입문: 코너 개수 규칙(N개) 없이 손으로 만든 코스.
// 레벨 6 이후에도 나오는 재료(여러 모양 코너 · 폭포 · 난간 없는 구간 · 작은 점프대)만 써서 리듬을 재밌게
// (워터슬라이드 · 갈림길 · 절벽 · 루프 같은 큰 장치는 뒤 레벨의 즐거움으로 남겨 둠)
let LEVELS = [
  {
    name: '첫 물놀이',
    flow: 2.2, width: 4.2, lakeY: -3.6,
    pieces: [                       // 살랑살랑 좌우로 흔들리며 → 🪜 계단 폭포 두 번 슝슝 → 오른쪽으로 크게 → 마지막 폭포
      S(9, 'both'),
      C(35, 9, 'both'),
      S(3, 'both'),
      F(0.7),
      S(2.2, 'both'),
      F(0.7),
      S(4, 'both'),
      C(-35, 9, 'both'),
      S(3, 'both'),
      C(-90, 6.5, 'both'),
      S(5, 'both'),
      F(0.8),
      S(9, 'both'),
    ],
  },
  {
    name: '두근두근 물길',   // 난간 없는 다리 + 처음 만나는 둥근 U턴
    flow: 2.4, width: 4.0, cross: 1.8, lakeY: -3.4,
    pieces: [
      S(9, 'both'),
      C(90, 6, 'both'),
      S(3, 'both'),
      F(1.0),
      S(3, 'both'),
      S(8, 'none'),
      S(3, 'both'),
      C(-180, 6.5, 'both'),          // ↩ 크게 빙 도는 U턴
      S(3, 'both'),
      S(8, 'none'),
      S(3, 'both'),
      F(1.0),
      S(3, 'both'),
      C(90, 6, 'both'),
      S(6, 'both'),
    ],
  },
  {
    name: '빨라진 물살',
    flow: 3.0, width: 3.8, cross: 2.0, lakeY: -2.6,
    pieces: [                       // ㄷ자로 꺾여 되돌아옴 → 🦘 첫 점프대 → 좌우로 출렁이는 S자 → 폭포 → 갈고리 커브
      S(9, 'both'),
      C(-90, 4.5, 'both'),
      S(3, 'both'),
      C(-90, 4.5, 'both'),
      S(4, 'both'),
      { ...J(), gap: 2.6, len: 4.6, jet: true },   // 첫 점프대는 틈이 짧아서 그냥 흘러가도 넘음
      S(4, 'both'),
      S(6, 'none'),
      S(3, 'both'),
      C(60, 5.5, 'both'),
      C(-60, 5.5, 'both'),
      S(3, 'both'),
      F(1.0),
      S(3, 'both'),
      C(35, 6.5, 'both'),            // 🪝 같은 쪽으로 두 번 (살짝 → 조금 더)
      S(2.5, 'both'),
      C(55, 5.5, 'R'),
      S(6, 'none'),
      S(4, 'both'),
    ],
  },
  {
    name: '코너 끝 낭떠러지',
    flow: 3.0, width: 3.6, cross: 2.2, lakeY: -4.6,
    pieces: [                       // 크게 휘는 둥근 커브 + 코너 직후 난간 없음 + 🌀 바깥 난간만 있는 긴 커브 + 계단 폭포
      S(8, 'both'),
      C(150, 7.5, 'both'),
      S(6, 'none'),
      S(3, 'both'),
      F(1.1),
      S(3, 'both'),
      C(-40, 6.5, 'L'),              // 🌀 같은 쪽으로 세 번 휘어 도는 긴 커브 (안쪽 난간 없음)
      S(2, 'both'),
      C(-40, 6.5, 'L'),
      S(2, 'both'),
      C(-40, 6.5, 'L'),
      S(7, 'none'),
      S(3, 'both'),
      C(90, 5.5, 'R'),
      S(3, 'both'),
      F(1.0),
      S(2.2, 'both'),
      F(1.0),
      S(3, 'both'),
      S(6, 'none'),
      S(3, 'both'),
      C(-90, 5.5, 'L'),
      S(8, 'none'),
      S(4, 'both'),
    ],
  },
  {
    name: 'S자 아슬아슬',
    flow: 3.1, width: 3.0, cross: 2.2, lakeY: -3.6,
    pieces: [                       // 점프대로 시작 → 난간 없는 S자 연속 → 폭포 → 바깥 난간만 있는 U턴 → 마지막 폭포
      S(8, 'both', 3.6),
      { ...J(), gap: 2.8, len: 4.8, jet: true, w: 3.6 },
      S(4, 'both', 3.6),
      S(4, 'none', 3.2),
      C(-90, 4.8, 'L'),
      S(3, 'none'),
      C(90, 4.8, 'none'),
      S(5, 'none'),
      C(-90, 4.8, 'none'),
      S(2.5, 'none'),
      C(90, 4.8, 'R'),
      S(4, 'both', 3.2),
      F(1.2),
      S(4, 'both', 3.2),
      C(-180, 5.5, 'L'),             // ↩ 바깥 난간만 있는 U턴
      S(5, 'none'),
      S(3, 'both', 3.2),
      F(1.0),
      S(4, 'both', 3.4),
    ],
  },
];

// ---------------------------------------------------------------------
// 코스 겹침 검사: 물길이 자기 자신이나 도착 섬과 겹치면 true
// ---------------------------------------------------------------------
function courseOverlaps(def, checkPond = true) {
  const pts = []; let x = 0, z = 0, th = -Math.PI / 2, d = 0, acc = 0, y = 0, tg = 0, inT = false;
  for (const p of def.pieces) {
    if (p.tight && !inT) tg++; inT = !!p.tight;   // 🪃 tight: 작은 부메랑처럼 일부러 나란히 붙인 조각 묶음 (묶음 안끼리는 겹쳐도 됨)
    const len = p.t === 'C' ? Math.abs(p.angle * Math.PI / 180) * p.radius : p.len;
    if (p.t === 'AR') {   // 🎈🧩 공터: 네모 안을 점으로 채우고 출구(대각선 위 구석)로 건너뜀
      const fx = -Math.sin(th), fz = -Math.cos(th), nx = fz, nz = -fx, v0 = p.sg * AR_CELL / 2, v1 = -p.sg * (p.aw - AR_CELL / 2);
      for (let u = 0.75; u < p.ad; u += 1.5) for (let k = 0; k <= 8; k++) {
        const v = v0 + (v1 - v0) * k / 8;
        pts.push({ x: x + fx * u + nx * v, z: z + fz * u + nz * v, d: d + len * u / p.ad, y, w: 1.2 });
      }
      const sh = -p.sg * (p.aw - AR_CELL);
      x += fx * p.ad + nx * sh; z += fz * p.ad + nz * sh; d += len; acc = 0;
      continue;
    }
    const n = Math.max(1, Math.round(len / 0.25)), ds = len / n;
    const dth = p.t === 'C' ? (p.angle * Math.PI / 180) / n : 0;
    for (let i = 0; i < n; i++) {
      th += dth / 2; x -= Math.sin(th) * ds; z -= Math.cos(th) * ds; th += dth / 2; d += ds; acc += ds;
      y -= (p.drop || 0) / n;
      if (acc >= 1) { acc = 0; pts.push({ x, z, d, y, w: (p.w || def.width) / 2, tg: p.tight ? tg : 0 }); }
      if (p.fun && i === Math.round(n * (p.rb + 0.2) / len)) pts.push({ x, z, d, y: y + p.drop * 0.5, w: p.rb + 0.6 });   // 🌪️ 깔때기 그릇 (반지름만큼)
    }
  }
  const tx = -Math.sin(th), tz = -Math.cos(th);
  const pond = { x: x + tx * 4.8, z: z + tz * 4.8 };
  // 6×6 격자에 점을 넣고 이웃 칸끼리만 비교 (빠름)
  const CELL = 6, grid = new Map();
  for (const a of pts) {
    if (checkPond && a.d < d - 12 && Math.hypot(a.x - pond.x, a.z - pond.z) < 9.5 + a.w) return true;
    const cx = Math.floor(a.x / CELL), cz = Math.floor(a.z / CELL);
    for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const cell = grid.get(ix + ',' + iz);
      if (cell) for (const b of cell)
        if (a.d - b.d >= 14 && !(a.tg && a.tg === b.tg) && Math.abs(a.y - b.y) < 2.6 && Math.hypot(a.x - b.x, a.z - b.z) < a.w + b.w + 2.2) return true;   // 2.6 넘게 위아래면 다리처럼 지나감
    }
    const key = cx + ',' + cz;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(a);
  }
  return false;
}

// ---------------------------------------------------------------------
// 레벨 6 ~ 60 자동 생성 (고정 시드라서 매번 같은 코스)
// 코스 조각을 섞어서 다이나믹하게:
//   지그재그 / U턴(둥근 180°) / ㄷ자(네모 180°) / 크게 휘는 둥근 커브 / S자 / 한 번 꺾기
// 겹치는 코스가 나오면 시드를 바꿔 다시 만듦.
// 레벨이 오를수록 유속·옆 물살 증가, 폭·코너 반지름 감소, 난간 없는 구간 증가
// ---------------------------------------------------------------------
(function generateLevels() {
  const seeded = a => () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  // 📏 한 판 길이 상한: 레벨 1~25 는 코너 N개, 26~ 는 0.2개씩만 늘어남 (30:26, 40:28, 50:30, 60:32)
  //    예전엔 레벨 60 이 코너 60개 · 한 판 4분이라 길고 지루했음
  const cornersFor = n => n <= 25 ? n : 25 + Math.round((n - 25) * 0.2);
  function build(n, rng, opt = {}) {
    const k = Math.min(1, (n - 6) / 14);         // 레벨 6~20: 0 → 1
    const k2 = Math.max(0, (n - 20) / 20);       // 레벨 21~40: 0 → 1, 41~60: 1 → 2
    const nc = cornersFor(n);                    // 코너 수 (26~ 는 천천히 늘어 한 판이 너무 길어지지 않게). 난이도 값들은 그대로 n 으로
    const R = 5.4 - 0.7 * k;
    const falls = Math.min(7, Math.floor((n - 1) / 5));       // 6~10:1, 11~15:2, ... 36~60:7 (📏 한 판 길이 상한: 더는 안 늘림)
    const fallAfter = [];
    for (let j = 1; j <= falls; j++) fallAfter.push(Math.round(nc * j / (falls + 1)));
    // 큰 폭포: 레벨 11부터 1개, 36부터 2개. 호수(수면) 위로 1.5 이상 남도록 낙차를 맞춤
    const lakeY = -1.3 - Math.floor((n - 1) / 5) * 2;   // game.js 의 lakeYFor 와 같은 식
    const bigN = n < 11 ? 0 : n < 36 ? 1 : 2;
    const bigAt = bigN === 1 ? [Math.floor(falls / 2)] : bigN === 2 ? [Math.floor(falls / 3), Math.floor(falls * 2 / 3)] : [];
    // 🎯 멀리뛰기(레벨 10~) · 🛝 워터슬라이드(레벨 12~)도 내려가므로 호수 위 여유 안에서 낙차를 나눠 씀
    const avail = Math.max(0, -lakeY - 1.5 - falls * 1.2);
    const hasJump = n >= 10 && !opt.noJump, hasSlide = n >= 12 && !opt.noSlide;
    const jumpD = hasJump ? Math.min(1.2, avail * 0.4) : 0, slideD = hasSlide ? Math.min(2.4, Math.max(0, avail - jumpD)) : 0;
    let cliffD = n >= 6 ? Math.min(3.2, Math.max(0, avail - jumpD - slideD)) : 0;   // ⛰️ 절벽 높이: 호수 위 여유만큼 (낮은 절벽 1.2~ / 높은 절벽 ~3.2)
    if (cliffD < 1.2) cliffD = 0;
    const budget = -lakeY - 1.5 - (falls - bigN) * 1.2 - jumpD - slideD - cliffD;
    const bigDrop = bigN ? Math.min(budget / bigN, 3.5 + 3 * Math.min(1, (n - 11) / 40) + rng() * 0.8) : 0;
    // 커브 중간 난간 끊김: 레벨 8부터, 높을수록 자주
    const pGap = n < 8 ? 0 : 0.28 + 0.4 * Math.min(1, (n - 8) / 40);   // 난이도↑: 커브 난간 끊김 더 자주
    const gapCurve = p => {
      if (!pGap || p.t !== 'C' || Math.abs(p.angle) < 75 || p.walls === 'none' || rng() >= pGap) return [p];
      const outer = p.angle > 0 ? 'R' : 'L', inner = outer === 'R' ? 'L' : 'R';
      const cut = rng() < 0.6 ? outer : inner;                 // 바깥쪽(더 어려움) 또는 안쪽 난간을 잠깐 없앰
      const mid = p.walls === 'both' ? (cut === outer ? inner : outer) : p.walls === cut ? 'none' : p.walls;
      if (mid === p.walls) return [p];
      const f = 0.25 + rng() * 0.12, g = 1 - 2 * f;            // 앞뒤 난간 있음, 가운데 약 1/4~1/2 은 끊김
      return [C(p.angle * f, p.radius, p.walls, p.w), C(p.angle * g, p.radius, mid, p.w), C(p.angle * f, p.radius, p.walls, p.w)];
    };
    const jumps = n < 35 ? 0 : Math.min(3, 1 + Math.floor((n - 35) / 10));   // 점프대: 35:1, 45:2, 55:3
    const jumpAfter = [];
    for (let j = 1; j <= jumps; j++) jumpAfter.push(Math.round(nc * (j - 0.5) / jumps) + 1);
    let ji = 0;
    // 🔀 갈림길: 레벨 16~35 = 1개, 36~ = 2개. 코스 모양이 예전과 같게 따로 만든 난수 사용
    const frng = seeded(n * 131 + 7);
    const hard0 = Math.min(1, (n - 6) / 30), width0 = (3.6 - 0.5 * k) * (1 - 0.1 * hard0);
    const forks = n < 16 ? 0 : n < 36 ? 1 : 2;
    const forkAfter = forks === 1 ? [Math.round(nc * 0.62)] : forks === 2 ? [Math.round(nc * 0.34), Math.round(nc * 0.8)] : [];
    let ki = 0;
    // 레벨마다 갈림길 종류가 달라짐. 한 레벨에 2개면 서로 다른 종류
    const fk0 = Math.floor(frng() * FORK_KINDS.length), forkKinds = [FORK_KINDS[fk0], FORK_KINDS[(fk0 + 1 + Math.floor(frng() * 3)) % FORK_KINDS.length]];
    // 🎢 골짜기 폭포: 레벨 14부터 코스 40% 쯤에 1개. 호수(수면) 위로 1.3 이상 남는 만큼만 깊게
    const dipAt = n < 14 ? -1 : Math.round(nc * 0.4);
    let dipped = false;
    const jumpAt = hasJump ? Math.round(nc * 0.5) : -1, slideAt = hasSlide ? Math.round(nc * 0.72) : -1;
    let bigJumped = false, slid = false, stoned = false, raced = false, cliffed = false;
    const cliffAt = n >= 6 ? Math.round(nc * 0.62) : -1;
    const loopAt = n >= 31 && n % 5 === 3 ? Math.round(nc * 0.42) : -1;   // 🎢 루프: 31레벨부터 5개 중 1개 (33·38·43·48·53·58)
    let looped = false;
    const cartAt = n >= 41 && (n % 5 === 1 || n % 5 === 4) ? Math.round(nc * 0.25) : -1;   // 🚃 광산 기차: 41·44·46·49·51·54·56·59
    let carted = false;
    const tinyBoom = TINY_BOOM_LEVELS.includes(n), tinyFun = TINY_FUN_LEVELS.includes(n);
    const smallBoom = SMALL_BOOM_LEVELS.includes(n) || tinyBoom, smallFun = SMALL_FUN_LEVELS.includes(n) || tinyFun;
    const boomAt = BOOM_LEVELS.includes(n) || smallBoom ? Math.round(nc * (smallBoom ? 0.15 : 0.3)) : -1;   // (작은 부메랑은 앞쪽: 골짜기·절벽·미끄럼틀 자리를 뺏지 않게)   // 🪃 부메랑 미끄럼틀 (코스 30% 쯤)
    let boomed = false;
    const funAt = FUN_LEVELS.includes(n) || smallFun ? Math.round(nc * (smallFun ? 0.25 : 0.66)) : -1;   // (작은 깔때기는 앞쪽: 골짜기·절벽·미끄럼틀 자리를 뺏지 않게)   // 🌪️ 깔때기 미끄럼틀 (코스 66% 쯤)
    let funned = false;
    const arenaSpec = ARENA_LEVELS[n], arenaAt = arenaSpec ? Math.round(nc * 0.55) : -1;   // 🎈🧩 공터 (코스 55% 쯤)
    let arenaed = false;
    const raceAt = -1;   // 🏁 라이벌 레이싱: 지금은 끔 (켜려면 n >= 15 && !opt.noRace ? Math.round(nc * 0.45) : -1)
    const stoneAt = -1;   // 🪨 징검다리: 너무 어려워서 지금은 끔 (켜려면 n >= 8 ? Math.round(nc * 0.27) : -1)
    const flow0 = (2.8 + 0.6 * k + 0.2 * k2) * (1 + 0.1 * Math.min(1, (n - 6) / 30));
    const cw = (turn, long) => {                 // 코너 난간 (U턴·둥근 커브처럼 긴 커브는 바깥 난간은 항상 있음)
      const outer = turn > 0 ? 'R' : 'L';
      const w = rng() < 0.65 - 0.45 * k ? 'both' : (rng() < 0.6 ? outer : 'none');   // 난이도↑: 양쪽 난간 코너 줄임
      return long && w === 'none' ? outer : w;
    };
    const side = () => (rng() < 0.5 ? 1 : -1);
    const pick = arr => arr[Math.floor(rng() * arr.length)];
    // 코너 모양 조각들. 예전엔 좌우로 번갈아 꺾는 zig·S 와 90° 가 대부분이라 길이 지그재그로 비슷비슷했음
    // → 같은 쪽으로 이어 도는 hook·sweep, 살짝 꺾는 kink, 여러 각도(30~150°)를 섞어 리듬이 달라지게
    const PATTERNS = [
      { name: 'zig',   c: 2, w: 1.6, make: s => { const a = pick([45, 60, 90, 90]); return [C(s * a, R, cw(s)), S(3 + rng() * 3, 'both'), C(-s * a, R, cw(-s))]; } },
      { name: 'U',     c: 1, w: 2, make: s => [C(s * 180, R * 0.9, cw(s, true))] },
      { name: 'box',   c: 2, w: 2, make: s => [C(s * 90, R * 0.75, cw(s)), S(3 + rng() * 3, 'both'), C(s * 90, R * 0.75, cw(s))] },
      { name: 'round', c: 1, w: 2, make: s => [C(s * (120 + 15 * Math.floor(rng() * 5)), R * 1.5, cw(s, true))] },
      { name: 'S',     c: 2, w: 1.2, make: s => { const a = 45 + 15 * Math.floor(rng() * 4); return [C(s * a, R, cw(s)), C(-s * a, R, cw(-s))]; } },
      { name: 'turn',  c: 1, w: 2, make: s => { const a = pick([45, 60, 90, 120]); return [C(s * a, R * (a < 90 ? 1.3 : 1), cw(s, a > 100))]; } },
      // 🪝 같은 쪽으로 두 번: 살짝 → 조금 더 (갈고리 모양, 합쳐서 75~105°)
      { name: 'hook',  c: 2, w: 1.4, make: s => { const a = pick([30, 45]), b = pick([45, 60]); return [C(s * a, R * 1.2, cw(s)), S(2 + rng() * 3, 'both'), C(s * b, R, cw(s))]; } },
      // 🌀 같은 쪽으로 세 번 연달아 휘어 도는 긴 커브 (합쳐서 90~120°)
      { name: 'sweep', c: 3, w: 1.1, make: s => { const out = []; for (let j = 0; j < 3; j++) { const a = pick([30, 35, 40]); out.push(C(s * a, R * 1.15, cw(s))); if (j < 2) out.push(S(1.5 + rng() * 2.5, 'both')); } return out; } },
      // ↗ 살짝만 꺾기 (30~45°)
      { name: 'kink',  c: 1, w: 0.8, make: s => [C(s * pick([30, 40, 45]), R * 1.4, cw(s))] },
    ];
    let lastPat = '', lastSign = 0;
    // 한 조각씩 붙이면서 매번 겹침 검사. 동쪽(오른쪽)에서 많이 벗어나는 방향은 뒤로 미룸
    const pieces = [S(8, 'both')];
    let c = 0, fi = 0, heading = 0;
    const turnOf = ps => ps.reduce((a, p) => a + (p.t === 'C' ? p.angle : 0), 0);
    const norm = h => ((h + 540) % 360) - 180;
    while (c < nc) {
      const left = nc - c;
      const cands = [];
      for (const pat of PATTERNS) if (pat.c <= left && (pat.name !== 'sweep' || n >= 20))   // 🌀 3코너짜리는 코너 많은 레벨에서만 (짧은 레벨은 장치 넣을 자리가 모자람)
        for (const s of [1, -1]) {
          const ps0 = pat.make(s), first = ps0.find(p => p.t === 'C');
          const ps = first && Math.sign(first.angle) === lastSign ? [S(2.5, 'both'), ...ps0] : ps0;   // 같은 쪽 코너가 붙어서 하나로 합쳐 보이지 않게 짧은 직선
          const h = norm(heading + turnOf(ps));
          // 서쪽(왼쪽)으로 가는 중이면 다시 돌아오는 조각을 우선. U/ㄷ/둥근 커브는 자주 나오게 가산점
          const wasWest = Math.abs(heading) > 135, goesWest = Math.abs(h) > 135;
          const fancy = pat.name === 'U' || pat.name === 'box' || pat.name === 'round' || pat.name === 'hook' || pat.name === 'sweep' ? 0.45 : 0;
          const repeat = pat.name === lastPat ? 0.7 : 0;                 // 같은 조각 연달아 나오는 건 줄임
          const sameWay = s === lastSign && Math.abs(h) <= 75 ? 0.25 : 0;                     // 앞 코너와 같은 쪽으로 이어 도는 것도 가끔 (좌우 번갈아만 꺾지 않게)
          cands.push({ pat, ps, h, s, score: rng() * pat.w + fancy + sameWay - repeat - (wasWest && goesWest ? 2 : 0) - (Math.abs(h) > 60 && Math.abs(h) <= 135 ? 0.25 : 0) - Math.max(0, Math.abs(h) - 100) / (pat.name === 'U' || pat.name === 'round' ? 45 : 25) });   // 뒤(서쪽)로 많이 돌아갈수록 감점 → 길이 말려 들어가지 않게 (U턴·둥근 커브는 덜 깎음)
        }
      cands.sort((a, b) => b.score - a.score);
      let ok = null;
      for (const cd of cands) {
        const test = { width: 3.6, pieces: [...pieces, ...cd.ps, S(6, 'both')] };
        if (!courseOverlaps(test, false)) { ok = cd; break; }
      }
      if (!ok) return null;                     // 막다른 길 → 다른 시드로 다시
      for (const p of ok.ps) pieces.push(...gapCurve(p));
      heading = ok.h; c += ok.pat.c;
      lastPat = ok.pat.name; { const cs = ok.ps.filter(p => p.t === 'C'); lastSign = Math.sign(cs[cs.length - 1].angle); }
      while (fi < fallAfter.length && fallAfter[fi] <= c) {
        if (bigAt.includes(fi) && bigDrop >= 2.5) pieces.push(S(4, 'both'), F(+bigDrop.toFixed(2)), S(6, 'both'));   // 긴 폭포
        else pieces.push(S(3, 'both'), F(1.2), S(4, 'both'));
        fi++;
      }
      let jumped = false;
      while (ji < jumpAfter.length && jumpAfter[ji] <= c) { pieces.push(S(5, 'both'), J(), S(4, 'both')); ji++; jumped = true; }
      if (!jumped && ki < forkAfter.length && forkAfter[ki] <= c && c < nc) {
        const fs = frng() < 0.5 ? 1 : -1, fw = +(width0 * 1.75 + 1.2).toFixed(2), ih = +(0.075 * width0 + 0.6).toFixed(2);
        let fk = forkPiece(forkKinds[ki], fs, fw, ih, frng());
        const brng = seeded(n * 977 + ki * 31 + 3);   // 굽은 갈림길용 난수 (코스 나머지 모양은 그대로)
        if (brng() < 0.75) {   // 4개 중 3개는 굽은 갈림길 (안 들어가면 곧은 갈림길)
          const bent = curveFork(fk, 55 + brng() * 45);
          const test = { width: 3.6, pieces: [...pieces, S(3, 'both'), bent, S(3, 'both'), S(8, 'both')] };
          if (!courseOverlaps(test, false)) { fk = bent; heading = norm(heading + bent.angle); }
        }
        pieces.push(S(3, 'both'), fk, S(3, 'both'));
        ki++;
      } else if (!jumped && !carted && cartAt > 0 && c >= cartAt && c < nc) {
        let mc = null;
        for (const shape of MC_SHAPES) {   // 크게 굽이치는 모양부터, 왼쪽·오른쪽 중 안 겹치는 쪽
          for (const sg of [1, -1]) {
            const cand = MC(shape, sg);
            if (!courseOverlaps({ width: 3.6, pieces: [...pieces, S(4, 'both'), ...cand, S(5, 'both'), S(8, 'both')] }, false)) { mc = cand; break; }
          }
          if (mc) break;
        }
        if (mc) { pieces.push(S(4, 'both'), ...mc, S(5, 'both')); heading = norm(heading + mc.reduce((a, q) => a + q.angle, 0)); }
        carted = !!mc;
      } else if (!jumped && !boomed && boomAt > 0 && c >= boomAt && c < nc) {
        // 🪃 부메랑: 먼저 화면 위쪽(heading 90)을 향하게 돌고 → 물 엘리베이터로 3 올라가 → 미끄럼틀로 3 내려가며 벽을 탐 → 반대 방향(아래쪽)으로 나옴
        //    (카메라가 뒤에서 벽을 정면으로 보게. 안 겹치는 쪽(왼쪽/오른쪽 U턴)으로, 안 되면 다음 코너 뒤에 다시)
        const brg = seeded(n * 389 + 71), a = norm(90 - heading), bw = width0 * (smallBoom ? 0.95 : 1.15);
        const lead = Math.abs(a) > 4 ? [S(3, 'both'), C(a, +(R * 1.3).toFixed(2), 'both'), S(3, 'both')] : [S(4, 'both')];
        const s1 = brg() < 0.5 ? 1 : -1;
        if (tinyBoom) {
          // 🪃🪃 아주 작은 부메랑 줄줄이: 코스를 옆(화면 오른쪽·왼쪽)으로 돌려 → 물 엘리베이터 → 짧은 내리막 → 작은 벽 → 내려오자마자 짧은 내리막 끝에 바로 다음 벽 …
          //    벽마다 반대로 꺾여(지그재그) 줄이 화면 위쪽으로 한 칸씩 올라감. 벽은 옆에서 보이게 (카메라가 벽 뒤에 가리지 않음)
          const tw = +(width0 * 0.85).toFixed(2), tR = +(tw / 2 * 1.24 + 0.38).toFixed(2), cnt = n >= 20 ? 3 : 2, dl = 0.45, lane = 4.5;
          const hs = [0, 180].sort((p, q) => Math.abs(norm(p - heading)) - Math.abs(norm(q - heading)));
          for (const h0 of hs) for (const up of [1, -1]) if (!boomed) {   // up: 줄이 화면 위쪽(1)으로 쌓임, 안 되면 아래쪽(-1)
            const a2 = norm(h0 - heading), sg0 = (h0 === 0 ? 1 : -1) * up;
            const lead = Math.abs(a2) > 4 ? [S(3, 'both'), C(a2, +(R * 1.3).toFixed(2), 'both'), S(3, 'both')] : [S(4, 'both')];
            const chain = [S(3, 'both', tw), { ...UP(dl * cnt + 0.6), w: tw }, S(1, 'both', tw)];
            for (let j = 0; j < cnt; j++) {
              const sgj = j % 2 ? -sg0 : sg0;
              chain.push({ t: 'S', len: j ? lane : lane + 1, walls: 'both', w: tw, drop: j ? dl : dl + 0.6 },   // 짧은 내리막 (첫 줄은 엘리베이터에서 조금 더)
                { t: 'C', angle: sgj * 180, radius: tR, walls: 'both', w: tw, boom: true, bk: TINY_BOOM_K });
            }
            const sgl = cnt % 2 ? sg0 : -sg0;
            chain.push(S(2.5, 'both', tw), C(-sgl * 50, 4, 'both', tw), S(2, 'both', tw), C(sgl * 50, 4, 'both'));   // 마지막에 나온 길은 S자로 비켜 나감
            const ps2 = [...lead.slice(0, -1), ...chain.map(p => ({ ...p, tight: true })), S(3, 'both')];
            if (!courseOverlaps({ width: 3.6, pieces: [...pieces, ...ps2, S(8, 'both')] }, false)) { pieces.push(...ps2); heading = norm(heading + turnOf(ps2)); boomed = true; break; }
          }
        }
        if (!tinyBoom) for (const sg of [s1, -s1]) {
          const bd = smallBoom ? 2 : 3, bR = smallBoom ? bw / 2 * 1.24 + 0.32 + 0.06 : Math.max(R * 0.9, bw / 2 + 1.6);   // 🪃 작은 부메랑: 들어가는 길·나오는 길을 난간 하나 사이로 딱 붙임 (폭 약 반, 보통 난이도 폭 1.24배까지)
          const bm = BOOM(sg, bw, bd, bR).map(p => p.boom && smallBoom ? { ...p, bk: 0.65 } : p);
          // (작은 부메랑: 두 길은 벽 앞에서만 딱 붙고, 나온 길은 바로 S자로 살짝 비켜서 들어가는 길과 벌어짐)
          const ps = smallBoom ? [...lead,...[UP(bd), S(2, 'both'), ...bm, C(-sg * 50, 4, 'both'), S(2, 'both'), C(sg * 50, 4, 'both')].map(p => ({ ...p, tight: true })), S(3, 'both')]
            : [...lead, UP(bd), S(2, 'both'), ...bm, S(4, 'both')];
          if (!courseOverlaps({ width: 3.6, pieces: [...pieces, ...ps, S(8, 'both')] }, false)) { pieces.push(...ps); heading = norm(90 + 180); boomed = true; break; }
        }
      } else if (!jumped && !funned && funAt > 0 && c >= funAt && c < nc) {
        // 🌪️ 깔때기: 물 엘리베이터로 5 올라가 → 미끄럼틀로 그릇 가장자리에 → 빙글빙글 → 구멍으로 4 아래 물길로 (높이는 제자리)
        const frg = seeded(n * 457 + 19), s1 = frg() < 0.5 ? 1 : -1;
        for (const sg of [s1, -s1]) {
          const ps = tinyFun ? [S(3, 'both'), UP(2.6), S(2, 'both'), ...FUN(width0 * 0.95, 2.4, 2.2, sg), S(3, 'both')]   // 🌪️ 아주 작은 깔때기
            : smallFun ? [S(3, 'both'), UP(3.8), S(2, 'both'), ...FUN(width0 * 1.1, 3.6, 2.8, sg), S(3, 'both')]
            : [S(3, 'both'), UP(5), S(2, 'both'), ...FUN(width0 * 1.1, 5.2, 4, sg), S(3, 'both')];
          if (!courseOverlaps({ width: 3.6, pieces: [...pieces, ...ps, S(8, 'both')] }, false)) { pieces.push(...ps); break; }
        }
        funned = true;
      } else if (!jumped && !arenaed && arenaAt > 0 && c >= arenaAt && c < nc) {
        // 🎈🧩 공터: 먼저 화면 위쪽(북쪽, heading 90)을 향하게 커브로 돌고 → 공터 → 출구 쪽 물길. 안 겹치는 쪽(출구 오른쪽/왼쪽)으로. 안 되면 다음 코너 뒤에 다시
        const arng = seeded(n * 613 + 5), a = norm(90 - heading);
        const lead = Math.abs(a) > 4 ? [S(3, 'both'), C(a, +(R * 1.3).toFixed(2), 'both'), S(4, 'both')] : [S(5, 'both')];
        const s1 = arng() < 0.5 ? 1 : -1;
        for (const sg of [s1, -s1]) {
          const ps = [...lead, AR(arenaSpec[0], sg, arenaSpec[1]), S(4, 'both')];
          if (!courseOverlaps({ width: 3.6, pieces: [...pieces, ...ps, S(8, 'both')] }, false)) { pieces.push(...ps); heading = 90; arenaed = true; break; }
        }
      } else if (!jumped && !dipped && dipAt > 0 && c >= dipAt && c < nc) {
        const yNow = -pieces.reduce((a, q) => a + (q.drop || 0), 0);
        const depth = Math.min(3.5 + 4 * Math.min(1, (n - 14) / 30) + frng(), yNow - lakeY - 1.3);
        if (depth >= 2.5) pieces.push(S(3, 'both'), V(+depth.toFixed(2)), S(6, 'both'));
        dipped = true;
      } else if (!jumped && !bigJumped && jumpAt > 0 && c >= jumpAt && c < nc) {
        // 🎯 빈 공간 길이: 느리게 와도(유속 1.25배) 넘을 수 있을 만큼 → 착지 수영장(폭 2배)에 과녁
        // 빈 공간은 그냥 흘러가도 넘을 만큼(2.8), 착지 수영장은 힘껏 가속해도 안 넘칠 만큼 길게(15)
        pieces.push(S(4, 'both'), LJ(2.8, jumpD), { t: 'S', len: 18, walls: 'both', w: +(width0 * 2).toFixed(2), land: true }, S(4, 'both'));
        bigJumped = true;
      } else if (!jumped && !slid && slideAt > 0 && c >= slideAt && c < nc) {
        // 🛝 좌우로 굽이치며 내려감 (좌우 회전 합 0 → 방향은 그대로)
        const s0 = frng() < 0.5 ? 1 : -1;
        if (n >= 20 && n % 2 === 1) {   // 🌀⬆ 홀수 레벨: 굽이굽이 내려간 뒤 → 물살에 밀려 빙글 한 바퀴 돌며 4.4 올라감 (자기 위로 지나가서 안 가려짐) → 폭포로 다시 내려옴
          const d3 = slideD / 3;
          pieces.push(S(3, 'both'), SL(s0 * 40, 6.5, d3), SL(-s0 * 80, 6.5, d3), SL(s0 * 40, 6.5, d3), S(6, 'both'), SL(s0 * 360, 5.2, -4.4), S(8, 'both'), F(4.4), S(4, 'both'));   // 나선 들어가기 전 평평한 직선 + 4.4 올라감 (위로 돌아 지나가는 곳이 아래 물길과 충분히 떨어지게) → 나선 위를 다 지나간 뒤에 폭포
        } else if (n >= 20) {   // 🌀 물 엘리베이터로 3.8 올라가서 → 굽이굽이 → 빙글 한 바퀴 돌며 3.8 내려감 (자기 밑으로 지나감)
          const d3 = slideD / 3;
          pieces.push(S(3, 'both'), UP(3.8), S(2, 'both'), SL(s0 * 40, 6.5, d3), SL(-s0 * 80, 6.5, d3), SL(s0 * 40, 6.5, d3), SL(s0 * 360, 5.2, 3.8), S(4, 'both'));
        } else {       // 굽이굽이 6번 (예전의 1.5배 길이)
          const d6 = slideD / 6;
          pieces.push(S(3, 'both'), SL(s0 * 40, 6.5, d6), SL(-s0 * 80, 6.5, d6), SL(s0 * 60, 6.5, d6), SL(-s0 * 60, 6.5, d6), SL(s0 * 80, 6.5, d6), SL(-s0 * 40, 6.5, d6), S(4, 'both'));
        }
        slid = true;
      } else if (!jumped && !looped && loopAt > 0 && c >= loopAt && c < nc) {
        if (n % 10 === 8) {   // 🎢⬆ 38·48·58: 물 엘리베이터로 높이 올라간 곳에서 루프 → 폭포로 다시 내려옴 (낮은 곳의 루프는 위 물길에 가려 잘 안 보였음)
          pieces.push(S(3, 'both'), UP(3.5), S(4, 'both'), LP(width0), S(5, 'both'), F(3.5), S(4, 'both'));
        } else pieces.push(S(4, 'both'), LP(width0), S(5, 'both'));   // 물길 폭은 보통 그대로 (관 두 줄이 꽉 채움)
        looped = true;
      } else if (!jumped && !cliffed && cliffAt > 0 && c >= cliffAt && c < nc) {
        // 높이 여유가 있으면 그만큼 내려가는 절벽, 없으면 절벽 뒤 물 엘리베이터로 다시 올라옴 (호수 위 여유 안에서 낮은~높은 절벽)
        const yNow = -pieces.reduce((a, q) => a + (q.drop || 0), 0);
        const d = cliffD || Math.min(3.2, yNow - lakeY - 1.6);
        if (d >= 1.2) {
          pieces.push(S(5, 'both'), CL(d, width0 * 1.9), S(4, 'both'));
          if (!cliffD) pieces.push(S(2, 'both'), UP(d), S(3, 'both'));
        }
        cliffed = true;
      } else if (!jumped && !raced && raceAt > 0 && c >= raceAt && c < nc) {
        // 🏁 레이스 구간: 넓은 물길(두 오리가 나란히) → 완만한 S자 → 결승선
        const rw = +(width0 * 1.35).toFixed(2), rs = frng() < 0.5 ? 1 : -1;
        pieces.push(S(4, 'both'),
          { t: 'S', len: 6, walls: 'both', w: rw, race: true },
          { t: 'C', angle: rs * 35, radius: 10, walls: 'both', w: rw, race: true },
          { t: 'C', angle: -rs * 70, radius: 10, walls: 'both', w: rw, race: true },
          { t: 'C', angle: rs * 35, radius: 10, walls: 'both', w: rw, race: true },
          { t: 'S', len: 6, walls: 'both', w: rw, race: true }, S(4, 'both'));
        raced = true;
      } else if (!jumped && !stoned && stoneAt > 0 && c >= stoneAt && c < nc) {
        pieces.push(S(3, 'both'), ...STONES(n < 25 ? 4 : n < 45 ? 5 : 6, frng), S(4, 'both'));
        stoned = true;
      }
      const len = n <= 20 ? 4 + rng() * 4 : n <= 40 ? 3 + rng() * 3 : 2.5 + rng() * 2.5;   // 코너가 많을수록 직선은 짧게
      if (c < nc && rng() < 0.42 + 0.33 * k) pieces.push({ ...S(len * 1.15, 'none'), plain: true }, S(2, 'both'));   // 난이도↑: 난간 없는 직선 더 자주·더 길게
      else pieces.push({ ...S(len, 'both'), plain: true });
    }
    if (n === MAX_LEVEL) {   // 🏁 마지막 레벨: 결승선 뒤로 넓은 물길을 혼자 10초쯤 헤엄쳐 가서 새 보금자리에 도착 (epi = 이야기 구간, 조작·장애물 없음)
      const ew = +(width0 * 1.9).toFixed(2);
      pieces.push(S(5, 'both'), { t: 'S', len: 12, walls: 'both', w: ew, epi: true }, { t: 'C', angle: 22, radius: 22, walls: 'both', w: ew, epi: true },
        { t: 'C', angle: -22, radius: 22, walls: 'both', w: ew, epi: true }, { t: 'S', len: 12, walls: 'both', w: ew, epi: true });
    } else pieces.push(S(5, 'both'));
    if (carted) {   // 🚃 기차 구간만큼 보통 직선들을 고르게 줄여서 레벨 전체 길이는 예전과 같게
      const plain = pieces.filter(q => q.plain), tot = plain.reduce((a, q) => a + q.len, 0);
      const f = Math.max(0.35, 1 - (MC_LEN + 9) / Math.max(1, tot));
      for (const q of plain) q.len = +(q.len * f).toFixed(2);
    }
    // 난이도↑: 레벨이 오를수록 폭은 최대 10% 좁게, 유속 최대 +10%, 옆 물살 최대 +25%
    const hard = Math.min(1, (n - 6) / 30);
    return {
      flow: +((2.8 + 0.6 * k + 0.2 * k2) * (1 + 0.1 * hard)).toFixed(2),
      baseFlow: +(2.8 + 0.6 * k + 0.2 * k2).toFixed(2),   // 제한 시간 계산용 (물살이 세져도 시간이 줄지 않게)
      width: +((3.6 - 0.5 * k) * (1 - 0.1 * hard)).toFixed(2),
      cross: +((1.8 + 0.5 * k) * (1 + 0.25 * hard)).toFixed(2),
      pieces,
    };
  }
  // 처음 플레이(또는 미리보기)할 때만 그 레벨을 만들어서 페이지 로딩을 빠르게
  const MAX_LEVEL = 60;
  const cache = {};
  // 🏁 레이스 스테이지: 10레벨마다 1개 (LEVELS[100] ~ LEVELS[105] = 레이스 1~6)
  // 단계마다 상대 오리 +1, 코스 길어짐, 물길 넓음, 난간은 모두 있음(떨어질 곳 거의 없음), 폭포·점프대 많이
  function buildRace(k, rng) {
    const n = 8 + 4 * k, R = 6.5;
    const PAT = [
      s => [C(s * 60, R, 'both'), S(3 + rng() * 2, 'both'), C(-s * 60, R, 'both')],
      s => [C(s * 90, R * 1.2, 'both')],
      s => [C(s * 45, R * 1.4, 'both'), C(-s * 45, R * 1.4, 'both')],
      s => [C(s * 120, R * 1.3, 'both')],
    ];
    const pieces = [S(12, 'both')];
    let heading = 0, c = 0, drop = 0;
    const helixAt = Math.round(n * 0.5), bigAt = [Math.round(n * 0.3), Math.round(n * 0.78)];
    const JR = () => ({ t: 'J', len: 6.2, ramp: 2.6, gap: 3.6, h: 1.3, walls: 'both', jet: true });   // 🦘 높고 긴 점프대 (경사로 가속)
    const turnOf = ps => ps.reduce((a, p) => a + (p.t === 'C' ? p.angle : 0), 0);
    const norm = h => ((h + 540) % 360) - 180;
    while (c < n) {
      const cands = [];
      for (const mk of PAT) for (const sg of [1, -1]) { const ps = mk(sg), h = norm(heading + turnOf(ps)); cands.push({ ps, h, score: rng() - (Math.abs(h) > 100 ? 1.5 : 0) }); }
      cands.sort((a, b) => b.score - a.score);
      let ok = null;
      for (const cd of cands) if (!courseOverlaps({ width: 5, pieces: [...pieces, ...cd.ps, S(8, 'both')] }, false)) { ok = cd; break; }
      if (!ok) return null;
      pieces.push(...ok.ps); heading = ok.h; c++;
      if (c === helixAt) {   // 🌀 스피드 회전: 물 엘리베이터로 올라가서 굽이굽이 → 360° 나선으로 쭉 내려옴
        const s0 = rng() < 0.5 ? 1 : -1;
        pieces.push(S(3, 'both'), UP(3.8), S(2, 'both'), SL(s0 * 40, 7, 0.3), SL(-s0 * 80, 7, 0.3), SL(s0 * 40, 7, 0.3), SL(s0 * 360, 6, 3.8), S(4, 'both'));
        drop += 0.9;
      } else if (c === Math.round(n * 0.18) || c === Math.round(n * 0.64)) {   // ⛰️ 절벽: 앞쪽은 낮게, 뒤쪽은 높게
        const d = c < n / 2 ? 1.6 + rng() * 0.4 : 3.0 + rng() * 0.6;
        pieces.push(S(5, 'both'), CL(d, (4.4 + 0.25 * k) * 1.6), S(5, 'both')); drop += d;
      } else if (bigAt.includes(c)) {   // 💦 큰 폭포
        const d = +(3.5 + rng() * 1.5).toFixed(2); pieces.push(S(4, 'both'), F(d), S(6, 'both')); drop += d;
      } else if (c % 3 === 1) { const d = +(1.3 + rng() * 0.8).toFixed(2); pieces.push(S(3, 'both'), F(d), S(4, 'both')); drop += d; }   // 💦 폭포로 쭉
      else if (c % 3 === 2) pieces.push(S(5, 'both'), JR(), S(5, 'both'));   // 🦘 점프대 (경사로에 가속 물살 → 그냥 흘러가도 넘음)
      else pieces.push(S(5 + rng() * 3, 'both'));
    }
    pieces.push(S(6, 'both'));
    return { race: k, rivals: k, no: 10 * k - 1, theme: 'day', lakeY: +(-drop - 2.5).toFixed(2),
      flow: +(3.5 + 0.12 * k).toFixed(2), width: +(4.4 + 0.25 * k).toFixed(2), cross: 0, pieces };
  }
  // 🛝🪙 코인 슬라이드 레이스 (레이스 2·4·6 용. 지금은 시제품으로 레이스 2만): 높은 곳 출발선 → 길고 가파른 워터슬라이드를 쭉 타고 내려감
  // 순위는 도착 순서가 아니라 모은 코인 수. 크게 굽이치는 S자만 (진행 방향 ±90° 안이라 길이 겹치지 않음)
  const SLIDE_RACES = [2, 4];
  function buildSlideRace(k, rng) {
    const SLOPE = 0.45, LEN = 360 + 30 * k;
    // 🦘 내리막 점프대: 가속 경사로로 솟았다가 → 끊어진 곳을 날아 gdrop 만큼 아래 물길에 착지
    // 🎢 롤러코스터: 물길이 언덕 hills 개를 오르락내리락 (꼭대기를 빠르게 넘으면 붕 뜸). 전체로는 조금씩 내려감
    const CO = (hills, amp) => { const len = hills * 13; return { t: 'S', len, walls: 'both', slide: true, hills, amp, drop: +(len * SLOPE * 0.5).toFixed(2) }; };
    const JD = () => ({ t: 'J', len: 7.6, ramp: 2.6, gap: 5.0, h: 1.0, walls: 'both', jet: true, gdrop: 3.0, drop: 3.0 });
    const SS = len => ({ t: 'S', len: +len.toFixed(2), walls: 'both', slide: true, drop: +(len * SLOPE).toFixed(2) });
    const SC = (ang, R) => SL(ang, R, Math.abs(ang) * Math.PI / 180 * R * SLOPE);
    const pieces = [S(12, 'both'), SS(10)];
    let heading = 0, len = 10, turns = 0;
    while (len < LEN) {
      const sg = heading > 20 ? -1 : heading < -20 ? 1 : rng() < 0.5 ? 1 : -1;
      const ang = Math.round(30 + rng() * 35), R = +(15 + rng() * 9).toFixed(1), run = 6 + rng() * 12;
      pieces.push(SC(sg * ang, R), SS(run));
      heading += sg * ang; len += ang * Math.PI / 180 * R + run;
      turns++;
      if (k >= 4 && turns === 5) {   // 🎢 레이스 4~: 승강장 → 오리 수만큼 칸이 이어진 롤러코스터를 다 같이 타고 → 다시 슬라이드로 풍덩
        const sh = MC_SHAPES[1], net = sh.reduce((a, q) => a + q[1], 0), s2 = heading > 0 ? -1 : 1;
        pieces.push(S(4, 'both'), ...MC(sh, s2 * Math.sign(net)).map(p => ({ ...p, ride: true, walls: 'both' })), S(5, 'both'), SS(6));   // ride: 놀이동산 롤러코스터 (예전 이름 fun 은 🌪️ 깔때기와 겹쳐서 레일 위에 깔때기 그릇이 생겼음) (레일 하나 · 체인 오르막 → 큰 낙하 → 연속 언덕)
        heading += s2 * Math.abs(net); len += MC_LEN + 15;
      } else if (turns === 3 || turns === 8) { pieces.push(SS(4), CO(3, 2.4), SS(6)); len += 49; }   // 🎢 롤러코스터 구간 둘
      else if (turns === 6) {   // 🪃 부메랑 미끄럼틀: 벽을 타고 올라갔다 반대 방향으로 → 반대쪽으로 미끄럼 U턴 한 번 더 (부메랑에서 멀어지며 다시 원래 방향)
        const bs = heading > 0 ? -1 : 1, br = 6.4 / 2 + 1.9;
        pieces.push(...BOOM(bs, 6.4, 12 * SLOPE, br, 12).map((p, j) => j === 2 ? SS(4) : p), SC(-bs * 180, br + 0.6), SS(6));   // (두 번째 U턴은 반대쪽으로: 같은 쪽이면 부메랑 벽 밑으로 되돌아 들어갔음)
        len += 12 + Math.PI * br + 4 + Math.PI * (br + 0.6) + 6;
      }
      else if (turns % 2 === 0 && len < LEN - 30) { pieces.push(JD(), SS(8)); len += 15.6; }   // 굽이 둘마다 점프대 하나
    }
    pieces.push(S(10, 'both'));
    const drop = pieces.reduce((a, p) => a + (p.drop || 0), 0);
    return { race: k, rivals: k, coinRace: true, no: 10 * k - 1, theme: 'day', lakeY: +(-drop - 2.5).toFixed(2),
      flow: 3.6, width: 6.4, cross: 0, pieces };
  }
  // 🏄🦅 파도타기 + 독수리 추격 레이스 (레이스 6 피날레): 넓고 완만하게 굽이치는 긴 물길. 뒤에서 큰 파도가 밀려오고, 거대 독수리가 꼴찌 오리를 잡아감
  const WAVE_RACES = [6];
  function buildWaveRace(k, rng) {   // 레이스 4처럼 가파른 내리막 워터슬라이드 (넓게)
    const SLOPE = 0.56, LEN = 470;   // 경사: 예전 0.45 → 더 가파르게 (더 빨라 보이게)
    const SS = len => ({ t: 'S', len: +len.toFixed(2), walls: 'both', slide: true, drop: +(len * SLOPE).toFixed(2) });
    const SC = (ang, R) => SL(ang, R, Math.abs(ang) * Math.PI / 180 * R * SLOPE);
    // 🦘 내리막 점프대 (레이스 4와 같은 모양): 굽이마다 거의 하나씩 → 쌩쌩 날아다니는 다이나믹한 코스
    const JD = () => ({ t: 'J', len: 7.6, ramp: 2.6, gap: 5.0, h: 1.0, walls: 'both', jet: true, gdrop: 3.0, drop: 3.0 });
    const pieces = [S(14, 'both'), SS(10)];
    let heading = 0, len = 24, turns = 0;
    while (len < LEN) {
      const sg = heading > 25 ? -1 : heading < -25 ? 1 : rng() < 0.5 ? 1 : -1;
      const ang = Math.round(22 + rng() * 26), R = +(20 + rng() * 10).toFixed(1), run = 8 + rng() * 12;
      pieces.push(SC(sg * ang, R), SS(run));
      heading += sg * ang; len += ang * Math.PI / 180 * R + run;
      if (++turns % 3 !== 0 && len < LEN - 30) { pieces.push(JD(), SS(8)); len += 15.6; }   // 굽이 셋 중 둘마다 점프대
    }
    pieces.push(S(10, 'both'));
    const drop = pieces.reduce((a, p) => a + (p.drop || 0), 0);
    return { race: k, rivals: k, waveRace: true, no: 10 * k - 1, theme: 'day', lakeY: +(-drop - 2.5).toFixed(2), flow: 3.4, width: 7.6, cross: 0, slope: SLOPE, pieces };
  }
  // ❄️🛷 눈썰매 레이스 (레이스 7 · 겨울 12~2월에만 열림): 눈 덮인 비탈을 썰매로 쭉 내려감. 도착 순서로 순위 (보통 레이스와 같음)
  //   폭포·절벽·나선 없이 완만한 내리막 굽이 + 눈 언덕 점프대. 다른 레이스와 다른 시드라 레이스 1~6 코스는 그대로
  const SLED_RACES = [7];
  function buildSledRace(k, rng) {
    const SLOPE = 0.2, LEN = 440;
    const SS = len => ({ t: 'S', len: +len.toFixed(2), walls: 'both', slide: true, drop: +(len * SLOPE).toFixed(2) });
    const SC = (ang, R) => SL(ang, R, Math.abs(ang) * Math.PI / 180 * R * SLOPE);
    const JR = () => ({ t: 'J', len: 6.2, ramp: 2.6, gap: 3.6, h: 1.3, walls: 'both', jet: true });   // 🦘 눈 언덕 점프대 (보통 레이스와 같은 모양)
    const pieces = [S(12, 'both'), SS(8)];
    let heading = 0, len = 20, turns = 0;
    while (len < LEN) {
      const sg = heading > 30 ? -1 : heading < -30 ? 1 : rng() < 0.5 ? 1 : -1;
      const ang = Math.round(35 + rng() * 40), R = +(9 + rng() * 6).toFixed(1), run = 5 + rng() * 9;
      pieces.push(SC(sg * ang, R), SS(run));
      heading += sg * ang; len += ang * Math.PI / 180 * R + run;
      if (++turns % 3 === 0 && len < LEN - 30) { pieces.push(S(3, 'both'), JR(), S(3, 'both'), SS(6)); len += 18.2; }   // 굽이 셋마다 점프대
    }
    pieces.push(S(10, 'both'));
    const drop = pieces.reduce((a, p) => a + (p.drop || 0), 0);
    return { race: k, rivals: 4, sled: true, no: 59, theme: 'day', lakeY: +(-drop - 2.5).toFixed(2), flow: 3.4, width: 5.2, cross: 0, pieces };
  }
  const RACE_BASE = 100, RACE_N = 7, raceCache = {};
  function genRace(k) {
    if (SLED_RACES.includes(k)) for (let attempt = 0; attempt < 60; attempt++) {
      const cand = buildSledRace(k, seeded(k * 6007 + 31 + attempt * 104729));
      if (!courseOverlaps(cand)) return cand;
    }
    if (WAVE_RACES.includes(k)) for (let attempt = 0; attempt < 40; attempt++) {
      const cand = buildWaveRace(k, seeded(k * 5003 + 11 + attempt * 104729));
      if (!courseOverlaps(cand)) return cand;
    }
    if (SLIDE_RACES.includes(k)) for (let attempt = 0; attempt < 40; attempt++) {
      const cand = buildSlideRace(k, seeded(k * 3011 + 7 + attempt * 104729));
      if (!courseOverlaps(cand)) return cand;
    }
    for (let attempt = 0; attempt < 80; attempt++) {
      const cand = buildRace(k, seeded(k * 7717 + 29 + attempt * 104729));
      if (cand && !courseOverlaps(cand)) return cand;
    }
    console.warn('레이스 코스를 못 만듦', k);
    return { race: k, rivals: k, no: 10 * k - 1, theme: 'day', lakeY: -3, flow: 3.6, width: 4.6, cross: 0, pieces: [S(20, 'both'), C(-90, 8, 'both'), S(20, 'both')] };
  }
  function generate(n) {
    // 안 겹치는 코스가 안 나오면 워터슬라이드 없이 → 그래도 안 되면 멀리뛰기도 없이 같은 시드들로 다시
    for (const opt of [{}, { noSlide: true }, { noSlide: true, noStone: true }, { noSlide: true, noRace: true, noStone: true }, { noSlide: true, noJump: true, noStone: true, noRace: true }])
      for (let attempt = 0; attempt < 100; attempt++) {
        const cand = build(n, seeded(n * 97 + 13 + attempt * 7919), opt);
        if (cand && !courseOverlaps(cand)) return cand;
      }
    console.warn('겹치지 않는 코스를 못 만듦: 레벨', n);
    for (let attempt = 100; attempt < 400; attempt++) {   // 시드를 더 바꿔 가며 (도착 섬 겹침은 눈감아 줌)
      const cand = build(n, seeded(n * 97 + 13 + attempt * 7919));
      if (cand) return cand;
    }
    return { flow: 3, width: 3.4, cross: 2, pieces: [S(10, 'both'), C(-90, 6, 'both'), S(10, 'both')] };   // 최후의 안전한 코스
  }
  const fixed = LEVELS.slice();
  fixed.forEach((L, i) => { L.no = i + 1; if (courseOverlaps(L)) console.warn('코스 겹침: 레벨', i + 1); });
  LEVELS = new Proxy(new Array(MAX_LEVEL).fill(null), {
    get(target, prop) {
      if (typeof prop === 'string' && /^\d+$/.test(prop)) {
        const i = +prop;
        if (i >= RACE_BASE && i < RACE_BASE + RACE_N) { const k = i - RACE_BASE + 1; return raceCache[k] || (raceCache[k] = genRace(k)); }
        if (i >= MAX_LEVEL) return undefined;
        if (i < fixed.length) return fixed[i];
        if (!cache[i]) { cache[i] = generate(i + 1); cache[i].no = i + 1; }
        return cache[i];
      }
      return Reflect.get(target, prop);
    },
  });
})();
