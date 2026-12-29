const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const timerEl = document.getElementById("timer");
const comboEl = document.getElementById("combo");
const highScoreEl = document.getElementById("highScore");
const targetStatusEl = document.getElementById("targetStatus");
const livesEl = document.getElementById("lives");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlaySubtitle = document.getElementById("overlaySubtitle");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");
const muteBtn = document.getElementById("muteBtn");
const overlayStartBtn = document.getElementById("overlayStartBtn");

const STORAGE_KEY = "ball_bounce_high_score";

// --- Web Audio API Arcade Sound & Music ---
const sound = {
  ctx: null,
  muted: false,
  musicInterval: null,
  step: 0,

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  },

  playTone(freq, duration, type = "square", volume = 0.08, slideTo = null) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  },

  playBounce() {
    this.playTone(320, 0.08, "triangle", 0.09, 480);
  },

  playPlatformLand() {
    this.playTone(220, 0.11, "sine", 0.11, 360);
  },

  playPoint() {
    this.playTone(587, 0.07, "square", 0.07);
    setTimeout(() => this.playTone(880, 0.12, "square", 0.07), 55);
  },

  playLoseLife() {
    this.playTone(260, 0.25, "sawtooth", 0.1, 80);
  },

  playLevelComplete() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.14, "square", 0.08), idx * 90);
    });
  },

  startMusic() {
    this.init();
    if (this.musicInterval) return;
    const melody = [130.8, 164.8, 196.0, 261.6, 196.0, 164.8, 146.8, 196.0];
    this.musicInterval = setInterval(() => {
      if (this.muted || !state.running || state.paused) return;
      const note = melody[this.step % melody.length];
      this.playTone(note, 0.14, "triangle", 0.035);
      this.step += 1;
    }, 190);
  },

  stopMusic() {
    if (this.musicInterval) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  },

  toggleMute() {
    this.muted = !this.muted;
    muteBtn.textContent = this.muted ? "🔇 MUTED" : "🔊 SOUND";
  },
};

const state = {
  running: false,
  paused: false,
  gameOver: false,
  levelComplete: false,
  level: 1,
  score: 0,
  elapsedTime: 0,
  remainingTime: 60,
  combo: 1,
  lives: 3,
  highScore: Number(localStorage.getItem(STORAGE_KEY) || 0),
  shakeTime: 0,
  lastTime: 0,
};

const keys = {
  left: false,
  right: false,
};

const paddle = {
  width: 124,
  height: 16,
  x: (canvas.width - 124) / 2,
  y: canvas.height - 34,
  speed: 620,
};

const ball = {
  x: canvas.width / 2,
  y: 120,
  radius: 12,
  vx: 240,
  vy: 0,
  gravity: 980,
  restitution: 0.92,
  minBounceVy: -420,
  maxSpeed: 820,
  trail: [],
};

let targets = [];
let particles = [];
let rings = [];

const LEVELS = {
  1: {
    timeLimit: 60,
    platforms: [
      { x: 140, y: 360, width: 190, height: 14, color: "#22d3ee", vx: 0, vy: 0 },
      { x: 430, y: 235, width: 180, height: 14, color: "#a78bfa", vx: 75, vy: 0, minX: 340, maxX: 590 },
    ],
    obstacles: [
      { x: 375, y: 110, width: 48, height: 48, color: "#ef4444" },
      { x: 40, y: 250, width: 18, height: 100, color: "#f97316" },
      { x: 742, y: 250, width: 18, height: 100, color: "#f97316" },
    ],
    targetPlatforms: [
      { x: 600, y: 120, width: 130, height: 16, color: "#34d399", reached: false },
    ],
    hazards: [],
  },
  2: {
    timeLimit: 75,
    platforms: [
      { x: 90, y: 400, width: 110, height: 14, color: "#22d3ee", vx: 130, vy: 0, minX: 40, maxX: 250 },
      { x: 320, y: 320, width: 100, height: 14, color: "#a78bfa", vx: 0, vy: 95, minY: 220, maxY: 380 },
      { x: 520, y: 250, width: 95, height: 14, color: "#f472b6", vx: -155, vy: 0, minX: 420, maxX: 650 },
      { x: 210, y: 180, width: 95, height: 14, color: "#fbbf24", vx: 115, vy: -60, minX: 140, maxX: 360, minY: 140, maxY: 240 },
    ],
    obstacles: [
      { x: 260, y: 260, width: 38, height: 38, color: "#ef4444" },
      { x: 470, y: 165, width: 38, height: 38, color: "#ef4444" },
      { x: 40, y: 180, width: 18, height: 120, color: "#f97316" },
      { x: 742, y: 170, width: 18, height: 120, color: "#f97316" },
    ],
    targetPlatforms: [
      { x: 95, y: 105, width: 95, height: 16, color: "#34d399", reached: false },
      { x: 620, y: 100, width: 95, height: 16, color: "#34d399", reached: false },
    ],
    hazards: [
      { type: "spike", x: 390, y: 145, radius: 18, vx: 120, minX: 240, maxX: 550, angle: 0, spinSpeed: 5, color: "#ef4444" },
      { type: "barrier", x: 180, y: 295, width: 70, height: 14, vx: 0, vy: 85, minY: 220, maxY: 360, color: "#f43f5e" },
    ],
  },
};

