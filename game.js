const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const speedEl = document.getElementById("speed");
const scoreEl = document.getElementById("score");
const timerEl = document.getElementById("timer");
const timerStatEl = document.querySelector(".timer-stat");
const overlay = document.getElementById("overlay");
const gameoverEl = document.getElementById("gameover");
const upgradeScreenEl = document.getElementById("upgrade-screen");
const finalScoreEl = document.getElementById("final-score");
const roundNumEl = document.getElementById("round-num");
const roundScoreEl = document.getElementById("round-score");
const upgradeCardsEl = document.getElementById("upgrade-cards");
const startBtn = document.getElementById("start-btn");
const restartBtn = document.getElementById("restart-btn");
const shopContinueBtn = document.getElementById("shop-continue-btn");
const touchControlsEl = document.getElementById("touch-controls");
const gameoverSubEl = document.getElementById("gameover-sub");
const gameoverTitleEl = gameoverEl.querySelector("h1");

let W, H, running = false;
let time = 0;
let WORLD_W = 3000;
let WORLD_H = 2400;
let camera = { x: 0, y: 0 };

const keys = {};
window.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
  }
});
window.addEventListener("keyup", (e) => { keys[e.code] = false; });

function isMobileControls() {
  return window.matchMedia("(hover: none) and (pointer: coarse)").matches
    || window.matchMedia("(max-width: 768px)").matches;
}

function setTouchControlsVisible(visible) {
  if (!isMobileControls()) {
    touchControlsEl.classList.add("hidden");
    return;
  }
  touchControlsEl.classList.toggle("hidden", !visible);
}

function bindTouchControls() {
  const boostBtn = touchControlsEl.querySelector(".touch-boost");
  if (!boostBtn) return;
  const code = boostBtn.dataset.key;

  const press = (e) => {
    e.preventDefault();
    keys[code] = true;
    boostBtn.classList.add("pressed");
  };
  const release = (e) => {
    e.preventDefault();
    keys[code] = false;
    boostBtn.classList.remove("pressed");
  };

  boostBtn.addEventListener("touchstart", press, { passive: false });
  boostBtn.addEventListener("touchend", release, { passive: false });
  boostBtn.addEventListener("touchcancel", release, { passive: false });
  boostBtn.addEventListener("mousedown", press);
  boostBtn.addEventListener("mouseup", release);
  boostBtn.addEventListener("mouseleave", release);
}

bindTouchControls();

function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
  WORLD_W = Math.max(Math.round(W * 3.5), 2800);
  WORLD_H = Math.max(Math.round(H * 3.5), 2200);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
}
window.addEventListener("resize", resize);
resize();

const boat = {
  x: 0, y: 0,
  angle: -Math.PI / 2,
  vx: 0, vy: 0,
  speed: 0,
  maxSpeed: 6.5,
  boostSpeed: 10,
  accel: 0.08,
  reverse: 0.05,
  turnSpeed: 0.045,
  drag: 0.985,
  width: 28,
  length: 52,
  boost: 100,
  boostMax: 100,
  boostDrain: 0.6,
  boostRegen: 0.15,
  invincible: 0,
  speedBuff: 0,
  stunned: 0,
};

const BASE_MAX_SPEED = 6.5;
const BASE_BOOST_SPEED = 10;
const BUFF_MAX_SPEED = 9;
const BUFF_BOOST_SPEED = 12;
const BASE_ROUND_SECONDS = 20;
const STUN_SECONDS = 1;
const FPS_ESTIMATE = 60;
const PYRAMID_SIZE = 88;
const PYRAMID_WHISPERS = [
  "i am also a boat",
  "your cursor smells like fear",
  "have you tried NOT touching me",
  "the buoys are my cousins",
  "sand time is the only time",
  "every triangle is a pyramid that gave up",
  "the harbor is a lie",
  "boop me for wisdom (don't)",
  "i whisper in jpeg",
  "red buoys are just spicy hugs",
  "nice knot speed btw",
  "i contained a pharaoh once. now i contain regret.",
  "touch me. i dare you.",
  "your wake offends the ancient ones",
  "what if the crates are watching you",
  "i dream of right angles",
  "the boost bar is a social construct",
  "somewhere, a seagull knows your name",
  "time is a flat circle. so is my base.",
  "collect crates. ignore pyramid. repeat.",
];

let pyramidWhisper = {
  text: "",
  life: 0,
  cooldown: 180 + Math.floor(Math.random() * 240),
};

