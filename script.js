// Simple Pong game (canvas) with difficulty, touch support, and synthesized sounds.
// Left paddle = player (mouse + ArrowUp/ArrowDown + touch). Right paddle = computer AI.

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const playerScoreEl = document.getElementById('playerScore');
const computerScoreEl = document.getElementById('computerScore');
const restartBtn = document.getElementById('restartBtn');
const pauseBtn = document.getElementById('pauseBtn');
const difficultySelect = document.getElementById('difficulty');
const muteBtn = document.getElementById('muteBtn');
const volumeRange = document.getElementById('volume');

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

// Difficulty presets
const DIFFICULTIES = {
  easy: { aiSpeed: 3.0, ballSpeed: 4.0, paddleHeight: 140 },
  normal: { aiSpeed: 4.0, ballSpeed: 5.0, paddleHeight: 100 },
  hard: { aiSpeed: 6.0, ballSpeed: 6.0, paddleHeight: 80 },
};

let running = true;
const SCORE_LIMIT = 10;

let playerScore = 0;
let computerScore = 0;
let lastTime = 0;
let keys = { up: false, down: false };

// Game variables (will be set by difficulty)
let PADDLE_WIDTH = 12;
let PADDLE_HEIGHT = DIFFICULTIES.normal.paddleHeight;
let PADDLE_SPEED = 6; // keyboard movement
let AI_SPEED = DIFFICULTIES.normal.aiSpeed;
let BALL_RADIUS = 8;
let BALL_BASE_SPEED = DIFFICULTIES.normal.ballSpeed;
const MAX_BOUNCE_ANGLE = Math.PI / 3; // 60 degrees

const paddles = {
  left: {
    x: 20,
    y: (HEIGHT - PADDLE_HEIGHT) / 2,
    width: PADDLE_WIDTH,
    height: PADDLE_HEIGHT,
  },
  right: {
    x: WIDTH - 20 - PADDLE_WIDTH,
    y: (HEIGHT - PADDLE_HEIGHT) / 2,
    width: PADDLE_WIDTH,
    height: PADDLE_HEIGHT,
  },
};

const ball = {
  x: WIDTH / 2,
  y: HEIGHT / 2,
  vx: BALL_BASE_SPEED * (Math.random() < 0.5 ? -1 : 1),
  vy: (Math.random() * 2 - 1) * BALL_BASE_SPEED * 0.5,
  radius: BALL_RADIUS,
  speed: BALL_BASE_SPEED,
};

// Audio setup (Web Audio API)
let audioCtx = null;
let masterGain = null;
let muted = false;

function ensureAudio() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = parseFloat(volumeRange.value || 0.6);
    masterGain.connect(audioCtx.destination);
  } catch (e) {
    console.warn('WebAudio not supported:', e);
    audioCtx = null;
  }
}