let platforms = [];
let obstacles = [];
let targetPlatforms = [];
let hazards = [];

function loadLevel(levelNum) {
  const cfg = LEVELS[levelNum] || LEVELS[2];
  platforms = cfg.platforms.map((p) => ({ ...p }));
  obstacles = cfg.obstacles.map((o) => ({ ...o }));
  targetPlatforms = cfg.targetPlatforms.map((t) => ({ ...t, reached: false }));
  hazards = (cfg.hazards || []).map((h) => ({ ...h }));
  state.remainingTime = cfg.timeLimit || 60;
}

loadLevel(1);

highScoreEl.textContent = state.highScore;

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function updateHUD() {
  scoreEl.textContent = state.score;
  timerEl.textContent = formatTime(Math.ceil(state.remainingTime));
  comboEl.textContent = `x${state.combo}`;
  highScoreEl.textContent = state.highScore;
  const reachedCount = targetPlatforms.filter((t) => t.reached).length;
  targetStatusEl.textContent = `${reachedCount}/${targetPlatforms.length}`;
  livesEl.textContent = "♥".repeat(Math.max(0, state.lives));
}

function spawnTargets(count = 6) {
  const colors = ["#22d3ee", "#f472b6", "#fbbf24", "#a78bfa", "#34d399"];
  for (let i = 0; i < count; i++) {
    const radius = 16 + Math.random() * 10;
    targets.push({
      x: 60 + Math.random() * (canvas.width - 120),
      y: 60 + Math.random() * (canvas.height * 0.45),
      radius,
      color: colors[Math.floor(Math.random() * colors.length)],
      pulse: Math.random() * Math.PI * 2,
      points: Math.round((30 - radius) * 5) + 25,
    });
  }
}

function createParticles(x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    if (particles.length >= 120) particles.shift();
    const angle = Math.random() * Math.PI * 2;
    const speed = 70 + Math.random() * 220;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 2 + Math.random() * 3,
      color,
      life: 1,
      decay: 1.6 + Math.random() * 1.2,
    });
  }
  if (rings.length < 15) {
    rings.push({ x, y, radius: 6, maxRadius: 34, color, life: 1 });
  }
}