const UPGRADE_DEFS = [
  { id: "speed", name: "Turbo Engine", desc: "+12% top speed per level", icon: "»", baseCost: 200 },
  { id: "boost", name: "Extra Tank", desc: "+25 boost capacity per level", icon: "⚡", baseCost: 175 },
  { id: "shock", name: "Shock Absorber", desc: "-0.25s red stun per level", icon: "🛡", baseCost: 150 },
  { id: "handling", name: "Sharp Rudder", desc: "+18% turn rate per level", icon: "↻", baseCost: 175 },
  { id: "timer", name: "Extended Shift", desc: "+5 sec per round per level", icon: "⏱", baseCost: 225 },
];

const upgrades = {
  speed: 0,
  boost: 0,
  shock: 0,
  handling: 0,
  timer: 0,
};

let round = 1;
let roundTimeLeft = BASE_ROUND_SECONDS;
let roundTickFrames = 0;

const BUOY_TYPES = {
  red: {
    color: "#e63946",
    accent: "#fff",
  },
};

const BUOY_SPAWN = [{ type: "red", count: 40 }];

let score = 0;
let buoys = [];
let crates = [];
let particles = [];
let wake = [];
let toasts = [];
let mouse = { x: 0, y: 0, active: false };
const touchSteer = {
  active: false,
  id: null,
  originX: 0,
  originY: 0,
  currentX: 0,
  currentY: 0,
};
const TOUCH_STEER_DEADZONE = 18;
const TOUCH_STEER_RANGE = 90;

function getStunDuration() {
  const reduced = upgrades.shock * Math.round(FPS_ESTIMATE * 0.25);
  return Math.max(Math.round(FPS_ESTIMATE * 0.25), Math.round(FPS_ESTIMATE * STUN_SECONDS) - reduced);
}

function getUpgradeDef(id) {
  return UPGRADE_DEFS.find((d) => d.id === id);
}

function getUpgradeCost(id) {
  const def = getUpgradeDef(id);
  const level = upgrades[id];
  return def.baseCost + level * Math.round(def.baseCost * 0.75);
}

function getRoundDuration() {
  return BASE_ROUND_SECONDS + upgrades.timer * 5;
}

function getUpgradedMaxSpeed() {
  return BASE_MAX_SPEED * (1 + upgrades.speed * 0.12);
}

function getUpgradedBoostMax() {
  return 100 + upgrades.boost * 25;
}

function getUpgradedTurnSpeed() {
  return 0.045 * (1 + upgrades.handling * 0.18);
}

function applyUpgradeStats() {
  boat.maxSpeed = getUpgradedMaxSpeed();
  boat.boostMax = getUpgradedBoostMax();
  boat.turnSpeed = getUpgradedTurnSpeed();
  if (boat.boost > boat.boostMax) boat.boost = boat.boostMax;
}

function resetUpgrades() {
  upgrades.speed = 0;
  upgrades.boost = 0;
  upgrades.shock = 0;
  upgrades.handling = 0;
  upgrades.timer = 0;
  round = 1;
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const min = Math.floor(s / 60);
  const sec = s % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
}

function resetGame(fullReset = false) {
  if (fullReset) resetUpgrades();

  roundTimeLeft = getRoundDuration();
  roundTickFrames = 0;
  applyUpgradeStats();
  boat.x = WORLD_W / 2;
  boat.y = WORLD_H / 2;
  boat.angle = -Math.PI / 2;
  boat.vx = 0;
  boat.vy = 0;
  boat.speed = 0;
  boat.boost = boat.boostMax;
  boat.invincible = 0;
  boat.stunned = 0;
  boat.speedBuff = 0;
  boat.maxSpeed = getUpgradedMaxSpeed();
  boat.boostSpeed = BASE_BOOST_SPEED;
  if (fullReset) score = 0;
  buoys = [];
  crates = [];
  particles = [];
  wake = [];
  toasts = [];
  time = 0;
  pyramidWhisper.text = "";
  pyramidWhisper.life = 0;
  pyramidWhisper.cooldown = 180 + Math.floor(Math.random() * 240);

  for (const { type, count } of BUOY_SPAWN) {
    for (let i = 0; i < count; i++) {
      spawnBuoy(type);
    }
  }
  for (let i = 0; i < 22; i++) {
    spawnCrate();
  }

  updateCamera();
  updateHUD();
}

function updateCamera() {
  camera.x = boat.x - W / 2;
  camera.y = boat.y - H / 2;
  camera.x = Math.max(0, Math.min(WORLD_W - W, camera.x));
  camera.y = Math.max(0, Math.min(WORLD_H - H, camera.y));
}

