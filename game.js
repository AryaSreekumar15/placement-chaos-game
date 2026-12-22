"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const W = 1200;
const H = 520;
const groundY = 405;

const ui = {
  score: document.getElementById("score"),
  highScore: document.getElementById("highScore"),
  startScreen: document.getElementById("startScreen"),
  howScreen: document.getElementById("howScreen"),
  gameOverScreen: document.getElementById("gameOverScreen"),
  popupLayer: document.getElementById("popupLayer"),
  adLayer: document.getElementById("adLayer"),
  captchaLayer: document.getElementById("captchaLayer"),
  notificationLayer: document.getElementById("notificationLayer"),
  brainrotLayer: document.getElementById("brainrotLayer"),
  phaseBanner: document.getElementById("phaseBanner"),
  mute: document.getElementById("muteButton"),
  gameShell: document.getElementById("gameShell")
};

const state = {
  mode: "start",
  score: 0,
  highScore: Number(localStorage.getItem("dinoCollegeHighScore") || 0),
  distance: 0,
  speed: 390,
  elapsed: 0,
  nextObstacle: 1.1,
  nextInterruption: 4,
  lastType: "",
  phase: 1,
  interruptions: 0,
  adsSkipped: 0,
  captchasCompleted: 0,
  popupsClosed: 0,
  applicationsClosed: 0,
  rejectionsReceived: 0,
  recruiterInteractions: 0,
  lastCloseTime: 0,
  combo: 0,
  maxCombo: 0,
  nextMilestone: 100,
  milestoneSeen: [],
  chaosTimers: [],
  lastGeneratedAt: 0,
  currentInterval: 5,
  schedulerActive: true,
  loopId: 0,
  lastDebugLog: -10,
  pausedByCaptcha: false,
  muted: false,
  ducking: false,
  lastTime: 0,
  eventQueue: [],
  eventIndex: 0,
  pendingEvents: [],
  lastTypeHistory: [],
  nextInterruptTime: 8
};

ui.highScore.textContent = padScore(state.highScore);

const dino = {
  x: 145,
  y: groundY - 68,
  w: 62,
  h: 68,
  vy: 0,
  grounded: true,
  duckTimer: 0,
  runFrame: 0
};

let obstacles = [];
let particles = [];

const popups = [
  ["EMPLOYMENT / JOB APPLICATION", "basic", "APPLY NOW"],
  ["SOFTWARE ENGINEER APPLICATION", "tech", "SUBMIT APPLICATION"],
  ["INTERNSHIP REGISTRATION FORM", "intern", "SAVE DRAFT"],
  ["CANDIDATE INFORMATION FORM", "long", "NEXT PAGE"],
  ["GRADUATE TRAINEE APPLICATION", "graduate", "APPLY NOW"],
  ["REJECTION EMAIL", "rejection", "VIEW REJECTION"],
  ["PLACEMENT PORTAL", "placement", "CHECK ELIGIBILITY"],
  ["RESUME UPLOAD", "resume", "UPLOAD AGAIN"],
  ["ONLINE ASSESSMENT", "assessment", "START TEST"],
  ["LINKEDIN NOTIFICATION", "linkedin", "IGNORE"]
];

const ads = [
  ["LEARN JAVA IN 5 MINUTES.", "Minute 5 contains a 40-page terms document."],
  ["GET PLACED WITHOUT STUDYING.", "Placement guaranteed by a legally invisible footnote."],
  ["100% PLACEMENT GUARANTEE.", "Conditions apply. Probability does not."],
  ["BECOME AN AI ENGINEER OVERNIGHT.", "Prerequisite: no sleep and 48 years of experience."],
  ["BUY OUR ₹999 CERTIFICATE.", "Free PDF. Paid self-respect."],
  ["GET PLACED IN 7 DAYS!", "Your dream offer is only 47 assessments away."],
  ["YOUR DREAM JOB IS ONE CLICK AWAY!", "Please complete 19 mandatory fields."]
];

const notifications = [
  ["✉", "REJECTION EMAIL", "Thank you for applying. Unfortunately, 4,000 others were impressive too."],
  ["in", "LINKEDIN", "Your classmate just got placed at Google."],
  ["P", "PLACEMENT PORTAL", "Eligibility criteria: CGPA 9.9+. Yours is silently judged."],
  ["R", "RESUME CHECK", "Resume format not supported. Please upload it again."],
  ["A", "ONLINE ASSESSMENT", "Complete 3 coding questions in 15 minutes."],
  ["P", "PLACEMENT PORTAL", "You are not eligible for this opportunity."],
  ["in", "LINKEDIN", "Someone from your batch announced their 3rd internship."],
  ["A", "ASSESSMENT", "Compilation error. Hidden test cases: also failed."],
  ["!","PLACEMENT COORDINATOR","Urgent: the placement coordinator wants to speak to you."],
  ["19","RECRUITMENT DRIVE","You have been shortlisted for 19 rounds."],
  ["404","APPLICATION STATUS","Your application was rejected by an automated system."],
  ["HR","HR FOLLOW-UP","HR has sent you 47 follow-up emails."],
  ["in","LINKEDIN","Your entire batch has been placed. You are in the acknowledgements."]
];

const brainrots = [
  "YOUR CLASSMATE JUST GOT PLACED",
  "APPLICATION STATUS: STILL UNDER REVIEW",
  "CAREER COMEBACK LOADING... 2%",
  "POV: YOU OPENED LINKEDIN FOR 5 MINUTES",
  "RECRUITER PROFILE VIEW DETECTED",
  "SKIBIDI PLACEMENT PORTAL DETECTED",
  "YOUR FUTURE HAS LEFT THE CHAT",
  "BRO IS RUNNING FROM THE INTERVIEW",
  "THE ASSESSMENT TIMER IS JUDGING YOU",
  "PROGRESS BAR: 400 REJECTIONS REMAIN",
  "UPDATE YOUR RESUME AGAIN"
];

class AudioEngine {
  constructor() { this.ctx = null; }
  ensure() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === "suspended") this.ctx.resume();
  }
  tone(freq, duration = .08, type = "square", volume = .035, delay = 0) {
    if (state.muted) return;
    this.ensure();
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }
  jump() { this.tone(230, .09, "square", .04); this.tone(390, .07, "square", .025, .05); }
  crash() { this.tone(130, .18, "sawtooth", .055); this.tone(70, .28, "square", .04, .12); }
  popup() { this.tone(520, .05, "square", .025); this.tone(680, .07, "square", .025, .05); }
  close() { this.tone(420, .04, "square", .02); this.tone(300, .06, "square", .018, .04); }
  ad() { this.tone(180, .1, "sawtooth", .025); this.tone(220, .1, "sawtooth", .025, .08); }
  success() { [440, 554, 660].forEach((f,i) => this.tone(f,.09,"square",.028,i*.08)); }
  fail() { [240,180,120].forEach((f,i) => this.tone(f,.12,"square",.035,i*.1)); }
  milestone() { this.tone(660,.07,"square",.025); this.tone(880,.09,"square",.025,.07); }
}
const audio = new AudioEngine();

function padScore(n) { return String(Math.floor(n)).padStart(5, "0"); }