function resetBall() {
  ball.x = paddle.x + paddle.width / 2;
  ball.y = 120;
  ball.vx = (Math.random() > 0.5 ? 1 : -1) * (200 + Math.random() * 100);
  ball.vy = -120;
  ball.trail = [];
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.gameOver = false;
  state.levelComplete = false;
  state.score = 0;
  state.elapsedTime = 0;
  state.combo = 1;
  state.lives = 3;
  state.shakeTime = 0;

  paddle.x = (canvas.width - paddle.width) / 2;
  loadLevel(state.level);
  targets = [];
  particles = [];
  rings = [];
  spawnTargets(7);
  resetBall();
  updateHUD();

  startBtn.textContent = "PAUSE";
  overlay.classList.add("hidden");
  sound.startMusic();
  state.lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function togglePause() {
  if (!state.running || state.gameOver) return;
  state.paused = !state.paused;
  if (state.paused) {
    startBtn.textContent = "RESUME";
    overlayTitle.textContent = "PAUSED";
    overlaySubtitle.textContent = "Press Space or P to resume.";
    overlayStartBtn.textContent = "RESUME";
    overlay.classList.remove("hidden");
  } else {
    startBtn.textContent = "PAUSE";
    overlay.classList.add("hidden");
    state.lastTime = performance.now();
    requestAnimationFrame(gameLoop);
  }
}

function triggerGameOver() {
  state.running = false;
  state.gameOver = true;
  sound.stopMusic();
  sound.playLoseLife();
  if (state.score > state.highScore) {
    state.highScore = state.score;
    localStorage.setItem(STORAGE_KEY, String(state.highScore));
  }
  updateHUD();

  startBtn.textContent = "START GAME";
  overlayTitle.textContent = state.remainingTime <= 0 ? "TIME'S UP!" : "GAME OVER";
  overlaySubtitle.textContent = `Final Score: ${state.score} • Best: ${state.highScore}`;
  overlayStartBtn.textContent = "PLAY AGAIN";
  overlay.classList.remove("hidden");
}

function triggerLevelComplete() {
  state.running = false;
  state.levelComplete = true;
  sound.stopMusic();
  sound.playLevelComplete();
  state.score += 250;
  if (state.score > state.highScore) {
    state.highScore = state.score;
    localStorage.setItem(STORAGE_KEY, String(state.highScore));
  }
  updateHUD();

  startBtn.textContent = "START GAME";
  if (state.level >= 2) {
    overlayTitle.textContent = "🏆 VICTORY!";
    overlaySubtitle.textContent = `You completed all levels! Final Score: ${state.score} • Best: ${state.highScore}`;
    overlayStartBtn.textContent = "PLAY AGAIN";
  } else {
    overlayTitle.textContent = `LEVEL ${state.level} COMPLETED!`;
    overlaySubtitle.textContent = `Awesome! Score: ${state.score} • Remaining Time: ${formatTime(Math.ceil(state.remainingTime))}`;
    overlayStartBtn.textContent = "NEXT LEVEL";
  }
  overlay.classList.remove("hidden");
}

function update(dt) {
  state.elapsedTime += dt;
  state.remainingTime = Math.max(0, state.remainingTime - dt);
  timerEl.textContent = formatTime(Math.ceil(state.remainingTime));

  if (state.remainingTime <= 0) {
    triggerGameOver();
    return;
  }

  // Move platforms horizontally and vertically within their bounds
  // Change direction and speed at random intervals while keeping movement fair
  for (const p of platforms) {
    if (p.vx || p.vy) {
      if (p.changeTimer === undefined) {
        p.changeTimer = 1.2 + Math.random() * 1.6;
      }
      p.changeTimer -= dt;
      if (p.changeTimer <= 0) {
        p.changeTimer = 1.2 + Math.random() * 1.6;
        if (p.vx) {
          const speed = 65 + Math.random() * 90;
          p.vx = (Math.random() < 0.5 ? 1 : -1) * speed;
        }
        if (p.vy) {
          const speed = 50 + Math.random() * 55;
          p.vy = (Math.random() < 0.5 ? 1 : -1) * speed;
        }
      }
    }

    if (p.vx) {
      p.x += p.vx * dt;
      if (p.x <= p.minX) {
        p.x = p.minX;
        p.vx = Math.abs(p.vx);
      } else if (p.x >= p.maxX) {
        p.x = p.maxX;
        p.vx = -Math.abs(p.vx);
      }
    }
    if (p.vy) {
      p.y += p.vy * dt;
      if (p.y <= p.minY) {
        p.y = p.minY;
        p.vy = Math.abs(p.vy);
      } else if (p.y >= p.maxY) {
        p.y = p.maxY;
        p.vy = -Math.abs(p.vy);
      }
    }
  }

  // Move hazards (rotating spikes & moving barriers)
  for (const h of hazards) {
    if (h.vx) {
      h.x += h.vx * dt;
      if (h.x <= h.minX) {
        h.x = h.minX;
        h.vx = Math.abs(h.vx);
      } else if (h.x >= h.maxX) {
        h.x = h.maxX;
        h.vx = -Math.abs(h.vx);
      }
    }
    if (h.vy) {
      h.y += h.vy * dt;
      if (h.y <= h.minY) {
        h.y = h.minY;
        h.vy = Math.abs(h.vy);
      } else if (h.y >= h.maxY) {
        h.y = h.maxY;
        h.vy = -Math.abs(h.vy);
      }
    }
    if (h.type === "spike") {
      h.angle += h.spinSpeed * dt;
    }
  }

  // Paddle keyboard movement
  if (keys.left) paddle.x -= paddle.speed * dt;
  if (keys.right) paddle.x += paddle.speed * dt;
  paddle.x = Math.max(8, Math.min(canvas.width - paddle.width - 8, paddle.x));

  // Smooth keyboard steering for the ball (Arrow keys / A & D)
  const ballSteerAccel = 1400;
  const maxBallVx = 420;
  if (keys.left) {
    ball.vx = Math.max(-maxBallVx, ball.vx - ballSteerAccel * dt);
  } else if (keys.right) {
    ball.vx = Math.min(maxBallVx, ball.vx + ballSteerAccel * dt);
  } else {
    // Subtle air drag for natural horizontal control
    ball.vx *= Math.pow(0.96, dt * 60);
  }

  // Ball trail
  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 10) ball.trail.shift();

  // Apply gravity to vertical velocity (capped to prevent tunneling)
  ball.vy = Math.min(780, ball.vy + ball.gravity * dt);

  const prevY = ball.y;

  // Move ball
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Wall collisions
  if (ball.x - ball.radius <= 0) {
    ball.x = ball.radius;
    ball.vx = Math.abs(ball.vx) * ball.restitution;
    sound.playBounce();
    createParticles(ball.x, ball.y, "#22d3ee", 8);
  } else if (ball.x + ball.radius >= canvas.width) {
    ball.x = canvas.width - ball.radius;
    ball.vx = -Math.abs(ball.vx) * ball.restitution;
    sound.playBounce();
    createParticles(ball.x, ball.y, "#22d3ee", 8);
  }

  if (ball.y - ball.radius <= 0) {
    ball.y = ball.radius;
    ball.vy = Math.abs(ball.vy) * ball.restitution;
    sound.playBounce();
    createParticles(ball.x, ball.y, "#22d3ee", 8);
  }

  // Paddle collision
  if (
    ball.vy > 0 &&
    ball.y + ball.radius >= paddle.y &&
    ball.y - ball.radius <= paddle.y + paddle.height &&
    ball.x >= paddle.x - ball.radius &&
    ball.x <= paddle.x + paddle.width + ball.radius
  ) {
    const hitPos = (ball.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2);
    const clampedHit = Math.max(-1, Math.min(1, hitPos));

    ball.vx = clampedHit * 360 + (Math.random() - 0.5) * 30;
    ball.vy = Math.min(ball.minBounceVy, -Math.abs(ball.vy) * ball.restitution);
    ball.y = paddle.y - ball.radius - 1;

    state.score += 10 * state.combo;
    state.combo = Math.min(10, state.combo + 1);
    updateHUD();
    sound.playBounce();
    createParticles(ball.x, paddle.y, "#38bdf8", 12);
  }

  // Platform top-surface collisions (swept check to prevent tunneling)
  if (ball.vy > 0) {
    for (const p of platforms) {
      const withinX =
        ball.x + ball.radius >= p.x && ball.x - ball.radius <= p.x + p.width;
      const crossedTop =
        prevY + ball.radius <= p.y + p.height && ball.y + ball.radius >= p.y;

      if (withinX && crossedTop) {
        ball.y = p.y - ball.radius;
        ball.vy = Math.min(ball.minBounceVy * 0.9, -Math.abs(ball.vy) * ball.restitution);
        if (p.vx) ball.vx += p.vx * 0.35;

        state.score += 20 * state.combo;
        state.combo = Math.min(10, state.combo + 1);
        updateHUD();
        sound.playPlatformLand();
        sound.playPoint();

        createParticles(ball.x, p.y, p.color, 10);
        break;
      }
    }
  }

  // Target platform (Goal) collisions
  if (ball.vy > 0) {
    for (const tp of targetPlatforms) {
      const withinGoalX =
        ball.x + ball.radius >= tp.x &&
        ball.x - ball.radius <= tp.x + tp.width;
      const crossedGoalTop =
        prevY + ball.radius <= tp.y + tp.height &&
        ball.y + ball.radius >= tp.y;

      if (withinGoalX && crossedGoalTop) {
        ball.y = tp.y - ball.radius;
        ball.vy = Math.min(ball.minBounceVy * 0.9, -Math.abs(ball.vy) * ball.restitution);

        if (!tp.reached) {
          tp.reached = true;
          state.score += 100;
          updateHUD();
          createParticles(ball.x, tp.y, tp.color, 24);

          if (targetPlatforms.every((t) => t.reached)) {
            triggerLevelComplete();
            return;
          }
        }
        break;
      }
    }
  }

  // Static obstacle collisions (circle vs AABB)
  for (const obs of obstacles) {
    const closestX = Math.max(obs.x, Math.min(ball.x, obs.x + obs.width));
    const closestY = Math.max(obs.y, Math.min(ball.y, obs.y + obs.height));
    const dx = ball.x - closestX;
    const dy = ball.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < ball.radius * ball.radius) {
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = ball.radius - dist;
      const nx = dx / dist;
      const ny = dy / dist;

      // Push ball out of obstacle
      ball.x += nx * overlap;
      ball.y += ny * overlap;

      // Reflect velocity along collision normal
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx = (ball.vx - 2 * dot * nx) * ball.restitution;
        ball.vy = (ball.vy - 2 * dot * ny) * ball.restitution;
      }

      state.shakeTime = 0.06;
      createParticles(closestX, closestY, obs.color, 10);
    }
  }

  // Target collisions
  for (let i = targets.length - 1; i >= 0; i--) {
    const t = targets[i];
    t.pulse += dt * 4;
    const dx = ball.x - t.x;
    const dy = ball.y - t.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= ball.radius + t.radius) {
      // Reflect ball away from target center
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      const dot = ball.vx * nx + ball.vy * ny;
      ball.vx -= 2 * dot * nx;
      ball.vy -= 2 * dot * ny;

      state.score += t.points * state.combo;
      state.combo = Math.min(10, state.combo + 1);
      state.shakeTime = 0.08;
      sound.playPoint();
      createParticles(t.x, t.y, t.color, 18);
      targets.splice(i, 1);

      if (targets.length < 4) {
        spawnTargets(4);
      }
      updateHUD();
    }
  }

  // Hazard collisions (reduce 1 life on hit)
  for (const h of hazards) {
    let hit = false;
    if (h.type === "spike") {
      const dist = Math.hypot(ball.x - h.x, ball.y - h.y);
      hit = dist <= ball.radius + h.radius;
    } else if (h.type === "barrier") {
      const closestX = Math.max(h.x, Math.min(ball.x, h.x + h.width));
      const closestY = Math.max(h.y, Math.min(ball.y, h.y + h.height));
      const dx = ball.x - closestX;
      const dy = ball.y - closestY;
      hit = dx * dx + dy * dy <= ball.radius * ball.radius;
    }

    if (hit) {
      state.lives -= 1;
      state.combo = 1;
      state.shakeTime = 0.25;
      sound.playLoseLife();
      createParticles(ball.x, ball.y, h.color, 20);
      updateHUD();

      if (state.lives <= 0) {
        triggerGameOver();
        return;
      }
      resetBall();
      break;
    }
  }

  // Bottom miss
  if (ball.y - ball.radius > canvas.height) {
    state.lives -= 1;
    state.combo = 1;
    state.shakeTime = 0.2;
    sound.playLoseLife();
    updateHUD();

    if (state.lives <= 0) {
      triggerGameOver();
      return;
    }
    resetBall();
  }

  // Update particles & collision rings
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= p.decay * dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }

  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.radius += (r.maxRadius - r.radius) * 8 * dt;
    r.life -= 2.6 * dt;
    if (r.life <= 0) {
      rings.splice(i, 1);
    }
  }

  if (state.shakeTime > 0) {
    state.shakeTime = Math.max(0, state.shakeTime - dt);
  }
}

