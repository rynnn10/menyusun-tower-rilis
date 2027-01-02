// Sky Stacker for the browser: the Android game with lighter graphics, no libraries.
// Rules mirror android/.../Rules.java; `node web/test.js` checks them.
"use strict";

const VERSION = "2.13.0";
const API = "https://script.google.com/macros/s/AKfycbw0AOavgV6PeqGf8OSqJsor2WL7v9Xr3ShsPevLjU6yb_c3Fc4yxHd8ahjfdrabfAXayw/exec";

const ICONS = {
  computer: "M20,18c1.1,0 1.99,-0.9 1.99,-2L22,6c0,-1.1 -0.9,-2 -2,-2H4c-1.1,0 -2,0.9 -2,2v10c0,1.1 0.9,2 2,2H0v2h24v-2zM4,6h16v10H4z",
  lock: "M18,8h-1V6c0,-2.76 -2.24,-5 -5,-5S7,3.24 7,6v2H6c-1.1,0 -2,0.9 -2,2v10c0,1.1 0.9,2 2,2h12c1.1,0 2,-0.9 2,-2V10c0,-1.1 -0.9,-2 -2,-2zM9,6c0,-1.66 1.34,-3 3,-3s3,1.34 3,3v2H9z",
  heart: "M12,21.35l-1.45,-1.32C5.4,15.36 2,12.28 2,8.5 2,5.42 4.42,3 7.5,3c1.74,0 3.41,0.81 4.5,2.09C13.09,3.81 14.76,3 16.5,3 19.58,3 22,5.42 22,8.5c0,3.78 -3.4,6.86 -8.55,11.54z",
  star: "M12,17.27L18.18,21l-1.64,-7.03L22,9.24l-7.19,-0.61L12,2 9.19,8.63 2,9.24l5.46,4.73L5.82,21z",
};

const Rules = {
  LIVES: 5,
  DUEL_TARGET: 12,
  names: ["Downtown", "Green Park", "Sunset Bay", "Candy Land", "Frost Town", "Wood Village", "Neon Night", "Cloud City", "Starlight", "Sky Legend"],
  targets: [6, 8, 10, 12, 12, 14, 15, 18, 20, 0],
  speeds: [0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1],
  extraDeg: [0, 0, 2, 2, 4, 4, 6, 6, 8, 4],
  extraSway: [0, 0, 0, 2, 2, 3, 4, 5, 6, 3],
  // d = falling block x minus the x of the block on top
  collide(d, w) {
    if (Math.abs(d) > w) return "miss";
    if (d < -w * 0.6) return "tipL";
    if (d > w * 0.6) return "tipR";
    return Math.abs(d) < w * 0.08 ? "perfect" : "ok";
  },
  degrees(level, floor, hard) { return (hard ? 90 : Math.min(22 + floor * 1.3, 55)) + this.extraDeg[level]; },
  speed(level, floor, hard) {
    const s = hard ? 1.1 : floor < 1 ? 0 : floor < 10 ? 1 : floor < 20 ? 0.85 : 0.75;
    return s * this.speeds[level];
  },
  sway(level, floor) {
    if (!floor) return 0;
    const f = floor + this.extraSway[level];
    return f < 8 ? 0 : f < 15 ? 0.001 : f < 25 ? 0.0015 : 0.0025;
  },
  points: (streak) => 25 + 25 * streak,
  heartBlock: (built) => built % 8 === 7,
  heal: (failed, streak, heart) => Math.max(failed - ((streak > 0 && streak % 3 === 0 ? 1 : 0) + (heart ? 1 : 0)), 0),
  stars: (failed) => (failed <= 1 ? 3 : failed <= 3 ? 2 : 1),
  cleared(level, floor) { return this.targets[level] > 0 && floor >= this.targets[level]; },
  computer: [[4.6, 0.65], [3.7, 0.78], [3, 0.9]], // seconds per block, chance it lands
  // shop: skin 0 = the level's own buildings; 1 castle, 2 pagoda, 3 golden palace
  skinPrices: [0, 150, 300, 600],
  skyPrices: [0, 200, 400, 600], // bought bits 3..5: sunset, outer space, under the sea
  spent(owned) { return [1, 2, 3].reduce((sum, i) => sum + (owned & (1 << (i - 1)) ? this.skinPrices[i] : 0) + (owned & (1 << (i + 2)) ? this.skyPrices[i] : 0), 0); },
  MISSION_REWARD: 30, LOGIN_REWARDS: [10, 15, 20, 25, 30, 40, 60],
  missions: (seed) => [[5, 8, 10][seed % 3], [20, 30, 40][Math.floor(seed / 3) % 3], [2, 3, 5][Math.floor(seed / 9) % 3]],
  loginRun: (yesterday, run) => (yesterday ? (run % 7) + 1 : 1),
  rain: (level, floor) => floor >= 16 && level % 2 === 1,
  DAILY_LIVES: 3,
  next: (seed) => (seed * 48271) % 2147483647, // same sequence as Rules.java
  seedOf(date) {
    let h = 7;
    for (const c of date) h = (h * 31 + c.charCodeAt(0)) % 2147483646;
    return this.next(h + 1);
  },
  night: (floor) => Math.max(0, Math.min((floor - 8) / 12, 1)),
  wind: (floor, ms) => (floor < 12 ? 0 : Math.sin(ms / 2300) * Math.min((floor - 11) / 8, 1)),
  BADGES: 10, BADGE_COINS: 25,
  badges(floor, streak, cleared, beatHard, beatFriend, daily, skin) {
    return [floor >= 1, floor >= 20, floor >= 30, streak >= 10, cleared >= 4, cleared >= 8, beatHard, beatFriend, daily, skin]
      .reduce((mask, got, i) => (got ? mask | (1 << i) : mask), 0);
  },
};

if (typeof module !== "undefined") module.exports = Rules;
else start();