function getInterruptionInterval() {
  const t = state.elapsed;
  let min = 2, max = 3;
  if (t >= 180) { min = .5; max = 1; }
  else if (t >= 120) { min = .7; max = 1.2; }
  else if (t >= 60) { min = .8; max = 1.5; }
  else if (t >= 40) { min = 1; max = 1.8; }
  else if (t >= 20) { min = 1; max = 2; }
  else if (t >= 10) { min = 1.5; max = 2.5; }
  return min + Math.random() * (max - min);
}

function getPopupLimit() {
  const t = state.elapsed;
  if (t >= 120) return 9;
  if (t >= 60) return 7;
  if (t >= 20) return 5;
  if (t >= 10) return 4;
  return 3;
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const scale = rect.width / W;
  canvas.style.height = `${Math.max(rect.height, 390)}px`;
  // CSS stretches the canvas; intrinsic 1200x520 is preserved for stable coordinates.
  void scale;
}

function startGame() {
  state.loopId++;
  for (const timer of state.chaosTimers || []) clearTimeout(timer);
  state.chaosTimers = [];
  state.mode = "playing";
  state.score = 0;
  state.distance = 0;
  state.speed = 220;
  state.elapsed = 0;
  state.nextObstacle = 22;
  state.nextInterruption = 2;
  state.currentInterval = 2.5;
  state.eventQueue = [];
  state.eventIndex = 0;
  state.pendingEvents = [];
  state.lastTypeHistory = [];
  state.nextInterruptTime = 7;
  state.lastType = "";
  state.phase = 1;
  state.interruptions = 0;
  state.adsSkipped = 0;
  state.captchasCompleted = 0;
  state.popupsClosed = 0;
  state.applicationsClosed = 0;
  state.rejectionsReceived = 0;
  state.recruiterInteractions = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.lastCloseTime = 0;
  state.milestoneSeen = [];
  state.pausedByCaptcha = false;
  state.ducking = false;
  state.nextMilestone = 100;
  state.lastGeneratedAt = 0;
  state.currentInterval = 5;
  state.schedulerActive = true;
  state.lastDebugLog = -10;
  obstacles = [];
  particles = [];
  ui.popupLayer.innerHTML = "";
  ui.adLayer.innerHTML = "";
  ui.captchaLayer.innerHTML = "";
  ui.notificationLayer.innerHTML = "";
  ui.brainrotLayer.innerHTML = "";
  ui.startScreen.classList.add("hidden");
  ui.howScreen.classList.add("hidden");
  ui.gameOverScreen.classList.add("hidden");
  dino.y = groundY - dino.h;
  dino.vy = 0;
  dino.grounded = true;
  dino.duckTimer = 0;
  state.lastTime = performance.now();
  showPhaseBanner();
  const runId = state.loopId;
  requestAnimationFrame(now => loop(now, runId));
  state.chaosTimers.push(setTimeout(() => { if (state.mode === "playing") spawnPopup(); }, 800));
  state.chaosTimers.push(setTimeout(() => { if (state.mode === "playing") spawnNotification(); }, 2200));
  state.chaosTimers.push(setTimeout(() => { if (state.mode === "playing") spawnAd(); }, 3800));
  state.chaosTimers.push(setTimeout(() => { if (state.mode === "playing") spawnSpecialEvent(); }, 5200));
  state.chaosTimers.push(setTimeout(() => { if (state.mode === "playing") spawnGroupChat(); }, 7600));
  state.chaosTimers.push(setTimeout(() => { if (state.mode === "playing") triggerFinalFormBurst(); }, 10000));
}

function jump() {
  if (state.mode !== "playing" || state.pausedByCaptcha) return;
  if (dino.grounded) {
    dino.vy = -760;
    dino.grounded = false;
    state.ducking = false;
    audio.jump();
  }
}

function setDuck(active) {
  if (state.mode !== "playing" || state.pausedByCaptcha) return;
  state.ducking = active && dino.grounded;
  dino.duckTimer = active ? .12 : 0;
}

function spawnObstacle() {
  const roll = Math.random();
  let type = "cactus";
  if (roll > .94) type = "rock";
  if (roll < .18) type = "cactusGroup";
  if (roll >= .18 && roll < .34) type = "cactusTall";

  const h = type === "cactusTall" ? 66 : type === "cactusGroup" ? 52 : (38 + Math.floor(Math.random() * 18));
  const w = type === "cactusGroup" ? 82 : type === "cactusTall" ? 38 : (30 + Math.floor(Math.random() * 14));
  obstacles.push({ type, x: W + 40, y: groundY - h, w, h, phase: Math.random() * Math.PI });
}

function update(dt) {
  state.elapsed += dt;
  state.distance += state.speed * dt;
  state.score = state.distance / 10;
  state.speed = 220;
  state.phase = state.elapsed >= 120 ? 5 : state.elapsed >= 90 ? 4 : state.elapsed >= 60 ? 3 : state.elapsed >= 30 ? 2 : 1;

  ui.score.textContent = padScore(state.score);
  ui.highScore.textContent = padScore(Math.max(state.highScore, state.score));

  if (state.score >= state.nextMilestone) {
    state.nextMilestone += 100;
    showMilestone();
    audio.milestone();
  }

  dino.vy += 2100 * dt;
  dino.y += dino.vy * dt;
  if (dino.y >= groundY - dino.h) {
    dino.y = groundY - dino.h;
    dino.vy = 0;
    dino.grounded = true;
  }
  dino.runFrame += dt * state.speed / 50;
  dino.duckTimer -= dt;
  if (dino.duckTimer <= 0 && !state.ducking) dino.duckTimer = 0;

  if (!state.pausedByCaptcha) {
    state.nextObstacle -= dt;
    if (state.nextObstacle <= 0) {
      spawnObstacle();
      state.nextObstacle = 7 + Math.random() * 3;
    }
  }

  for (const obstacle of obstacles) obstacle.x -= state.speed * dt;
  obstacles = obstacles.filter(o => o.x + o.w > -30);

  if (state.pendingEvents.length > 0) {
    const limit = getPopupLimit();
    const active = document.querySelectorAll(".app-window, .ad-overlay, .captcha-overlay, .special-window, .notification-card").length;
    if (active < limit) {
      const next = state.pendingEvents.shift();
      triggerScheduledInterruption(next);
    }
  }
  state.nextInterruption -= dt;
  if (state.nextInterruption <= 0 && state.mode === "playing") {
    const generated = triggerInterruption();
    state.currentInterval = getInterruptionInterval();
    state.nextInterruption = generated ? state.currentInterval : 0.75;
    if (generated) state.lastGeneratedAt = state.elapsed;
  }

  if (state.elapsed - state.lastGeneratedAt > 5) {
    const active = document.querySelectorAll(".app-window, .ad-overlay, .captcha-overlay, .special-window").length;
    console.warn("[Scheduler watchdog]", { score: state.score, elapsed: state.elapsed, interval: state.currentInterval, active, queued: Math.max(0, state.eventQueue.length - state.eventIndex), last: state.lastType, phase: state.phase, activeScheduler: state.schedulerActive });
    spawnNotification();
    state.lastGeneratedAt = state.elapsed;
  }

  if (state.elapsed - state.lastDebugLog >= 10) {
    state.lastDebugLog = state.elapsed;
    console.info("[Interruption scheduler]", {
      score: Math.floor(state.score),
      elapsed: Math.floor(state.elapsed),
      interval: state.currentInterval,
      activePopups: document.querySelectorAll(".app-window, .ad-overlay, .captcha-overlay, .special-window").length,
      queuedInterruptions: Math.max(0, state.eventQueue.length - state.eventIndex),
      last: state.lastType,
      phase: state.phase,
      activeScheduler: state.mode === "playing"
    });
  }

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  particles = particles.filter(p => p.life > 0);

  checkCollisions();
}