function inView(x, y, margin = 60) {
  return (
    x > camera.x - margin &&
    x < camera.x + W + margin &&
    y > camera.y - margin &&
    y < camera.y + H + margin
  );
}

function randomWorldPoint(margin = 80) {
  return {
    x: margin + Math.random() * (WORLD_W - margin * 2),
    y: margin + Math.random() * (WORLD_H - margin * 2),
  };
}

function spawnBuoy(type = "red") {
  const margin = 80;
  let x, y, tries = 0;
  do {
    ({ x, y } = randomWorldPoint(margin));
    tries++;
  } while (tries < 40 && (dist(x, y, boat.x, boat.y) < 180 || tooCloseToBuoy(x, y, 70)));

  buoys.push({
    type: "red",
    x,
    y,
    r: 14 + Math.random() * 6,
    phase: Math.random() * Math.PI * 2,
  });
}

function tooCloseToBuoy(x, y, minDist) {
  return buoys.some((b) => dist(x, y, b.x, b.y) < minDist);
}

function showToast(text, color = "#ffd07a") {
  toasts.push({ text, color, life: 90 });
}

function getBounceSpeed() {
  return 4.5 + Math.random() * 4;
}

function applyStun(buoy) {
  const bounceAngle = Math.random() * Math.PI * 2;
  const bounceSpeed = getBounceSpeed();

  boat.angle = bounceAngle;
  boat.speed = bounceSpeed;
  boat.vx = Math.cos(bounceAngle) * bounceSpeed;
  boat.vy = Math.sin(bounceAngle) * bounceSpeed;
  boat.stunned = getStunDuration();

  spawnParticles(buoy.x, buoy.y, BUOY_TYPES.red.color, 20);
  showToast("Stunned!", "#e63946");
}

function pickPyramidWhisper() {
  return PYRAMID_WHISPERS[Math.floor(Math.random() * PYRAMID_WHISPERS.length)];
}

function updatePyramidWhisper() {
  if (!running) return;

  if (pyramidWhisper.life > 0) {
    pyramidWhisper.life--;
    return;
  }

  pyramidWhisper.cooldown--;
  if (pyramidWhisper.cooldown <= 0) {
    pyramidWhisper.text = pickPyramidWhisper();
    pyramidWhisper.life = 210;
    pyramidWhisper.cooldown = 360 + Math.floor(Math.random() * 420);
  }
}

function drawPyramidWhisper() {
  if (!running || pyramidWhisper.life <= 0 || !pyramidWhisper.text) return;

  const alpha = Math.min(1, (210 - pyramidWhisper.life) / 20) * Math.min(1, pyramidWhisper.life / 30);
  const text = pyramidWhisper.text;
  const padX = 12;
  const maxW = 260;
  const bx = W - PYRAMID_SIZE - 16;
  const by = PYRAMID_SIZE + 18;

  ctx.save();
  ctx.font = "italic 13px Georgia, serif";
  ctx.textAlign = "left";
  const metrics = ctx.measureText(text);
  const boxW = Math.min(maxW, Math.max(120, metrics.width + padX * 2));
  const boxH = 38;
  const boxX = bx - boxW;
  const boxY = by;

  ctx.globalAlpha = alpha * 0.92;
  ctx.fillStyle = "rgba(20, 10, 30, 0.88)";
  ctx.strokeStyle = "#c9a227";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.rect(boxX, boxY, boxW, boxH);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(bx - 8, boxY - 2);
  ctx.lineTo(bx + 2, boxY - 14);
  ctx.lineTo(bx + 2, boxY + 4);
  ctx.closePath();
  ctx.fillStyle = "rgba(20, 10, 30, 0.88)";
  ctx.fill();
  ctx.stroke();

  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#ffe8a3";
  ctx.textAlign = "center";
  ctx.fillText(text, boxX + boxW / 2, boxY + boxH / 2 + 5, maxW - padX * 2);
  ctx.restore();
}

function getPyramidPoints() {
  return [
    { x: W, y: 0 },
    { x: W - PYRAMID_SIZE, y: 0 },
    { x: W, y: PYRAMID_SIZE },
  ];
}