// Simple short beep with given frequency and duration
function playBeep(freq = 440, duration = 0.08, type = 'sine') {
  if (muted) return;
  ensureAudio();
  if (!audioCtx) return;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = 0.0001;
  o.connect(g);
  g.connect(masterGain);
  const now = audioCtx.currentTime;
  g.gain.linearRampToValueAtTime(masterGain.gain.value, now + 0.005);
  o.start(now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  o.stop(now + duration + 0.02);
}

// Specific sounds
function playPaddleSound() { playBeep(520, 0.06, 'square'); }
function playWallSound() { playBeep(720, 0.05, 'sine'); }
function playScoreSound() {
  if (muted) return;
  ensureAudio();
  if (!audioCtx) return;
  // two-tone sequence
  playBeep(300, 0.09, 'sine');
  setTimeout(() => playBeep(420, 0.09, 'sine'), 100);
}

// Helpers
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function applyDifficulty(name) {
  const cfg = DIFFICULTIES[name] || DIFFICULTIES.normal;
  AI_SPEED = cfg.aiSpeed;
  BALL_BASE_SPEED = cfg.ballSpeed;
  PADDLE_HEIGHT = cfg.paddleHeight;

  // Update paddles size & clamp positions
  paddles.left.height = PADDLE_HEIGHT;
  paddles.right.height = PADDLE_HEIGHT;
  paddles.left.y = clamp(paddles.left.y, 0, HEIGHT - paddles.left.height);
  paddles.right.y = clamp(paddles.right.y, 0, HEIGHT - paddles.right.height);

  // Adjust ball speed a bit (use as base when resetting)
  ball.speed = BALL_BASE_SPEED;
}

// Ball reset
function resetBall(direction = null) {
  ball.x = WIDTH / 2;
  ball.y = HEIGHT / 2;
  ball.radius = BALL_RADIUS;
  ball.speed = BALL_BASE_SPEED;
  let sign = Math.random() < 0.5 ? -1 : 1;
  if (direction === 'left') sign = -1;
  if (direction === 'right') sign = 1;
  const angle = (Math.random() * 0.6 - 0.3);
  ball.vx = sign * ball.speed * Math.cos(angle);
  ball.vy = ball.speed * Math.sin(angle);
}

function update(dt) {
  if (!running) return;

  // Keyboard movement
  if (keys.up) paddles.left.y -= PADDLE_SPEED;
  if (keys.down) paddles.left.y += PADDLE_SPEED;

  // Move ball
  ball.x += ball.vx;
  ball.y += ball.vy;

  // Top/bottom collision
  if (ball.y - ball.radius <= 0) {
    ball.y = ball.radius;
    ball.vy = -ball.vy;
    playWallSound();
  } else if (ball.y + ball.radius >= HEIGHT) {
    ball.y = HEIGHT - ball.radius;
    ball.vy = -ball.vy;
    playWallSound();
  }

  // Ensure paddles in bounds
  paddles.left.y = clamp(paddles.left.y, 0, HEIGHT - paddles.left.height);
  paddles.right.y = clamp(paddles.right.y, 0, HEIGHT - paddles.right.height);

  // Paddle collisions
  checkPaddleCollision(paddles.left, true);
  checkPaddleCollision(paddles.right, false);

  // Score detection
  if (ball.x + ball.radius < 0) {
    // computer scores
    computerScore++;
    updateScoreDisplay();
    playScoreSound();
    if (computerScore >= SCORE_LIMIT) {
      running = false;
      setTimeout(() => alert('Computer wins!'), 50);
    }
    resetBall('right');
  } else if (ball.x - ball.radius > WIDTH) {
    // player scores
    playerScore++;
    updateScoreDisplay();
    playScoreSound();
    if (playerScore >= SCORE_LIMIT) {
      running = false;
      setTimeout(() => alert('Player wins!'), 50);
    }
    resetBall('left');
  }

  // Simple AI: move toward ball center with maximum AI_SPEED
  const paddleCenter = paddles.right.y + paddles.right.height / 2;
  if (paddleCenter < ball.y - 6) {
    paddles.right.y += AI_SPEED;
  } else if (paddleCenter > ball.y + 6) {
    paddles.right.y -= AI_SPEED;
  }
  paddles.right.y = clamp(paddles.right.y, 0, HEIGHT - paddles.right.height);
}

function checkPaddleCollision(paddle, isLeft) {
  // Circle-rectangle collision (closest point)
  const nearestX = clamp(ball.x, paddle.x, paddle.x + paddle.width);
  const nearestY = clamp(ball.y, paddle.y, paddle.y + paddle.height);
  const dx = ball.x - nearestX;
  const dy = ball.y - nearestY;
  const distSq = dx * dx + dy * dy;
  if (distSq <= ball.radius * ball.radius) {
    // where on paddle (relative -1..1)
    const paddleCenter = paddle.y + paddle.height / 2;
    const relativeY = (ball.y - paddleCenter) / (paddle.height / 2);
    const bounceAngle = relativeY * MAX_BOUNCE_ANGLE;
    const direction = isLeft ? 1 : -1;

    // Increase speed slightly each hit, up to cap
    ball.speed = Math.min(ball.speed * 1.05, 14);

    ball.vx = direction * ball.speed * Math.cos(bounceAngle);
    ball.vy = ball.speed * Math.sin(bounceAngle);

    // nudge ball outside paddle to avoid sticking
    if (isLeft) {
      ball.x = paddle.x + paddle.width + ball.radius + 0.1;
    } else {
      ball.x = paddle.x - ball.radius - 0.1;
    }
    playPaddleSound();
  }
}

function drawNet() {
  const segment = 12;
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let y = 0; y < HEIGHT; y += segment * 2) {
    ctx.fillRect(WIDTH / 2 - 1, y, 2, segment);
  }
}

