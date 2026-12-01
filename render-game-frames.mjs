// Renders Star Catcher gameplay frames as a PPM stream on stdout, so the
// entry video can show the finished game running. The simulation mirrors
// game.html (same board size, paddle, falling stars, 30-second clock) with
// a seeded RNG and an autoplay paddle that chases the lowest star, so the
// clip shows real catches. Pipe into ffmpeg:
//   node render-game-frames.mjs 14.5 | ffmpeg -f image2pipe -framerate 30 \
//     -i - -c:v libx264 -pix_fmt yuv420p gameplay.mp4

const BOARD_W = 360, BOARD_H = 520;      // game.html canvas size
const SCALE = 2;                          // render at 720x1040
const W = BOARD_W * SCALE, H = BOARD_H * SCALE;
const FPS = 30;
const seconds = Number(process.argv[2] ?? "14.5");
const frames = Math.round(seconds * FPS);

const PADDLE_W = 84, PADDLE_H = 12, PADDLE_Y = BOARD_H - 34;

let seed = 20261201;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

const BG = [20, 20, 50];
const STAR = [255, 217, 77];
const PADDLE = [255, 94, 168];
const buf = Buffer.alloc(W * H * 3);

function putPixel(x, y, rgb) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  buf[i] = rgb[0]; buf[i + 1] = rgb[1]; buf[i + 2] = rgb[2];
}

function fillRect(x, y, w, h, rgb) {
  for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(H, y + h); yy++) {
    for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(W, x + w); xx++) {
      putPixel(xx, yy, rgb);
    }
  }
}

function drawStar(cx, cy, r, spin) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const rad = (i % 2 === 0 ? r : r * 0.45) * SCALE;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2 + spin;
    pts.push([cx * SCALE + Math.cos(a) * rad, cy * SCALE + Math.sin(a) * rad]);
  }
  const minX = Math.floor(cx * SCALE - r * SCALE - 1);
  const maxX = Math.ceil(cx * SCALE + r * SCALE + 1);
  const minY = Math.floor(cy * SCALE - r * SCALE - 1);
  const maxY = Math.ceil(cy * SCALE + r * SCALE + 1);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y) &&
            x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
          inside = !inside;
        }
      }
      if (inside) putPixel(x, y, STAR);
    }
  }
}

let paddleX = (BOARD_W - PADDLE_W) / 2;
let stars = [];
let score = 0;
let timeLeft = 30;
let spawnClock = 0;

for (let f = 0; f < frames; f++) {
  const dt = 1 / FPS;
  timeLeft -= dt;
  spawnClock += dt;
  if (spawnClock > 0.62) {
    spawnClock = 0;
    stars.push({
      x: 14 + rand() * (BOARD_W - 28),
      y: -12,
      vy: 90 + rand() * 110,
      r: 9 + rand() * 5,
      spin: rand() * Math.PI,
    });
  }
  // Autoplay: chase the lowest star so the clip shows catches.
  let target = null;
  for (const s of stars) if (!target || s.y > target.y) target = s;
  if (target) {
    const want = target.x - PADDLE_W / 2;
    const step = Math.max(-260 * dt, Math.min(260 * dt, want - paddleX));
    paddleX = Math.max(0, Math.min(BOARD_W - PADDLE_W, paddleX + step));
  }
  for (const s of stars) { s.y += s.vy * dt; s.spin += dt * 1.4; }
  stars = stars.filter((s) => {
    const caught =
      s.y + s.r >= PADDLE_Y && s.y - s.r <= PADDLE_Y + PADDLE_H &&
      s.x >= paddleX && s.x <= paddleX + PADDLE_W;
    if (caught) { score += 1; return false; }
    return s.y - s.r <= BOARD_H;
  });

  for (let i = 0; i < W * H; i++) {
    buf[i * 3] = BG[0]; buf[i * 3 + 1] = BG[1]; buf[i * 3 + 2] = BG[2];
  }
  for (const s of stars) drawStar(s.x, s.y, s.r, s.spin);
  fillRect(paddleX * SCALE, PADDLE_Y * SCALE,
           PADDLE_W * SCALE, PADDLE_H * SCALE, PADDLE);

  process.stdout.write(`P6\n${W} ${H}\n255\n`);
  process.stdout.write(buf);
}

console.error(`rendered ${frames} frames, final score ${score}, ` +
              `time left ${Math.max(0, Math.ceil(timeLeft))}`);