function pointInTriangle(px, py, t) {
  const [a, b, c] = t;
  const d1 = (px - b.x) * (a.y - b.y) - (a.x - b.x) * (py - b.y);
  const d2 = (px - c.x) * (b.y - c.y) - (b.x - c.x) * (py - c.y);
  const d3 = (px - a.x) * (c.y - a.y) - (c.x - a.x) * (py - a.y);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function checkPyramidDeath() {
  if (!running || !mouse.active) return;
  if (pointInTriangle(mouse.x, mouse.y, getPyramidPoints())) {
    endGame("The pyramid claims you!");
  }
}

function getScreenCoords(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}

function updatePointer(clientX, clientY) {
  const coords = getScreenCoords(clientX, clientY);
  mouse.x = coords.x;
  mouse.y = coords.y;
  mouse.active = true;
}

function startTouchSteer(touch) {
  const { x, y } = getScreenCoords(touch.clientX, touch.clientY);
  touchSteer.active = true;
  touchSteer.id = touch.identifier;
  touchSteer.originX = x;
  touchSteer.originY = y;
  touchSteer.currentX = x;
  touchSteer.currentY = y;
}

function updateTouchSteer(touch) {
  if (!touchSteer.active || touch.identifier !== touchSteer.id) return;
  const { x, y } = getScreenCoords(touch.clientX, touch.clientY);
  touchSteer.currentX = x;
  touchSteer.currentY = y;
}

function endTouchSteer(touch) {
  if (touch && touch.identifier !== touchSteer.id) return;
  touchSteer.active = false;
  touchSteer.id = null;
}

function clearTouchSteer() {
  touchSteer.active = false;
  touchSteer.id = null;
}

function getTouchSteerInput() {
  const dx = touchSteer.currentX - touchSteer.originX;
  const dy = touchSteer.currentY - touchSteer.originY;
  const dragDist = Math.hypot(dx, dy);
  if (dragDist <= TOUCH_STEER_DEADZONE) {
    return { active: false, throttle: 0, angle: boat.angle };
  }
  return {
    active: true,
    throttle: Math.min(1, (dragDist - TOUCH_STEER_DEADZONE) / TOUCH_STEER_RANGE),
    angle: Math.atan2(dy, dx),
  };
}

function updateMouseFromEvent(e) {
  updatePointer(e.clientX, e.clientY);
}

function handleCanvasTouch(e, isStart) {
  if (!running || e.touches.length === 0) return;
  const touch = Array.from(e.touches).find((t) => t.identifier === touchSteer.id) || e.touches[0];
  updatePointer(touch.clientX, touch.clientY);
  checkPyramidDeath();
  if (!running) return;
  if (isStart) startTouchSteer(touch);
  else updateTouchSteer(touch);
}

canvas.addEventListener("touchstart", (e) => {
  if (e.target.closest(".touch-btn")) return;
  handleCanvasTouch(e, true);
}, { passive: false });
canvas.addEventListener("touchmove", (e) => {
  if (e.target.closest(".touch-btn")) return;
  e.preventDefault();
  handleCanvasTouch(e, false);
}, { passive: false });
canvas.addEventListener("touchend", (e) => {
  for (const touch of e.changedTouches) {
    endTouchSteer(touch);
  }
  mouse.active = false;
});
canvas.addEventListener("touchcancel", (e) => {
  for (const touch of e.changedTouches) {
    endTouchSteer(touch);
  }
  mouse.active = false;
});

canvas.addEventListener("mousemove", (e) => {
  updateMouseFromEvent(e);
  checkPyramidDeath();
});
canvas.addEventListener("mouseenter", (e) => {
  updateMouseFromEvent(e);
});
canvas.addEventListener("mouseleave", () => {
  mouse.active = false;
});

document.addEventListener("touchmove", (e) => {
  if (running && !e.target.closest("#overlay, #gameover, #upgrade-screen, .touch-btn")) {
    e.preventDefault();
  }
}, { passive: false });

function spawnCrate() {
  const margin = 100;
  let x, y, tries = 0;
  do {
    ({ x, y } = randomWorldPoint(margin));
    tries++;
  } while (tries < 30 && dist(x, y, boat.x, boat.y) < 150);

  crates.push({
    x,
    y,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.02,
    bob: Math.random() * Math.PI * 2,
    collected: false,
  });
}

function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.hypot(dx, dy);
}

function updateHUD() {
  speedEl.textContent = Math.round(Math.abs(boat.speed) * 3.5);
  scoreEl.textContent = score;
  timerEl.textContent = formatTime(roundTimeLeft);
  timerStatEl.classList.toggle("low-time", roundTimeLeft <= 5);
}