function draw() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  // Background
  ctx.fillStyle = '#071026';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Net
  drawNet();

  // Paddles
  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(paddles.left.x, paddles.left.y, paddles.left.width, paddles.left.height);
  ctx.fillRect(paddles.right.x, paddles.right.y, paddles.right.width, paddles.right.height);

  // Ball shadow
  ctx.beginPath();
  ctx.fillStyle = 'rgba(2,6,23,0.45)';
  ctx.arc(ball.x + 2, ball.y + 3, ball.radius + 2, 0, Math.PI * 2);
  ctx.fill();

  // Ball
  ctx.beginPath();
  ctx.fillStyle = '#61dafb';
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fill();
}

function gameLoop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const dt = (timestamp - lastTime) / 16.6667; // relative to 60fps
  lastTime = timestamp;
  update(dt);
  draw();
  requestAnimationFrame(gameLoop);
}

function updateScoreDisplay() {
  playerScoreEl.textContent = playerScore;
  computerScoreEl.textContent = computerScore;
}

// Input: mouse
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mouseY = e.clientY - rect.top;
  paddles.left.y = clamp(mouseY - paddles.left.height / 2, 0, HEIGHT - paddles.left.height);
});

// Input: touch for mobile (touch and drag)
function handleTouch(e) {
  // Prevent scrolling
  e.preventDefault();
  if (e.touches && e.touches.length > 0) {
    // Use the first touch; if multiple touches, prefer one on left half for player
    let touch = e.touches[0];
    // If there are multiple, try to find one on left half
    if (e.touches.length > 1) {
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i].clientX - canvas.getBoundingClientRect().left < canvas.width * 0.6) {
          touch = e.touches[i];
          break;
        }
      }
    }
    const rect = canvas.getBoundingClientRect();
    const touchY = touch.clientY - rect.top;
    paddles.left.y = clamp(touchY - paddles.left.height / 2, 0, HEIGHT - paddles.left.height);
  }
}
canvas.addEventListener('touchstart', handleTouch, { passive: false });
canvas.addEventListener('touchmove', handleTouch, { passive: false });

// Keyboard handlers
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp') keys.up = true;
  if (e.key === 'ArrowDown') keys.down = true;
  if (e.key === ' ' || e.code === 'Space') {
    running = !running;
    pauseBtn.textContent = running ? 'Pause' : 'Resume';
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowUp') keys.up = false;
  if (e.key === 'ArrowDown') keys.down = false;
});

// Buttons & UI
restartBtn.addEventListener('click', () => {
  playerScore = 0;
  computerScore = 0;
  updateScoreDisplay();
  running = true;
  resetBall();
});

pauseBtn.addEventListener('click', () => {
  running = !running;
  pauseBtn.textContent = running ? 'Pause' : 'Resume';
});

difficultySelect.addEventListener('change', (e) => {
  applyDifficulty(e.target.value);
  // Reposition paddles to avoid out-of-bounds
  paddles.left.y = clamp(paddles.left.y, 0, HEIGHT - paddles.left.height);
  paddles.right.y = clamp(paddles.right.y, 0, HEIGHT - paddles.right.height);
  resetBall();
});

muteBtn.addEventListener('click', () => {
  muted = !muted;
  muteBtn.textContent = muted ? 'Unmute' : 'Mute';
  if (!muted) ensureAudio();
});

volumeRange.addEventListener('input', (e) => {
  const vol = parseFloat(e.target.value);
  if (masterGain) masterGain.gain.value = vol;
});

// Start settings
applyDifficulty(difficultySelect.value);
updateScoreDisplay();
resetBall();
requestAnimationFrame(gameLoop);