function start() {
  const $ = (id) => document.getElementById(id);
  const canvas = $("c"), ctx = canvas.getContext("2d");
  const store = (k, d) => { try { return JSON.parse(localStorage.getItem("sky." + k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem("sky." + k, JSON.stringify(v)); } catch { /* private mode */ } };
  let english = store("english", false), sound = store("sound", true);
  const t = (id, en) => (english ? en : id);

  const SKIN_NAMES = [["Bawaan level", "Level default"], ["Kastel", "Castle"], ["Pagoda", "Pagoda"], ["Istana Emas", "Golden Palace"]];
  const BADGE_TEXT = [["Lantai Pertama", "First Floor", "Pasang 1 lantai", "Place 1 floor"], ["Pencakar Langit", "Skyscraper", "Capai 20 lantai", "Reach 20 floors"],
    ["Tembus Awan", "Above Clouds", "Capai 30 lantai", "Reach 30 floors"], ["Tangan Emas", "Golden Hands", "10 perfect beruntun", "10 perfects in a row"],
    ["Jago Level", "Level Ace", "Selesaikan level 5", "Clear level 5"], ["Legenda", "Legend", "Selesaikan level 9", "Clear level 9"],
    ["Penakluk Komputer", "Computer Beater", "Menang lawan komputer Sulit", "Beat the Hard computer"], ["Sahabat Duel", "Duel Buddy", "Menang duel dengan teman", "Win a duel with a friend"],
    ["Rajin", "Regular", "Main tantangan harian", "Play a daily challenge"], ["Kolektor", "Collector", "Beli satu model gedung", "Buy a building style"]];
  const coins = () => Math.max(0, store("earned", 0) - Rules.spent(store("owned", 0)));
  const earn = (n) => save("earned", store("earned", 0) + n);
  const owns = (s) => s === 0 || (store("owned", 0) & (1 << (s - 1))) !== 0;
  const skin = () => (owns(store("skin", 0)) ? store("skin", 0) : 0);
  const SKY_NAMES = [["Bawaan level", "Level default"], ["Senja", "Sunset"], ["Luar Angkasa", "Outer Space"], ["Bawah Laut", "Under the Sea"]];
  const SHOP_SKY = [["#d65a82", "#ffd68c"], ["#0c0a2a", "#2d1e5a"], ["#167db4", "#5ad7d7"]], SHOP_TINT = ["#ffc4a0", "#8088c8", "#90e0dc"];
  const ownsSky = (s) => s === 0 || (store("owned", 0) & (1 << (s + 2))) !== 0;
  const sky = () => (ownsSky(store("sky", 0)) ? store("sky", 0) : 0);
  const REPLAY_MS = 2800;
  let history = [], flyers = [], fireUntil = 0, nextFire = 0, overAt = 0, showResult = null, resultTimer = 0, round = 0, sharedSeed = 0, skyTheme = sky();

  // daily missions and the login streak (kept on this device)
  function isoDate(offset) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  const missionState = () => { const m = store("mission", {}); return m.day === isoDate(0) ? m : { day: isoDate(0), done: [0, 0, 0] }; };
  const missionTarget = (i) => Rules.missions(Rules.seedOf(isoDate(0)))[i];
  function count(i) {
    const m = missionState();
    m.done[i]++;
    save("mission", m);
    if (m.done[i] !== missionTarget(i)) return;
    earn(Rules.MISSION_REWARD);
    pop(t("MISI SELESAI! +", "MISSION DONE! +") + Rules.MISSION_REWARD, H * 0.26, 2);
  }
  const loginClaimed = () => store("login", {}).day === isoDate(0);
  const loginDay = () => { const l = store("login", {}); return l.day === isoDate(0) ? l.run : Rules.loginRun(l.day === isoDate(-1), l.run || 0); };

  const playerId = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  let daily = false, friend = false, today = "", room = "", rival = "", seed = 0, pollIn = 0, zoomUntil = 0, puffs = [];

  // ---------------------------------------------------------------- assets
  const base = window.ASSETS || "../assets/";
  const img = {};
  ["background", "b0", "b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8", "rope", "hook", "crane", "c1", "c2", "c3", "heart", "f2", "f3", "f4", "f5", "airship", "heli0", "heli1", "heli2", "heli3", "bird0", "bird1", "bird2", "bird3"].forEach((n) => {
    img[n] = new Image();
    img[n].src = base + n + ".png";
    img[n].onload = () => { scenery = null; };
  });
  const sfx = {};
  ["drop", "drop-perfect", "rotate", "game-over", "bgm"].forEach((n) => {
    sfx[n] = new Audio(base + n + ".mp3");
    sfx[n].preload = n === "bgm" ? "none" : "auto";
  });
  sfx.bgm.loop = true;
  sfx.bgm.volume = 0.6;
  const play = (n) => { if (sound) { sfx[n].currentTime = 0; sfx[n].play().catch(() => {}); } };
  const music = (on) => { if (on && sound && !document.hidden) sfx.bgm.play().catch(() => {}); else sfx.bgm.pause(); };

  const svg = (n) => `<svg viewBox="0 0 24 24"><path d="${ICONS[n]}"/></svg>`;
  // canvas icon, centered
  function icon(n, x, y, size, color) {
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2);
    ctx.scale(size / 24, size / 24);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(ICONS[n]));
    ctx.restore();
  }

  // ---------------------------------------------------------------- looks
  const SKY = [["#6ae6f0", "#c8ff96"], ["#fa7d6e", "#ffc478"], ["#aad0f0", "#e4f2fc"], ["#231e5a", "#4b3787"], ["#3c96be", "#8cf0c8"]];
  const TINT = ["", "#ffc4a0", "#d8ecff", "#6c70bc", "#bfd4ff"];
  const THEMES = [0, 0, 1, 1, 2, 0, 3, 4, 3, 4];
  const STYLES = [[0], [0, 2], [3, 0], [3, 1], [1, 2], [2, 0], [4, 1], [1, 3], [4, 1, 3], [0, 1, 2, 3, 4]];
  // ---------------------------------------------------------------- state
  let W, H, bw, bh, rope, scenery = null;
  let screen = "menu", paused = false, level = store("level", 0), duel = false, diff = 0;
  let tower = [], active = null, clouds = [], pops = [], sparks = [];
  let floor, failed, streak, score, hard, lineY, topX, bgY, climbed, move, moveSpeed, intro;
  let hookFrom, hookTo, hookStart, swing0, comp, compFail, compWait;
  let now = 0, last = 0, ambient = [];
  let quality = store("quality", 1); // 0 battery saver, 1 normal, 2 high

  function resize() {
    const cssW = Math.min(innerWidth, innerHeight / 1.6), cssH = innerHeight;
    $("app").style.width = cssW + "px";
    const dpr = Math.min(devicePixelRatio || 1, [1, 1.5, 2][quality]); // graphics setting
    W = canvas.width = Math.round(cssW * dpr);
    H = canvas.height = Math.round(cssH * dpr);
    bw = W * 0.25;
    bh = bw * 0.71;
    scenery = null;
    reset();
    if (screen !== "menu") showMenu();
  }

  // a new drawing resolution without restarting the run
  function resizeCanvas() {
    if (screen === "menu") resize();
  }

  function reset() {
    tower = []; pops = []; sparks = []; puffs = []; active = null;
    history = []; flyers = []; fireUntil = 0; skyTheme = sky();
    clearTimeout(resultTimer);
    floor = failed = streak = score = climbed = move = intro = comp = compFail = swing0 = 0;
    hard = false;
    rope = H * 0.4;
    const bgH = W * 1.4;
    bgY = H - bgH;
    lineY = H - bgH * 0.394;
    topX = 0;
    hookFrom = hookTo = -1.5 * rope;
    hookStart = -1e9;
    compWait = Rules.computer[diff][0] * 1000;
    spawnAmbient();
    clouds = [0, 1, 2, 3].map((i) => ({ x: (i % 2 ? 0.65 : 0.08) * W, y: H * (i * 0.22 - 0.05), img: "c" + (1 + (i % 3)), phase: i * 2 }));
  }

  // 3D things drifting behind the city, rendered in Blender (promo/blender/ambient.py)
  function spawnAmbient() {
    const kinds = ["f2", "heli", "bird", "airship", "f3", "f4", "bird", "f5", "heli"];
    const count = [0, 5, kinds.length][quality];
    const rnd = (a, b) => a + Math.random() * (b - a);
    ambient = kinds.slice(0, count).map((kind, i) => {
      const bird = kind === "bird", balloon = kind === "f2" || kind === "f3";
      const way = kind === "f5" ? -1 : kind === "f4" || kind === "heli" || bird ? 1 : Math.random() < 0.5 ? -1 : 1;
      return { kind, x: rnd(0, W), y: H * (0.07 + 0.5 * (i + rnd(0, 0.8)) / Math.max(count, 1)), phase: rnd(0, 6.28),
        size: W * (bird ? rnd(0.07, 0.09) : balloon ? rnd(0.12, 0.18) : rnd(0.16, 0.24)),
        vx: way * W * (balloon ? rnd(0.012, 0.03) : kind === "airship" ? 0.035 : rnd(0.07, 0.14)) };
    });
  }

  function drawAmbient(dt) {
    ambient.forEach((m) => {
      m.x += m.vx * dt / 1000;
      if (m.vx > 0 && m.x > W * 1.3) m.x = -m.size * 2;
      if (m.vx < 0 && m.x < -m.size * 2) m.x = W * 1.15;
      const y = m.y + Math.sin(now / 900 + m.phase) * W * 0.012, s = m.size;
      if (m.kind === "bird") { // a little flock, wings out of step
        for (let k = 0; k < 4; k++) {
          ctx.drawImage(img["bird" + Math.floor((now / 110 + k + m.phase) % 4)], m.x - k * s * 0.8, y + (k % 2) * s * 0.45 + k * s * 0.1, s, s);
        }
        return;
      }
      ctx.drawImage(img[m.kind === "heli" ? "heli" + Math.floor(now / 45 % 4) : m.kind], m.x, y, s, s);
    });
  }

  // the painted city, house side walls and theme tint, drawn once and reused every frame
  function makeScenery() {
    const bg = img.background;
    if (!bg.complete || !bg.naturalWidth) return null;
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = W; c.height = Math.ceil(W * 1.4);
    g.drawImage(bg, 0, 0, W, W * 1.4);
    const tint = skyTheme ? SHOP_TINT[skyTheme - 1] : TINT[THEMES[level]];
    if (tint) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "multiply";
      g.fillStyle = tint;
      g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = "destination-in"; // keep the sky transparent
      g.drawImage(bg, 0, 0, W, W * 1.4);
    }
    return c;
  }

  // ---------------------------------------------------------------- flow
  function close() { $("dialog").hidden = true; paused = false; }

  // buttons: [label, action, color]
  function dialog(title, color, html, buttons = []) {
    const card = $("card");
    card.style.setProperty("--c", color);
    card.innerHTML = `<h2></h2>${html}`;
    $("fly").hidden = true; // the banner only belongs to a cleared level
    card.querySelector("h2").textContent = title;
    // an entry that is itself a list of buttons becomes one row; grey ones (close, cancel) are quiet text
    const make = (into, [label, action, c]) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.style.setProperty("--c", c || color);
      if (c === "#8a8f99") b.className = "slim";
      b.onclick = () => { close(); action && action(); };
      into.appendChild(b);
    };
    buttons.forEach((entry) => {
      if (!Array.isArray(entry[0])) { make(card, entry); return; }
      const row = card.appendChild(Object.assign(document.createElement("div"), { className: "pair" }));
      entry.forEach((one) => make(row, one));
    });
    $("dialog").hidden = false;
    paused = screen === "play";
    return card;
  }

  function labels() {
    document.querySelectorAll("[data-t]").forEach((e) => { const [id, en] = e.dataset.t.split("|"); e.textContent = t(id, en); });
    document.documentElement.lang = english ? "en" : "id";
    $("ver").textContent = VERSION;
  }

  function showMenu() {
    screen = "menu";
    duel = daily = friend = false;
    level = store("level", 0);
    scenery = null;
    reset();
    $("menu").hidden = false;
    $("hud").hidden = true;
    $("coins").textContent = coins();
    missionDot();
    close();
    music(true);
  }

  function startRun() {
    scenery = null;
    reset();
    screen = "play";
    intro = W * 1.4 / 4;
    $("menu").hidden = true;
    $("hud").hidden = false;
    close();
    music(true);
  }
  const startLevel = (i) => { duel = daily = friend = false; level = i; save("level", i); startRun(); };
  const startDuel = (d) => { daily = friend = false; duel = true; diff = d; level = [1, 2, 6][d]; startRun(); };
  function startDaily() {
    const d = new Date();
    today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    duel = friend = false;
    daily = true;
    seed = Rules.seedOf(today);
    level = seed % 9;
    startRun();
  }
  function startFriend(code, shared, name) {
    room = code;
    sharedSeed = shared;
    rival = name;
    round = 0;
    startRound();
  }
  function startRound() {
    daily = false;
    duel = friend = true;
    seed = sharedSeed;
    for (let i = 0; i < round; i++) seed = Rules.next(seed);
    level = seed % 9;
    pollIn = 0;
    startRun();
  }
  async function rematch() {
    const mine = ++round, code = room;
    const card = dialog(t("Tanding Ulang", "Rematch"), "#3d9be9", '<div class="spin"></div><p></p>', [[t("BATAL", "CANCEL"), showMenu, "#8a8f99"]]);
    card.querySelector("p").textContent = t("Menunggu ", "Waiting for ") + rival + "...";
    const spinner = card.querySelector(".spin");
    for (let i = 0; i < 45; i++) {
      await new Promise((done) => setTimeout(done, i ? 2000 : 100));
      if (!spinner.isConnected || $("dialog").hidden || code !== room || mine !== round) return;
      const s = await api({ action: "room_sync", code, id: playerId, floor: 0, failed: 0, round: mine }).catch(() => null);
      if (s && s.rival && s.rival.round >= mine) { close(); startRound(); return; }
    }
    showMenu();
  }
  const restart = () => (friend ? rematch() : daily ? startDaily() : duel ? startDuel(diff) : startLevel(level));
  const lives = () => (daily ? Rules.DAILY_LIVES : Rules.LIVES);
  const goal = () => (duel ? Rules.DUEL_TARGET : daily ? 0 : Rules.targets[level]);

  function checkBadges(cleared, won) {
    const mask = Rules.badges(floor, streak, cleared, !!won && duel && !friend && diff === 2, !!won && friend, daily, store("owned", 0) !== 0);
    const old = store("ach", 0), fresh = mask & ~old;
    if (!fresh) return;
    save("ach", old | mask);
    BADGE_TEXT.forEach((b, i) => {
      if (!(fresh & (1 << i))) return;
      earn(Rules.BADGE_COINS);
      pop(t("LENCANA: ", "BADGE: ") + t(b[0], b[1]).toUpperCase(), H * 0.3, 2);
    });
  }

  function finish(won) {
    screen = "over";
    active = null;
    const best = store("best", 0), bestFloor = store("bestFloor", 0);
    save("best", Math.max(best, score));
    save("bestFloor", Math.max(bestFloor, floor));
    if (won) earn(20);
    checkBadges(won && !duel ? level : -1, won);
    const replay = history.length >= 6 ? REPLAY_MS : 0;
    overAt = now + replay;
    count(2);
    const acc = store("account", null);
    if (!daily && !friend && acc) api({ action: "weekly", name: acc.name, token: acc.token, score, floor }).catch(() => {});
    if (friend) pollRoom();
    if (daily) {
      earn(10);
      const result = { score, floor, date: today };
      setTimeout(() => dailyResult(result), 2600 + replay);
    }
    if (!duel && !daily && won) {
      save("unlocked", Math.max(store("unlocked", 1), Math.min(level + 2, 10)));
      const stars = store("stars", {});
      stars[level] = Math.max(stars[level] || 0, Rules.stars(failed));
      save("stars", stars);
    }
    sync();
    music(false);
    play(won ? "drop-perfect" : "game-over");
    const stars = won ? Rules.stars(failed) : 0;
    const title = duel ? (won ? t("KAMU MENANG!", "YOU WIN!") : friend ? t("TEMAN MENANG", "FRIEND WINS") : t("KOMPUTER MENANG", "COMPUTER WINS")) : won ? "LEVEL CLEAR!" : "GAME OVER";
    const next = !duel && !daily && won && level < 9;
    const text = `${score > best ? t("REKOR BARU!", "NEW RECORD!") : t("Rekor: ", "Best: ") + best}\n${"★".repeat(stars)}${"☆".repeat(3 - stars)}\n${floor} ${t("lantai", "floors")}${duel ? " vs " + comp : ""}`;
    showResult = () => {
      if (screen !== "over") return;
      overAt = now; // the replay ends with the panel, also on slow phones
      const card = dialog(title, "#ff6b3d", `<p style="font-size:52px;color:#e2561b">${score}</p><p></p>`, [
        [next ? "Level " + (level + 2) : friend ? t("TANDING ULANG", "REMATCH") : t("MAIN LAGI", "PLAY AGAIN"), () => (next ? startLevel(level + 1) : restart())],
        [t("BAGIKAN SKOR", "SHARE SCORE"), () => { share(); showMenu(); }, "#35b36b"],
        ["MENU", showMenu, "#3d9be9"],
      ]);
      card.querySelectorAll("p")[1].textContent = text;
      if (won) banner(duel ? t("KAMU MENANG!", "YOU WIN!") : t(`LEVEL ${level + 1} BERHASIL!`, `LEVEL ${level + 1} CLEARED!`));
    };
    resultTimer = setTimeout(showResult, 700 + replay);
  }

  // 3D helicopter towing a banner above the result
  let rotor = 0;
  function banner(news) {
    const fly = $("fly"), heli = fly.querySelector("img");
    fly.querySelector("b").textContent = news;
    fly.hidden = true;
    void fly.offsetWidth; // restart the fly-in animation
    fly.hidden = false;
    clearInterval(rotor);
    let frame = 0;
    rotor = setInterval(() => {
      if (fly.hidden || $("dialog").hidden) { clearInterval(rotor); return; }
      heli.src = img["heli" + (frame++ % 4)].src;
    }, 60);
  }

  function share() {
    const text = t(`Skorku ${score} (${floor} lantai) di Sky Stacker! Bisa kalahkan? `, `I scored ${score} (${floor} floors) in Sky Stacker! Beat me: `) + location.href.split("?")[0];
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
  }

  // ---------------------------------------------------------------- popups
  function levels() {
    const open = store("unlocked", 1), stars = store("stars", {});
    const card = dialog(t("Pilih Level", "Choose Level"), "#ff6b3d", '<div class="grid"></div>', [[t("BATAL", "CANCEL"), null, "#8a8f99"]]);
    const grid = card.querySelector(".grid");
    const challenge = document.createElement("button");
    challenge.textContent = t("TANTANGAN HARIAN", "DAILY CHALLENGE");
    challenge.style.setProperty("--c", "#9b59d0");
    challenge.onclick = () => { close(); startDaily(); };
    grid.before(challenge);
    Rules.names.forEach((name, i) => {
      const b = document.createElement("button");
      const s = stars[i] || 0, goal = Rules.targets[i] ? Rules.targets[i] + " " + t("lantai", "floors") : t("Tanpa batas", "Endless");
      b.innerHTML = `<b>${i < open ? i + 1 : svg("lock")}</b>${name}<br>${"★".repeat(s)}${"☆".repeat(3 - s)}<br>${goal}`;
      b.style.setProperty("--c", SKY[THEMES[i]][0]);
      b.style.textShadow = "0 1px 2px #000";
      b.disabled = i >= open;
      b.onclick = () => startLevel(i);
      grid.appendChild(b);
    });
  }

  const duelMenu = () => dialog(t("Lawan Komputer", "Versus Computer"), "#9b59d0",
    `<p>${t("Siapa duluan sampai 12 lantai menang!", "First to 12 floors wins!")}</p>`, [
      [[t("MUDAH", "EASY"), () => startDuel(0), "#35b36b"], [t("SEDANG", "MEDIUM"), () => startDuel(1), "#ff6b3d"],
        [t("SULIT", "HARD"), () => startDuel(2), "#e5484d"]], [t("DUEL DENGAN TEMAN", "DUEL A FRIEND"), friendMenu, "#3d9be9"], [t("BATAL", "CANCEL"), null, "#8a8f99"]]);

  const settings = (back) => dialog(t("Pengaturan", "Settings"), "#3d9be9", "", [
    [[(sound ? t("SUARA: ON", "SOUND: ON") : t("SUARA: OFF", "SOUND: OFF")), () => { sound = !sound; save("sound", sound); music(sound); settings(back); }, "#3d9be9"],
      [showStats ? "INFO FPS: ON" : "INFO FPS: OFF", () => { showStats = !showStats; save("stats", showStats); showReadout(); settings(back); }, "#35b36b"]],
    [[t("GRAFIS: ", "GRAPHICS: ") + [t("HEMAT", "SAVER"), "NORMAL", t("TINGGI", "HIGH")][quality], () => { quality = (quality + 1) % 3; save("quality", quality); spawnAmbient(); resizeCanvas(); settings(back); }, "#ff6b3d"],
      [english ? "ENGLISH" : "INDONESIA", () => { english = !english; save("english", english); labels(); settings(back); }, "#9b59d0"]],
    [t("SELESAI", "DONE"), back, "#8a8f99"]]);

  const pause = () => screen === "play" && dialog(t("Jeda", "Paused"), "#9b59d0", "", [
    [t("LANJUTKAN", "RESUME"), null, "#35b36b"],
    [[t("ULANGI", "RESTART"), restart, "#ff6b3d"], [t("SETELAN", "SETTINGS"), () => settings(pause), "#3d9be9"], ["MENU", showMenu, "#9b59d0"]]]);

  function shop() {
    const card = dialog(t("Toko Gedung", "Building Shop"), "#ff9a2e", `<p></p><div class="shop"></div>`, [[t("TUTUP", "CLOSE"), null, "#8a8f99"]]);
    card.querySelector("p").textContent = t("Koinmu: ", "Your coins: ") + coins();
    SKIN_NAMES.forEach((name, i) => {
      const b = document.createElement("button");
      const worn = skin() === i;
      b.style.setProperty("--c", worn ? "#35b36b" : owns(i) ? "#3d9be9" : "#ff9a2e");
      b.innerHTML = `<img src="${base}b${i ? i + 5 : 0}.png" width="84" alt=""><br><span></span>`;
      b.querySelector("span").textContent = `${t(name[0], name[1])} - ${worn ? t("dipakai", "in use") : owns(i) ? t("pakai", "use") : Rules.skinPrices[i] + t(" koin", " coins")}`;
      b.onclick = () => {
        if (!owns(i)) {
          if (coins() < Rules.skinPrices[i]) { info(t("Koin belum cukup. Dapatkan dari mendaratkan blok dan menyelesaikan level.", "Not enough coins. Earn them by landing blocks and clearing levels.")); return; }
          save("owned", store("owned", 0) | (1 << (i - 1)));
        }
        save("skin", i);
        checkBadges(-1);
        sync();
        shop();
      };
      card.querySelector(".shop").appendChild(b);
    });
    SKY_NAMES.forEach((name, i) => {
      const b = document.createElement("button");
      const worn = sky() === i;
      b.style.setProperty("--c", worn ? "#35b36b" : ownsSky(i) ? "#3d9be9" : "#9b59d0");
      b.innerHTML = `<i class="swatch"></i><br><span></span>`;
      const colors = i ? SHOP_SKY[i - 1] : SKY[0];
      b.querySelector("i").style.background = `linear-gradient(${colors[0]}, ${colors[1]})`;
      b.querySelector("span").textContent = `${t("Langit ", "Sky ")}${t(name[0], name[1])} - ${worn ? t("dipakai", "in use") : ownsSky(i) ? t("pakai", "use") : Rules.skyPrices[i] + t(" koin", " coins")}`;
      b.onclick = () => {
        if (!ownsSky(i)) {
          if (coins() < Rules.skyPrices[i]) { info(t("Koin belum cukup. Selesaikan misi harian dan level.", "Not enough coins. Finish daily missions and levels.")); return; }
          save("owned", store("owned", 0) | (1 << (i + 2)));
        }
        save("sky", i);
        sync();
        showMenu();
        shop();
      };
      card.querySelector(".shop").appendChild(b);
    });
  }

  function missions() {
    const done = missionState().done, names = [t("Perfect", "Perfect landings"), t("Pasang lantai", "Place floors"), t("Main", "Play games")];
    const day = loginDay(), claim = () => {
      save("login", { day: isoDate(0), run: day });
      earn(Rules.LOGIN_REWARDS[day - 1]);
      sync();
      $("coins").textContent = coins();
      missionDot();
      missions();
    };
    const card = dialog(t("Misi Harian", "Daily Missions"), "#35b36b", '<p></p><div class="list"></div><p></p>', [
      ...(loginClaimed() ? [] : [[t("AMBIL HADIAH HARI KE-", "CLAIM DAY ") + day + "  +" + Rules.LOGIN_REWARDS[day - 1], claim, "#ff9a2e"]]),
      [t("TUTUP", "CLOSE"), null, "#8a8f99"]]);
    const [top, note] = card.querySelectorAll("p");
    top.textContent = t("Koinmu: ", "Your coins: ") + coins();
    note.textContent = loginClaimed() ? t(`Hadiah hari ke-${day} sudah diambil. Datang lagi besok!`, `Day ${day} reward taken. Come back tomorrow!`) : "";
    names.forEach((name, i) => {
      const row = document.createElement("div"), target = missionTarget(i), n = Math.min(done[i], target);
      row.append(Object.assign(document.createElement("span"), { textContent: `${name} ${n}/${target}` }),
        Object.assign(document.createElement("span"), { textContent: n >= target ? "\u2713" : "+" + Rules.MISSION_REWARD }));
      card.querySelector(".list").appendChild(row);
    });
  }
  const missionDot = () => $("bMission").classList.toggle("dot", !loginClaimed());

  function badges() {
    const got = store("ach", 0);
    const card = dialog(t("Lencana", "Badges"), "#9b59d0", '<div class="list"></div>', [[t("TUTUP", "CLOSE"), null, "#8a8f99"]]);
    BADGE_TEXT.forEach((b, i) => {
      const row = document.createElement("div");
      row.style.opacity = got & (1 << i) ? 1 : 0.45;
      row.append(Object.assign(document.createElement("span"), { textContent: (got & (1 << i) ? "\u2605 " : "") + t(b[0], b[1]) }),
        Object.assign(document.createElement("span"), { textContent: t(b[2], b[3]) }));
      card.querySelector(".list").appendChild(row);
    });
  }

  // ---------------------------------------------------------------- daily ranking and friend rooms
  async function dailyResult(result) {
    const acc = store("account", null);
    if (!acc) { info(t("Masuk di Profil supaya skormu ikut peringkat harian.", "Sign in from Profile to join the daily ranking.")); return; }
    const r = await api({ action: "daily", name: acc.name, token: acc.token, ...result }).catch(() => null);
    if (!r || !r.ok) { info(message(r && r.error)); return; }
    const card = dialog(t("Peringkat Hari Ini", "Today's Ranking"), "#e8a317", '<div class="list"></div>', [[t("TUTUP", "CLOSE"), null, "#8a8f99"]]);
    r.top.forEach((row, i) => {
      const div = document.createElement("div");
      div.append(Object.assign(document.createElement("span"), { textContent: `${i + 1}. ${row.name}` }),
        Object.assign(document.createElement("span"), { textContent: row.score }));
      card.querySelector(".list").appendChild(div);
    });
  }

  const myName = () => (store("account", null) || {}).name || "Tamu";

  function friendMenu() {
    const card = dialog(t("Duel Teman", "Friend Duel"), "#3d9be9",
      `<p>${t("Satu orang buat ruang, temannya masukkan kodenya. Duluan 12 lantai menang.", "One makes a room, the friend types its code. First to 12 floors wins.")}</p>
       <input id="uCode" maxlength="4" inputmode="numeric" placeholder="${t("Kode 4 angka", "4 digit code")}">`);
    const pair = card.appendChild(Object.assign(document.createElement("div"), { className: "pair" }));
    stay(pair, t("GABUNG", "JOIN"), () => api({ action: "room_join", code: $("uCode").value, id: playerId, name: myName() })
      .then((r) => { if (r.ok) { close(); startFriend(r.code, r.seed, r.rival); } else info(message(r.error)); }, offline), "#35b36b");
    stay(pair, t("BUAT RUANG", "NEW ROOM"), makeRoom, "#ff6b3d");
    stay(card, t("BATAL", "CANCEL"), close, "#8a8f99");
  }

  async function makeRoom() {
    const r = await api({ action: "room_new", id: playerId, name: myName() }).catch(() => null);
    if (!r || !r.ok) { offline(); return; }
    const card = dialog(t("Kode Ruang", "Room Code"), "#3d9be9",
      `<p style="font-size:44px;letter-spacing:8px">${Number(r.code)}</p><div class="spin"></div><p>${t("Menunggu teman bergabung...", "Waiting for your friend...")}</p>`,
      [[t("BATAL", "CANCEL"), null, "#8a8f99"]]);
    stay(card, t("KIRIM KODE", "SEND CODE"), () => {
      const text = t("Duel Sky Stacker yuk! Kode ruang: ", "Duel me in Sky Stacker! Room code: ") + r.code + " " + location.href.split("?")[0];
      if (navigator.share) navigator.share({ text }).catch(() => {});
      else window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
    }, "#35b36b");
    for (let i = 0; i < 200; i++) {
      await new Promise((done) => setTimeout(done, 2000));
      if (!card.textContent.includes(r.code) || $("dialog").hidden) return;
      const s = await api({ action: "room_sync", code: r.code, id: playerId, floor: 0, failed: 0 }).catch(() => null);
      if (s && s.rival) { close(); startFriend(r.code, r.seed, s.rival.name); return; }
    }
  }

  function pollRoom() {
    const code = room, mine = round;
    api({ action: "room_sync", code, id: playerId, floor, failed, round: mine }).then((r) => {
      if (!friend || screen !== "play" || code !== room || mine !== round || !r.rival || r.rival.round < mine) return;
      const moved = r.rival.round > mine; // they already asked for a rematch
      comp = moved ? r.rival.prevFloor : r.rival.floor;
      compFail = moved ? r.rival.prevFailed : r.rival.failed;
      if (comp >= Rules.DUEL_TARGET) finish(false);
      else if (compFail >= Rules.LIVES || r.rival.away > 20) finish(true);
    }).catch(() => {});
  }

  // ---------------------------------------------------------------- online account and ranking
  async function api(body) {
    const r = await fetch(API, body ? { method: "POST", body: JSON.stringify(body) } : undefined);
    return r.json();
  }
  // send local progress, take over anything better from the account
  async function sync() {
    const acc = store("account", null);
    if (!acc) return;
    const r = await api({ action: "sync", name: acc.name, token: acc.token,
      data: { best: store("best", 0), floor: store("bestFloor", 0), unlocked: store("unlocked", 1), stars: store("stars", {}),
        earned: store("earned", 0), owned: store("owned", 0), ach: store("ach", 0) } }).catch(() => null);
    if (r && r.ok) apply(r);
    else if (r && r.error === "sesi") localStorage.removeItem("sky.account");
    else if (r && r.error === "aksi") { // server not updated yet: at least send the score
      api({ action: "score", name: acc.name, token: acc.token, score: store("best", 0), floor: store("bestFloor", 0) }).catch(() => {});
    }
  }
  function apply(p) {
    save("synced", Date.now());
    save("account", { name: p.name, token: p.token, av: p.av, pv: p.pv, google: p.google });
    showProfileFace();
    if (!p.data) return;
    save("best", Math.max(store("best", 0), p.data.best));
    save("bestFloor", Math.max(store("bestFloor", 0), p.data.floor));
    save("unlocked", Math.max(store("unlocked", 1), p.data.unlocked));
    const stars = store("stars", {});
    for (const k in p.data.stars) stars[k] = Math.max(stars[k] || 0, p.data.stars[k]);
    save("stars", stars);
    save("earned", Math.max(store("earned", 0), p.data.earned || 0));
    save("owned", store("owned", 0) | (p.data.owned || 0));
    save("ach", store("ach", 0) | (p.data.ach || 0));
  }

  // eight drawn faces, the same as Avatars.java
  const AVATAR_COLORS = ["#ff6b3d", "#3d9be9", "#35b36b", "#9b59d0", "#e5484d", "#e8a317", "#22b8b0", "#f063a4"];
  function avatar(i) {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = c.height = 128;
    g.scale(1.28, 1.28);
    const circle = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    circle(50, 50, 50, AVATAR_COLORS[i % 8]);
    circle(50, 55, 31, "#ffe0bd");
    g.fillStyle = i % 2 ? "#3a2a20" : "#ffd83d";
    g.beginPath();
    g.ellipse(50, i % 2 ? 46 : 43, i % 2 ? 31 : 30, i % 2 ? 24 : 26, 0, Math.PI, 0);
    g.fill();
    if (!(i % 2)) g.fillRect(16, 40, 68, 5);
    circle(39, 55, 4.5, "#3a2a20");
    if (i % 3 === 2) g.fillRect(57, 54, 9, 3);
    else circle(61, 55, 4.5, "#3a2a20");
    g.strokeStyle = "#3a2a20";
    g.lineWidth = 3.5;
    g.lineCap = "round";
    g.beginPath();
    g.ellipse(50, 65, 12, 9, 0, (i % 4 === 3 ? 10 : 30) * Math.PI / 180, (i % 4 === 3 ? 170 : 150) * Math.PI / 180);
    g.stroke();
    return c.toDataURL();
  }

  const photos = {};
  // an <img> with the player's avatar, swapped for their photo when it arrives
  function face(who, av, pv, size) {
    const im = new Image(size, size);
    im.className = "face";
    im.alt = "";
    im.src = avatar(av || 0);
    if (!pv) return im;
    const key = who + "#" + pv;
    photos[key] = photos[key] || api({ action: "photo_get", of: who }).then((r) => (r.ok ? "data:image/jpeg;base64," + r.data : null));
    photos[key].then((src) => { if (src) im.src = src; }).catch(() => delete photos[key]);
    return im;
  }

    const message = (code) => ({
    nama: t("Nama 3-14 huruf atau angka.", "Name must be 3-14 letters or digits."), pin: t("PIN harus 4-8 angka.", "PIN must be 4-8 digits."),
    terpakai: t("Nama sudah dipakai.", "That name is taken."), salah: t("Nama atau PIN salah.", "Wrong name or PIN."),
    tunggu: t("Terlalu sering salah. Tunggu 15 menit.", "Too many tries. Wait 15 minutes."),
    ruang: t("Ruang tidak ditemukan.", "Room not found."), penuh: t("Ruang sudah penuh.", "That room is full."),
    foto: t("Foto tidak diterima.", "That photo was not accepted."),
    aksi: t("Fitur ini belum aktif. Coba lagi nanti.", "This is not switched on yet. Try later."),
  })[code] || t("Server sedang bermasalah.", "The server has a problem.");
  const info = (text) => dialog("Info", "#3d9be9", "<p></p>", [["OK", null]]).querySelector("p").textContent = text;
  const offline = () => info(t("Tidak bisa terhubung. Cek internet.", "Cannot connect. Check your internet."));

  function ranking(weekly) {
    weekly = weekly === true;
    const acc = store("account", null);
    const card = dialog(weekly ? t("Peringkat Minggu Ini", "This Week's Ranking") : t("Peringkat Online", "Online Ranking"), "#e8a317",
      `<p>${t("Rekormu: ", "Your best: ")}${store("best", 0)}</p><div class="list">…</div>`, [
        [weekly ? t("SEPANJANG MASA", "ALL TIME") : t("MINGGU INI", "THIS WEEK"), () => ranking(!weekly), "#35b36b"],
        ...(acc ? [] : [[t("MASUK / DAFTAR", "LOG IN / SIGN UP"), account, "#3d9be9"]]), [t("TUTUP", "CLOSE"), null, "#8a8f99"]]);
    const list = card.querySelector(".list");
    (weekly ? fetch(API + "?weekly=1").then((r) => r.json()) : api()).then((reply) => {
      list.textContent = reply.top.length ? "" : t("Belum ada skor.", "No scores yet.");
      reply.top.forEach((row, i) => {
        const div = document.createElement("div");
        div.append(face(row.name, row.av, row.pv, 34), Object.assign(document.createElement("span"), { textContent: `${i + 1}. ${row.name}` }),
          Object.assign(document.createElement("span"), { textContent: row.score }));
        list.appendChild(div);
      });
    }).catch(() => { list.textContent = t("Tidak bisa terhubung.", "Cannot connect."); });
  }

  // a dialog button that does not close the dialog
  function stay(card, label, fn, color) {
    const b = document.createElement("button");
    b.textContent = label;
    b.style.setProperty("--c", color);
    if (color === "#8a8f99") b.className = "slim";
    b.onclick = fn;
    card.appendChild(b);
  }

  function account() {
    const acc = store("account", null);
    const out = () => { localStorage.removeItem("sky.account"); showProfileFace(); };
    if (!acc) { loginForm(); return; }
    const call = (body) => api({ ...body, name: acc.name, token: acc.token });
    const card = dialog(t("Profil", "Profile"), "#3d9be9", `<p></p><div class="list"><div><span></span><span></span></div><div><span></span><span></span></div></div>`, [
      [["AVATAR", () => avatarPicker(call), "#ff6b3d"], [t("FOTO", "PHOTO"), () => { pickPhoto(call); account(); }, "#35b36b"],
        [t("SINKRON", "SYNC"), () => sync().then(account), "#9b59d0"]],
      ...(acc.google ? [] : [[t("TAUTKAN GOOGLE", "LINK GOOGLE"), google, "#3d9be9"]]),
      [t("LENCANA", "BADGES") + ` (${coins()} ${t("koin", "coins")})`, badges, "#e8a317"],
      [t("Kelola akun", "Manage account"), () => manage(call, out), "#8a8f99"],
      [t("TUTUP", "CLOSE"), null, "#8a8f99"]]);
    const synced = store("synced", 0);
    const values = [t("Rekor ", "Best ") + store("best", 0), t("lantai ", "floor ") + store("bestFloor", 0),
      t("Sinkron otomatis", "Auto sync"), synced ? new Date(synced).toLocaleString(english ? "en-GB" : "id-ID", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-"];
    card.querySelectorAll(".list span").forEach((s, i) => { s.textContent = values[i]; });
    card.querySelector("p").textContent = acc.name + (acc.google ? " \u2714 Google" : "");
    card.querySelector("p").before(face(acc.name, acc.av, acc.pv, 90));
  }

  function manage(call, out) {
    dialog(t("Kelola Akun", "Manage Account"), "#3d9be9", "", [
      [[t("KELUAR", "LOG OUT"), out, "#ff6b3d"], [t("HAPUS AKUN", "DELETE"), () => dialog(t("Hapus Akun?", "Delete Account?"), "#e5484d",
        `<p>${t("Nama, foto, progres, dan skor online dihapus selamanya.", "Your name, photo, progress and online score are removed for good.")}</p>`, [
          [t("YA, HAPUS", "YES, DELETE"), () => call({ action: "delete" })
            .then((r) => { if (r.ok || r.error === "sesi") { out(); info(t("Akun sudah dihapus.", "Account deleted.")); } else info(message(r.error)); }, offline)],
          [t("BATAL", "CANCEL"), account, "#8a8f99"]]), "#e5484d"]],
      [t("KEMBALI", "BACK"), account, "#8a8f99"]]);
  }

  function avatarPicker(call) {
    const card = dialog(t("Pilih Avatar", "Choose Avatar"), "#ff6b3d", '<div class="faces"></div>', [[t("BATAL", "CANCEL"), account, "#8a8f99"]]);
    for (let i = 0; i < 8; i++) {
      const im = new Image(64, 64);
      im.src = avatar(i);
      im.alt = "avatar " + (i + 1);
      im.onclick = () => call({ action: "avatar", av: i }).then((r) => { if (r.ok) { apply(r); account(); } else info(message(r.error)); }, offline);
      card.querySelector(".faces").appendChild(im);
    }
  }

  // crop to a square, shrink to 128 px, upload
  function pickPhoto(call) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = async () => {
      try {
        const bmp = await createImageBitmap(input.files[0]);
        const side = Math.min(bmp.width, bmp.height);
        const c = document.createElement("canvas");
        c.width = c.height = 128;
        c.getContext("2d").drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 128, 128);
        const r = await call({ action: "photo_put", data: c.toDataURL("image/jpeg", 0.82).split(",")[1] });
        if (!r.ok) { info(message(r.error)); return; }
        apply(r);
        account();
      } catch {
        info(t("Foto tidak bisa dibaca atau dikirim.", "That photo cannot be read or sent."));
      }
    };
    input.click();
  }

  // Google sign in happens on masuk.html; this window shows a code and asks the server until it is done
  async function google() {
    const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const secret = hex(crypto.getRandomValues(new Uint8Array(16)));
    const nonce = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)));
    const probe = await api({ action: "google", s: secret }).catch(() => null);
    if (probe && probe.error === "aksi") { info(message("aksi")); return; }
    const page = "masuk.html#n=" + nonce;
    const card = dialog(t("Masuk dengan Google", "Sign in with Google"), "#3d9be9",
      `<div class="spin"></div><p>${t("Lanjutkan hanya bila kode di halaman sama:", "Continue only if the page shows this code:")}</p>
       <p style="font-size:38px;letter-spacing:6px">${nonce.slice(0, 4).toUpperCase()}</p>`, [[t("BATAL", "CANCEL"), null, "#8a8f99"]]);
    stay(card, t("BUKA HALAMAN", "OPEN PAGE"), () => window.open(page, "_blank", "noopener"), "#35b36b");
    window.open(page, "_blank", "noopener");
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      if (!card.isConnected || $("dialog").hidden || !card.textContent.includes(nonce.slice(0, 4).toUpperCase())) return;
      const acc = store("account", null);
      const r = await api({ action: "google", s: secret, ...(acc && { name: acc.name, token: acc.token }) }).catch(() => null);
      if (!r || r.pending) continue;
      if (!r.ok) { info(message(r.error)); return; }
      apply(r);
      const busy = dialog(t("Menyinkronkan", "Syncing"), "#3d9be9", `<div class="spin"></div><p>${t("Menyamakan rekor, level, dan bintang...", "Matching records, levels and stars...")}</p>`);
      await Promise.all([sync(), new Promise((done) => setTimeout(done, 1100))]);
      if (!busy.querySelector(".spin")) return;
      const done = dialog(t("Berhasil!", "Done!"), "#35b36b", '<div class="tick">\u2714</div><p></p>');
      done.querySelector("p").textContent = t("Halo, ", "Hello, ") + r.name + "!";
      setTimeout(() => { if (done.querySelector(".tick")) account(); }, 1600);
      return;
    }
  }

  function loginForm() {
    const card = dialog(t("Profil", "Profile"), "#3d9be9",
      `<p>${t("Masuk supaya data game tersinkron otomatis di HP dan web.\nPIN 4-8 angka, jangan pakai PIN bank.", "Sign in and your game data syncs by itself on phones and web.\nPIN 4-8 digits, not a bank PIN.")}</p>
       <input id="uName" maxlength="14" autocomplete="username" placeholder="${t("Nama pemain", "Player name")}">
       <input id="uPin" maxlength="8" type="password" inputmode="numeric" autocomplete="current-password" placeholder="PIN">`);
    const enter = (action) => {
      api({ action, name: $("uName").value.trim(), pin: $("uPin").value }).then(async (r) => {
        if (!r.ok) { info(message(r.error)); return; }
        save("account", { name: r.name, token: r.token });
        await sync();
        account();
      }, offline);
    };
    const pair = card.appendChild(Object.assign(document.createElement("div"), { className: "pair" }));
    stay(pair, t("MASUK", "LOG IN"), () => enter("login"), "#35b36b");
    stay(pair, t("DAFTAR", "SIGN UP"), () => enter("register"), "#ff6b3d");
    stay(card, t("MASUK DENGAN GOOGLE", "SIGN IN WITH GOOGLE"), google, "#3d9be9");
    stay(card, t("BATAL", "CANCEL"), close, "#8a8f99");
  }

    // the profile button shows the player's picture once signed in
  const plainProfile = $("bProfile").innerHTML;
  function showProfileFace() {
    const acc = store("account", null);
    $("bProfile").innerHTML = acc ? "" : plainProfile;
    if (acc) $("bProfile").appendChild(face(acc.name, acc.av, acc.pv, 44));
  }

  // optional support for the developer, same Saweria as the other games
  const SAWERIA = "https://saweria.co/rynnnn10";
  function donate() {
    const card = dialog(t("Dukung Pembuat Game", "Support the Developer"), "#e8316e",
      `<p>${t("Sky Stacker gratis. Kalau suka, traktir pembuatnya lewat Saweria. Terima kasih!", "Sky Stacker is free. If you enjoy it, treat the developer on Saweria. Thank you!")}</p>
       <img alt="QR Saweria" width="190" height="190" style="align-self:center"><p>saweria.co/rynnnn10</p>`, [
        [t("DUKUNG LEWAT SAWERIA", "DONATE ON SAWERIA"), () => window.open(SAWERIA, "_blank", "noopener"), "#e8316e"],
        [t("SALIN TAUTAN", "COPY LINK"), () => { navigator.clipboard && navigator.clipboard.writeText(SAWERIA).catch(() => {}); }, "#9b59d0"],
        [t("TUTUP", "CLOSE"), null, "#8a8f99"]]);
    card.querySelector("img").src = base + "donasi.png";
  }

  // ---------------------------------------------------------------- game
  const hookY = () => hookFrom + (hookTo - hookFrom) * Math.min((now - hookStart) / 500, 1);
  const moveHook = (to) => { hookFrom = hookY(); hookTo = to; hookStart = now; };
  // one big word at a time: later ones wait their turn
  const pop = (text, y, kind = Math.random() < 0.5 ? 0 : 1) => pops.push({ text, y, born: pops.length ? Math.max(now, pops[pops.length - 1].born + POP_MS * 0.8) : now, kind });
  const any = (list) => list[Math.floor(Math.random() * list.length)];

  function drop() {
    if (screen === "over" && now < overAt) { // skip the replay
      overAt = now;
      clearTimeout(resultTimer);
      showResult();
      return;
    }
    if (screen !== "play" || paused || !active || active.state !== "swing" || now - hookStart < 500) return;
    const b = active;
    b.x = b.wx - bw / 2;
    b.y = b.wy + 0.3 * bh;
    b.state = "drop";
    moveHook(-1.5 * rope);
  }

  function lose() {
    active = null;
    failed++;
    streak = 0;
    navigator.vibrate && navigator.vibrate(150);
    if (failed >= lives()) finish(false);
    else pop(failed === lives() - 1 ? t("NYAWA TERAKHIR!", "LAST LIFE!") : t("MELESET!", "MISSED!"), H * 0.5);
  }

  function land(b, perfect) {
    b.state = "land";
    b.perfect = perfect;
    b.y = lineY - bh;
    tower.push(b);
    active = null;
    history.push([history.length ? history[history.length - 1][0] + b.x - topX : b.x, perfect ? 5 : b.style]);
    for (let i = 0; i < (perfect ? 4 : 1); i++) flyers.push({ x: b.x + bw * (0.2 + 0.2 * i), y: b.y + bh * 0.4, born: now + i * 90 });
    if (perfect) count(0);
    count(1);
    lineY = b.y;
    topX = b.x;
    floor++;
    streak = perfect ? streak + 1 : 0;
    earn(perfect ? 7 : 2);
    if (perfect) { b.wavedAt = now; zoomUntil = now + 300; }
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? -1 : 1;
      puffs.push({ x: b.x + bw / 2 + side * bw * (0.3 + Math.random() * 0.25), y: b.y + bh, vx: side * W * (0.08 + Math.random() * 0.2),
        vy: -W * (0.02 + Math.random() * 0.1), r: W * (0.018 + Math.random() * 0.016), born: now });
    }
    if (floor % 10 === 0 && floor <= 40) {
      const marks = [["SETINGGI BOROBUDUR!", "AS TALL AS BOROBUDUR!"], ["LEBIH DARI MENARA PISA!", "TALLER THAN PISA!"],
        ["SETINGGI PATUNG GWK!", "AS TALL AS THE GWK STATUE!"], ["LEBIH TINGGI DARI MONAS!", "TALLER THAN MONAS!"]];
      b.marker = floor + t(" LANTAI", " FLOORS");
      pop(t(...marks[floor / 10 - 1]), H * 0.42, 2);
      fireUntil = now + 2200;
    }
    if (floor === 12) pop(t("AWAS ANGIN!", "WINDY!"), H * 0.34);
    score += Rules.points(streak);
    move = bh * (floor <= 4 ? 1.25 : 1);
    moveSpeed = move / 500;
    if (b.x > W - bw * 0.6 || b.x < -bw * 0.3) hard = true;
    play(perfect ? "drop-perfect" : "drop");
    navigator.vibrate && navigator.vibrate(perfect ? 40 : 20);
    for (let i = 0; i < (perfect ? 16 : 8); i++) {
      sparks.push({ x: b.x + bw * Math.random(), y: b.y + bh, vx: (Math.random() - 0.5) * W * 0.5, vy: -Math.random() * W * 0.5, born: now, c: perfect ? "#ffe45c" : "#e8d9c4" });
    }
    if (perfect) pop(any(t(["PERFECT!", "MANTAP!", "KEREN!"], ["PERFECT!", "AWESOME!", "GREAT!"])) + (streak > 1 ? " x" + streak : ""), b.y, 2);
    if (b.heart && !failed) { score += 100; pop("BONUS +100", H * 0.35); }
    const healed = Rules.heal(failed, streak, b.heart);
    if (healed < failed) pop("+" + (failed - healed) + " " + t("NYAWA", "LIFE"), H * 0.35);
    failed = healed;
    checkBadges(-1);
    if (duel ? floor >= Rules.DUEL_TARGET : !daily && Rules.cleared(level, floor)) finish(true);
  }

  function update(dt) {
    if (intro > 0) { const s = Math.min(intro, W * 1.4 / 4 * dt / 500); intro -= s; bgY += s; }
    if (move > 0) {
      const s = Math.min(move, moveSpeed * dt);
      move -= s; bgY += s; lineY += s; climbed += s;
      tower.forEach((b) => { b.y += s; });
      clouds.forEach((c) => { c.y += s * 1.2; if (c.y > H) c.y -= H * 1.3; });
      ambient.forEach((m) => { m.y += s * 0.35; if (m.y > H * 0.75) m.y -= H * 0.8; });
    }
    if (screen === "menu") return;
    const sway = Math.cos(now / 200) * Rules.sway(level, floor) * W * dt / 16.7;
    topX += sway;
    tower.forEach((b) => { b.x += sway; });
    if (tower.length && tower[0].y > H + bh) tower.shift();
    if (screen !== "play") return;

    if (!active && move <= 0 && intro <= 0 && now - hookStart >= 500) {
      const styles = STYLES[level];
      active = { state: "swing", style: skin() ? 5 + skin() : styles[Math.floor(floor / 3) % styles.length], heart: Rules.heartBlock(floor), vy: 0, rot: 0, angle: 0 };
      const deg = Rules.degrees(level, floor, hard);
      if (daily || friend) { // the same swings for everyone
        seed = Rules.next(seed);
        swing0 = (deg + (seed % 500) / 100) * (seed & 1 ? -1 : 1) * Math.PI / 180;
      } else swing0 = (deg + Math.random() * 5) * (Math.random() < 0.5 ? -1 : 1) * Math.PI / 180;
      hookFrom = -1.5 * rope; hookTo = -0.5 * rope; hookStart = now;
    }
    const b = active;
    if (b) {
      if (b.state === "swing") {
        b.angle = swing0 * Math.sin(now / 200 * Rules.speed(level, floor, hard));
        b.wx = W / 2 + Math.sin(b.angle) * rope;
        b.wy = hookY() + Math.cos(b.angle) * rope;
      } else if (b.state === "drop") {
        const g = 0.0003 * H / 60;
        b.y += b.vy * dt + 0.5 * g * dt * dt;
        b.vy += g * dt;
        b.x += Rules.wind(floor, now) * W * 0.00003 * dt;
        if (!b.missed && b.y + bh >= lineY) {
          const hit = floor === 0 ? "ok" : Rules.collide(b.x - topX, bw);
          if (hit === "miss") b.missed = true;
          else if (hit === "tipL" || hit === "tipR") {
            b.state = hit;
            b.y = lineY - bh;
            b.offset = hit === "tipL" ? topX - b.x : topX + bw - b.x;
            play("rotate");
          } else land(b, hit === "perfect");
        }
        if (active === b && b.y >= H) lose();
      } else {
        const right = b.state === "tipR", dir = right ? 1 : -1, speed = Math.PI * 4 * dt / 1000;
        if (Math.abs(b.rot) > 1.3) {
          b.rot += speed / 8 * dir; b.y += H * 0.7 * dt / 1000; b.x += W * 0.3 * dt / 1000 * dir;
        } else {
          b.rot += speed * Math.max((bw / 2 - b.offset) / (bw / 2), 0.5) * dir;
          const a = Math.atan(bh / b.offset) + b.rot, r = Math.hypot(bh, b.offset);
          b.x = (right ? topX + bw : topX) - Math.cos(a) * r;
          b.y = lineY - Math.sin(a) * r;
        }
        if (right ? b.y >= H : b.y - bw >= H) lose();
      }
    }
    if (friend) {
      if (screen === "play" && (pollIn -= dt) <= 0) { pollIn = 2500; pollRoom(); }
    } else if (duel && floor + failed > 0 && screen === "play" && (compWait -= dt) <= 0) {
      compWait = Rules.computer[diff][0] * 1000;
      if (Math.random() < Rules.computer[diff][1]) comp++;
      else compFail++;
      if (comp >= Rules.DUEL_TARGET) finish(false);
      else if (compFail >= Rules.LIVES) finish(true);
    }
  }

  // ---------------------------------------------------------------- drawing
  function quad(color, ...p) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.fill();
  }

  // one 3D floor from Blender; (x, y) is its front face, roof and side stick out above and to the right
  function block(x, y, style) {
    ctx.drawImage(img["b" + style], x - bw * 0.04, y - bh * 0.2606, bw * 1.3, bh * 1.3028);
  }

  // overshooting ease: 0 -> 1.15 -> 1
  const spring = (t) => { t = Math.max(0, Math.min(t, 1)); const u = t - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; };
  const POP_COLORS = [["#e8fcff", "#17b6f2", "#5b2fc4"], ["#f4ffd0", "#22c55e", "#7a2fb8"], ["#fffbd0", "#ff8a00", "#e8316e"]];
  const POP_MS = 1200;

  function star(x, y, points, rx, ry, inner, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = Math.PI * i / points - Math.PI / 2, k = i % 2 ? inner : 1;
      ctx.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k);
    }
    ctx.fill();
  }

  // gradient letters with a double outline on a starburst, bouncing in one by one, with flying stars
  function burstWord(p, row) {
    const age = now - p.born, size = Math.min(W * 0.115, W * 1.35 / p.text.length);
    const [top, bottom, badge] = POP_COLORS[p.kind], out = age > POP_MS - 250 ? (POP_MS - age) / 250 : 1;
    ctx.font = `900 ${size}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    const letters = [...p.text], widths = letters.map((c) => ctx.measureText(c).width);
    const half = widths.reduce((a, b) => a + b, 0) / 2, x = W / 2, y = Math.max(H * 0.24, Math.min(p.y, H * 0.66)) + row * size * 2.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(age / 130) * 0.07 * Math.max(0, 1 - age / 700));
    const grow = spring(age / 260) * out, rx = Math.min(half + size * 1.1, W * 0.49) * grow, ry = size * 1.45 * grow;
    star(0, 0, 18, rx * 1.07, ry * 1.09, 0.72, "#fff");
    star(0, 0, 18, rx, ry, 0.72, badge);
    let left = -half;
    letters.forEach((c, i) => {
      const k = spring((age - i * 35) / 240) * out, cx = left + widths[i] / 2, base = size * 0.36;
      left += widths[i];
      if (k <= 0.02) return;
      ctx.save();
      ctx.translate(cx, 0);
      ctx.scale(k, k);
      const ring = (color, width, dy) => { ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = width; ctx.strokeText(c, 0, base + dy); ctx.fillText(c, 0, base + dy); };
      ring("#2a1048", size * 0.22, size * 0.1);
      ring("#fff", size * 0.22, 0);
      ring("#2a1048", size * 0.11, 0);
      const g = ctx.createLinearGradient(0, base - size * 0.75, 0, base);
      g.addColorStop(0, top);
      g.addColorStop(1, bottom);
      ctx.fillStyle = g;
      ctx.fillText(c, 0, base);
      ctx.restore();
    });
    const fly = Math.min(age / 700, 1), fade = Math.max(0, 1 - Math.max(0, age - 500) / 500);
    for (let i = 0; i < 8; i++) {
      const a = 2 * Math.PI * i / 8 + 0.35, k = 0.45 + 0.85 * (1 - (1 - fly) ** 2), r = size * 0.24 * fade * out;
      if (r <= 0) continue;
      const sx = Math.cos(a) * (half + size * 0.7) * k, sy = Math.sin(a) * size * 2 * k;
      star(sx, sy, 5, r * 1.45, r * 1.45, 0.45, "#2a1048");
      star(sx, sy, 5, r, r, 0.45, i % 2 ? "#fff" : "#fff27a");
    }
    ctx.restore();
  }

  // windows as [left, top, width, height] fractions of a block's front
  function windows(s) {
    if (s === 1) return [[0.06, 0.3, 0.19, 0.22], [0.29, 0.3, 0.19, 0.22], [0.52, 0.3, 0.19, 0.22], [0.75, 0.3, 0.19, 0.22], [0.06, 0.58, 0.19, 0.22], [0.75, 0.58, 0.19, 0.22]];
    if (s === 3) return [[0.17, 0.36, 0.2, 0.34], [0.63, 0.36, 0.2, 0.34]];
    if (s === 4) return [];
    if (s === 7) return [[0.11, 0.36, 0.16, 0.36], [0.42, 0.36, 0.16, 0.36], [0.73, 0.36, 0.16, 0.36]];
    if (s === 8) return [[0.08, 0.22, 0.22, 0.62], [0.39, 0.22, 0.22, 0.62], [0.7, 0.22, 0.22, 0.62]];
    return [[0.16, 0.34, 0.2, 0.39], [0.64, 0.34, 0.2, 0.39]];
  }

  // lit windows at night, neighbours waving after a perfect landing
  function life(b, s) {
    const night = Rules.night(floor), panes = windows(s);
    if (night > 0.15) {
      ctx.globalAlpha = 0.75 * night;
      ctx.fillStyle = "#ffd45a";
      panes.forEach((p) => ctx.fillRect(b.x + bw * p[0], b.y + bh * p[1], bw * p[2], bh * p[3]));
      ctx.globalAlpha = 1;
    }
    const age = now - (b.wavedAt ?? -1e9);
    if (age > 2200 || !panes.length) return;
    const up = Math.min(1, age / 250, (2200 - age) / 250);
    [panes[0], panes[panes.length - 1]].forEach((p, i) => {
      const cx = b.x + bw * (p[0] + p[2] / 2), bottom = b.y + bh * (p[1] + p[3]), head = bw * 0.045, cy = bottom - bh * 0.2 * up;
      ctx.fillStyle = i ? "#2fa35a" : "#3d6fd9";
      ctx.fillRect(cx - head * 1.2, cy + head * 0.7, head * 2.4, bottom - cy - head * 0.7);
      ctx.fillStyle = ctx.strokeStyle = "#ffd2a8";
      ctx.beginPath(); ctx.arc(cx, cy, head, 0, 7); ctx.fill();
      ctx.lineWidth = head * 0.55;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx + head, cy + head * 1.4);
      ctx.lineTo(cx + head * 1.9 + Math.sin(now / 90 + i) * head * 0.9, cy - head * 0.9);
      ctx.stroke();
    });
  }

  function drawWind() {
    const wind = Rules.wind(floor, now);
    if (Math.abs(wind) < 0.15) return;
    ctx.globalAlpha = 0.5 * Math.abs(wind);
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 12; i++) {
      let x = (i * 0.618 * W + now * wind * 0.6) % (W * 1.3);
      if (x < 0) x += W * 1.3;
      ctx.fillRect(x - W * 0.15, H * (0.08 + (i * 0.4142) % 0.6), W * 0.12 * Math.abs(wind), W * 0.005);
    }
    ctx.globalAlpha = 1;
  }

  function coin(x, y, r) {
    [["#b9770a", r * 0.12, r], ["#ffd23c", 0, r], ["#fff0a8", 0, r * 0.55]].forEach(([c, dy, radius]) => {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(x, y + dy, radius, 0, 7); ctx.fill();
    });
  }

  // the roof burns while perfect landings keep coming
  function drawFire(b) {
    const power = Math.min(1, 0.4 + (streak - 2) * 0.2);
    [["rgba(255,90,30,.85)", 1], ["rgba(255,210,60,.95)", 0.55]].forEach(([color, size]) => {
      ctx.fillStyle = color;
      for (let i = 0; i < 7; i++) {
        const x = b.x + bw * (0.08 + 0.14 * i), y = b.y + bh * 0.04, half = bw * 0.09 * size;
        const h = bh * (0.24 + 0.2 * Math.abs(Math.sin(now / 110 + i * 1.7))) * power * size;
        ctx.beginPath();
        ctx.moveTo(x - half, y);
        ctx.quadraticCurveTo(x - half, y - h * 0.5, x + Math.sin(now / 70 + i) * half * 0.6, y - h);
        ctx.quadraticCurveTo(x + half, y - h * 0.5, x + half, y);
        ctx.fill();
      }
    });
  }

  function drawRain() {
    ctx.fillStyle = "rgba(16,24,58,.13)";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(191,224,255,.6)";
    ctx.lineWidth = W * 0.003;
    const slant = W * 0.012 + Rules.wind(floor, now) * W * 0.03;
    ctx.beginPath();
    for (let i = 0; i < 50; i++) {
      const x = (i * 0.618034 * W) % W, y = (i * 0.414214 * H + now * (1.1 + (i % 4) * 0.12)) % H;
      ctx.moveTo(x, y);
      ctx.lineTo(x + slant, y + H * 0.028);
    }
    ctx.stroke();
    const at = now % 6500;
    if (at < 260 && (at < 90 || at > 170)) {
      ctx.fillStyle = "rgba(255,255,255,.27)";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#fff7b0";
      ctx.lineWidth = W * 0.008;
      let x = W * (0.2 + (Math.floor(now / 6500) % 4) * 0.2), y = 0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let i = 0; i < 6; i++) { x += (i % 2 ? 1 : -1) * W * 0.05; y += H * 0.055; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }

  // after a run the camera rides down the whole tower
  function drawReplay() {
    const bgH = W * 1.4, base = H - bgH * 0.394, top = Math.max(0, history.length * bh - (base - H * 0.3));
    const p = Math.min(1, Math.max(0, (1 - (overAt - now) / REPLAY_MS - 0.1) / 0.75));
    const camera = top * (1 - p * p * (3 - 2 * p));
    if (scenery) ctx.drawImage(scenery, 0, H - bgH + camera);
    history.forEach(([x, s], i) => {
      const y = base - (i + 1) * bh + camera;
      if (y > -bh * 1.5 && y < H + bh) block(x, y, s);
    });
    text(history.length + t(" LANTAI", " FLOORS"), W / 2, H * 0.14, W * 0.1, "#ffd04a", "#8a2e10");
    text(t("ketuk untuk lewati", "tap to skip"), W / 2, H * 0.19, W * 0.035, "#fff", "#4a2358");
  }

  function text(s, x, y, size, color = "#fff", stroke = "#4a2358", align = "center") {
    ctx.font = `900 ${size}px system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.lineJoin = "round";
    ctx.lineWidth = size * 0.18;
    ctx.strokeStyle = stroke;
    ctx.strokeText(s, x, y);
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }

  function draw(dt) {
    const theme = THEMES[level], high = Math.min(climbed / H / 3, 1);
    const night = screen === "menu" ? 0 : Rules.night(floor);
    const zoom = screen !== "menu" && zoomUntil > now ? 1 + 0.05 * Math.sin(Math.PI * (zoomUntil - now) / 300) : 1;
    ctx.setTransform(zoom, 0, 0, zoom, (1 - zoom) * W / 2, (1 - zoom) * (lineY || H));
    const g = ctx.createLinearGradient(0, 0, 0, H);
    const colors = skyTheme ? SHOP_SKY[skyTheme - 1] : SKY[theme];
    g.addColorStop(0, colors[0]);
    g.addColorStop(1, colors[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = theme === 3 ? 0.8 : high * 0.8; // night sky deepens as the tower climbs
    ctx.fillStyle = "#0d0830";
    if (theme !== 3) ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 30; i++) ctx.fillRect((i * 0.618034 * W) % W, (i * 0.414214 * H) % H, 2, 2);
    ctx.globalAlpha = 1;
    if (skyTheme === 2) { // ringed planets
      [[0.82, 0.24, 0.085, "#e9a15c"], [0.16, 0.46, 0.045, "#8fb8ff"]].forEach(([x, y, r, c]) => {
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(W * x, H * y, W * r, 0, 7); ctx.fill();
        ctx.strokeStyle = "rgba(246,226,184,.8)";
        ctx.lineWidth = W * r * 0.16;
        ctx.beginPath(); ctx.ellipse(W * x, H * y, W * r * 1.7, W * r * 0.4, 0, 0, 7); ctx.stroke();
      });
    } else if (skyTheme === 3) { // bubbles
      ctx.fillStyle = "rgba(255,255,255,.33)";
      for (let i = 0; i < 16; i++) {
        const r = W * (0.008 + (i % 4) * 0.005), y = H - (now * (0.03 + (i % 5) * 0.012) + i * 0.4142 * H) % (H * 1.1);
        ctx.beginPath(); ctx.arc((i * 0.618034 * W) % W + Math.sin(now / 500 + i) * r, y, r, 0, 7); ctx.fill();
      }
    }
    clouds.forEach((c) => ctx.drawImage(img[c.img], c.x + Math.sin(now / 2500 + c.phase) * W * 0.05, c.y, W * 0.28, W * 0.28));
    if (night > 0) {
      ctx.globalAlpha = night * 0.55;
      ctx.fillStyle = "#14103a";
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = night;
      ctx.fillStyle = "#fff";
      for (let i = 0; i < 40; i++) ctx.fillRect((i * 0.618034 * W) % W, (i * 0.414214 * H) % H, 3, 3);
      ctx.globalAlpha = 1;
    }
    drawAmbient(dt);
    scenery = scenery || makeScenery();
    const replaying = screen === "over" && now < overAt;
    if (scenery && bgY < H && !replaying) {
      ctx.filter = night > 0 ? `brightness(${1 - 0.3 * night})` : "none"; // the city darkens with the sky
      ctx.drawImage(scenery, 0, bgY);
      ctx.filter = "none";
    }
    if (theme === 2) {
      ctx.fillStyle = "#fff";
      for (let i = 0; i < 35; i++) ctx.fillRect((i * 0.5698 * W) % W, (i * 0.7548 * H + now * (0.05 + (i % 5) * 0.018)) % H, 3, 3);
    }

    const swinging = active && active.state === "swing";
    if (replaying) drawReplay();
    else if (screen !== "menu") {
      const angle = swinging ? active.angle : 0;
      ctx.save();
      ctx.translate(W / 2, hookY());
      ctx.rotate(-angle);
      ctx.drawImage(img.hook, -rope * 0.05, 0, rope * 0.1, rope + 5);
      ctx.restore();
      tower.forEach((b) => { const s = b.perfect ? 5 : b.style; block(b.x, b.y, s); life(b, s); });
      tower.forEach((b) => { // height signs beside the tower
        if (!b.marker) return;
        const left = Math.max(W * 0.02, b.x - W * 0.25);
        ctx.fillStyle = "#6b4423";
        ctx.fillRect(left + W * 0.2, b.y + bh * 0.45, b.x - left - W * 0.2, bh * 0.07);
        ctx.fillStyle = "#ffd83d";
        ctx.fillRect(left, b.y + bh * 0.25, W * 0.22, bh * 0.47);
        ctx.font = `900 ${W * 0.032}px system-ui`;
        ctx.textAlign = "center";
        ctx.fillStyle = "#8a2e10";
        ctx.fillText(b.marker, left + W * 0.11, b.y + bh * 0.54);
      });
      if (streak >= 3 && tower.length) drawFire(tower[tower.length - 1]);
      drawWind();
      if (Rules.rain(level, floor)) drawRain();
    }
    // block on the hook (the menu shows a golden one)
    // the menu block needs room between the title and the roof
    // menu: a tower crane so the golden block clearly hangs from something
    const jib = H * 0.315, sy = (H * 0.86 - jib) / 750, trolley = jib + 20 * sy, cable = H * 0.03;
    if (screen === "menu") ctx.drawImage(img.crane, 0, jib - 150 * sy, W, 900 * sy);
    if (swinging || screen === "menu") {
      const angle = swinging ? active.angle : Math.sin(now / 700) * 0.16;
      const wx = swinging ? active.wx : W / 2 + Math.sin(angle) * cable, wy = swinging ? active.wy : trolley + Math.cos(angle) * cable;
      const style = swinging ? active.style : 5;
      if (!swinging) { ctx.save(); ctx.translate(W / 2, trolley); ctx.rotate(-angle); ctx.drawImage(img.hook, -H * 0.002, 0, H * 0.004, cable + 5); ctx.restore(); }
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(-angle * 0.3);
      if (!swinging) ctx.scale(0.8, 0.8);
      block(-bw / 2, bh * 0.35, style);
      ctx.drawImage(img.rope, -bw / 2, 0, bw, bh * 0.38);
      if (swinging && active.heart) { icon("heart", 0, bh * 0.85, bw * 0.4, "#fff"); icon("heart", 0, bh * 0.85, bw * 0.3, "#e5484d"); }
      ctx.restore();
    } else if (active) {
      const b = active;
      ctx.save();
      if (b.state !== "drop") { ctx.translate(b.x, b.y); ctx.rotate(b.rot); ctx.translate(-b.x, -b.y); }
      block(b.x, b.y, b.style);
      ctx.restore();
    }

    if (now < fireUntil && now >= nextFire) { // fireworks at every 10th floor
      nextFire = now + 280;
      const x = W * (0.15 + Math.random() * 0.7), y = H * (0.14 + Math.random() * 0.3);
      const c = ["#ff5a7a", "#ffd23c", "#6fe3ff", "#8cff7a", "#d58cff"][Math.floor(Math.random() * 5)];
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8, v = W * (0.28 + Math.random() * 0.18);
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - W * 0.15, born: now, c });
      }
    }
    sparks = sparks.filter((p) => now - p.born < 600);
    sparks.forEach((p) => {
      p.vy += W * 1.8 * dt / 1000; p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000;
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y, W * 0.012, W * 0.012);
    });
    puffs = puffs.filter((p) => now - p.born < 700);
    puffs.forEach((p) => {
      const age = (now - p.born) / 700, r = p.r * (0.6 + age);
      p.x += p.vx * dt / 1000;
      p.y += p.vy * dt / 1000;
      ctx.globalAlpha = 0.8 * (1 - age);
      ctx.fillStyle = "#c9bca6";
      ctx.beginPath(); ctx.arc(p.x, p.y + r * 0.18, r, 0, 7); ctx.fill();
      ctx.fillStyle = "#f2eadc";
      ctx.beginPath(); ctx.arc(p.x - r * 0.12, p.y - r * 0.12, r * 0.82, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
    pops = pops.filter((p) => now - p.born < POP_MS);
    pops.filter((p) => now >= p.born).forEach(burstWord);

    if (screen !== "play") return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g2 = goal();
    text(g2 ? `${floor}/${g2}` : String(floor), W * 0.05, W * 0.14, W * 0.11, "#f76b1c", "#fff", "left");
    text(daily ? t("HARIAN ", "DAILY ") + today.slice(5) : `LV ${level + 1} ${Rules.names[level]}`, W * 0.05, W * 0.21, W * 0.038, "#fff", "#4a2358", "left");
    text(String(score), W * 0.95, W * 0.11, W * 0.09, "#f76b1c", "#fff", "right");
    for (let i = 0; i < lives(); i++) {
      ctx.globalAlpha = i < failed ? 0.25 : 1;
      ctx.drawImage(img.heart, W * 0.64 + i * W * 0.063, W * 0.14, W * 0.063, W * 0.056);
    }
    ctx.globalAlpha = 1;
    // coins: counter under the hearts, new ones fly to it
    const tx = W * 0.665, ty = W * 0.235;
    coin(tx, ty, W * 0.026);
    text(String(coins()), tx + W * 0.04, ty + W * 0.016, W * 0.042, "#ffe45c", "#4a2358", "left");
    flyers = flyers.filter((f) => now - f.born < 650);
    flyers.forEach((f) => {
      const p = (now - f.born) / 650, e = p * p;
      if (p > 0) coin(f.x + (tx - f.x) * e, f.y + (ty - f.y) * e - Math.sin(Math.PI * p) * H * 0.06, W * 0.028);
    });
    if (duel) { icon("computer", W * 0.09, W * 0.275, W * 0.08, "#7fe3ff"); text((friend ? rival + " " : "") + `${comp}/${Rules.DUEL_TARGET}`, W * 0.15, W * 0.3, W * 0.06, "#7fe3ff", "#2b2140", "left"); }
    if (!floor && !failed && intro <= 0) text(t("KETUK untuk menjatuhkan", "TAP to drop"), W / 2, H * 0.52, W * 0.055);
  }

  let showStats = store("stats", false), frames = 0, since = 0, battery = null;
  if (navigator.getBattery) navigator.getBattery().then((b) => { battery = b; });
  const showReadout = () => { $("stats").hidden = !showStats || screen === "menu"; $("statsMenu").hidden = !showStats; };
  function stats(time) {
    frames++;
    if (time - since < 500) return;
    const fps = Math.round(frames * 1000 / (time - since));
    frames = 0;
    since = time;
    showReadout();
    if (!showStats) return;
    const mem = performance.memory;
    $("stats").textContent = $("statsMenu").textContent = `FPS ${fps}  \u2022  RAM (JS) ${mem ? Math.round(mem.usedJSHeapSize / 1048576) + " MB" : "-"}  \u2022  ${t("Baterai", "Battery")} ${battery ? Math.round(battery.level * 100) + "%" : "-"}`;
  }

  function frame(time) {
    if (quality === 0 && last && time - last < 15) { requestAnimationFrame(frame); return; }
    stats(time);
    const dt = paused ? 0 : Math.min(time - (last || time), 33);
    last = time;
    now += dt;
    update(dt);
    draw(dt);
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- wiring
  addEventListener("resize", () => { if (screen === "menu") resize(); });
  canvas.addEventListener("pointerdown", drop);
  addEventListener("keydown", (e) => {
    if (e.code === "Space" && $("dialog").hidden) { e.preventDefault(); drop(); }
    if (e.code === "Escape") pause();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { pause(); sfx.bgm.pause(); } else music(screen !== "over"); });
  document.addEventListener("pointerdown", () => { if (screen !== "over") music(true); }, { once: true });
  $("bPlay").onclick = levels;
  $("bDuel").onclick = duelMenu;
  $("bSet").onclick = () => settings();
  $("bRank").onclick = ranking;
  $("bProfile").onclick = account;
  $("bDonate").onclick = donate;
  $("bShop").onclick = shop;
  $("bMission").onclick = missions;
  let reported = false;
  addEventListener("error", (e) => { // error text only, once per visit
    if (reported) return;
    reported = true;
    api({ action: "crash", v: VERSION, device: navigator.userAgent.slice(0, 60), trace: `${e.message} @${e.lineno}:${e.colno} ${e.error && e.error.stack || ""}` }).catch(() => {});
  });
  showProfileFace();
  $("bPause").onclick = pause;
  labels();
  resize();
  $("coins").textContent = coins();
  missionDot();
  sync();
  requestAnimationFrame(frame);
}