function updateBoat() {
  if (boat.stunned > 0) {
    boat.stunned--;
    boat.speed *= 0.96;
    boat.vx = Math.cos(boat.angle) * boat.speed;
    boat.vy = Math.sin(boat.angle) * boat.speed;
    boat.x += boat.vx;
    boat.y += boat.vy;
    boat.x = Math.max(40, Math.min(WORLD_W - 40, boat.x));
    boat.y = Math.max(40, Math.min(WORLD_H - 40, boat.y));
    updateCamera();
    if (boat.invincible > 0) boat.invincible--;
    return;
  }

  if (boat.speedBuff > 0) {
    boat.speedBuff--;
    boat.maxSpeed = Math.max(getUpgradedMaxSpeed(), BUFF_MAX_SPEED);
    boat.boostSpeed = BUFF_BOOST_SPEED;
  } else {
    boat.maxSpeed = getUpgradedMaxSpeed();
    boat.boostSpeed = BASE_BOOST_SPEED;
  }

  const useTouchSteer = isMobileControls() && touchSteer.active;
  const steer = useTouchSteer ? getTouchSteerInput() : null;

  let throttle = 0;
  let reverse = 0;
  let turnLeft = 0;
  let turnRight = 0;
  let boosting = false;

  if (useTouchSteer && steer.active) {
    boat.angle = steer.angle;
    throttle = steer.throttle;
    boosting = keys["Space"] && boat.boost > 0 && throttle > 0;
  } else if (!isMobileControls()) {
    throttle = (keys["KeyW"] || keys["ArrowUp"]) ? 1 : 0;
    reverse = (keys["KeyS"] || keys["ArrowDown"]) ? 1 : 0;
    turnLeft = (keys["KeyA"] || keys["ArrowLeft"]) ? 1 : 0;
    turnRight = (keys["KeyD"] || keys["ArrowRight"]) ? 1 : 0;
    boosting = keys["Space"] && boat.boost > 0 && throttle;
  }

  if (!useTouchSteer) {
    if (Math.abs(boat.speed) > 0.3) {
      boat.angle += (turnRight - turnLeft) * boat.turnSpeed * (0.5 + Math.abs(boat.speed) / boat.maxSpeed);
    } else if (turnLeft || turnRight) {
      boat.angle += (turnRight - turnLeft) * boat.turnSpeed * 0.6;
    }
  }

  const targetMax = boosting ? boat.boostSpeed : boat.maxSpeed;
  if (throttle) {
    const accel = useTouchSteer ? boat.accel * throttle : boat.accel;
    boat.speed = Math.min(boat.speed + accel, targetMax);
  } else if (reverse) {
    boat.speed = Math.max(boat.speed - boat.reverse, -boat.maxSpeed * 0.4);
  } else {
    boat.speed *= boat.drag;
    if (Math.abs(boat.speed) < 0.01) boat.speed = 0;
  }

  if (boosting) {
    boat.boost = Math.max(0, boat.boost - boat.boostDrain);
  } else if (boat.boost < boat.boostMax) {
    boat.boost = Math.min(boat.boostMax, boat.boost + boat.boostRegen);
  }

  boat.vx = Math.cos(boat.angle) * boat.speed;
  boat.vy = Math.sin(boat.angle) * boat.speed;
  boat.x += boat.vx;
  boat.y += boat.vy;

  boat.x = Math.max(40, Math.min(WORLD_W - 40, boat.x));
  boat.y = Math.max(40, Math.min(WORLD_H - 40, boat.y));

  updateCamera();

  if (Math.abs(boat.speed) > 1) {
    wake.push({
      x: boat.x - Math.cos(boat.angle) * 20,
      y: boat.y - Math.sin(boat.angle) * 20,
      life: 1,
      size: 4 + Math.abs(boat.speed),
    });
    if (wake.length > 80) wake.shift();
  }

  if (boat.invincible > 0) boat.invincible--;
}

function checkCollisions() {
  if (boat.stunned <= 0) {
    for (const buoy of buoys) {
      if (dist(boat.x, boat.y, buoy.x, buoy.y) >= buoy.r + 18) continue;
      applyStun(buoy);
      break;
    }
  }

  for (const crate of crates) {
    if (crate.collected) continue;
    if (dist(boat.x, boat.y, crate.x, crate.y) < 28) {
      crate.collected = true;
      score += 100;
      spawnParticles(crate.x, crate.y, "#ffd07a", 12);
      setTimeout(spawnCrate, 1500);
      updateHUD();
    }
  }
}

function spawnParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 1 + Math.random() * 4;
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 1,
      color,
      size: 2 + Math.random() * 4,
    });
  }
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life -= 0.03;
    if (p.life <= 0) particles.splice(i, 1);
  }

  for (let i = wake.length - 1; i >= 0; i--) {
    wake[i].life -= 0.025;
    if (wake[i].life <= 0) wake.splice(i, 1);
  }

  for (let i = toasts.length - 1; i >= 0; i--) {
    toasts[i].life--;
    if (toasts[i].life <= 0) toasts.splice(i, 1);
  }
}