function dinoHitbox() {
  if (state.ducking) return { x: dino.x + 6, y: groundY - 30, w: 52, h: 24 };
  return { x: dino.x + 8, y: dino.y + 10, w: 38, h: 44 };
}

function checkCollisions() {
  if (state.pausedByCaptcha) return;
  const d = dinoHitbox();
  for (const o of obstacles) {
    const padding = 12;
    const b = { x: o.x + padding, y: o.y + padding, w: o.w - padding * 2, h: o.h - padding * 2 };
    if (d.x < b.x + b.w && d.x + d.w > b.x && d.y < b.y + b.h && d.y + d.h > b.y) {
      gameOver();
      break;
    }
  }
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  drawSky();
  drawGround();
  drawDino();
  for (const o of obstacles) drawObstacle(o);
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawSky() {
  ctx.fillStyle = "#fafafa";
  ctx.fillRect(0, 0, W, groundY);

  ctx.fillStyle = "#cfcfcf";
  const cloudOffset = (state.distance * .08) % 1500;
  for (let i = -1; i < 5; i++) {
    const x = i * 360 - cloudOffset;
    ctx.fillRect(x + 40, 95, 68, 8);
    ctx.fillRect(x + 52, 87, 32, 8);
    ctx.fillRect(x + 260, 155, 54, 8);
    ctx.fillRect(x + 272, 147, 22, 8);
  }
}

function drawGround() {
  ctx.fillStyle = "#535353";
  ctx.fillRect(0, groundY, W, 3);
  ctx.fillStyle = "#fafafa";
  ctx.fillRect(0, groundY + 3, W, H - groundY);
  ctx.fillStyle = "#c2c2c2";
  const offset = state.distance % 72;
  for (let x = -72 - offset; x < W + 72; x += 72) {
    ctx.fillRect(x, groundY + 28, 20, 3);
    ctx.fillRect(x + 44, groundY + 68, 13, 3);
  }
  ctx.fillStyle = "#535353";
  ctx.fillRect(0, H - 2, W, 2);
}

function drawDino() {
  const duck = state.ducking;
  const x = dino.x;
  const y = duck ? groundY - 44 : dino.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#535353";
  ctx.strokeStyle = "#535353";
  ctx.lineWidth = 3;
  if (duck) {
    ctx.fillRect(8, 22, 54, 16);
    ctx.fillRect(44, 14, 24, 18);
    ctx.fillRect(62, 18, 10, 5);
    ctx.fillStyle = "#fafafa"; ctx.fillRect(58, 16, 3, 3);
  } else {
    ctx.fillRect(20, 18, 28, 38);
    ctx.fillRect(38, 2, 28, 26);
    ctx.fillRect(58, 10, 12, 10);
    ctx.fillStyle = "#fafafa"; ctx.fillRect(57, 5, 3, 3);
    ctx.fillStyle = "#535353";
    ctx.fillRect(8, 30, 14, 10);
    ctx.fillRect(14, 40, 8, 16);
    if (dino.grounded) {
      const leg = Math.floor(dino.runFrame) % 2;
      ctx.fillRect(leg ? 24 : 36, 54, 7, 10);
      ctx.fillRect(leg ? 36 : 24, 54, 7, 10);
    } else {
      ctx.fillRect(24, 54, 7, 10);
      ctx.fillRect(38, 50, 7, 14);
    }
  }
  ctx.restore();

  ctx.fillStyle = "rgba(32,32,30,.12)";
  ctx.beginPath();
  ctx.ellipse(x + 45, groundY + 4, duck ? 48 : 38, 7, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawObstacle(o) {
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.strokeStyle = "#535353";
  ctx.lineWidth = 3;
  if (o.type === "cactus" || o.type === "cactusTall") {
    ctx.fillStyle = "#535353";
    ctx.fillRect(o.w / 2 - 5, 0, 10, o.h);
    ctx.fillRect(2, o.h * .45, 10, 7);
    ctx.fillRect(2, o.h * .45 - 12, 7, 19);
    ctx.fillRect(o.w - 12, o.h * .55, 10, 7);
    ctx.fillRect(o.w - 7, o.h * .55 - 14, 7, 21);
  } else if (o.type === "cactusGroup") {
    ctx.fillStyle = "#535353";
    ctx.fillRect(8, 18, 10, o.h - 18);
    ctx.fillRect(34, 0, 12, o.h);
    ctx.fillRect(62, 24, 9, o.h - 24);
    ctx.fillRect(4, 27, 14, 7);
    ctx.fillRect(30, 22, 20, 7);
    ctx.fillRect(58, 34, 17, 7);
  } else if (o.type === "rock") {
    ctx.fillStyle = "#777";
    ctx.beginPath();
    ctx.moveTo(4,44); ctx.lineTo(10,14); ctx.lineTo(28,2); ctx.lineTo(48,18); ctx.lineTo(52,44); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = "#ef8e42";
    ctx.fillRect(0, 8, 64, 36); ctx.strokeRect(0,8,64,36);
    ctx.fillStyle = "#20201e";
    ctx.font = '18px VT323';
    ctx.fillText("DUE!", 15, 34);
  }
  ctx.restore();
}

function showPhaseBanner() {
  const titles = [
    "PHASE 1 · GRADUATION DAY",
    "PHASE 2 · APPLICATION SEASON",
    "PHASE 3 · PLACEMENT PANIC",
    "PHASE 4 · ASSESSMENT WEEK",
    "FINAL BOSS · REJECTION DAY"
  ];
  ui.phaseBanner.textContent = titles[state.phase - 1];
  ui.phaseBanner.classList.remove("show");
  void ui.phaseBanner.offsetWidth;
  ui.phaseBanner.classList.add("show");
  audio.popup();
}

function showMilestone(customText) {
  const el = document.createElement("div");
  el.className = "milestone";
  el.textContent = customText || ["RESUME UPDATED", "APPLICATION SENT", "REJECTION SURVIVED"][Math.floor(Math.random()*3)];
  ui.gameShell.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

function triggerScheduledInterruption(type) {
  if (type === "captcha" && document.querySelector(".captcha-overlay")) {
    state.eventQueue.splice(state.eventIndex, 0, [state.elapsed + 3, "captcha"]);
    return false;
  }
  if (type === "ad" && document.querySelector(".ad-overlay")) {
    state.eventQueue.splice(state.eventIndex, 0, [state.elapsed + 3, "ad"]);
    return false;
  }
  state.interruptions++;
  state.lastType = type;
  if (type === "popup") spawnPopup();
  if (type === "notification") spawnNotification();
  if (type === "brainrot") spawnBrainrot();
  if (type === "ad") spawnAd();
  if (type === "captcha") spawnCaptcha();
  if (type === "special") spawnSpecialEvent();
  if (type === "recruiter") spawnRecruiterCall();
  if (type === "rejection" || type === "linkedin") spawnPopup();
  if (type === "college") spawnCollegeNotification();
  if (type === "browser") spawnBrowserError();
  if (type === "groupchat") spawnGroupChat();
  if (type === "college") spawnCollegeNotification();
  if (type === "browser") spawnBrowserError();
  if (type === "groupchat") spawnGroupChat();
  state.lastGeneratedAt = state.elapsed;
  return true;
}

function selectNextInterruptionType() {
  const t = state.elapsed;
  let types = ["popup", "notification", "brainrot", "college", "popup", "browser"];
  types.push("popup", "notification", "ad");
  if (t >= 10) types.push("ad", "special", "popup", "college");
  if (t >= 20) types.push("captcha", "special", "ad", "groupchat");
  if (t >= 60) types.push("popup", "rejection", "linkedin", "ad", "special", "browser", "college");
  if (t >= 120) types.push("popup", "special", "ad", "captcha", "recruiter", "groupchat");

  let type = types[Math.floor(Math.random() * types.length)];
  if (state.lastTypeHistory.includes(type) && Math.random() < .7) {
    type = types[(types.indexOf(type) + 1) % types.length];
  }
  state.lastTypeHistory.push(type);
  if (state.lastTypeHistory.length > 5) state.lastTypeHistory.shift();
  state.lastType = type;
  return type;
}

function triggerFinalFormBurst() {
  showMilestone("PLACEMENT SEASON HAS ENTERED ITS FINAL FORM");
  setTimeout(() => spawnPopup(), 180);
  setTimeout(() => spawnNotification(), 420);
  setTimeout(() => {
    if (state.elapsed < 60 || Math.random() < .55) spawnAd();
  }, 700);
  setTimeout(() => {
    if (state.elapsed >= 30) spawnSpecialEvent();
  }, 950);
}

function spawnCollegeNotification() {
  const messages = [
    ["ASSIGNMENT DEADLINE", "Submission closes in 10 seconds. Your assignment is still named final.docx."],
    ["ATTENDANCE WARNING", "Your attendance is critically low. The Wi-Fi is not."],
    ["EXAM TIMETABLE", "Internal assessment tomorrow. Your peace has been cancelled."],
    ["FACULTY MESSAGE", "Please submit the work that you have definitely already started."],
    ["GROUP PROJECT", "Guys, has anyone started the project? No? Great, synergy."]
  ];
  const data = messages[Math.floor(Math.random() * messages.length)];
  const el = document.createElement("div");
  el.className = "special-window college-window";
  el.style.zIndex = "155";
  el.style.left = `${8 + Math.random() * 52}%`;
  el.style.top = `${18 + Math.random() * 55}%`;
  el.innerHTML = `<div class="special-bar"><span>${data[0]}</span><button class="special-x" data-close-window aria-label="Close college alert">×</button></div>
    <div class="special-body"><strong>${data[1]}</strong><button class="special-action">ACKNOWLEDGE PANIC</button></div>`;
  ui.popupLayer.appendChild(el);
  const close = () => { el.classList.add("closing"); registerCombo(); setTimeout(() => el.remove(), 220); };
  el.querySelector(".special-x").addEventListener("click", close);
  el.querySelector(".special-action").addEventListener("click", close);
  audio.popup();
}

function spawnBrowserError() {
  const messages = [
    ["COOKIE CONSENT", "We use 2,847 cookies. Your career also accepts cookies."],
    ["DOWNLOAD COMPLETE", "resume_final_final_really_final.pdf"],
    ["SYSTEM UPDATE", "Installing 47 required placement updates. Do not turn off your future."],
    ["VERIFICATION REQUIRED", "Confirm you are human by completing 5 unpaid assessments."],
    ["PROXY ERROR", "The placement portal could not find a candidate."]
  ];
  const data = messages[Math.floor(Math.random() * messages.length)];
  const el = document.createElement("div");
  el.className = "special-window browser-window";
  el.style.zIndex = "155";
  el.style.left = `${12 + Math.random() * 48}%`;
  el.style.top = `${10 + Math.random() * 60}%`;
  el.innerHTML = `<div class="special-bar browser-bar"><span>WINDOWS SYSTEM</span><button class="special-x" data-close-window aria-label="Close system window">×</button></div>
    <div class="special-body"><strong>${data[0]}</strong><p>${data[1]}</p><button class="special-action">DISMISS</button></div>`;
  ui.popupLayer.appendChild(el);
  el.querySelector(".special-x").addEventListener("click", () => el.remove());
  el.querySelector(".special-action").addEventListener("click", () => el.remove());
  audio.popup();
}

function spawnGroupChat() {
  const el = document.createElement("div");
  el.className = "special-window group-chat";
  el.style.zIndex = "155";
  el.style.left = `${Math.random() < .5 ? "16px" : "calc(100% - 376px)"}`;
  el.style.bottom = "24px";
  el.style.top = "auto";
  el.innerHTML = `<div class="special-bar group-chat-bar"><span>CSE FINAL YEAR — 47 members <b>(Live)</b></span><button class="special-x" data-close-window aria-label="Close group chat">×</button></div>
    <div class="group-chat-body">
      <p><b>Rahul</b><br>Guys anyone started the assignment?</p>
      <p><b>Ananya</b><br>Guys I got placed!!</p>
      <p><b>Unknown number</b><br>Important announcement!!!</p>
      <p><b>Class Representative</b><br>Tomorrow's class is NOT cancelled.</p>
      <div class="choice-row"><button>Yes, almost done.</button><button>What assignment?</button><button>I thought you were doing it.</button></div>
    </div>`;
  ui.popupLayer.appendChild(el);
  el.querySelector(".special-x").addEventListener("click", () => el.remove());
  el.querySelectorAll(".choice-row button").forEach(button => button.addEventListener("click", () => {
    registerCombo();
    button.textContent = "Message sent: " + button.textContent;
  }));
  audio.popup();
}

function triggerInterruption() {
  if (document.querySelector(".captcha-overlay")) {
    console.info("[Scheduler blocked]", "A CAPTCHA is already active");
    state.pendingEvents.push("captcha");
    state.nextInterruption = 1;
    return false;
  }
  const t = state.elapsed;
  const limit = getPopupLimit();
  const activeWindows = document.querySelectorAll(".app-window, .ad-overlay, .captcha-overlay, .special-window, .notification-card").length;
  if (activeWindows >= limit) {
    console.info("[Scheduler blocked]", { reason: "popup limit reached", activeWindows, limit, elapsed: state.elapsed });
    state.pendingEvents.push(selectNextInterruptionType());
    return false;
  }

  const type = selectNextInterruptionType();
  if (type !== "captcha" || !document.querySelector(".captcha-overlay")) {
    state.interruptions++;
    if (type === "popup") spawnPopup();
    if (type === "notification") spawnNotification();
    if (type === "brainrot") spawnBrainrot();
    if (type === "ad") spawnAd();
    if (type === "captcha") spawnCaptcha();
    if (type === "special") spawnSpecialEvent();
    if (type === "recruiter") spawnRecruiterCall();
    if (type === "rejection" || type === "linkedin") spawnPopup();
    if (state.elapsed >= 45 && Math.random() < (state.elapsed >= 240 ? .16 : .08)) triggerFinalFormBurst();
    state.lastGeneratedAt = state.elapsed;
    return true;
  }
  console.info("[Scheduler blocked]", "No interruption type selected");
  return false;
}

function spawnPopup() {
  const limit = getPopupLimit();
  if (document.querySelectorAll(".app-window").length >= limit) return;
  let data = popups[Math.floor(Math.random() * popups.length)];
  if (Math.random() < .06) data = ["ESCAPE REQUEST", "rejection", "REQUEST ESCAPE"];
  const el = document.createElement("div");
  el.className = "app-window";
  if (data[1] === "long") el.classList.add("large-form");
  if (["rejection","resume","linkedin","assessment"].includes(data[1])) el.classList.add("compact-form");
  if (data[1] === "rejection") el.classList.add("rejection-window");
  if (data[1] === "linkedin") el.classList.add("linkedin-window");
  if (data[1] === "placement") el.classList.add("portal-window");
  if (data[1] === "rejection") state.rejectionsReceived++;
  const zones = [
    { left: 18, top: 8 },
    { right: 18, top: 12 },
    { left: 12, bottom: 90 },
    { right: 24, bottom: 80 },
    { left: 50, top: 42 },
    { left: 28, bottom: 24 }
  ];
  const zone = zones[Math.floor(Math.random() * zones.length)];
  el.style.left = zone.left === 50 ? "50%" : `${zone.left}px`;
  el.style.right = zone.right ? `${zone.right}px` : "auto";
  el.style.top = zone.top ? `${zone.top}%` : "auto";
  el.style.bottom = zone.bottom ? `${zone.bottom}px` : "auto";
  if (zone.left === 50) el.style.transform = "translateX(-50%)";
  el.style.zIndex = String(30 + document.querySelectorAll(".app-window").length);
  el.innerHTML = `
    <div class="window-bar"><span>${data[0]}</span><span class="window-dots"><i class="window-dot"></i></span><button class="window-x" data-close-window aria-label="Close popup">×</button></div>
    <div class="window-body">${buildApplicationForm(data)}</div>
  `;
  ui.popupLayer.appendChild(el);
  audio.popup();
  el.querySelector(".window-x").addEventListener("click", () => closePopup(el));
  el.querySelector(".fake-button").addEventListener("click", () => {
    const message = el.querySelector(".funny-question");
    if (message) message.textContent = ["Application submitted successfully. Response expected in 6–8 business years.", "Processing... please remain anxious.", "Nice try. A new mandatory page was added.", "Application received. Soul discarded."][Math.floor(Math.random()*4)];
    audio.close();
  });
  setTimeout(() => { if (el.isConnected && document.querySelectorAll(".app-window").length > 2) closePopup(el); }, 18000);
}

function buildApplicationForm(data) {
  const [title, kind, button] = data;
  const commonFooter = `<button class="fake-button">${button}</button>`;
  if (kind === "basic") return `<div class="application-form"><h3>${title}</h3>
    <div class="form-section">PERSONAL INFORMATION</div><div class="form-row"><label>FULL NAME<span class="line"></span></label><label>EMAIL<span class="line"></span></label><label>PHONE<span class="line"></span></label></div>
    <div class="form-section">EDUCATION</div><div class="form-row"><label>COLLEGE<span class="line"></span></label><label>DEGREE<span class="line"></span></label><label>GRAD. YEAR<span class="line"></span></label></div>
    <div class="form-section">EMPLOYMENT HISTORY</div><div class="form-row"><label>PREVIOUS ROLE<span class="line"></span></label><label>POSITION APPLIED FOR<span class="line"></span></label><label>EXPECTED SALARY<span class="line"></span></label></div>
    <div class="checkbox-line"><span class="box"></span> Full Time <span class="box"></span> Internship <span class="box"></span> Exposure Only</div>
    <div class="funny-question">Are you willing to work 24/7 for no reason?</div><div class="page-number">Page 1 of 4</div>${commonFooter}</div>`;
  if (kind === "tech") return `<div class="application-form"><h3>${title}</h3>
    <div class="form-section">TECHNICAL QUALIFICATIONS</div><div class="form-row"><label>PROGRAMMING LANGUAGES<span class="line"></span></label><label>PREVIOUS PROJECTS<span class="line"></span></label><label>EXPERIENCE<span class="line"></span></label></div>
    <div class="funny-question">How many programming languages do you know? (Every one counts except JavaScript.)</div>
    <div class="funny-question">Have you completed 500 LeetCode problems?</div>
    <div class="funny-question">Are you familiar with every technology ever invented?</div>
    <div class="checkbox-line"><span class="box"></span> 5 years experience <span class="box"></span> Entry-level position</div>
    <div class="page-number">Page 1 of 7</div>${commonFooter}</div>`;
  if (kind === "intern") return `<div class="application-form"><h3>${title}</h3>
    <div class="form-section">ACADEMIC INFORMATION</div><div class="form-row"><label>CURRENT YEAR<span class="line"></span></label><label>CGPA<span class="line"></span></label><label>START DATE<span class="line"></span></label></div>
    <div class="form-section">PREVIOUS EXPERIENCE</div><div class="form-row"><label>PREVIOUS INTERNSHIPS<span class="line"></span></label><label>TECHNICAL SKILLS<span class="line"></span></label><label>AVAILABILITY<span class="line"></span></label></div>
    <div class="funny-question">Can you join immediately? Are you willing to work for exposure?</div>
    <div class="page-number">Page 1 of 9</div>${commonFooter}</div>`;
  if (kind === "long") return `<div class="application-form"><h3>${title}</h3>
    <div class="form-section">PERSONAL INFORMATION</div><div class="form-row"><label>NAME<span class="line"></span></label><label>CONTACT INFORMATION<span class="line"></span></label><label>PREFERRED NICKNAME<span class="line"></span></label></div>
    <div class="form-section">EDUCATION HISTORY</div><div class="form-row two"><label>SCHOOL 1<span class="line"></span></label><label>SCHOOL 2<span class="line"></span></label></div>
    <div class="form-section">EMPLOYMENT HISTORY</div><div class="form-row"><label>COMPANY<span class="line"></span></label><label>ROLE<span class="line"></span></label><label>REASON FOR LEAVING<span class="line"></span></label></div>
    <div class="form-section">ADDITIONAL QUALIFICATIONS</div><div class="form-row two"><label>SKILL 1<span class="line"></span></label><label>SKILL 2<span class="line"></span></label></div>
    <div class="funny-question">Why do you want this job? (Minimum 400 pages.)</div>
    <div class="page-number">Page 1 of 12</div>${commonFooter}</div>`;
  if (kind === "graduate") return `<div class="application-form"><h3>${title}</h3>
    <div class="form-section">GRADUATE DETAILS</div><div class="form-row"><label>UNIVERSITY<span class="line"></span></label><label>DEGREE<span class="line"></span></label><label>CGPA<span class="line"></span></label></div>
    <div class="form-row"><label>GRADUATION DATE<span class="line"></span></label><label>PLACEMENT STATUS<span class="line"></span></label><label>EXPECTED SALARY<span class="line"></span></label></div>
    <div class="checkbox-line"><span class="box"></span> Offer received <span class="box"></span> Still waiting <span class="box"></span> No one answered</div>
    <div class="funny-question">How many rejection emails have you received?</div>
    <div class="page-number">Page 1 of 6</div>${commonFooter}</div>`;
  if (kind === "rejection") return `<div class="application-form"><h3>APPLICATION STATUS: REJECTED</h3><div class="funny-question">Thank you for applying. Unfortunately, we have selected someone else. Also, they were more unemployed than you.</div><div class="page-number">Rejection ID: 404</div>${commonFooter}</div>`;
  if (kind === "placement") return `<div class="application-form"><h3>PLACEMENT PORTAL ALERT</h3><div class="funny-question">New company registered! Eligibility: CGPA 9.9+. Your application is under review in an unknown dimension.</div><div class="page-number">Portal status: unstable</div>${commonFooter}</div>`;
  if (kind === "resume") return `<div class="application-form"><h3>RESUME UPLOAD ERROR</h3><div class="funny-question">Resume format not supported. Your resume is too short, too long, and invisible. Please upload it again.</div><div class="page-number">Attempt 99 of 100</div>${commonFooter}</div>`;
  if (kind === "assessment") return `<div class="application-form"><h3>ONLINE ASSESSMENT</h3><div class="funny-question">Complete 3 coding questions in 15 minutes. Compilation error. Hidden test cases failed.</div><div class="page-number">Time remaining: 00:10</div>${commonFooter}</div>`;
  if (kind === "linkedin") return `<div class="application-form"><h3>LINKEDIN NOTIFICATION</h3><div class="funny-question">Your classmate just got placed. Someone viewed your profile. They have left no evidence.</div><div class="page-number">Profile status: unemployed</div>${commonFooter}</div>`;
  return `<div class="application-form"><h3>${title}</h3><div class="funny-question">Error 404: Escape not found. Please complete the next 12 pages.</div>${commonFooter}</div>`;
}

function registerCombo() {
  const now = state.elapsed;
  state.combo = now - state.lastCloseTime <= 4 ? state.combo + 1 : 1;
  state.lastCloseTime = now;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  let label = "";
  if (state.combo === 3) label = "APPLICATION TERMINATOR!";
  if (state.combo === 5) label = "HR'S WORST NIGHTMARE!";
  if (state.combo === 8) label = "UNEMPLOYMENT SPEEDRUN!";
  if (label) showMilestone(label);
  showInterruptMilestone();
}

function showInterruptMilestone() {
  const milestones = [
    [10, "Welcome to the job market."],
    [25, "Experienced in handling corporate nonsense."],
    [50, "Senior Unemployment Engineer."],
    [100, "CEO of Getting Rejected."]
  ];
  for (const [count, text] of milestones) {
    if (state.interruptions >= count && !state.milestoneSeen.includes(count)) {
      state.milestoneSeen.push(count);
      showMilestone(text);
      break;
    }
  }
}

function closePopup(el) {
  if (el.classList.contains("closing")) return;
  el.classList.add("closing");
  state.popupsClosed++;
  state.applicationsClosed++;
  registerCombo();
  audio.close();
  setTimeout(() => el.remove(), 220);
}

function dismissPopupElement(el) {
  if (!el || !el.isConnected) return;
  if (el.classList.contains("app-window")) {
    closePopup(el);
  } else if (el.classList.contains("ad-overlay")) {
    el.classList.add("closing");
    audio.close();
    setTimeout(() => el.remove(), 250);
  } else if (el.classList.contains("captcha-overlay")) {
    el.dataset.done = "true";
    state.pausedByCaptcha = false;
    el.remove();
    audio.close();
  } else {
    el.classList.add("closing");
    audio.close();
    setTimeout(() => el.remove(), 220);
  }
}

function spawnSpecialEvent() {
  const rare = Math.random() < .08;
  const events = rare
    ? [
        ["OFFER LETTER RECEIVED", "Offer withdrawn due to budget constraints.", "offer"],
        ["YOUR DREAM COMPANY IS HIRING", "Minimum experience required: 15 years.", "portal"],
        ["APPLICATION SHORTLISTED", "Please complete 47 additional assessments.", "assessment"],
        ["YOU HAVE BEEN SELECTED", "Selected for another rejection.", "rejection"]
      ]
    : [
        ["BREAKING NEWS", "Your classmate just got placed at Google!", "friend"],
        ["RESUME REJECTION", "Your resume has been rejected by the ATS.", "resume"],
        ["INCOMING CALL", "Recruiter is calling.", "recruiter"],
        ["ASSIGNMENT DEADLINE", "Submission closes in 10 seconds.", "deadline"],
        ["GROUP PROJECT CHAT", "Guys, has anyone started the project?", "chat"],
        ["PLACEMENT PORTAL", "SERVER ERROR: Too many unemployed students.", "portal"],
        ["CERTIFICATE SCAM", "GET A PROFESSIONAL CERTIFICATE FOR ₹999!", "ad"],
        ["CGPA REQUIREMENT", "Minimum CGPA required: 9.99.", "portal"]
      ];
  const event = events[Math.floor(Math.random() * events.length)];
  if (event[2] === "ad") { spawnAd(); return; }
  if (event[2] === "recruiter") { spawnRecruiterCall(); return; }

  const el = document.createElement("div");
  el.className = "special-window";
  el.style.zIndex = "155";
  el.style.left = `${10 + Math.random() * 48}%`;
  el.style.top = `${12 + Math.random() * 55}%`;
  el.innerHTML = `
    <div class="special-bar"><span>${rare ? "RARE CAREER ALERT" : "CAREER NOTIFICATION"}</span><button class="special-x" data-close-window aria-label="Close notification">×</button></div>
    <div class="special-body">
      <strong>${event[0]}</strong>
      <p>${event[1]}</p>
      ${event[2] === "chat" ? `<div class="choice-row"><button>Yes, almost done.</button><button>What project?</button><button>I thought you were doing it.</button></div>` : `<button class="special-action">${event[2] === "deadline" ? "SUBMIT NOTHING" : "ACKNOWLEDGE"}</button>`}
    </div>`;
  ui.popupLayer.appendChild(el);
  el.querySelector(".special-x").addEventListener("click", () => {
    el.classList.add("closing");
    registerCombo();
    setTimeout(() => el.remove(), 220);
  });
  el.querySelectorAll(".choice-row button, .special-action").forEach(button => button.addEventListener("click", () => {
    const reply = el.querySelector(".special-body p");
    if (reply) reply.textContent = "Response received. Accountability safely transferred.";
    button.disabled = true;
  }));
  audio.popup();
  if (event[2] === "deadline") {
    let remaining = 10;
    const timer = setInterval(() => {
      if (!el.isConnected) { clearInterval(timer); return; }
      remaining--;
      const action = el.querySelector(".special-action");
      if (action) action.textContent = remaining > 0 ? `SUBMIT NOTHING (${remaining})` : "DEADLINE MISSED";
      if (remaining <= 0) clearInterval(timer);
    }, 1000);
  }
}

function spawnRecruiterCall() {
  const el = document.createElement("div");
  el.className = "special-window recruiter-call";
  el.style.zIndex = "155";
  el.style.left = `${18 + Math.random() * 50}%`;
  el.style.top = `${20 + Math.random() * 45}%`;
  el.innerHTML = `<div class="special-bar recruiter-bar"><span>INCOMING: UNKNOWN RECRUITER</span><button class="special-x" data-close-window aria-label="Close recruiter call">×</button></div>
    <div class="special-body"><strong>Recruiter: Tell me about yourself.</strong>
      <div class="choice-row"><button>I am unemployed and available.</button><button>I have 15 years of experience.</button><button>Can I call you later?</button></div>
    </div>`;
  ui.popupLayer.appendChild(el);
  el.querySelector(".special-x").addEventListener("click", () => el.remove());
  el.querySelectorAll(".choice-row button").forEach(button => button.addEventListener("click", () => {
    state.recruiterInteractions++;
    registerCombo();
    el.querySelector(".special-body").innerHTML = `<strong>Recruiter response:</strong><p>Excellent. Please complete 18 unpaid interviews.</p><button class="special-action">DECLARE VICTORY</button>`;
    el.querySelector(".special-action").addEventListener("click", () => el.remove());
  }));
  audio.popup();
}

function spawnAd() {
  if (document.querySelector(".ad-overlay")) return;
  const ad = ads[Math.floor(Math.random() * ads.length)];
  const duration = 4 + Math.floor(Math.random() * 4);
  const el = document.createElement("div");
  el.className = "ad-overlay";
  const adPositions = [
    ["50%", "50%"],
    ["24%", "72%"],
    ["74%", "68%"],
    ["50%", "82%"]
  ];
  const adPosition = adPositions[Math.floor(Math.random() * adPositions.length)];
  el.style.left = adPosition[0];
  el.style.top = adPosition[1];
  el.innerHTML = `
    <div class="ad-label"><span>ADVERTISEMENT · CAREER SPONSORED</span><button class="ad-x" data-close-window aria-label="Close advertisement">×</button></div>
    <div class="ad-content"><h3>${ad[0]}</h3><p>${ad[1]}</p></div>
    <div class="ad-actions"><span class="ad-countdown">Skip available in ${duration}s</span><button class="skip-ad" disabled>SKIP AD</button></div>
  `;
  ui.adLayer.appendChild(el);
  audio.ad();
  let remaining = duration;
  const countdown = setInterval(() => {
    remaining--;
    if (!el.isConnected) { clearInterval(countdown); return; }
    const count = el.querySelector(".ad-countdown");
    const button = el.querySelector(".skip-ad");
    if (remaining <= 0) {
      clearInterval(countdown);
      count.textContent = "Your attention span is now free";
      button.disabled = false;
      button.classList.add("enabled");
      button.textContent = "SKIP AD";
    } else {
      count.textContent = `Skip available in ${remaining}s`;
    }
  }, 1000);
  el.querySelector(".skip-ad").addEventListener("click", () => {
    if (!el.querySelector(".skip-ad").classList.contains("enabled")) return;
    el.classList.add("closing");
    state.adsSkipped++;
    registerCombo();
    audio.close();
    setTimeout(() => el.remove(), 250);
  });
}

function spawnNotification() {
  const data = notifications[Math.floor(Math.random() * notifications.length)];
  const el = document.createElement("div");
  el.className = "notification-card";
  const notificationZones = [12, 90, 48, 68];
  el.style.top = `${notificationZones[Math.floor(Math.random() * notificationZones.length)]}%`;
  el.innerHTML = `<span class="notification-icon">${data[0]}</span><button class="notification-x" data-close-window aria-label="Dismiss notification">×</button><strong>${data[1]}</strong><span>${data[2]}</span>`;
  ui.notificationLayer.appendChild(el);
  el.querySelector(".notification-x").addEventListener("click", () => {
    registerCombo();
    el.remove();
  });
  audio.popup();
  setTimeout(() => el.remove(), 4500);
  return true;
}

function spawnBrainrot() {
  if (Math.random() < .14) {
    ui.gameShell.classList.remove("screen-shake");
    void ui.gameShell.offsetWidth;
    ui.gameShell.classList.add("screen-shake");
  }
  if (Math.random() < .48) {
    const el = document.createElement("div");
    el.className = "brainrot-text";
    el.textContent = brainrots[Math.floor(Math.random() * brainrots.length)];
    el.style.top = `${18 + Math.random() * 55}%`;
    ui.brainrotLayer.appendChild(el);
    setTimeout(() => el.remove(), 3300);
  } else {
    const emojis = ["💀","📚","💼","🫠","🔥","404"];
    for (let i = 0; i < 10; i++) {
      const el = document.createElement("div");
      el.className = "emoji-burst";
      el.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      el.style.left = `${30 + Math.random()*40}%`;
      el.style.top = `${30 + Math.random()*40}%`;
      el.style.setProperty("--dx", `${-180 + Math.random()*360}px`);
      el.style.setProperty("--dy", `${-160 + Math.random()*260}px`);
      ui.brainrotLayer.appendChild(el);
      setTimeout(() => el.remove(), 1500);
    }
  }
  audio.popup();
}

function spawnCaptcha() {
  if (document.querySelector(".captcha-overlay")) return;
  state.pausedByCaptcha = true;
  const kind = Math.floor(Math.random() * 5);
  const el = document.createElement("div");
  el.className = "captcha-overlay";
  el.innerHTML = `<div class="captcha-header"><h3>VERIFY YOUR EMPLOYABILITY</h3><span class="captcha-timer">12</span><button class="captcha-x" data-close-window aria-label="Close CAPTCHA">×</button></div><div class="captcha-body"></div>`;
  ui.captchaLayer.appendChild(el);
  const body = el.querySelector(".captcha-body");
  let remaining = 12;
  let required = [];
  let completed = false;

  if (kind === 0) {
    body.innerHTML = `<p>Select all squares containing placement offers</p><div class="captcha-grid"></div>`;
    const grid = body.querySelector(".captcha-grid");
    const values = ["💼","🌵","💼","📚","💼","🪨","💻","🌵","💼"];
    values.forEach((v,i) => {
      const cell = document.createElement("button");
      cell.className = "captcha-cell";
      cell.textContent = v;
      cell.dataset.index = i;
      if (v === "💼") required.push(i);
      cell.addEventListener("click", () => cell.classList.toggle("selected"));
      grid.appendChild(cell);
    });
  } else if (kind === 1) {
    body.innerHTML = `<p>Click all tiny cacti</p><div class="captcha-grid"></div>`;
    const grid = body.querySelector(".captcha-grid");
    const values = ["🌵","🪨","🌵","💻","🌵","📚","🌵","🪴","🌵"];
    values.forEach((v,i) => {
      const cell = document.createElement("button");
      cell.className = "captcha-cell";
      cell.textContent = v;
      if (v === "🌵") required.push(i);
      cell.addEventListener("click", () => cell.classList.toggle("selected"));
      grid.appendChild(cell);
    });
  } else if (kind === 2) {
    body.innerHTML = `<p>Find the dinosaur among the objects</p><div class="captcha-grid two"></div>`;
    const grid = body.querySelector(".captcha-grid");
    const values = ["🦕","💻","📚","🧢"];
    values.forEach((v,i) => {
      const cell = document.createElement("button");
      cell.className = "captcha-cell";
      cell.textContent = v;
      if (v === "🦕") required.push(i);
      cell.addEventListener("click", () => cell.classList.toggle("selected"));
      grid.appendChild(cell);
    });
  } else if (kind === 3) {
    const a = 2 + Math.floor(Math.random()*6);
    const b = 2 + Math.floor(Math.random()*6);
    body.innerHTML = `<p>Human check: What is ${a} + ${b}?</p><div class="captcha-grid two"></div>`;
    const grid = body.querySelector(".captcha-grid");
    [a+b, a+b+1, a+b-2, a+b+3].sort(() => Math.random()-.5).forEach(v => {
      const cell = document.createElement("button");
      cell.className = "captcha-cell";
      cell.textContent = v;
      if (v === a+b) required.push(v);
      cell.addEventListener("click", () => {
        if (v === a+b) succeedCaptcha(el); else failCaptcha(el);
      });
      grid.appendChild(cell);
    });
  } else {
    body.innerHTML = `<p>Select all squares containing laptops</p><div class="captcha-grid"></div>`;
    const grid = body.querySelector(".captcha-grid");
    const values = ["💻","🎓","💻","☕","💻","📋","💻","🎮","📝"];
    values.forEach((v,i) => {
      const cell = document.createElement("button");
      cell.className = "captcha-cell";
      cell.textContent = v;
      if (v === "💻") required.push(i);
      cell.addEventListener("click", () => cell.classList.toggle("selected"));
      grid.appendChild(cell);
    });
  }

  if (kind < 3 || kind === 4) {
    const submit = document.createElement("button");
    submit.className = "fake-button captcha-submit";
    submit.textContent = "VERIFY ME";
    body.appendChild(submit);
    submit.addEventListener("click", () => {
      const selected = [...body.querySelectorAll(".captcha-cell.selected")].map(c => Number(c.dataset.index));
      const ok = kind >= 3 ? false : required.length === selected.length && required.every(v => selected.includes(v));
      if (ok) succeedCaptcha(el); else failCaptcha(el);
    });
  }

  const timer = setInterval(() => {
    if (!el.isConnected || el.dataset.done) { clearInterval(timer); return; }
    remaining--;
    const timerLabel = el.querySelector(".captcha-timer");
    if (timerLabel) timerLabel.textContent = String(remaining);
    if (remaining <= 0) {
      clearInterval(timer);
      if (!completed) failCaptcha(el);
    }
  }, 1000);
  el.dataset.timer = "active";
  audio.popup();
}

function succeedCaptcha(el) {
  if (!el.isConnected || el.dataset.done) return;
  el.dataset.done = "true";
  state.captchasCompleted++;
  state.pausedByCaptcha = false;
  el.innerHTML = `<div class="captcha-header"><h3>VERIFIED</h3><span>✓</span></div><div class="captcha-body"><p>Surprisingly human.</p></div>`;
  audio.success();
  setTimeout(() => el.remove(), 700);
}

function failCaptcha(el) {
  if (!el.isConnected || el.dataset.done) return;
  el.dataset.done = "true";
  state.score = Math.max(0, state.score - 75);
  state.distance = state.score * 10;
  state.pausedByCaptcha = false;
  el.innerHTML = `<div class="captcha-header"><h3>FAILED</h3><span>×</span></div><div class="captcha-body"><p>Bot behavior detected. 75 points confiscated.</p></div>`;
  audio.fail();
  setTimeout(() => el.remove(), 1000);
}

document.addEventListener("pointerdown", (event) => {
  const closeButton = event.target.closest(
    "[data-close-window], .window-x, .special-x, .notification-x, .captcha-x, .ad-x"
  );
  if (!closeButton) return;
  event.preventDefault();
  event.stopPropagation();
  const popup = closeButton.closest(
    ".app-window, .special-window, .notification-card, .captcha-overlay, .ad-overlay"
  );
  if (popup) dismissPopupElement(popup);
}, true);

function gameOver() {
  if (state.mode !== "playing") return;
  state.mode = "gameover";
  ui.popupLayer.innerHTML = "";
  ui.adLayer.innerHTML = "";
  ui.captchaLayer.innerHTML = "";
  ui.notificationLayer.innerHTML = "";
  ui.brainrotLayer.innerHTML = "";
  audio.crash();
  state.highScore = Math.max(state.highScore, Math.floor(state.score));
  localStorage.setItem("dinoCollegeHighScore", String(state.highScore));
  ui.highScore.textContent = padScore(state.highScore);
  document.getElementById("finalScore").textContent = padScore(state.score);
  document.getElementById("statBest").textContent = padScore(state.highScore);
  ["statInterruptions","statAds","statCaptcha","statPopups"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (id === "statInterruptions") el.textContent = state.interruptions;
    if (id === "statAds") el.textContent = state.adsSkipped;
    if (id === "statCaptcha") el.textContent = state.captchasCompleted;
    if (id === "statPopups") el.textContent = state.popupsClosed;
  });
  const statRejections = document.getElementById("statRejections");
  const statRecruiters = document.getElementById("statRecruiters");
  if (statRejections) statRejections.textContent = state.rejectionsReceived;
  if (statRecruiters) statRecruiters.textContent = state.recruiterInteractions;
  const score = state.score;
  let ending = "Your job search has been unsuccessful.";
  if (score >= 400) ending = "Congratulations! You survived another round of unemployment.";
  else if (score >= 220) ending = "Your application is still under review.";
  if (score >= 900) ending = "Maybe try updating your resume again.";
  document.getElementById("endingText").textContent = ending;
  setTimeout(() => ui.gameOverScreen.classList.remove("hidden"), 350);
}

function loop(now, runId) {
  if (state.mode !== "playing" || runId !== state.loopId) return;
  const dt = Math.min(.033, Math.max(0, (now - state.lastTime) / 1000));
  state.lastTime = now;
  update(dt);
  draw();
  if (state.mode === "playing" && runId === state.loopId) requestAnimationFrame(nextNow => loop(nextNow, runId));
}

document.getElementById("startButton").addEventListener("click", () => {
  audio.ensure();
  startGame();
});
const howStartButton = document.getElementById("howStartButton");
if (howStartButton) howStartButton.addEventListener("click", () => startGame());
document.getElementById("restartButton").addEventListener("click", startGame);
const howButton = document.getElementById("howButton");
if (howButton) howButton.addEventListener("click", () => ui.howScreen.classList.remove("hidden"));
const closeHow = document.getElementById("closeHow");
if (closeHow) closeHow.addEventListener("click", () => ui.howScreen.classList.add("hidden"));
document.getElementById("shareButton").addEventListener("click", async () => {
  const text = `I survived ${Math.floor(state.score)} points in UNEMPLOYED & OFFLINE. ${state.interruptions} rejections. No internet. No future.`;
  try {
    await navigator.clipboard.writeText(text);
    document.getElementById("shareButton").textContent = "COPIED!";
  } catch {
    document.getElementById("shareButton").textContent = "COPY UNAVAILABLE";
  }
  setTimeout(() => document.getElementById("shareButton").textContent = "SHARE SCORE", 1500);
});

ui.mute.addEventListener("click", () => {
  state.muted = !state.muted;
  ui.mute.textContent = state.muted ? "SOUND OFF" : "SOUND ON";
  ui.mute.setAttribute("aria-label", state.muted ? "Unmute sound" : "Mute sound");
});

window.addEventListener("keydown", (e) => {
  if (["Space","ArrowUp","ArrowDown"].includes(e.code)) e.preventDefault();
  if ((e.code === "Space" || e.code === "ArrowUp") && (state.mode === "start" || state.mode === "gameover")) {
    startGame();
  } else if (e.code === "Space" || e.code === "ArrowUp") {
    jump();
  } else if (e.code === "ArrowDown") {
    setDuck(true);
  }
});
window.addEventListener("keyup", (e) => {
  if (e.code === "ArrowDown") setDuck(false);
});

document.getElementById("jumpButton").addEventListener("pointerdown", (e) => { e.preventDefault(); jump(); });
const duckButton = document.getElementById("duckButton");
duckButton.addEventListener("pointerdown", (e) => { e.preventDefault(); setDuck(true); });
duckButton.addEventListener("pointerup", () => setDuck(false));
duckButton.addEventListener("pointerleave", () => setDuck(false));

canvas.addEventListener("pointerdown", (e) => {
  if (e.clientX < window.innerWidth * .45) jump();
  else setDuck(true);
});
canvas.addEventListener("pointerup", () => setDuck(false));
window.addEventListener("resize", resizeCanvas);

draw();