function drawGrid() {
  ctx.strokeStyle = "rgba(34, 211, 238, 0.06)";
  ctx.lineWidth = 1;
  const step = 40;
  for (let x = step; x < canvas.width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = step; y < canvas.height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
}

function draw() {
  ctx.save();
  if (state.shakeTime > 0) {
    const mag = 6 * (state.shakeTime / 0.2);
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // Draw platforms
  for (const p of platforms) {
    ctx.save();
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.width, p.height, 7);
    ctx.fill();
    ctx.restore();
  }

  // Draw target platforms (Goals)
  for (const tp of targetPlatforms) {
    ctx.save();
    ctx.fillStyle = tp.reached ? "#64748b" : tp.color;
    ctx.shadowColor = tp.reached ? "transparent" : tp.color;
    ctx.shadowBlur = tp.reached ? 0 : 18;
    ctx.beginPath();
    ctx.roundRect(tp.x, tp.y, tp.width, tp.height, 8);
    ctx.fill();
    ctx.fillStyle = tp.reached ? "#f8fafc" : "#06101b";
    ctx.font = "bold 10px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      tp.reached ? "DONE ✓" : "GOAL",
      tp.x + tp.width / 2,
      tp.y + tp.height / 2 + 0.5
    );
    ctx.restore();
  }

  // Draw static obstacles (blocks & barriers)
  for (const obs of obstacles) {
    ctx.save();
    ctx.fillStyle = "rgba(30, 41, 59, 0.95)";
    ctx.strokeStyle = obs.color;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = obs.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(obs.x, obs.y, obs.width, obs.height, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Draw hazards (rotating spikes & moving barriers)
  for (const h of hazards) {
    ctx.save();
    ctx.shadowColor = h.color;
    ctx.shadowBlur = 14;
    if (h.type === "spike") {
      ctx.translate(h.x, h.y);
      ctx.rotate(h.angle);
      ctx.fillStyle = h.color;
      ctx.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? h.radius : h.radius * 0.48;
        const a = (i * Math.PI) / spikes;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    } else if (h.type === "barrier") {
      ctx.fillStyle = h.color;
      ctx.beginPath();
      ctx.roundRect(h.x, h.y, h.width, h.height, 6);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw targets
  for (const t of targets) {
    const glowRadius = t.radius + Math.sin(t.pulse) * 2.5;
    ctx.save();
    ctx.beginPath();
    ctx.arc(t.x, t.y, glowRadius, 0, Math.PI * 2);
    ctx.fillStyle = t.color;
    ctx.shadowColor = t.color;
    ctx.shadowBlur = 16;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(t.x, t.y, glowRadius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.restore();
  }

  // Draw ball trail
  for (let i = 0; i < ball.trail.length; i++) {
    const pt = ball.trail[i];
    const ratio = (i + 1) / ball.trail.length;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, ball.radius * ratio * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(34, 211, 238, ${ratio * 0.28})`;
    ctx.fill();
  }

  // Draw ball
  ctx.save();
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fillStyle = "#f8fafc";
  ctx.shadowColor = "#22d3ee";
  ctx.shadowBlur = 18;
  ctx.fill();
  ctx.restore();

  // Draw paddle
  ctx.save();
  const grad = ctx.createLinearGradient(paddle.x, 0, paddle.x + paddle.width, 0);
  grad.addColorStop(0, "#22d3ee");
  grad.addColorStop(0.5, "#38bdf8");
  grad.addColorStop(1, "#f472b6");
  ctx.fillStyle = grad;
  ctx.shadowColor = "#22d3ee";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.roundRect(paddle.x, paddle.y, paddle.width, paddle.height, 8);
  ctx.fill();
  ctx.restore();

  // Draw collision shockwave rings
  for (const r of rings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, r.life * 0.7);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Draw particles
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function gameLoop(timestamp) {
  if (!state.running || state.paused) return;
  const dt = Math.min(0.033, (timestamp - state.lastTime) / 1000);
  state.lastTime = timestamp;

  update(dt);
  draw();

  if (state.running && !state.paused) {
    requestAnimationFrame(gameLoop);
  }
}

// Input listeners
window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
  if (e.key === " " || e.key === "p" || e.key === "P") {
    if (state.running && !state.gameOver) {
      e.preventDefault();
      togglePause();
    }
  }
});

window.addEventListener("keyup", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
});

function movePaddleToClientX(clientX) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const canvasX = (clientX - rect.left) * scaleX;
  paddle.x = Math.max(8, Math.min(canvas.width - paddle.width - 8, canvasX - paddle.width / 2));
}

canvas.addEventListener("mousemove", (e) => {
  if (!state.running || state.paused) return;
  movePaddleToClientX(e.clientX);
});

canvas.addEventListener(
  "touchmove",
  (e) => {
    if (!state.running || state.paused) return;
    e.preventDefault();
    if (e.touches[0]) {
      movePaddleToClientX(e.touches[0].clientX);
    }
  },
  { passive: false }
);

function handleStartOrPause() {
  if (state.levelComplete) {
    state.level = state.level >= 2 ? 1 : state.level + 1;
    startGame();
  } else if (!state.running || state.gameOver) {
    state.level = 1;
    startGame();
  } else {
    togglePause();
  }
}

startBtn.addEventListener("click", handleStartOrPause);
overlayStartBtn.addEventListener("click", handleStartOrPause);
restartBtn.addEventListener("click", () => {
  state.level = 1;
  startGame();
});
muteBtn.addEventListener("click", () => {
  sound.init();
  sound.toggleMute();
});

// Initial idle render
draw();