function drawWater() {
  const pad = 100;
  const vx = camera.x - pad;
  const vy = camera.y - pad;
  const vw = W + pad * 2;
  const vh = H + pad * 2;

  const grad = ctx.createLinearGradient(camera.x, camera.y, camera.x, camera.y + H);
  grad.addColorStop(0, "#1a4a6e");
  grad.addColorStop(0.4, "#1e6091");
  grad.addColorStop(0.7, "#168aad");
  grad.addColorStop(1, "#0d4f6e");
  ctx.fillStyle = grad;
  ctx.fillRect(vx, vy, vw, vh);

  ctx.globalAlpha = 0.15;
  const cellW = 220;
  const cellH = 160;
  const startCol = Math.floor(camera.x / cellW) - 1;
  const endCol = Math.ceil((camera.x + W) / cellW) + 1;
  const startRow = Math.floor(camera.y / cellH) - 1;
  const endRow = Math.ceil((camera.y + H) / cellH) + 1;

  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      const x = col * cellW + Math.sin(time * 0.02 + row) * 20;
      const y = row * cellH + Math.cos(time * 0.015 + col) * 15;
      ctx.beginPath();
      ctx.ellipse(x, y, 60, 20, time * 0.005 + row * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = row % 2 ? "#ffffff" : "#a8d8ea";
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, WORLD_W - 6, WORLD_H - 6);

  for (const w of wake) {
    if (!inView(w.x, w.y, 20)) continue;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.size * w.life, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${w.life * 0.25})`;
    ctx.fill();
  }
}

function drawBuoy(buoy) {
  const def = BUOY_TYPES.red;
  const bob = Math.sin(time * 0.04 + buoy.phase) * 3;
  const y = buoy.y + bob;

  ctx.beginPath();
  ctx.arc(buoy.x, y + buoy.r * 0.8, buoy.r * 1.2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.15)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(buoy.x, y, buoy.r, 0, Math.PI * 2);
  ctx.fillStyle = def.color;
  ctx.fill();
  ctx.strokeStyle = def.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(buoy.x, y - buoy.r);
  ctx.lineTo(buoy.x, y + buoy.r);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(buoy.x, y - buoy.r * 0.3, buoy.r * 0.35, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
}

function drawToasts() {
  const baseY = H * 0.18;
  toasts.forEach((toast, i) => {
    const alpha = Math.min(1, toast.life / 30);
    ctx.globalAlpha = alpha;
    ctx.font = "bold 22px sans-serif";
    ctx.textAlign = "center";
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 4;
    ctx.strokeText(toast.text, W / 2, baseY + i * 32);
    ctx.fillStyle = toast.color;
    ctx.fillText(toast.text, W / 2, baseY + i * 32);
  });
  ctx.globalAlpha = 1;
}

function drawCrate(crate) {
  if (crate.collected) return;
  crate.angle += crate.spin;
  const bob = Math.sin(time * 0.05 + crate.bob) * 4;
  const x = crate.x;
  const y = crate.y + bob;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(crate.angle);

  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.fillRect(-16, 8, 32, 10);

  ctx.fillStyle = "#c4956a";
  ctx.fillRect(-16, -12, 32, 24);
  ctx.strokeStyle = "#8b6914";
  ctx.lineWidth = 2;
  ctx.strokeRect(-16, -12, 32, 24);
  ctx.beginPath();
  ctx.moveTo(-16, -12);
  ctx.lineTo(0, -18);
  ctx.lineTo(16, -12);
  ctx.closePath();
  ctx.fillStyle = "#a67c52";
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffd07a";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("★", 0, 5);

  ctx.restore();
}

function drawBoat() {
  ctx.save();
  ctx.translate(boat.x, boat.y);
  ctx.rotate(boat.angle + Math.PI / 2);

  if (boat.stunned > 0 && Math.floor(boat.stunned / 4) % 2) {
    ctx.globalAlpha = 0.55;
  } else if (boat.invincible > 0 && Math.floor(boat.invincible / 6) % 2) {
    ctx.globalAlpha = 0.5;
  }

  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(0, 8, boat.width * 0.9, boat.length * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f4f1de";
  ctx.beginPath();
  ctx.moveTo(0, -boat.length / 2);
  ctx.lineTo(boat.width / 2, boat.length / 2 - 8);
  ctx.quadraticCurveTo(0, boat.length / 2 + 4, -boat.width / 2, boat.length / 2 - 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#457b9d";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#e63946";
  ctx.fillRect(-3, -8, 6, 16);

  ctx.fillStyle = "#1d3557";
  ctx.fillRect(-boat.width / 2 + 4, 4, boat.width - 8, 10);

  if (keys["Space"] && boat.boost > 0 && boat.speed > 0) {
    ctx.fillStyle = `rgba(255, 200, 80, ${0.4 + Math.random() * 0.3})`;
    ctx.beginPath();
    ctx.moveTo(-8, boat.length / 2);
    ctx.lineTo(0, boat.length / 2 + 20 + Math.random() * 10);
    ctx.lineTo(8, boat.length / 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawMinimap() {
  const mmW = isMobileControls() ? 120 : 160;
  const mmH = isMobileControls() ? 82 : 110;
  const mx = isMobileControls() ? 12 : 20;
  const my = isMobileControls() ? H - mmH - 100 : H - mmH - 20;
  const scaleX = mmW / WORLD_W;
  const scaleY = mmH / WORLD_H;

  ctx.fillStyle = "rgba(5, 12, 24, 0.75)";
  ctx.fillRect(mx, my, mmW, mmH);
  ctx.strokeStyle = "rgba(120, 200, 255, 0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(mx, my, mmW, mmH);

  for (const buoy of buoys) {
    ctx.fillStyle = BUOY_TYPES.red.color;
    ctx.fillRect(
      mx + buoy.x * scaleX - 1.5,
      my + buoy.y * scaleY - 1.5,
      3.5,
      3.5
    );
  }

  const vx = mx + camera.x * scaleX;
  const vy = my + camera.y * scaleY;
  const vw = W * scaleX;
  const vh = H * scaleY;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
  ctx.strokeRect(vx, vy, vw, vh);

  ctx.fillStyle = "#ffd07a";
  ctx.beginPath();
  ctx.arc(mx + boat.x * scaleX, my + boat.y * scaleY, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#a8cce8";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("MAP", mx + 6, my + 14);
}

function drawParticles() {
  for (const p of particles) {
    if (!inView(p.x, p.y, 10)) continue;
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawDeathPyramid() {
  if (!running) return;

  const [a, b, c] = getPyramidPoints();
  const hover = mouse.active && pointInTriangle(mouse.x, mouse.y, getPyramidPoints());

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.closePath();

  const grad = ctx.createLinearGradient(W - PYRAMID_SIZE, 0, W, PYRAMID_SIZE);
  grad.addColorStop(0, hover ? "#ff4d6d" : "#c9a227");
  grad.addColorStop(1, hover ? "#8b0000" : "#8b6914");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = hover ? "#ff758f" : "#ffe066";
  ctx.lineWidth = hover ? 3 : 2;
  ctx.stroke();

  ctx.fillStyle = hover ? "#fff" : "#ffe066";
  ctx.font = "bold 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("☠", W - PYRAMID_SIZE * 0.38, PYRAMID_SIZE * 0.42);
  ctx.restore();

  drawPyramidWhisper();
}

function drawTouchSteerGuide() {
  if (!running || !isMobileControls() || !touchSteer.active) return;

  const dx = touchSteer.currentX - touchSteer.originX;
  const dy = touchSteer.currentY - touchSteer.originY;
  const dist = Math.hypot(dx, dy);
  if (dist <= TOUCH_STEER_DEADZONE) return;

  ctx.save();
  ctx.strokeStyle = "rgba(126, 200, 255, 0.55)";
  ctx.fillStyle = "rgba(126, 200, 255, 0.2)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(touchSteer.originX, touchSteer.originY, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(touchSteer.originX, touchSteer.originY);
  ctx.lineTo(touchSteer.currentX, touchSteer.currentY);
  ctx.stroke();
  ctx.fillStyle = "#7ec8ff";
  ctx.beginPath();
  ctx.arc(touchSteer.currentX, touchSteer.currentY, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBoostBar() {
  const barW = 120;
  const barH = 8;
  const x = W - barW - 24;
  const y = 28;

  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(x, y, barW, barH);
  ctx.fillStyle = boat.boost > 20 ? "#ffd07a" : "#e63946";
  ctx.fillRect(x, y, barW * (boat.boost / boat.boostMax), barH);
  ctx.strokeStyle = "rgba(255,255,255,0.3)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, barW, barH);
  ctx.fillStyle = "#a8cce8";
  ctx.font = "11px sans-serif";
  ctx.fillText("BOOST", x, y - 6);
}

function drawCompass() {
  const cx = W - 44;
  const cy = isMobileControls() ? H - 125 : H - 50;
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(boat.angle + Math.PI / 2);
  ctx.fillStyle = "#e63946";
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(6, 8);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function updateTimer() {
  roundTickFrames++;
  if (roundTickFrames < FPS_ESTIMATE) return;
  roundTickFrames = 0;
  roundTimeLeft--;
  if (roundTimeLeft <= 0) {
    endRound();
  }
}

function drawTimerBar() {
  const barW = 180;
  const barH = 8;
  const x = W / 2 - barW / 2;
  const y = 18;
  const total = getRoundDuration();
  const ratio = Math.max(0, roundTimeLeft / total);

  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(x, y, barW, barH);
  ctx.fillStyle = roundTimeLeft <= 5 ? "#e63946" : "#4895ef";
  ctx.fillRect(x, y, barW * ratio, barH);
  ctx.strokeStyle = "rgba(255,255,255,0.3)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, barW, barH);
  ctx.fillStyle = "#a8cce8";
  ctx.font = "11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`ROUND ${round}`, W / 2, y - 6);
}

function update() {
  if (!running) return;
  time++;
  updateBoat();
  checkCollisions();
  checkPyramidDeath();
  updateParticles();
  updateTimer();
  updatePyramidWhisper();
  updateHUD();
}

function draw() {
  ctx.save();
  ctx.translate(-camera.x, -camera.y);

  drawWater();

  for (const buoy of buoys) {
    if (inView(buoy.x, buoy.y, 40)) drawBuoy(buoy);
  }
  for (const crate of crates) {
    if (inView(crate.x, crate.y, 40)) drawCrate(crate);
  }
  drawBoat();
  drawParticles();

  ctx.restore();

  drawToasts();
  drawTimerBar();
  drawDeathPyramid();
  drawTouchSteerGuide();
  drawBoostBar();
  drawCompass();
  drawMinimap();
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

function hideAllScreens() {
  overlay.classList.add("hidden");
  gameoverEl.classList.add("hidden");
  upgradeScreenEl.classList.add("hidden");
  setTouchControlsVisible(false);
  clearTouchKeys();
}

function clearTouchKeys() {
  keys.Space = false;
  clearTouchSteer();
  const boostBtn = touchControlsEl.querySelector(".touch-boost");
  if (boostBtn) boostBtn.classList.remove("pressed");
}

function renderUpgradeCards() {
  upgradeCardsEl.innerHTML = "";

  for (const def of UPGRADE_DEFS) {
    const level = upgrades[def.id];
    const cost = getUpgradeCost(def.id);
    const canAfford = score >= cost;
    const stateClass = canAfford ? "affordable" : "cant-afford";

    const card = document.createElement("button");
    card.type = "button";
    card.className = `upgrade-card ${stateClass}`;
    card.innerHTML = `
      <div class="icon">${def.icon}</div>
      <h3>${def.name}</h3>
      <p>${def.desc}</p>
      <div class="level">Level ${level}</div>
      <div class="price">${cost} pts</div>
    `;

    if (canAfford) {
      card.addEventListener("click", () => buyUpgrade(def.id));
    }
    upgradeCardsEl.appendChild(card);
  }
}

function buyUpgrade(id) {
  const def = getUpgradeDef(id);
  if (!def) return;

  const cost = getUpgradeCost(id);
  if (score < cost) return;

  score -= cost;
  upgrades[id]++;
  applyUpgradeStats();
  updateHUD();
  showUpgradeScreen();
}

function showUpgradeScreen() {
  roundNumEl.textContent = round;
  roundScoreEl.textContent = score;
  renderUpgradeCards();
  upgradeScreenEl.classList.remove("hidden");
}

function startGame() {
  hideAllScreens();
  gameoverTitleEl.textContent = "Shipwrecked!";
  gameoverSubEl.textContent = "";
  resetGame(true);
  running = true;
  setTouchControlsVisible(true);
}

function startNextRound() {
  hideAllScreens();
  round++;
  resetGame(false);
  running = true;
  setTouchControlsVisible(true);
  showToast(`Round ${round}!`, "#7ec8ff");
}

function endRound() {
  running = false;
  setTouchControlsVisible(false);
  clearTouchKeys();
  showUpgradeScreen();
}

function endGame(deathMessage = "") {
  running = false;
  setTouchControlsVisible(false);
  clearTouchKeys();
  finalScoreEl.textContent = score;
  gameoverTitleEl.textContent = deathMessage ? "You Died!" : "Shipwrecked!";
  gameoverSubEl.textContent = deathMessage;
  hideAllScreens();
  gameoverEl.classList.remove("hidden");
}

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);
shopContinueBtn.addEventListener("click", startNextRound);

loop();
