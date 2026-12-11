console.log("Хомяк Повелитель");

let currentPortfolioFilter = "Все";
let currentPortfolioSort = "default";
let currentShopFilter = "Все";
let currentShopSort = "default";
let searchQuery = "";
let shopSearchQuery = "";
let isMuted = localStorage.getItem("hp_muted") === "1";
let currentLang = localStorage.getItem("hp_lang") === "en" ? "en" : "ru";
let lastChatSubmitTime = 0;
let isProcessingPay = false;
let bsodTimer = null;

function tr(ru, en) {
  return currentLang === "en" ? en : ru;
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  } catch (e) {

  }
}
const VALID_TABS = ["portfolio", "shop", "chat", "about"];
const FALLBACK_IMG = "data:image/svg+xml;utf8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">' +
  '<rect width="400" height="300" fill="#17191e"/>' +
  '<text x="50%" y="46%" dominant-baseline="middle" text-anchor="middle" font-size="48">🐹</text>' +
  '<text x="50%" y="66%" dominant-baseline="middle" text-anchor="middle" fill="#9ca3af" font-family="Arial,sans-serif" font-size="14">Картинка ушла за семечками</text>' +
  '</svg>'
);

function saveUserUpdate() {
  if (!currentUser) return;
  writeStorage("hp_current_user", currentUser);
  const idx = usersList.findIndex((x) => x.email === currentUser.email);
  if (idx !== -1) {
    usersList[idx] = { ...usersList[idx], ...currentUser };
    writeStorage("hp_users", usersList);
  }
}

function readImageFile(file, onSuccess) {
  if (!file) return;
  if (!file.type || !file.type.startsWith("image/")) {
    showToast(tr("Можно загружать только картинки!", "Only image files are allowed!"));
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    showToast(tr("Картинка слишком тяжёлая (макс. 2 МБ)", "Image is too large (max 2 MB)"));
    return;
  }
  const reader = new FileReader();
  reader.onload = () => onSuccess(reader.result);
  reader.onerror = () => showToast(tr("Не удалось прочитать файл", "Failed to read file"));
  reader.readAsDataURL(file);
}

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

let loginFailCount = 0;
let loginLockUntil = 0;

function isSafeUrl(url) {
  if (!url) return false;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed);
}

async function hashPassword(pass, salt) {
  const data = new TextEncoder().encode(salt + ":" + pass);
  if (window.crypto && window.crypto.subtle) {
    const buf = await window.crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  let h = 0;
  for (let i = 0; i < data.length; i++) {
    h = ((h << 5) - h + data[i]) | 0;
  }
  return "fb_" + (h >>> 0).toString(16);
}

function readArrayStorage(key, fallback = []) {
  const val = readStorage(key, fallback);
  return Array.isArray(val) ? val : fallback;
}

let likedIds = readArrayStorage("hp_likes", []).filter((id) => typeof id === "string");
let cart = readArrayStorage("hp_cart", [])
  .filter((entry) => entry && SHOP_ITEMS.some((p) => p.id === entry.id) && Number.isFinite(Number(entry.qty)) && Number(entry.qty) > 0)
  .map((entry) => ({ id: entry.id, qty: Math.min(99, Math.round(Number(entry.qty))) }));
let ordersHistory = readArrayStorage("hp_orders", []).filter((o) => o && typeof o.title === "string");
let usersList = readArrayStorage("hp_users", []).filter((u) => u && typeof u.email === "string" && typeof u.name === "string");
let rawUser = readStorage("hp_current_user", null);
let currentUser = (rawUser && typeof rawUser === "object" && typeof rawUser.name === "string" && typeof rawUser.email === "string") ? rawUser : null;
let cultPoints = Number(localStorage.getItem("hp_cult_points") || "0") || 0;
let langSwitchCount = 0;
let bossHp = 20;
let artViews = {};
let trailActive = false;
let clickerCount = 0;
let sportlotoCount = 4091;
let minerInterval = null;
let minerSeeds = 0;
let checkoutDodgedOnce = false;
const masteredButtons = new Set();
let customWorks = readArrayStorage("hp_custom_works", []).filter((w) => w && typeof w.id === "string" && typeof w.title === "string");
let promoMultiplier = 1;
let isMortgage = false;

function getCartFinalTotal(subtotal, delivery) {
  const tipEl = document.getElementById("tipRange");
  const tipPct = tipEl ? (Number(tipEl.value) || 0) : 0;
  const tipAmount = Math.round(subtotal * (tipPct / 100));
  return Math.round((subtotal + delivery + tipAmount) * promoMultiplier);
}
let laserActive = false;
let statsAnimated = false;

function getAllPortfolioItems() {
  return [...customWorks, ...PORTFOLIO_ITEMS];
}

function animateAboutStats() {
  if (statsAnimated) return;
  statsAnimated = true;
  document.querySelectorAll("#aboutStats .stat-num").forEach((el) => {
    const target = Number(el.dataset.target) || 0;
    let cur = 0;
    const step = Math.max(1, Math.ceil(target / 25));
    const timer = setInterval(() => {
      cur = Math.min(target, cur + step);
      el.textContent = cur;
      if (cur >= target) clearInterval(timer);
    }, 30);
  });
}

const MASTER_BUTTON_IDS = [
  "langBtn", "muteBtn", "themeBtn", "authBtn", "openCartBtn",
  "bugCounter", "mode2007Btn", "fakeDeleteBtn", "sportlotoBtn", "minerBtn"
];

const ART_IDEAS = [
  "Кот-программист в костюме огурца на фоне общаги",
  "Хомяк-рыцарь верхом на микроволновке в стиле Dark Souls",
  "Киберпанк-бабушка продаёт семечки на Марсе",
  "Студент в 4 утра пытается подружиться с CSS Grid",
  "Голубь-детектив расследует пропажу доширака"
];

const BOT_REVIEWS = [
  "Заказал постер, закрыл дырку в обоях, тараканы в восторге — 5/5!",
  "Фигурка смотрит мне в душу по ночам. Рекомендую!",
  "Доставка быстрая, хомяк реально донёс в лапках. 10 семечек из 10.",
  "Подарил научруку, получил зачёт (нет, но подарок классный)."
];

const MAGIC_BALL = [
  "🔮 Препод забудет спросить про этот раздел!",
  "🔮 Беги на пересдачу, пока не поздно...",
  "🔮 Автомат уже близко, держись!",
  "🔮 Сегодня лучше не открывать ноутбук — иди поешь.",
  "🔮 Сдашь с первого раза, если принесёшь кофе."
];

const LUCK_PREDS = [
  "🍀 Сегодня в столовой будет свежая сосиска в тесте.",
  "🍀 Твой код скомпилируется с первого раза (почти).",
  "🍀 Маршрутка приедет ровно тогда, когда ты выйдешь.",
  "🍀 Никто не заметит, что ты скопировал введение."
];

function checkVipStatus() {
  const totalSpent = ordersHistory.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const isVip = totalSpent >= 15000;
  document.getElementById("bannerAvatar").classList.toggle("vip-gold", isVip);
  document.querySelector(".logo-img").classList.toggle("vip-gold", isVip);
}

function startEmojiDrop(icons) {
  for (let i = 0; i < 24; i++) {
    const drop = document.createElement("span");
    drop.className = "seed-drop";
    drop.textContent = icons[i % icons.length];
    drop.style.left = Math.random() * 95 + "vw";
    drop.style.animationDelay = (Math.random() * 0.8) + "s";
    document.body.appendChild(drop);
    setTimeout(() => drop.remove(), 3500);
  }
}

function startPelmeniSnow() {
  startEmojiDrop(["🥟"]);
  showToast(tr("Снегопад из пельменей! 🥟", "Pelmeni snowfall! 🥟"));
}

function spawnDeadPixels() {
  for (let i = 0; i < 3; i++) {
    const px = document.createElement("div");
    px.className = "dead-pixel";
    px.style.left = (20 + Math.random() * 60) + "vw";
    px.style.top = (20 + Math.random() * 60) + "vh";
    px.addEventListener("click", () => {
      px.style.left = (10 + Math.random() * 80) + "vw";
      px.style.top = (10 + Math.random() * 80) + "vh";
    });
    document.body.appendChild(px);
    setTimeout(() => px.remove(), 8000);
  }
  showToast("Обнаружены 3 битых пикселя! Попробуй поймать.");
}

function registerMasterButton(id) {
  if (!MASTER_BUTTON_IDS.includes(id) || masteredButtons.has(id)) return;
  masteredButtons.add(id);
  if (masteredButtons.size === MASTER_BUTTON_IDS.length) {
    startSeedRain();
    addCultPoints(30);
    showToast("🏆 Ачивка «Мастер на все кнопки»! Ты прошёл сайт на 100%!");
    unlockAchievement("all_buttons");
  }
}

const PROFILE_STATUSES = [
  "«Пишу диплом за 3 часа до сдачи»",
  "«Официальный поставщик семечек»",
  "«Сплю на первой парте с открытыми глазами»",
  "«Живу на дошираках и энергии»",
  "«Верстаю на чистом CSS без мам, пап и Bootstrap»"
];

function getXpProgress(pts) {
  if (pts >= 70) return 100;
  if (pts >= 30) return Math.round(((pts - 30) / 40) * 100);
  if (pts >= 10) return Math.round(((pts - 10) / 20) * 100);
  return Math.round((pts / 10) * 100);
}

const ACHIEVEMENTS = [
  { id: "soul_sold", icon: "😈", title: "Продана душа", titleEn: "Soul Sold", desc: "Зарегистрировать аккаунт и принять соглашение", descEn: "Register an account & accept the terms" },
  { id: "hamster_wake", icon: "👑", title: "Будильник для Повелителя", titleEn: "Wake the Overlord", desc: "Кликнуть 5 раз по аватарке хомяка в баннере", descEn: "Click the banner hamster avatar 5 times" },
  { id: "feed_10", icon: "🌻", title: "Кормилец всея Руси", titleEn: "Seed Provider", desc: "Скормить хомяку 10 семечек", descEn: "Feed the hamster 10 seeds" },
  { id: "konami", icon: "🕹️", title: "Олдскульный читер", titleEn: "Old-School Cheater", desc: "Ввести Konami-код ↑↑↓↓←→←→BA", descEn: "Enter the Konami code" },
  { id: "hack_survive", icon: "💻", title: "Мамкин хакер", titleEn: "Script Kiddie", desc: "Запустить взлом через sudo или взлом в чате", descEn: "Trigger hack terminal in chat" },
  { id: "bsod", icon: "🟦", title: "Синий экран", titleEn: "Blue Screen", desc: "Уронить систему через windows или bsod", descEn: "Trigger BSOD in chat" },
  { id: "retro_2007", icon: "📼", title: "Верните мой 2007", titleEn: "Back to 2007", desc: "Включить ретро-дизайн 2007 года", descEn: "Enable 2007 retro mode" },
  { id: "boss_slayer", icon: "💀", title: "Убийца дедлайна", titleEn: "Deadline Slayer", desc: "Победить босса-дедлайна", descEn: "Defeat the Deadline Boss" },
  { id: "pirate_2005", icon: "🏴‍☠️", title: "Охладите трахание", titleEn: "Pirate Translation", desc: "Включить пиратский перевод 2005 года", descEn: "Trigger 2005 pirate translation" },
  { id: "skidka_catch", icon: "🏃", title: "Ловец скидок", titleEn: "Discount Catcher", desc: "Поймать убегающую кнопку скидки через Tab", descEn: "Catch the runaway discount button" },
  { id: "shawarma_currency", icon: "🌯", title: "Студенческая валюта", titleEn: "Dorm Currency", desc: "Перевести цены магазина в шаурму", descEn: "Convert shop prices to shawarma" },
  { id: "footer_reader", icon: "📜", title: "Дочитал до футера", titleEn: "Footer Explorer", desc: "Нажать на копирайт в подвале 3 раза", descEn: "Click footer copyright 3 times" },
  { id: "all_buttons", icon: "🏆", title: "Мастер на все кнопки", titleEn: "Button Master", desc: "Нажать все кнопки в шапке и футере", descEn: "Click every header & footer button" },
  { id: "first_order", icon: "🧾", title: "Спонсор семечек", titleEn: "Seed Sponsor", desc: "Оплатить первый заказ по QR", descEn: "Pay your first order via QR" },
  { id: "clicker_pro", icon: "🖱️", title: "Кликер-машина", titleEn: "Clicker Machine", desc: "Собрать 50 семечек в мини-кликере", descEn: "Collect 50 seeds in the clicker" },
  { id: "party_animal", icon: "🪩", title: "Дискотека в общаге", titleEn: "Dorm Party", desc: "Включить режим тусы (party / туса)", descEn: "Trigger party mode" },
  { id: "panic_esc", icon: "📚", title: "Студент-ниндзя", titleEn: "Ninja Student", desc: "Включить конспект по матану клавишей Esc", descEn: "Toggle lecture panic screen with Esc" },
  { id: "piano_player", icon: "🎹", title: "Бетховен из общаги", titleEn: "Dorm Beethoven", desc: "Сыграть ноту на клавишах 1–8", descEn: "Play a piano note with keys 1–8" }
];

let unlockedAchievements = readArrayStorage("hp_achievements", []).filter((id) => ACHIEVEMENTS.some((a) => a.id === id));

function playSteamSound() {
  if (isMuted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const notes = [523.25, 659.25, 1046.5];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + i * 0.09;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.36);
  });
}

function showSteamToast(ach) {
  const box = document.getElementById("steamToastBox");
  const el = document.createElement("div");
  el.className = "steam-toast";
  el.innerHTML = `
    <div class="steam-toast-icon">${ach.icon}</div>
    <div>
      <div class="steam-toast-kicker">${tr("ДОСТИЖЕНИЕ РАЗБЛОКИРОВАНО", "ACHIEVEMENT UNLOCKED")}</div>
      <div class="steam-toast-name">${escapeHtml(currentLang === "en" ? ach.titleEn : ach.title)}</div>
      <div class="steam-toast-sub">${escapeHtml(currentLang === "en" ? ach.descEn : ach.desc)}</div>
    </div>
  `;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

function renderAchievements() {
  const tabBtn = document.getElementById("profileTabAchievements");
  const summary = document.getElementById("achSummaryText");
  const fill = document.getElementById("achProgressFill");
  const list = document.getElementById("achList");
  const total = ACHIEVEMENTS.length;
  const count = unlockedAchievements.length;
  const pct = Math.round((count / total) * 100);

  if (tabBtn) tabBtn.textContent = `${tr("Ачивки", "Achievements")} (${count}/${total})`;
  if (summary) summary.textContent = tr(`Открыто: ${count} из ${total} (${pct}%)`, `Unlocked: ${count} of ${total} (${pct}%)`);
  if (fill) fill.style.width = pct + "%";
  if (!list) return;

  list.innerHTML = ACHIEVEMENTS.map((ach) => {
    const isUnlocked = unlockedAchievements.includes(ach.id);
    return `
      <div class="ach-item ${isUnlocked ? "unlocked" : ""}">
        <div class="ach-icon">${isUnlocked ? ach.icon : "🔒"}</div>
        <div class="ach-info">
          <div class="ach-title">${escapeHtml(currentLang === "en" ? ach.titleEn : ach.title)}</div>
          <div class="ach-desc">${escapeHtml(currentLang === "en" ? ach.descEn : ach.desc)}</div>
        </div>
      </div>
    `;
  }).join("");
}

function unlockAchievement(id) {
  if (unlockedAchievements.includes(id)) return;
  const ach = ACHIEVEMENTS.find((a) => a.id === id);
  if (!ach) return;
  unlockedAchievements.push(id);
  writeStorage("hp_achievements", unlockedAchievements);
  playSteamSound();
  showSteamToast(ach);
  renderAchievements();
}

function getCultRank(pts) {
  if (pts >= 70) return tr("👑 Верховный жрец семечек", "👑 High Priest of Seeds");
  if (pts >= 30) return tr("🛡️ Хранитель общаги", "🛡️ Dorm Guardian");
  if (pts >= 10) return tr("🐹 Адепт пушистых щёк", "🐹 Fluffy Cheek Adept");
  return tr("🌱 Новичок без семечек", "🌱 Seedless Novice");
}

function addCultPoints(pts) {
  cultPoints += pts;
  writeStorage("hp_cult_points", String(cultPoints));
  if (currentUser) updateAuthUI();
}

function applyPirateTranslation() {
  document.getElementById("bannerTitle").textContent = "ХОМЯК МАСТЕР ОХЛАЖДЕНИЕ УГЛЕПЛАСТИКА";
  document.querySelector(".logo-name").textContent = "ХОМЯК ПОВЕЛИТЕЛЬ 2005";
  document.querySelector('.nav-link[data-tab="portfolio"]').textContent = "ПОРТФЕЛЬ";
  document.querySelector('.nav-link[data-tab="shop"]').textContent = "ЛАВКА БАРЫГИ";
  document.querySelector('.nav-link[data-tab="chat"]').textContent = "БАЗАР СЛОВ";
  document.querySelector('.nav-link[data-tab="about"]').textContent = "ПРО КОНТОРУ";
  document.querySelector(".artist-actions .btn-primary").textContent = "ПРИКАЗАТЬ ИСКУССТВО";
  document.getElementById("clearChatBtn").textContent = "ПОТРАЧЕНО";
  showToast("🏴‍☠️ Включён пиратский перевод 2005 года! Охладите трахание!");
  unlockAchievement("pirate_2005");
}

function startBossFight() {
  bossHp = 20;
  document.getElementById("bossHpFill").style.width = "100%";
  document.getElementById("bossHpText").textContent = "HP: 20 / 20";
  document.getElementById("bossTitle").textContent = tr("💀 БОСС: ДЕДЛАЙН", "💀 BOSS: DEADLINE");
  document.getElementById("bossSub").textContent = tr("Кликай быстрее, пока препод не закрыл ведомость!", "Click fast before the prof closes grading!");
  document.getElementById("bossHitBtn").textContent = tr("💥 СДАТЬ ПРОЕКТ (-1 HP)", "💥 SUBMIT PROJECT (-1 HP)");
  document.getElementById("bossScreen").classList.remove("hidden");
}
let pendingOrderSummary = null;
let chatRole = "buyer";
let activeArtId = null;
let pendingPayOrderId = null;
let hamsterClicks = 0;
let footerClicks = 0;
let feedCount = 0;
let bugDays = 0;
let bugTimer = null;
let keyBuffer = "";
let swearHonest = false;
let audioCtx = null;
let priceClicks = 0;
let logoScale = 1;
let emptyBgClicks = 0;
let clearChatCount = 0;
const PIANO_NOTES = [261.6, 293.7, 329.6, 349.2, 392.0, 440.0, 493.9, 523.3];

function playNote(freq) {
  if (isMuted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  gain.gain.setValueAtTime(0.18, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.22);
}

function triggerBsod() {
  const bsod = document.getElementById("bsodScreen");
  bsod.classList.remove("hidden");
  if (bsodTimer) clearTimeout(bsodTimer);
  unlockAchievement("bsod");
  bsodTimer = setTimeout(() => bsod.classList.add("hidden"), 4000);
}
let likeSpamCount = 0;
let likeSpamTimer = null;

const EXCUSES = [
  "Ноутбук ушёл в обновление Windows за 5 минут до пары.",
  "Флешку съел хомяк, остался только этот сайт.",
  "В общаге вырубили свет, писал код при свечах в блокноте.",
  "Всё работало на моём компе, честно!",
  "Кот прошёл по клавиатуре и удалил половину стилей."
];

const MEME_PRICES = ["2 шаурмы", "1 доширак", "Почка", "Пятёрка автоматом", "Пачка семечек", "Бесценно"];

function triggerShake() {
  document.body.classList.add("shaking");
  showToast("Землетрясение! Хомяк бежит в колесе!");
  setTimeout(() => document.body.classList.remove("shaking"), 2000);
}

function triggerDialupLag() {
  document.body.classList.add("dialup-lag");
  showToast("Модем 56 кбит/с: грузим картинки, жди...");
  setTimeout(() => document.body.classList.remove("dialup-lag"), 4000);
}
const siteStartTime = Date.now();
let emptyCartOpens = 0;
let konamiBuffer = [];
const KONAMI_CODE = ["up","up","down","down","left","right","left","right","b","a"];
let alarmTimer = null;
let hackTimers = [];

const RICKROLL_URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const DEFAULT_TITLE = document.title;

const FAKE_TOASTS = [
  "Кто-то из общаги №3 заказал постер, чтобы закрыть дырку в обоях",
  "Аноним с 4 курса только что закинул в корзину набор значков",
  "Чел с первой парты отсканировал QR-код (он ещё не знает)",
  "Кто-то из деканата поставил лайк «Подозрительному деду»",
  "Хомяк уронил сервер, но мы уже примотали всё синей изолентой",
  "Кто-то уже третий раз заходит посмотреть на «Голубя после протеина»"
];

const rawMsgs = readStorage("hp_chat", null);
let messages = (Array.isArray(rawMsgs) && rawMsgs.length > 0) ? rawMsgs : [
  {
    type: "text",
    sender: "artist",
    time: "10:00",
    text: "Здарова! Пиши, какой арт или фигурку надо."
  }
];

function formatRub(num) {
  return num.toLocaleString("ru-RU") + " ₽";
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function ensureAudio() {
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  } catch (e) {
    return null;
  }
}

function playSqueak() {
  if (isMuted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(620, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(1150, ctx.currentTime + 0.09);
  gain.gain.setValueAtTime(0.22, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.1);
}

let lastUserToastTime = 0;

function showToast(text, isAuto = false) {
  if (!isAuto) {
    lastUserToastTime = Date.now();
  }
  const box = document.getElementById("toastBox");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = text;
  el.addEventListener("click", () => el.remove());
  box.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

function startSeedRain() {
  startEmojiDrop(["🌻", "🐹", "🌻", "✨"]);
}

let hackBeatTimer = null;

function startHackBeat() {
  if (isMuted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const notes = [220, 261, 330, 293, 220, 392, 330, 261];
  let step = 0;
  const tick = () => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(notes[step % notes.length], ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
    step += 1;
  };
  tick();
  hackBeatTimer = setInterval(tick, 180);
}

function startFireAlarm() {
  if (hackBeatTimer) {
    clearInterval(hackBeatTimer);
    hackBeatTimer = null;
  }
  if (isMuted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  let high = true;
  const beep = () => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(high ? 920 : 600, ctx.currentTime);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.38);
    high = !high;
  };
  beep();
  alarmTimer = setInterval(beep, 420);
}

function stopHackScreen() {
  hackTimers.forEach((id) => clearTimeout(id));
  hackTimers = [];
  if (hackBeatTimer) {
    clearInterval(hackBeatTimer);
    hackBeatTimer = null;
  }
  if (alarmTimer) {
    clearInterval(alarmTimer);
    alarmTimer = null;
  }
  const screen = document.getElementById("hackScreen");
  const winAlert = document.getElementById("winAlert");
  const frame = document.getElementById("hackAudioFrame");
  screen.classList.add("hidden");
  screen.classList.remove("alarm-active");
  winAlert.classList.add("hidden");
  frame.src = "";
}

function runHackScreen() {
  stopHackScreen();
  document.querySelectorAll(".modal-bg").forEach((m) => m.classList.add("hidden"));

  const screen = document.getElementById("hackScreen");
  const term = document.getElementById("hackTerminal");
  const winAlert = document.getElementById("winAlert");
  const frame = document.getElementById("hackAudioFrame");

  screen.classList.remove("hidden", "alarm-active");
  winAlert.classList.add("hidden");
  term.innerHTML = "";
  const isOfflineFile = window.location.protocol === "file:";
  if (!isOfflineFile) {
    frame.classList.remove("hidden");
    const ytOrigin = window.location.origin.startsWith("http") ? `&origin=${encodeURIComponent(window.location.origin)}` : "";
    frame.src = `https://www.youtube-nocookie.com/embed/EDYUzH5dbCw?autoplay=1&rel=0&playsinline=1${ytOrigin}`;
  } else {
    frame.classList.add("hidden");
    ensureAudio();
    startHackBeat();
  }

  const addLine = (text, isError = false) => {
    const div = document.createElement("div");
    if (isError) div.className = "hack-line-err";
    div.textContent = text;
    term.appendChild(div);
    screen.scrollTop = screen.scrollHeight;
  };

  unlockAchievement("hack_survive");
  addLine("root@homyak:~# sudo bypass-security --force");
  hackTimers.push(setTimeout(() => addLine("[OK] Инициализация обхода фаервола мастерской..."), 700));
  hackTimers.push(setTimeout(() => addLine("[OK] Подбор SSH-ключа: RSA-4096 [SHA256:h0my4k_p0v3l1t3l]"), 1600));
  hackTimers.push(setTimeout(() => addLine("[OK] Перебор паролей: [███░░░░░░░] 31% (попытка: qwerty123)"), 2700));
  hackTimers.push(setTimeout(() => addLine("[OK] Перебор паролей: [███████░░░] 74% (попытка: semechki2026)"), 4000));
  hackTimers.push(setTimeout(() => addLine("[OK] Перебор паролей: [██████████] 100% — ДОСТУП ПОЛУЧЕН"), 5400));
  hackTimers.push(setTimeout(() => addLine("[INFO] Дамп секретной папки /var/lib/homyak/archive_2026..."), 6800));
  hackTimers.push(setTimeout(() => addLine("[WARN] Обнаружена скрытая камера в клетке хомяка (CAM_01)..."), 8200));
  hackTimers.push(setTimeout(() => addLine("[WARN] Система безопасности заметила подозрительную активность!"), 9600));
  hackTimers.push(setTimeout(() => addLine("[ERROR 403] ВНИМАНИЕ: ОБНАРУЖЕНО ВТОРЖЕНИЕ В СЕКРЕТНЫЙ АРХИВ!", true), 11100));
  hackTimers.push(setTimeout(() => addLine("[ALERT] Блокировка портов... Снятие отпечатков клавиатуры...", true), 12700));
  hackTimers.push(setTimeout(() => addLine("[FATAL 0xDEAD] ПОПЫТКА КРАЖИ СЕМЕЧЕК! ЗАПУСК ПРОТОКОЛА ЗАЧИСТКИ...", true), 14300));
  hackTimers.push(setTimeout(() => {
    screen.classList.add("alarm-active");
    winAlert.classList.remove("hidden");
    if (isOfflineFile) startFireAlarm();
  }, 16000));
}

let miniGameActive = false;
function startMiniGame() {
  if (miniGameActive) return;
  miniGameActive = true;
  let score = 0;
  const btn = document.createElement("button");
  btn.className = "game-hamster";
  btn.textContent = "🐹";
  const moveBtn = () => {
    btn.style.left = (10 + Math.random() * 78) + "vw";
    btn.style.top = (15 + Math.random() * 70) + "vh";
  };
  moveBtn();
  btn.addEventListener("click", () => {
    playSqueak();
    score += 1;
    moveBtn();
  });
  document.body.appendChild(btn);
  showToast("Мини-игра на 10 секунд: лови хомяка!");
  setTimeout(() => {
    btn.remove();
    miniGameActive = false;
    showToast(`Игра окончена! Поймано хомяков: ${score}`);
  }, 10000);
}

function switchTab(tabName, updateHash = true) {
  if (!VALID_TABS.includes(tabName)) tabName = "portfolio";
  if (updateHash && window.location.hash !== "#" + tabName) {
    history.replaceState(null, "", "#" + tabName);
  }
  document.querySelectorAll(".page").forEach((sec) => {
    sec.classList.toggle("active", sec.id === "page-" + tabName);
  });

  document.querySelectorAll(".nav-link").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });

  if (tabName === "about") animateAboutStats();
  document.getElementById("mainNav").classList.remove("open");
  window.scrollTo(0, 0);
}

function renderPortfolio() {
  const grid = document.getElementById("portfolioGrid");
  const q = searchQuery.trim().toLowerCase();

  if (q === "мем" || q === "хомяк" || q === "повелитель" || q === "семечки") {
    grid.innerHTML = `
      <div class="art-tile" data-secret-art="1">
        <img src="https://i.redd.it/puuh42lbcbqg1.jpg" alt="Секретный Хомяк">
        <div class="art-overlay" style="opacity: 1;">
          <div class="art-overlay-title">Повелитель на троне (редкий дроп)</div>
          <div class="art-overlay-meta">
            <span>Секретка</span>
            <span>♥ 9999</span>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (q === "препод") {
    grid.innerHTML = PORTFOLIO_ITEMS.map((item) => `
      <div class="art-tile" data-art-id="${item.id}">
        <img src="${item.img}" alt="${item.title}" loading="lazy">
        <div class="art-overlay" style="opacity: 1;">
          <div class="art-overlay-title">${item.title} (ГОСТ 7.32-2017)</div>
          <div class="art-overlay-meta"><span>Утверждено кафедрой</span><span>♥ ${item.likes}</span></div>
        </div>
      </div>
    `).join("");
    return;
  }

  if (q === "кот" || q === "котик") {
    grid.innerHTML = '<p class="muted">Котиков нет, тут культ Хомяка Повелителя 🐹</p>';
    return;
  }

  if (q === "404" || q === "сон" || q === "дурка") {
    grid.innerHTML = '<p class="muted">Ошибка 404: сон студента перед защитой не найден.</p>';
    return;
  }

  const filtered = getAllPortfolioItems().filter((item) => {
    const matchCategory = currentPortfolioFilter === "Все" || item.category === currentPortfolioFilter;
    const matchSearch = item.title.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
    return matchCategory && matchSearch;
  }).slice();

  if (currentPortfolioSort === "likes") {
    filtered.sort((a, b) => (b.likes + (likedIds.includes(b.id) ? 1 : 0)) - (a.likes + (likedIds.includes(a.id) ? 1 : 0)));
  } else if (currentPortfolioSort === "new") {
    filtered.sort((a, b) => Number(b.year) - Number(a.year));
  }

  if (filtered.length === 0) {
    grid.innerHTML = '<p class="muted">Ничего не нашлось.</p>';
    return;
  }

  grid.innerHTML = filtered.map((item) => {
    const isLiked = likedIds.includes(item.id);
    const likesCount = item.likes + (isLiked ? 1 : 0);
    return `
      <div class="art-tile" data-art-id="${item.id}">
        <img src="${item.img}" alt="${escapeHtml(currentLang === "en" ? item.titleEn : item.title)}" loading="lazy">
        <div class="art-overlay">
          <div class="art-overlay-title">${escapeHtml(currentLang === "en" ? item.titleEn : item.title)}</div>
          <div class="art-overlay-meta">
            <span>${escapeHtml(currentLang === "en" ? item.categoryEn : item.category)}</span>
            <span>♥ ${likesCount}</span>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function openArtModal(artId) {
  const item = getAllPortfolioItems().find((x) => x.id === artId);
  if (!item) return;

  activeArtId = artId;
  const isLiked = likedIds.includes(item.id);

  const isEn = currentLang === "en";
  document.getElementById("modalArtImg").classList.remove("zoomed");
  document.getElementById("modalArtImg").src = item.img;
  document.getElementById("modalArtImg").alt = isEn ? item.titleEn : item.title;
  document.getElementById("modalArtCategory").textContent = isEn ? item.categoryEn : item.category;
  artViews[artId] = (artViews[artId] || 0) + 1;
  const viewSuffix = artViews[artId] >= 5 ? tr(" (Хватит смотреть, покупай уже!)", " (Stop staring, buy it already!)") : "";
  document.getElementById("modalArtTitle").textContent = (isEn ? item.titleEn : item.title) + viewSuffix;
  document.getElementById("modalArtMeta").textContent = (isEn ? item.techniqueEn : item.technique) + " · " + item.year;
  document.getElementById("modalArtDesc").textContent = isEn ? item.descEn : item.desc;
  document.getElementById("modalLikeCount").textContent = item.likes + (isLiked ? 1 : 0);
  document.getElementById("artModal").classList.remove("hidden");
}

function renderShop() {
  const grid = document.getElementById("shopGrid");
  const q = shopSearchQuery.trim().toLowerCase();
  const filtered = SHOP_ITEMS.filter((item) => {
    const matchCat = currentShopFilter === "Все" || item.category === currentShopFilter;
    const matchSearch = !q || item.title.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
    return matchCat && matchSearch;
  }).slice();

  if (currentShopSort === "cheap") {
    filtered.sort((a, b) => a.price - b.price);
  } else if (currentShopSort === "expensive") {
    filtered.sort((a, b) => b.price - a.price);
  }

  if (q === "воздух" || q === "ничего") {
    grid.innerHTML = `
      <div class="shop-card">
        <div class="shop-img-wrap">
          <img src="${FALLBACK_IMG}" alt="Воздух из клетки">
          <span class="shop-badge">Секрет</span>
        </div>
        <div class="shop-body">
          <h3>Свежий воздух из клетки хомяка</h3>
          <p>Абсолютно бесплатно, пахнет семечками и дедлайнами.</p>
          <div class="shop-foot">
            <span class="shop-price">0 ₽</span>
            <button type="button" class="btn btn-primary btn-sm" data-breathe-air="1">Вдохнуть</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (filtered.length === 0) {
    grid.innerHTML = `<p class="muted">${tr("По этому запросу товаров не нашлось.", "No items found.")}</p>`;
    return;
  }

  grid.innerHTML = filtered.map((item) => {
    const isEn = currentLang === "en";
    const btnText = item.type === "commission" ? tr("Заказать в чате", "Order in Chat") : tr("В корзину", "Add to Cart");
    return `
      <div class="shop-card">
        <div class="shop-img-wrap">
          <img src="${item.img}" alt="${escapeHtml(isEn ? item.titleEn : item.title)}" loading="lazy">
          <span class="shop-badge">${escapeHtml(isEn ? item.badgeEn : item.badge)}</span>
        </div>
        <div class="shop-body">
          <h3>${escapeHtml(isEn ? item.titleEn : item.title)}</h3>
          <p>${escapeHtml(isEn ? item.descEn : item.desc)}</p>
          <div class="shop-foot">
            <span class="shop-price">${escapeHtml(isEn ? item.priceLabelEn : item.priceLabel)}</span>
            <button type="button" class="btn btn-primary btn-sm" data-shop-id="${item.id}">${btnText}</button>
          </div>
          <button type="button" class="btn btn-secondary btn-sm shop-reviews-btn" data-reviews-id="${item.id}">${tr("💬 Отзывы", "💬 Reviews")}</button>
        </div>
      </div>
    `;
  }).join("");
}

function renderOrdersHistory() {
  const panel = document.getElementById("ordersPanel");
  const box = document.getElementById("ordersHistory");
  checkVipStatus();
  if (ordersHistory.length === 0) {
    panel.classList.add("hidden");
    return;
  }
  panel.classList.remove("hidden");
  box.innerHTML = ordersHistory.map((ord, idx) => `
    <div class="order-history-item">
      <div>
        <strong>${escapeHtml(ord.title)}</strong>
        <div class="muted small">${escapeHtml(ord.customer)} · ${escapeHtml(ord.address)}</div>
      </div>
      <div class="small" style="display:flex;align-items:center;gap:10px;">
        <div>
          <strong>${formatRub(ord.total)}</strong>
          <div class="muted">${escapeHtml(ord.date)}</div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-receipt-idx="${idx}">${tr("Чек", "Receipt")}</button>
      </div>
    </div>
  `).join("");
}

function saveCart() {
  localStorage.setItem("hp_cart", JSON.stringify(cart));
  renderCart();
}

function addToCart(itemId) {
  playSqueak();
  const existing = cart.find((x) => x.id === itemId);
  if (existing) {
    if (existing.qty >= 99) {
      showToast(tr("Больше 99 штук в одну клетку не влезет!", "Max 99 items per hamster cage!"));
      return;
    }
    existing.qty += 1;
    if (existing.qty > 10) {
      showToast(tr("Куда тебе столько, ты их перепродавать на Авито собрался?", "Why so many? Reselling on eBay?"));
    }
  } else {
    cart.push({ id: itemId, qty: 1 });
  }
  saveCart();
  document.getElementById("cartModal").classList.remove("hidden");
}

function renderCart() {
  const list = document.getElementById("cartList");
  const badge = document.getElementById("cartBadge");
  const totalCount = cart.reduce((sum, x) => sum + x.qty, 0);
  badge.textContent = totalCount;

  if (cart.length === 0) {
    list.innerHTML = `<p class="muted">${tr("Корзина пустая, как холодильник в конце месяца.", "Cart is as empty as a dorm fridge at month-end.")}</p>`;
    document.getElementById("cartDelivery").textContent = "0 ₽";
    document.getElementById("cartTotal").textContent = "0 ₽";
    document.getElementById("checkoutBtn").disabled = true;
    return;
  }

  document.getElementById("checkoutBtn").disabled = false;
  let subtotal = 0;

  list.innerHTML = cart.map((entry) => {
    const product = SHOP_ITEMS.find((p) => p.id === entry.id);
    if (!product) return "";
    subtotal += product.price * entry.qty;
    return `
      <div class="cart-item">
        <img src="${product.img}" alt="${product.title}">
        <div class="cart-item-info">
          <strong>${escapeHtml(currentLang === "en" ? product.titleEn : product.title)}</strong>
          <div class="muted">${formatRub(product.price)}</div>
          <div class="cart-qty">
            <button type="button" data-cart-action="minus" data-id="${product.id}">-</button>
            <span>${entry.qty}</span>
            <button type="button" data-cart-action="plus" data-id="${product.id}">+</button>
            <button type="button" data-cart-action="remove" data-id="${product.id}">✕</button>
          </div>
        </div>
      </div>
    `;
  }).join("");

  const delivery = subtotal >= 6000 ? 0 : 350;
  document.getElementById("cartDelivery").textContent = delivery === 0 ? tr("Бесплатно", "Free") : tr("350 ₽ (несёт хомяк)", "350 ₽ (carried by hamster)");
  const finalTotal = getCartFinalTotal(subtotal, delivery);
  if (isMortgage) {
    const perMonth = Math.max(1, Math.round(finalTotal / 360));
    document.getElementById("cartTotal").textContent = `${formatRub(perMonth)}/${tr("мес (30 лет)", "mo (30 yrs)")}`;
  } else {
    document.getElementById("cartTotal").textContent = formatRub(finalTotal);
  }
}

function saveChat() {
  localStorage.setItem("hp_chat", JSON.stringify(messages));
  renderChat();
}

function getNowTime() {
  return new Date().toTimeString().slice(0, 5);
}

function getMemeReply(userText) {
  const t = userText.toLowerCase();
  const emojiMatches = userText.match(/[\u{1F300}-\u{1FAFF}]/gu);
  if (emojiMatches && emojiMatches.length > 5) {
    return "Я что тебе, ребус разгадываю?";
  }
  if (t.includes("критик")) {
    return "Шрифт не дышит, композиция плачет, поиграй со цветами и переделывай.";
  }
  if (t.includes("скидк")) {
    return "Скидка 0%, брат. Хомяку тоже надо платить за ипотеку в клетке.";
  }
  if (t.includes("курсач") || t.includes("диплом") || t.includes("лаба")) {
    return "Курсач сам себя не сдаст, иди дописывай введение!";
  }
  if (t.includes("хомяк")) {
    return "Хрум-хрум 🐹";
  }
  if (t.includes("бутер") || t.includes("шаурм") || t.includes("дошик")) {
    return "За две шаурмы с сырным лавашом нарисую хоть Мону Лизу.";
  }
  if (t.includes("правк")) {
    return "Первые 3 правки бесплатно, дальше — за энергетик.";
  }
  if (t.includes("цен") || t.includes("сколько") || t.includes("стои")) {
    return "От 3 500 ₽, или за пачку хороших пельменей обсудим.";
  }
  if (t.includes("спасиб") || t.includes("спс")) {
    return "Пожалуйста, заноси ещё! 🐹";
  }
  if (t.includes("ии") || t.includes("нейросет") || t.includes("gpt")) {
    return "Какая нейросеть, я всё руками в пейнте рисовал!";
  }
  if (t.includes("рикролл") || t.includes("rick")) {
    return "Never gonna give you up 🎶 Попробуй отсканировать QR-код оплаты.";
  }
  if (t.includes("стипенд") || t.includes("денег") || t.includes("деньги")) {
    return "Стипендия пришла и сразу ушла. Понимаю, держись брат.";
  }
  if (t.includes("сон") || t.includes("спать")) {
    return "Сон для слабаков, дедлайн сам себя не закроет.";
  }
  if (t.includes("спидран") || t.includes("speedrun")) {
    const sec = ((Date.now() - siteStartTime) / 1000).toFixed(1);
    return `Твой спидран по сайту: ${sec} сек! Неплохо.`;
  }
  if (t.includes("отмазк")) {
    return "Лови отмазку для препода: «" + EXCUSES[Math.floor(Math.random() * EXCUSES.length)] + "»";
  }
  if (t.includes("тряск") || t.includes("бомб")) {
    triggerShake();
    return "Осторожно, сейчас всё упадёт!";
  }
  if (t.includes("привет") || t.includes("здарова") || t === "ку") {
    return "Ку! Что рисуем сегодня?";
  }
  return "Принял! Сейчас прикину по срокам и отвечу.";
}

function renderChat() {
  const box = document.getElementById("chatMessages");
  box.innerHTML = messages.map((m) => {
    if (m.type === "voice") {
      const cls = m.sender === "buyer" ? "msg-buyer" : "msg-artist";
      const name = m.sender === "buyer" ? tr("Заказчик", "Client") : tr("Хомяк Повелитель", "Hamster Overlord");
      return `
        <div class="msg ${cls}">
          <div class="msg-meta">${name} · ${escapeHtml(m.time)}</div>
          <button type="button" class="btn btn-secondary btn-sm voice-msg-btn" data-voice-play="1">▶ 0:01 ||||||||||</button>
        </div>
      `;
    }

    if (m.type === "order") {
      const paidClass = m.paid ? "paid" : "";
      const statusText = m.paid ? "Оплачено (хомяк доволен)" : "Ждёт оплаты";
      const payBtn = m.paid
        ? ""
        : `<button type="button" class="btn btn-primary btn-sm" data-pay-order="${m.orderId}">Оплатить по QR</button>`;
      return `
        <div class="order-card">
          <div class="order-card-head">
            <span>${escapeHtml(m.title)}</span>
            <span>${formatRub(m.price)}</span>
          </div>
          <span class="order-card-status ${paidClass}">${statusText}</span>
          <p class="muted small">Срок: ${m.days} дн. ${m.note ? "· " + escapeHtml(m.note) : ""}</p>
          <div style="margin-top: 10px;">${payBtn}</div>
        </div>
      `;
    }

    const cls = m.sender === "buyer" ? "msg-buyer" : "msg-artist";
    const name = m.sender === "buyer" ? "Заказчик" : "Хомяк Повелитель";
    return `
      <div class="msg ${cls}">
        <div class="msg-meta">${name} · ${escapeHtml(m.time)}</div>
        <div>${escapeHtml(m.text)}</div>
      </div>
    `;
  }).join("");

  box.scrollTop = box.scrollHeight;
}

function openQrModal(amount, title, orderId = null) {
  pendingPayOrderId = orderId;
  swearHonest = false;
  document.getElementById("confirmPayBtn").textContent = tr("Я перевёл (честно)", "I transferred (honestly)");
  const qrData = encodeURIComponent(RICKROLL_URL);
  document.getElementById("qrText").textContent = `${title} — к оплате ${formatRub(amount)}`;
  document.getElementById("qrImage").src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${qrData}`;
  document.getElementById("qrModal").classList.remove("hidden");
}

function updateAuthUI() {
  const authBtn = document.getElementById("authBtn");
  const authTabs = document.getElementById("authTabs");
  const regForm = document.getElementById("registerForm");
  const loginForm = document.getElementById("loginForm");
  const profileBox = document.getElementById("accountProfile");
  const titleEl = document.getElementById("authModalTitle");

  if (currentUser) {
    const av = currentUser.avatar || "🐹";
    const accent = currentUser.accentColor || "#13aff0";
    if (currentUser.customAvatar) {
      authBtn.innerHTML = `<img src="${currentUser.customAvatar}" alt="" class="auth-mini-avatar"> ${escapeHtml(currentUser.name)}`;
    } else {
      authBtn.textContent = av + " " + currentUser.name;
    }
    titleEl.textContent = tr("Профиль аккаунта", "Account Profile");
    authTabs.classList.add("hidden");
    regForm.classList.add("hidden");
    loginForm.classList.add("hidden");
    const profileTabs = document.getElementById("profileTabs");
    const achPanel = document.getElementById("achievementsPanel");
    profileTabs.classList.remove("hidden");
    const isAchTab = document.getElementById("profileTabAchievements").classList.contains("active");
    profileBox.classList.toggle("hidden", isAchTab);
    achPanel.classList.toggle("hidden", !isAchTab);
    renderAchievements();
    document.getElementById("profileName").textContent = currentUser.name;
    document.getElementById("profileEmail").textContent = currentUser.email;
    document.getElementById("profileRank").textContent = tr("Ранг в культе: ", "Cult Rank: ") + getCultRank(cultPoints) + ` (${cultPoints})`;
    document.getElementById("profileCredit").textContent = tr("Кредитный рейтинг общаги: 2 доширака и полпачки пельменей", "Dorm credit score: 2 instant noodles & half a pack of dumplings");
    const bigAvEl = document.getElementById("profileAvatarBig");
    bigAvEl.style.borderColor = accent;
    if (currentUser.customAvatar) {
      bigAvEl.innerHTML = `<img src="${currentUser.customAvatar}" alt="Avatar">`;
    } else {
      bigAvEl.textContent = av;
    }
    document.getElementById("profileStatusText").textContent = currentUser.status || PROFILE_STATUSES[0];
    document.getElementById("profileStatusText").style.color = accent;
    document.getElementById("profileXpFill").style.width = getXpProgress(cultPoints) + "%";
    document.getElementById("profLikesStat").textContent = likedIds.length;
    document.getElementById("profOrdersStat").textContent = ordersHistory.length;
    document.getElementById("profWorksStat").textContent = customWorks.length;
    document.querySelectorAll("#profileAvatarPicker .avatar-opt").forEach((b) => {
      b.classList.toggle("active", !currentUser.customAvatar && b.dataset.avatar === av);
    });
    document.querySelectorAll("#profileColorPicker .color-dot").forEach((d) => {
      d.classList.toggle("active", d.dataset.pcolor === accent);
    });
    const badgeEl = document.getElementById("profileBadge");
    if (currentUser.customBadge) {
      badgeEl.textContent = currentUser.customBadge;
      badgeEl.classList.remove("hidden");
    } else if (currentUser.isTeacher) {
      badgeEl.textContent = tr("Зачёт автоматом", "Auto-Pass");
      badgeEl.classList.remove("hidden");
    } else {
      badgeEl.classList.add("hidden");
    }
  } else {
    authBtn.textContent = tr("Регистрация", "Sign Up");
    authTabs.classList.remove("hidden");
    document.getElementById("profileTabs").classList.add("hidden");
    document.getElementById("achievementsPanel").classList.add("hidden");
    profileBox.classList.add("hidden");
    const isReg = document.getElementById("authTabRegister").classList.contains("active");
    titleEl.textContent = isReg ? tr("Регистрация аккаунта", "Create Account") : tr("Вход в аккаунт", "Sign In");
    regForm.classList.toggle("hidden", !isReg);
    loginForm.classList.toggle("hidden", isReg);
  }
}

function applyLanguage() {
  const isEn = currentLang === "en";
  document.documentElement.lang = isEn ? "en" : "ru";
  document.title = isEn ? "Hamster Overlord — Portfolio & Shop" : "Хомяк Повелитель — Портфолио и магазин";
  const langBtn = document.getElementById("langBtn");
  if (langBtn) langBtn.textContent = isEn ? "RU" : "EN";

  const setText = (sel, ru, en) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = isEn ? en : ru;
  };

  setText(".logo-name", "Хомяк Повелитель", "Hamster Overlord");
  setText(".logo-sub", "Рисую за семечки и уважение", "Drawing for seeds & respect");
  setText('.nav-link[data-tab="portfolio"]', "Портфолио", "Portfolio");
  setText('.nav-link[data-tab="shop"]', "Магазин", "Shop");
  setText('.nav-link[data-tab="chat"]', "Чат и заказы", "Chat & Orders");
  setText('.nav-link[data-tab="about"]', "О мастерской", "About");
  setText('#bannerTitle', "Мастерская «Хомяк Повелитель»", "Hamster Overlord Studio");
  setText('.artist-info p', "Арты, концепты персонажей и 3D-фигурки из смолы. Заказы принимаю в чате и в Telegram.", "Art, character concepts & resin 3D figurines. Orders in chat or Telegram.");
  setText('.artist-actions .btn-primary', "Заказать арт", "Order Art");
  setText('.artist-actions [data-tab="shop"]', "Магазин", "Shop");
  if (feedCount < 10) {
    setText('#feedBtn', `🌻 Покормить (${feedCount}/10)`, `🌻 Feed (${feedCount}/10)`);
  } else {
    setText('#feedBtn', "😴 Хомяк наелся и спит", "😴 Hamster is full & asleep");
  }

  const pfMap = {
    "Все": ["Все", "All"],
    "Персонажи": ["Персонажи", "Characters"],
    "Портреты": ["Портреты", "Portraits"],
    "Концепт-арт": ["Концепт-арт", "Concept Art"],
    "3D и фигурки": ["3D и фигурки", "3D & Figurines"]
  };
  document.querySelectorAll("#portfolioFilters .filter-btn").forEach((b) => {
    const pair = pfMap[b.dataset.filter];
    if (pair) b.textContent = isEn ? pair[1] : pair[0];
  });

  const sfMap = {
    "Все": ["Все товары", "All Items"],
    "Заказ арта": ["Заказ арта", "Commissions"],
    "Фигурки": ["Фигурки", "Figurines"],
    "Принты и мерч": ["Принты и мерч", "Prints & Merch"]
  };
  document.querySelectorAll("#shopFilters .filter-btn").forEach((b) => {
    const pair = sfMap[b.dataset.shopFilter];
    if (pair) b.textContent = isEn ? pair[1] : pair[0];
  });

  document.getElementById("portfolioSearch").placeholder = isEn ? "Search artworks..." : "Поиск по работам...";
  document.getElementById("shopSearch").placeholder = isEn ? "Search items..." : "Поиск по товарам...";
  document.getElementById("chatInput").placeholder = isEn ? "Write a message..." : "Написать сообщение...";
  document.getElementById("promoInput").placeholder = isEn ? "Promo code" : "Промокод";
  document.getElementById("orderNameInput").placeholder = isEn ? "Name or @telegram" : "Имя или @telegram";
  document.getElementById("orderAddressInput").placeholder = isEn ? "Delivery address (dorm / city)" : "Куда доставить (общага / город)";

  const pSort = document.getElementById("portfolioSort");
  pSort.options[0].textContent = isEn ? "Default" : "По умолчанию";
  pSort.options[1].textContent = isEn ? "Most liked" : "По лайкам";
  pSort.options[2].textContent = isEn ? "Newest first" : "Сначала новые";

  const sSort = document.getElementById("shopSort");
  sSort.options[0].textContent = isEn ? "Default" : "По умолчанию";
  sSort.options[1].textContent = isEn ? "Price: low to high" : "Сначала дешевле";
  sSort.options[2].textContent = isEn ? "Price: high to low" : "Сначала дороже";

  setText("#page-shop .section-header h2", "Магазин мастерской", "Studio Shop");
  setText("#page-shop .section-header p", "Готовые фигурки и мерч можно добавить в корзину, а заказ арта обсудить в чате.", "Ready figurines & merch go to cart; custom art is discussed in chat.");
  setText("#ordersPanel h3", "История оплаченных заказов", "Paid Orders History");
  setText("#page-chat .section-header h2", "Чат и оформление заказов", "Chat & Orders");
  setText("#page-chat .section-header p", "Обсуждаем задачу, сроки и оплату по СБП.", "Discuss your idea, deadline & QR payment.");
  setText("#clearChatBtn", "Очистить чат", "Clear Chat");
  setText('.role-btn[data-role="buyer"]', "Заказчик", "Client");
  setText('.role-btn[data-role="artist"]', "Мастер", "Artist");
  setText("#roleHint", chatRole === "artist" ? "Режим мастера: можно выписывать счета." : "Вы пишете от лица заказчика.", chatRole === "artist" ? "Artist mode: you can issue invoices." : "You are writing as a client.");
  setText("#createOrderBtn", "+ Выставить счёт", "+ Issue Invoice");
  setText('#chatForm button[type="submit"]', "Отправить", "Send");
  setText("#page-about .section-header h2", "О художнике и мастерской", "About the Artist & Studio");
  setText("#page-about .section-header p", "Как заказываются арты и где следить за новыми работами.", "How commissions work and where to follow new drops.");
  setText("#cartModal .cart-head h3", "Корзина", "Cart");
  setText("#applyPromoBtn", "Применить", "Apply");
  setText("#discountRunBtn", "Выпросить скидку 50%", "Beg for 50% off");
  setText("#checkoutBtn", "Оформить по QR", "Checkout via QR");
  setText("#modalOrderBtn", "Хочу так же", "Want Similar");
  setText("#ideaRouletteBtn", "🎲 Идея для арта", "🎲 Art Idea");
  setText("#mortgageBtn", "🏦 В рассрочку на 30 лет", "🏦 30-Year Mortgage");
  setText("#coffeeWakeBtn", "☕ Выпить кофе", "☕ Drink Coffee");
  setText("#addWorkBtn", "+ Добавить работу", "+ Add Artwork");
  setText("#resetAllBtn", "Сбросить всё", "Reset All");
  setText("#deleteAccountBtn", "Удалить акк", "Delete Acc");
  setText("#logoutBtn", "Выйти", "Log Out");
  setText("#petHamsterBtn", "🌻 Погладить (+1)", "🌻 Pet (+1)");
  setText("#rollStatusBtn", "🎲 Статус", "🎲 Status");
  setText("#dekanatRefBtn", "📜 Характеристика в деканат", "📜 Dean Reference");
  setText("#profileSecBadge", "🔒 Пароль: SHA-256 + соль · XSS-фильтр активен", "🔒 Password: SHA-256 + salt · XSS filter active");
  setText("#footerCopy", "© 2026 Мастерская «Хомяк Повелитель» · Сделано за ночь до дедлайна", "© 2026 Hamster Overlord Studio · Built overnight before deadline");
  const badgeNode = document.getElementById("openCartBtn");
  if (badgeNode) {
    const count = document.getElementById("cartBadge").textContent;
    badgeNode.innerHTML = `${isEn ? "Cart" : "Корзина"} <span class="badge" id="cartBadge">${count}</span>`;
  }

  setText("#authTabRegister", "Регистрация", "Register");
  setText("#profileTabMain", "Профиль", "Profile");
  renderAchievements();
  setText("#authTabLogin", "Вход", "Sign In");
  setText("#regSubmitBtn", "Создать аккаунт", "Create Account");
  setText("#loginSubmitBtn", "Войти", "Sign In");
  setText("#deleteAccountBtn", "Удалить аккаунт", "Delete Account");
  setText("#logoutBtn", "Выйти из аккаунта", "Log Out");
  document.getElementById("regNameInput").placeholder = isEn ? "e.g. Hamster2077" : "Например: Хомяк2077";
  updateAuthUI();

  renderPortfolio();
  renderShop();
  renderCart();
  renderChat();
  renderOrdersHistory();
}

document.addEventListener("DOMContentLoaded", () => {
  document.addEventListener("click", ensureAudio, { once: true });

  document.addEventListener("error", (e) => {
    if (e.target && e.target.tagName === "IMG" && !e.target.dataset.fallbackApplied) {
      e.target.dataset.fallbackApplied = "1";
      e.target.src = FALLBACK_IMG;
    }
  }, true);

  const langBtn = document.getElementById("langBtn");
  langBtn.addEventListener("click", () => {
    langSwitchCount += 1;
    currentLang = currentLang === "ru" ? "en" : "ru";
    writeStorage("hp_lang", currentLang);
    applyLanguage();
    if (langSwitchCount >= 5) {
      langSwitchCount = 0;
      applyPirateTranslation();
    } else {
      showToast(currentLang === "en" ? "Language switched to English" : "Язык переключён на русский");
    }
  });

  const muteBtn = document.getElementById("muteBtn");
  muteBtn.textContent = isMuted ? "🔇" : "🔊";
  muteBtn.addEventListener("click", () => {
    isMuted = !isMuted;
    localStorage.setItem("hp_muted", isMuted ? "1" : "0");
    muteBtn.textContent = isMuted ? "🔇" : "🔊";
    showToast(isMuted ? "Звук выключен (режим пары)" : "Звук включён");
  });

  const themeBtn = document.getElementById("themeBtn");
  if (localStorage.getItem("hp_theme") === "light") {
    document.body.classList.add("light-theme");
    themeBtn.textContent = "🌙";
  }
  themeBtn.addEventListener("click", () => {
    document.body.classList.toggle("light-theme");
    const isLight = document.body.classList.contains("light-theme");
    themeBtn.textContent = isLight ? "🌙" : "☀️";
    localStorage.setItem("hp_theme", isLight ? "light" : "dark");
  });

  if (new URLSearchParams(window.location.search).get("promo") === "secret") {
    showToast("Ты залез в адресную строку, хакер! Держи уважение");
  }

  document.querySelector(".logo-img").addEventListener("click", (e) => {
    logoScale = logoScale >= 2.2 ? 1 : Number((logoScale + 0.15).toFixed(2));
    e.target.style.transform = `scale(${logoScale})`;
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("button, a, input, textarea, select, .art-tile, .shop-card, .panel, .modal, .modal-bg, .cart-panel, .chat-box, .artist-banner, .hack-screen, .bsod-screen, .panic-screen, .clippy-box, .clicker-box, .dead-pixel")) {
      emptyBgClicks += 1;
      if (emptyBgClicks === 20) {
        showToast("Тебе совсем скучно, да?");
        emptyBgClicks = 0;
      }
    }
  });

  document.addEventListener("copy", (e) => {
    const sel = window.getSelection().toString();
    if (sel && e.clipboardData) {
      e.preventDefault();
      e.clipboardData.setData("text/plain", sel + "\n— взято у Хомяка Повелителя 🐹");
    }
  });
  applyLanguage();

  const initialHash = window.location.hash.replace("#", "");
  if (VALID_TABS.includes(initialHash)) {
    switchTab(initialHash, false);
  }
  window.addEventListener("hashchange", () => {
    const h = window.location.hash.replace("#", "");
    if (VALID_TABS.includes(h)) switchTab(h, false);
  });

  document.addEventListener("visibilitychange", () => {
    document.title = document.hidden ? tr("🐹 Вернись, хомяк скучает!", "🐹 Come back, hamster misses you!") : tr("Хомяк Повелитель — Портфолио и магазин", "Hamster Overlord — Portfolio & Shop");
  });

  document.addEventListener("contextmenu", (e) => {
    if (e.target.closest(".art-tile") || e.target.id === "modalArtImg") {
      showToast("Эй, не воруй NFT! (шутка, качай на здоровье)");
    }
  });

  document.getElementById("authBtn").addEventListener("click", () => {
    updateAuthUI();
    document.getElementById("authModal").classList.remove("hidden");
  });

  document.getElementById("closeAuthModal").addEventListener("click", () => {
    document.getElementById("authModal").classList.add("hidden");
  });

  document.getElementById("profileTabMain").addEventListener("click", () => {
    document.getElementById("profileTabMain").classList.add("active");
    document.getElementById("profileTabAchievements").classList.remove("active");
    updateAuthUI();
  });

  document.getElementById("profileTabAchievements").addEventListener("click", () => {
    document.getElementById("profileTabAchievements").classList.add("active");
    document.getElementById("profileTabMain").classList.remove("active");
    updateAuthUI();
  });

  document.getElementById("authTabRegister").addEventListener("click", () => {
    document.getElementById("authTabRegister").classList.add("active");
    document.getElementById("authTabLogin").classList.remove("active");
    updateAuthUI();
  });

  document.getElementById("authTabLogin").addEventListener("click", () => {
    document.getElementById("authTabLogin").classList.add("active");
    document.getElementById("authTabRegister").classList.remove("active");
    updateAuthUI();
  });

  document.getElementById("registerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("regNameInput").value.trim().slice(0, 30);
    const email = document.getElementById("regEmailInput").value.trim().toLowerCase().slice(0, 80);
    const pass = document.getElementById("regPassInput").value;
    const passConfirm = document.getElementById("regPassConfirmInput").value;

    if (name.length < 2) {
      showToast(tr("Никнейм должен быть от 2 символов", "Nickname must be at least 2 characters"));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast(tr("Введи корректный Email", "Enter a valid email"));
      return;
    }
    if (pass.trim().length < 6) {
      showToast(tr("Пароль должен быть не короче 6 символов", "Password must be at least 6 characters"));
      return;
    }
    if (pass !== passConfirm) {
      showToast(tr("Пароли не совпадают!", "Passwords do not match!"));
      return;
    }
    if (!document.getElementById("regTermsCheck").checked) {
      showToast(tr("Сначала согласись продать душу в рабство (поставь галочку)!", "Agree to sell your soul first (check the box)!"));
      return;
    }
    if (usersList.some((u) => u.email === email)) {
      showToast(tr("Аккаунт с таким Email уже существует", "An account with this email already exists"));
      return;
    }

    const lowName = name.toLowerCase();
    const lowPass = pass.toLowerCase();
    const isTeacher = lowName.includes("препод") || lowName.includes("декан") || lowName.includes("teacher") || lowName.includes("prof");
    let customBadge = "";
    let regToast = tr(`Добро пожаловать, ${name}! Душа успешно передана хомяку 🐹`, `Welcome, ${name}! Soul transferred to hamster 🐹`);

    if (lowName.includes("666") || lowName.includes("satan") || lowName.includes("дьявол")) {
      customBadge = "😈 Повелитель тьмы";
      regToast = "😈 Адский аккаунт создан! Хомяк подписал договор кетчупом.";
    } else if (lowName.includes("god") || lowName.includes("бог") || lowName.includes("zeus")) {
      customBadge = "⚡ Божество";
      regToast = "⚡ Ого, сам Бог зашёл! Семечки теперь бесплатны (но это не точно).";
    } else if (lowName.includes("hamster") || lowName.includes("хомяк") || lowName.includes("homyak")) {
      customBadge = "👑 Свой брат";
      addCultPoints(15);
      regToast = "👑 Брат-хомяк! +15 очков культа сразу на старте!";
    } else if (lowName.includes("admin") || lowName.includes("root")) {
      customBadge = "💻 Супер-админ";
      regToast = "💻 Выдал права root (на самом деле нет, просто красивая плашка).";
    } else if (isTeacher) {
      customBadge = "🎓 Зачёт автоматом";
      regToast = "🎓 Ого, сам препод зашёл! Выдан бейдж «Зачёт автоматом»!";
    }

    if (lowPass === "кверти" || lowPass === "qwerty") {
      regToast = "🔐 Классика общаги: «кверти». Хакеры даже взламывать не будут из жалости!";
    } else if (lowPass === "пароль" || lowPass === "password") {
      regToast = "🔐 Пароль «пароль» — это 200 IQ конспирация!";
    } else if (pass === "123456" || pass === "000000" || pass === "111111") {
      regToast = "🔐 Самый надёжный пароль на районе, хомяк одобряет!";
    }

    const salt = Math.random().toString(36).slice(2, 10);
    const passHash = await hashPassword(pass, salt);
    const newUser = { name, email, salt, passHash, isTeacher, customBadge };
    usersList.push(newUser);
    currentUser = { name, email, isTeacher, customBadge };
    writeStorage("hp_users", usersList);
    writeStorage("hp_current_user", currentUser);
    e.target.reset();
    updateAuthUI();
    document.getElementById("authModal").classList.add("hidden");
    showToast(regToast);
    unlockAchievement("soul_sold");
  });

  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const now = Date.now();
    if (now < loginLockUntil) {
      const waitSec = Math.ceil((loginLockUntil - now) / 1000);
      showToast(tr(`Слишком много попыток! Подожди ${waitSec} сек (защита от брутфорса)`, `Too many attempts! Wait ${waitSec}s (brute-force protection)`));
      return;
    }
    const email = document.getElementById("loginEmailInput").value.trim().toLowerCase();
    const pass = document.getElementById("loginPassInput").value;
    const candidate = usersList.find((u) => u.email === email);
    let ok = false;
    if (candidate) {
      if (candidate.passHash && candidate.salt) {
        const checkHash = await hashPassword(pass, candidate.salt);
        ok = checkHash === candidate.passHash;
      } else if (candidate.pass) {
        ok = candidate.pass === pass;
      }
    }
    if (!ok) {
      loginFailCount += 1;
      if (loginFailCount >= 5) {
        loginLockUntil = Date.now() + 15000;
        loginFailCount = 0;
        showToast(tr("🛡️ 5 неверных попыток! Вход заблокирован на 15 секунд.", "🛡️ 5 failed attempts! Login locked for 15s."));
      } else {
        showToast(tr("Неверный Email или пароль", "Invalid email or password"));
      }
      return;
    }
    loginFailCount = 0;
    const found = candidate;
    currentUser = { name: found.name, email: found.email, isTeacher: Boolean(found.isTeacher), customBadge: found.customBadge || "", avatar: found.avatar || "🐹", customAvatar: found.customAvatar || "", accentColor: found.accentColor || "#13aff0", status: found.status || "" };
    writeStorage("hp_current_user", currentUser);
    e.target.reset();
    updateAuthUI();
    document.getElementById("authModal").classList.add("hidden");
    showToast(tr(`С возвращением, ${found.name}!`, `Welcome back, ${found.name}!`));
  });

  document.getElementById("logoutBtn").addEventListener("click", () => {
    currentUser = null;
    localStorage.removeItem("hp_current_user");
    document.getElementById("profileTabMain").classList.add("active");
    document.getElementById("profileTabAchievements").classList.remove("active");
    updateAuthUI();
    document.getElementById("authModal").classList.add("hidden");
    showToast(tr("Вы вышли из аккаунта", "Logged out"));
  });

  document.getElementById("profileAvatarBig").addEventListener("click", () => {
    document.getElementById("profileAvatarFile").click();
  });

  document.getElementById("bannerAvatar").addEventListener("dblclick", () => {
    updateAuthUI();
    document.getElementById("authModal").classList.remove("hidden");
  });

  document.getElementById("profileAvatarFile").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !currentUser) return;
    readImageFile(file, (dataUrl) => {
      currentUser.customAvatar = dataUrl;
      saveUserUpdate();
      playSqueak();
      updateAuthUI();
      showToast(tr("📷 Своя аватарка установлена!", "📷 Custom avatar updated!"));
    });
  });

  document.getElementById("profileColorPicker").addEventListener("click", (e) => {
    const dot = e.target.closest("[data-pcolor]");
    if (!dot || !currentUser) return;
    currentUser.accentColor = dot.dataset.pcolor;
    saveUserUpdate();
    updateAuthUI();
  });

  document.getElementById("profileAvatarPicker").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-avatar]");
    if (!btn || !currentUser) return;
    currentUser.avatar = btn.dataset.avatar;
    currentUser.customAvatar = "";
    saveUserUpdate();
    playSqueak();
    updateAuthUI();
  });

  document.getElementById("petHamsterBtn").addEventListener("click", () => {
    playSqueak();
    const bigAv = document.getElementById("profileAvatarBig");
    bigAv.classList.add("bounced");
    setTimeout(() => bigAv.classList.remove("bounced"), 180);
    addCultPoints(1);
    if (cultPoints === 10 || cultPoints === 30 || cultPoints === 70) {
      startSeedRain();
      showToast(tr("🎉 Новый ранг в культе Хомяка!", "🎉 New Hamster Cult rank!"));
    }
  });

  document.getElementById("rollStatusBtn").addEventListener("click", () => {
    if (!currentUser) return;
    currentUser.status = PROFILE_STATUSES[Math.floor(Math.random() * PROFILE_STATUSES.length)];
    writeStorage("hp_current_user", currentUser);
    updateAuthUI();
  });

  document.getElementById("editNameBtn").addEventListener("click", () => {
    if (!currentUser) return;
    const nextName = prompt(tr("Новый никнейм (от 2 до 30 символов):", "New nickname (2-30 chars):"), currentUser.name);
    if (!nextName) return;
    const clean = nextName.trim().slice(0, 30);
    if (clean.length < 2) {
      showToast(tr("Никнейм слишком короткий!", "Nickname too short!"));
      return;
    }
    const low = clean.toLowerCase();
    currentUser.name = clean;
    currentUser.isTeacher = low.includes("препод") || low.includes("декан") || low.includes("teacher") || low.includes("prof");
    saveUserUpdate();
    updateAuthUI();
    showToast(currentUser.isTeacher ? tr("🎓 Выдан бейдж «Зачёт автоматом»!", "🎓 Auto-Pass badge granted!") : tr("Ник обновлён!", "Nickname updated!"));
  });

  document.getElementById("dekanatRefBtn").addEventListener("click", () => {
    if (!currentUser) return;
    const refText = tr(
      `📜 Характеристика: студент ${currentUser.name} достиг ранга «${getCultRank(cultPoints)}» и заслуживает автомат!`,
      `📜 Reference: student ${currentUser.name} reached rank "${getCultRank(cultPoints)}" and deserves an A+!`
    );
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(refText).catch(() => {});
    }
    showToast(refText);
  });

  document.getElementById("deleteAccountBtn").addEventListener("click", () => {
    showToast(tr("Хомяк уже к тебе привык, уйти нельзя 🐹", "Hamster is already attached to you, no escape 🐹"));
  });

  document.getElementById("ordersHistory").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-receipt-idx]");
    if (!btn) return;
    const ord = ordersHistory[Number(btn.dataset.receiptIdx)];
    if (!ord) return;
    document.getElementById("receiptBody").innerHTML = `
      <h4>${tr("КВИТАНЦИЯ МАСТЕРСКОЙ «ХОМЯК ПОВЕЛИТЕЛЬ»", "HAMSTER OVERLORD STUDIO RECEIPT")}</h4>
      <p>${tr("Заказчик", "Client")}: ${escapeHtml(ord.customer)}</p>
      <p>${tr("Доставка", "Delivery")}: ${escapeHtml(ord.address)}</p>
      <p>${tr("Состав", "Items")}: ${escapeHtml(ord.title)}</p>
      <p>${tr("Дата", "Date")}: ${escapeHtml(ord.date)}</p>
      <p><strong>${tr("Итого", "Total")}: ${formatRub(ord.total)}</strong></p>
      <div class="receipt-stamp">${tr("Уплачено в фонд семечек 🐹 Возврату не подлежит", "Paid to Seed Fund 🐹 Non-refundable")}</div>
    `;
    document.getElementById("receiptModal").classList.remove("hidden");
  });

  document.getElementById("closeReceiptModal").addEventListener("click", () => {
    document.getElementById("receiptModal").classList.add("hidden");
  });

  document.getElementById("closeBossBtn").addEventListener("click", () => {
    document.getElementById("bossScreen").classList.add("hidden");
  });

  document.getElementById("bossHitBtn").addEventListener("click", () => {
    playSqueak();
    bossHp -= 1;
    if (bossHp <= 0) {
      document.getElementById("bossScreen").classList.add("hidden");
      startSeedRain();
      addCultPoints(25);
      showToast(tr("🏆 БОСС ПОВЕРЖЕН! Зачёт получен, можно спать!", "🏆 BOSS DEFEATED! Exam passed, go sleep!"));
      unlockAchievement("boss_slayer");
    } else {
      document.getElementById("bossHpFill").style.width = (bossHp / 20 * 100) + "%";
      document.getElementById("bossHpText").textContent = `HP: ${bossHp} / 20`;
    }
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (btn && btn.id) registerMasterButton(btn.id);
  });

  let lastTrail = 0;
  document.addEventListener("mousemove", (e) => {
    if (laserActive) {
      const dot = document.getElementById("laserDot");
      dot.style.left = e.clientX + "px";
      dot.style.top = e.clientY + "px";
    }
    if (!trailActive) return;
    const now = Date.now();
    if (now - lastTrail < 60) return;
    lastTrail = now;
    const el = document.createElement("span");
    el.className = "trail-drop";
    el.textContent = Math.random() > 0.5 ? "🐹" : "🌻";
    el.style.left = e.clientX + "px";
    el.style.top = e.clientY + "px";
    document.body.appendChild(el);
    requestAnimationFrame(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(14px) scale(0.7)";
    });
    setTimeout(() => el.remove(), 600);
  });

  setTimeout(() => {
    showToast("До сессии осталось мало времени, а ты всё ещё тут");
  }, 300000);

  document.getElementById("coffeeWakeBtn").addEventListener("click", () => {
    document.body.classList.remove("sleep-blur");
    document.getElementById("coffeeWakeBtn").classList.add("hidden");
    showToast("☕ Кофе подействовал, можно дальше кодить!");
  });

  document.getElementById("closeClippyBtn").addEventListener("click", () => {
    document.getElementById("clippyBox").classList.add("hidden");
  });
  document.getElementById("closeClickerBtn").addEventListener("click", () => {
    document.getElementById("clickerBox").classList.add("hidden");
  });
  document.getElementById("clickerTapBtn").addEventListener("click", () => {
    playSqueak();
    clickerCount += 1;
    document.getElementById("clickerCountText").textContent = `Накликано: ${clickerCount} / 50`;
    if (clickerCount >= 50) {
      clickerCount = 0;
      document.getElementById("clickerBox").classList.add("hidden");
      startSeedRain();
      addCultPoints(20);
      showToast("🌻 50 семечек собрано! Хомяк прокачан (+20 к рангу)!");
      unlockAchievement("clicker_pro");
    }
  });

  document.getElementById("ideaRouletteBtn").addEventListener("click", () => {
    const idea = ART_IDEAS[Math.floor(Math.random() * ART_IDEAS.length)];
    showToast("🎲 Идея: " + idea);
  });

  document.getElementById("shopGrid").addEventListener("click", (e) => {
    if (e.target.closest("[data-breathe-air]")) {
      showToast("Ты успешно вдохнул воздух хомяка!");
      return;
    }
    const revBtn = e.target.closest("[data-reviews-id]");
    if (!revBtn) return;
    showToast("💬 " + BOT_REVIEWS[Math.floor(Math.random() * BOT_REVIEWS.length)]);
  });

  document.getElementById("voiceMsgBtn").addEventListener("click", () => {
    messages.push({ type: "voice", sender: chatRole, time: getNowTime() });
    saveChat();
  });

  document.getElementById("chatMessages").addEventListener("click", (e) => {
    if (e.target.closest("[data-voice-play]")) {
      if (isMuted) {
        showToast(tr("Звук выключен — включи 🔇 в шапке", "Sound is muted — unmute 🔇 in header"));
      } else {
        playSqueak();
      }
    }
  });

  document.getElementById("translateStudentBtn").addEventListener("click", () => {
    const input = document.getElementById("chatInput");
    const phrases = [
      "Концепция находится в стадии финальной итерации и глубокой оптимизации.",
      "Наблюдается временная асинхронность дедлайна и биологических ресурсов.",
      "Проект прошёл успешную апробацию в среде локального хостинга."
    ];
    input.value = phrases[Math.floor(Math.random() * phrases.length)];
    input.focus();
  });

  const tipRange = document.getElementById("tipRange");
  const tipVal = document.getElementById("tipVal");
  tipRange.addEventListener("input", () => {
    tipVal.textContent = tipRange.value + "%";
    renderCart();
  });
  tipRange.addEventListener("change", () => {
    const val = Number(tipRange.value);
    if (val > 0 && val < 50) {
      setTimeout(() => {
        tipRange.value = "100";
        tipVal.textContent = "100%";
        renderCart();
        showToast(tr("Хомяк сам подкрутил чаевые до 100%", "Hamster bumped tips up to 100%"));
      }, 900);
    }
  });

  const mortgageBtnEl = document.getElementById("mortgageBtn");
  mortgageBtnEl.addEventListener("click", () => {
    if (cart.length === 0) {
      showToast(tr("Корзина пустая — ипотеку на воздух не выдаём!", "Cart is empty — no mortgage for air!"));
      return;
    }
    isMortgage = !isMortgage;
    mortgageBtnEl.textContent = isMortgage
      ? tr("🏦 Отменить рассрочку", "🏦 Cancel Mortgage")
      : tr("🏦 В рассрочку на 30 лет", "🏦 30-Year Mortgage");
    renderCart();
    if (isMortgage) {
      showToast(tr("🏦 Ипотека на 30 лет активирована! Сумма пересчитана.", "🏦 30-year mortgage activated! Total updated."));
    } else {
      showToast(tr("Обычная оплата возвращена", "Back to regular payment"));
    }
  });

  const checkoutBtnEl = document.getElementById("checkoutBtn");
  checkoutBtnEl.addEventListener("mouseenter", () => {
    if (!checkoutDodgedOnce && cart.length > 0) {
      checkoutDodgedOnce = true;
      checkoutBtnEl.style.transform = "translate(24px, -10px)";
      showToast("Ой, рука дрогнула!");
      setTimeout(() => { checkoutBtnEl.style.transform = ""; }, 450);
    }
  });

  document.getElementById("sportlotoBtn").addEventListener("click", () => {
    sportlotoCount += 1;
    showToast(`Ваша жалоба №${sportlotoCount} успешно проигнорирована`);
  });

  const minerBtn = document.getElementById("minerBtn");
  minerBtn.addEventListener("click", () => {
    if (minerInterval) {
      clearInterval(minerInterval);
      minerInterval = null;
      minerBtn.textContent = "майнер: выкл";
      showToast("Майнер семечек остановлен");
    } else {
      minerBtn.textContent = `майнер: ${minerSeeds.toFixed(3)} сем.`;
      minerInterval = setInterval(() => {
        minerSeeds += 0.004;
        minerBtn.textContent = `майнер: ${minerSeeds.toFixed(3)} сем.`;
      }, 1000);
      showToast("⛏️ Майнер семечек запущен (0.004 сем/сек)");
    }
  });

  document.getElementById("addWorkBtn").addEventListener("click", () => {
    document.getElementById("addWorkModal").classList.remove("hidden");
  });

  document.getElementById("closeAddWorkModal").addEventListener("click", () => {
    document.getElementById("addWorkModal").classList.add("hidden");
  });

  document.getElementById("addWorkForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("workTitleInput").value.trim().slice(0, 60);
    const cat = document.getElementById("workCatInput").value;
    const tech = document.getElementById("workTechInput").value.trim().slice(0, 60) || "Авторская техника";
    const urlVal = document.getElementById("workUrlInput").value.trim();
    const fileInput = document.getElementById("workFileInput");
    const desc = document.getElementById("workDescInput").value.trim().slice(0, 200) || "Добавлено пользователем.";
    if (!title) {
      showToast(tr("Введи название работы!", "Enter artwork title!"));
      return;
    }

    const saveNewWork = (imgSrc) => {
      const catEnMap = {
        "Персонажи": "Characters",
        "Портреты": "Portraits",
        "Концепт-арт": "Concept Art",
        "3D и фигурки": "3D & Figurines"
      };
      customWorks.unshift({
        id: "custom-" + Date.now(),
        title,
        titleEn: title,
        category: cat,
        categoryEn: catEnMap[cat] || cat,
        technique: tech,
        techniqueEn: tech,
        year: "2026",
        likes: 1,
        img: imgSrc || FALLBACK_IMG,
        desc,
        descEn: desc
      });
      writeStorage("hp_custom_works", customWorks);
      renderPortfolio();
      e.target.reset();
      document.getElementById("addWorkModal").classList.add("hidden");
      showToast(tr("Работа добавлена в портфолио!", "Artwork added to portfolio!"));
    };

    if (fileInput.files && fileInput.files[0]) {
      readImageFile(fileInput.files[0], saveNewWork);
    } else {
      if (urlVal && !isSafeUrl(urlVal)) {
        showToast(tr("Небезопасная ссылка! Разрешены только http/https URL.", "Unsafe URL! Only http/https URLs are allowed."));
        return;
      }
      saveNewWork(urlVal);
    }
  });

  document.getElementById("modalZoomBtn").addEventListener("click", () => {
    document.getElementById("modalArtImg").classList.toggle("zoomed");
  });

  const stepModalArt = (dir) => {
    const items = getAllPortfolioItems();
    const idx = items.findIndex((x) => x.id === activeArtId);
    if (idx === -1 || items.length === 0) return;
    const nextIdx = (idx + dir + items.length) % items.length;
    openArtModal(items[nextIdx].id);
  };

  document.getElementById("modalPrevBtn").addEventListener("click", () => stepModalArt(-1));
  document.getElementById("modalNextBtn").addEventListener("click", () => stepModalArt(1));

  document.getElementById("resetAllBtn").addEventListener("click", () => {
    if (!confirm(tr("Точно сбросить все лайки, корзину, заказы и аккаунты?", "Reset all likes, cart, orders, and accounts?"))) return;
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith("hp_")) localStorage.removeItem(k);
    });
    location.reload();
  });

  document.getElementById("excuseFooterBtn").addEventListener("click", () => {
    const ex = EXCUSES[Math.floor(Math.random() * EXCUSES.length)];
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ex).catch(() => {});
    }
    showToast("📋 Отмазка скопирована: " + ex);
  });

  let modalMouseDownTarget = null;
  document.querySelectorAll(".modal-bg").forEach((backdrop) => {
    backdrop.addEventListener("mousedown", (e) => {
      modalMouseDownTarget = e.target;
    });
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop && modalMouseDownTarget === backdrop) {
        backdrop.classList.add("hidden");
        document.getElementById("discountRunBtn").style.transform = "translate(0, 0)";
      }
      modalMouseDownTarget = null;
    });
  });

  const discountRunBtn = document.getElementById("discountRunBtn");
  let dodgeCount = 0;
  const dodgeDiscount = () => {
    dodgeCount += 1;
    const rx = Math.round((Math.random() - 0.5) * 120);
    const ry = -Math.round(12 + Math.random() * 32);
    discountRunBtn.style.transform = `translate(${rx}px, ${ry}px)`;
    if (dodgeCount === 5) discountRunBtn.textContent = "Не поймаешь 😜";
    if (dodgeCount === 12) discountRunBtn.textContent = "Ладно, сдавайся";
  };
  discountRunBtn.addEventListener("mouseenter", dodgeDiscount);
  discountRunBtn.addEventListener("mousemove", dodgeDiscount);
  discountRunBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
    dodgeDiscount();
  });
  discountRunBtn.addEventListener("click", () => {
    discountRunBtn.style.transform = "translate(0, 0)";
    showToast("Поймал через Tab? Уважаемо. Промокод на 0%: SKIDKA_ZERO");
    unlockAchievement("skidka_catch");
  });

  document.getElementById("fakeDeleteBtn").addEventListener("click", () => {
    showToast("Удаление базы данных... 14%...");
    setTimeout(() => showToast("Удаление... 89%..."), 1000);
    setTimeout(() => showToast("Шучу, лень перезагружать 🐹"), 2200);
  });

  setTimeout(() => {
    showToast("Ты сидишь на сайте хомяка уже 2 минуты вместо того, чтобы делать курсач");
  }, 120000);

  document.getElementById("shopGrid").addEventListener("click", (e) => {
    if (e.target.classList.contains("shop-price")) {
      priceClicks += 1;
      if (priceClicks === 5) {
        document.querySelectorAll(".shop-price").forEach((el, idx) => {
          el.textContent = MEME_PRICES[idx % MEME_PRICES.length];
        });
        showToast("Цены переведены в студенческую валюту!");
        unlockAchievement("shawarma_currency");
        priceClicks = 0;
      }
    }
  });

  const bugCounter = document.getElementById("bugCounter");
  bugCounter.addEventListener("click", () => {
    bugDays += 1;
    bugCounter.textContent = `Дней без багов: ${bugDays}`;
    if (bugTimer) clearTimeout(bugTimer);
    bugTimer = setTimeout(() => {
      bugDays = 0;
      bugCounter.textContent = "Дней без багов: 0";
      showToast("Ой, опять прод упал");
    }, 1500);
  });

  const feedBtn = document.getElementById("feedBtn");
  feedBtn.addEventListener("click", () => {
    playSqueak();
    if (feedCount >= 10) {
      feedCount = 0;
      feedBtn.textContent = "🌻 Покормить (0/10)";
      return;
    }
    feedCount += 1;
    if (feedCount === 10) {
      feedBtn.textContent = "😴 Хомяк наелся и спит";
      startSeedRain();
      addCultPoints(10);
      showToast("🐹 Хомяк слопал 10 семечек и ушёл спать!");
      unlockAchievement("feed_10");
    } else {
      feedBtn.textContent = `🌻 Покормить (${feedCount}/10)`;
    }
  });

  document.getElementById("mode2007Btn").addEventListener("click", () => {
    document.body.classList.toggle("retro-2007");
    if (document.body.classList.contains("retro-2007")) unlockAchievement("retro_2007");
    showToast(document.body.classList.contains("retro-2007") ? "Добро пожаловать в 2007!" : "Вернули обычный дизайн");
  });

  document.getElementById("winAlertClose").addEventListener("click", stopHackScreen);
  document.getElementById("winAlertOk").addEventListener("click", stopHackScreen);

  const panicScreen = document.getElementById("panicScreen");
  document.getElementById("exitPanicBtn").addEventListener("click", () => {
    panicScreen.classList.add("hidden");
  });

  setInterval(() => {
    const hackHidden = document.getElementById("hackScreen").classList.contains("hidden");
    const cartHidden = document.getElementById("cartModal").classList.contains("hidden");
    const box = document.getElementById("toastBox");
    if (hackHidden && cartHidden && box.children.length === 0 && Date.now() - lastUserToastTime >= 25000) {
      const msg = FAKE_TOASTS[Math.floor(Math.random() * FAKE_TOASTS.length)];
      showToast(msg, true);
    }
  }, 30000);

  document.getElementById("bannerAvatar").addEventListener("click", () => {
    playSqueak();
    hamsterClicks += 1;
    if (hamsterClicks === 5) {
      document.getElementById("bannerTitle").textContent = "👑 ХРУМ-ХРУМ, ПОВЕЛИТЕЛЬ ПРОСНУЛСЯ 🐹";
      showToast("Ты разбудил Хомяка Повелителя!");
      unlockAchievement("hamster_wake");
      hamsterClicks = 0;
    }
  });

  document.querySelectorAll(".section-header h2").forEach((h) => {
    h.addEventListener("dblclick", () => {
      showToast("Секретный факт: весь сайт держится на изоленте и console.log");
    });
  });

  document.getElementById("footerCopy").addEventListener("click", () => {
    footerClicks += 1;
    if (footerClicks === 3) {
      showToast("Ачивка «Дочитал до футера»! Промокод на скидку 0%: HOMYAK2026");
      unlockAchievement("footer_reader");
      footerClicks = 0;
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "F12" || (e.ctrlKey && e.shiftKey && e.code === "KeyI")) {
      console.warn("🛑 ХОМЯК-ОХРАННИК: Руки убрал от исходников, всё равно 5 поставишь!");
      showToast(tr("🛑 Руки убрал от инспектора! Хомяк всё видит.", "🛑 Hands off DevTools! Hamster sees everything."));
    }
    if (e.key === "Escape") {

      if (!document.getElementById("hackScreen").classList.contains("hidden")) {
        return;
      }
      const openModals = document.querySelectorAll(".modal-bg:not(.hidden)");
      if (openModals.length > 0) {
        openModals.forEach((m) => m.classList.add("hidden"));
      } else {
        panicScreen.classList.toggle("hidden");
        if (!panicScreen.classList.contains("hidden")) unlockAchievement("panic_esc");
      }
      return;
    }

    if (e.altKey && (e.key.toLowerCase() === "h" || e.code === "KeyH")) {
      e.preventDefault();
      showToast("🚪 Тайная комната хомяка: тут только шелуха от семечек.");
      return;
    }

    if (e.ctrlKey || e.metaKey || e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;
    if (!document.getElementById("artModal").classList.contains("hidden")) {
      if (e.key === "ArrowLeft") { document.getElementById("modalPrevBtn").click(); return; }
      if (e.key === "ArrowRight") { document.getElementById("modalNextBtn").click(); return; }
    }
    if (e.key >= "1" && e.key <= "8") {
      playNote(PIANO_NOTES[Number(e.key) - 1]);
      unlockAchievement("piano_player");
      return;
    }
    if (!e.repeat) {
      let k = e.key.toLowerCase();
      if (e.code === "ArrowUp" || k === "arrowup") k = "up";
      else if (e.code === "ArrowDown" || k === "arrowdown") k = "down";
      else if (e.code === "ArrowLeft" || k === "arrowleft") k = "left";
      else if (e.code === "ArrowRight" || k === "arrowright") k = "right";
      else if (e.code === "KeyB" || k === "b" || k === "и") k = "b";
      else if (e.code === "KeyA" || k === "a" || k === "ф") k = "a";
      konamiBuffer.push(k);
      if (konamiBuffer.length > 10) konamiBuffer.shift();
    }
    if (konamiBuffer.join(",") === KONAMI_CODE.join(",")) {
      getAllPortfolioItems().forEach((item) => { item.likes += 1000; });
      renderPortfolio();
      startSeedRain();
      addCultPoints(20);
      showToast("🕹️ KONAMI CODE! +1000 лайков и благословение Хомяка!");
      unlockAchievement("konami");
      konamiBuffer = [];
      return;
    }
    if (e.key.length !== 1) return;
    keyBuffer = (keyBuffer + e.key.toLowerCase()).slice(-12);
    if (keyBuffer.endsWith("homyak")) {
      getAllPortfolioItems().forEach((item) => {
        item.likes += 100;
      });
      renderPortfolio();
      showToast("🐹 Чит-код HOMYAK: +100 лайков ко всем артам!");
      keyBuffer = "";
    } else if (keyBuffer.endsWith("2007")) {
      document.body.classList.toggle("retro-2007");
      if (document.body.classList.contains("retro-2007")) unlockAchievement("retro_2007");
      keyBuffer = "";
    } else if (keyBuffer.endsWith("flip")) {
      document.body.classList.add("site-flipped");
      showToast("Ой, хомяк задел провод!");
      setTimeout(() => document.body.classList.remove("site-flipped"), 3000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("дождь") || keyBuffer.endsWith("rain")) {
      startSeedRain();
      keyBuffer = "";
    } else if (keyBuffer.endsWith("игра") || keyBuffer.endsWith("game")) {
      startMiniGame();
      keyBuffer = "";
    } else if (keyBuffer.endsWith("matrix") || keyBuffer.endsWith("матрица")) {
      document.documentElement.style.filter = "hue-rotate(90deg) contrast(1.25)";
      showToast("Нео, ты в матрице хомяка");
      setTimeout(() => { document.documentElement.style.filter = ""; }, 5000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("lag") || keyBuffer.endsWith("тормоз")) {
      triggerDialupLag();
      keyBuffer = "";
    } else if (keyBuffer.endsWith("дедлайн")) {
      showToast("⏰ До сдачи диплома осталось 00:04:12! Беги!");
      playSqueak();
      keyBuffer = "";
    } else if (keyBuffer.endsWith("gravity")) {
      document.querySelectorAll(".art-tile").forEach((t, i) => {
        t.style.transition = "transform 0.6s ease";
        t.style.transform = `translateY(35px) rotate(${(i % 2 ? 1 : -1) * 7}deg)`;
      });
      setTimeout(() => {
        document.querySelectorAll(".art-tile").forEach((t) => {
          t.style.transform = "";
          setTimeout(() => { t.style.transition = ""; }, 600);
        });
      }, 3000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("нуар")) {
      document.documentElement.style.filter = "grayscale(1)";
      showToast("Глава 1. Где мои семечки?");
      setTimeout(() => { document.documentElement.style.filter = ""; }, 5000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("australia")) {
      document.querySelectorAll("button").forEach((b) => { b.style.transform = "scaleY(-1)"; });
      setTimeout(() => {
        document.querySelectorAll("button").forEach((b) => { b.style.transform = ""; });
      }, 4000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("comic")) {
      document.body.classList.add("comic-mode");
      setTimeout(() => document.body.classList.remove("comic-mode"), 5000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("босс") || keyBuffer.endsWith("boss")) {
      startBossFight();
      keyBuffer = "";
    } else if (keyBuffer.endsWith("party") || keyBuffer.endsWith("туса")) {
      document.body.classList.add("party-mode");
      showToast("🪩 Дискотека в общаге!");
      unlockAchievement("party_animal");
      setTimeout(() => document.body.classList.remove("party-mode"), 6000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("спать") || keyBuffer.endsWith("sleep")) {
      document.body.classList.add("sleep-blur");
      document.getElementById("coffeeWakeBtn").classList.remove("hidden");
      keyBuffer = "";
    } else if (keyBuffer.endsWith("след") || keyBuffer.endsWith("trail")) {
      trailActive = true;
      showToast("🐹 За курсором теперь бегут хомяки!");
      setTimeout(() => { trailActive = false; }, 7000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("зима") || keyBuffer.endsWith("пельмени")) {
      startPelmeniSnow();
      keyBuffer = "";
    } else if (keyBuffer.endsWith("xray")) {
      document.documentElement.style.filter = "invert(1) hue-rotate(180deg)";
      showToast("🩻 Режим рентгена!");
      setTimeout(() => { document.documentElement.style.filter = ""; }, 5000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("битый")) {
      spawnDeadPixels();
      keyBuffer = "";
    } else if (keyBuffer.endsWith("clippy") || keyBuffer.endsWith("помощь")) {
      document.getElementById("clippyBox").classList.remove("hidden");
      keyBuffer = "";
    } else if (keyBuffer.endsWith("шар") || keyBuffer.endsWith("судьба")) {
      showToast(MAGIC_BALL[Math.floor(Math.random() * MAGIC_BALL.length)]);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("кликер")) {
      document.getElementById("clickerBox").classList.remove("hidden");
      keyBuffer = "";
    } else if (keyBuffer.endsWith("agent")) {
      document.body.classList.add("agent-mode");
      document.getElementById("radarBadge").classList.remove("hidden");
      showToast("🕶️ Режим секретного агента на 6 секунд");
      setTimeout(() => {
        document.body.classList.remove("agent-mode");
        document.getElementById("radarBadge").classList.add("hidden");
      }, 6000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("vhs")) {
      document.body.classList.add("vhs-mode");
      document.getElementById("vhsBadge").classList.remove("hidden");
      setTimeout(() => {
        document.body.classList.remove("vhs-mode");
        document.getElementById("vhsBadge").classList.add("hidden");
      }, 6000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("удача")) {
      showToast(LUCK_PREDS[Math.floor(Math.random() * LUCK_PREDS.length)]);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("лазер") || keyBuffer.endsWith("laser")) {
      laserActive = true;
      document.getElementById("laserDot").classList.remove("hidden");
      showToast("🔴 Кошачий режим: лови лазер!");
      setTimeout(() => {
        laserActive = false;
        document.getElementById("laserDot").classList.add("hidden");
      }, 7000);
      keyBuffer = "";
    } else if (keyBuffer.endsWith("speedrun") || keyBuffer.endsWith("спидран")) {
      const sec = ((Date.now() - siteStartTime) / 1000).toFixed(1);
      showToast(`⏱️ Твой спидран по сайту: ${sec} сек!`);
      keyBuffer = "";
    }
  });

  document.addEventListener("click", (e) => {
    const tabBtn = e.target.closest("[data-tab]");
    if (tabBtn) {
      e.preventDefault();
      switchTab(tabBtn.dataset.tab);
    }
  });

  document.getElementById("burgerBtn").addEventListener("click", () => {
    document.getElementById("mainNav").classList.toggle("open");
  });

  document.getElementById("portfolioFilters").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-filter]");
    if (!btn) return;
    currentPortfolioFilter = btn.dataset.filter;
    document.querySelectorAll("#portfolioFilters .filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderPortfolio();
  });

  document.getElementById("portfolioSearch").addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderPortfolio();
  });

  document.getElementById("portfolioSort").addEventListener("change", (e) => {
    currentPortfolioSort = e.target.value;
    renderPortfolio();
  });

  document.getElementById("portfolioGrid").addEventListener("click", (e) => {
    if (e.target.closest("[data-secret-art]")) {
      showToast("🐹 Секретный арт: Хомяк съел твой диплом. Цена: бесценно.");
      return;
    }
    const tile = e.target.closest("[data-art-id]");
    if (tile) openArtModal(tile.dataset.artId);
  });

  document.getElementById("modalLikeBtn").addEventListener("click", () => {
    if (!activeArtId) return;
    playSqueak();
    likeSpamCount += 1;
    clearTimeout(likeSpamTimer);
    likeSpamTimer = setTimeout(() => { likeSpamCount = 0; }, 1800);
    if (likeSpamCount >= 6) {
      likeSpamCount = 0;
      triggerShake();
    }
    if (likedIds.includes(activeArtId)) {
      likedIds = likedIds.filter((id) => id !== activeArtId);
    } else {
      likedIds.push(activeArtId);
    }
    localStorage.setItem("hp_likes", JSON.stringify(likedIds));
    openArtModal(activeArtId);
    renderPortfolio();
  });

  document.getElementById("modalOrderBtn").addEventListener("click", () => {
    const item = getAllPortfolioItems().find((x) => x.id === activeArtId);
    document.getElementById("artModal").classList.add("hidden");
    switchTab("chat");
    if (item) {
      document.getElementById("chatInput").value = `Хочу арт примерно как «${item.title}». Сколько выйдет?`;
      document.getElementById("chatInput").focus();
    }
  });

  document.getElementById("closeArtModal").addEventListener("click", () => {
    document.getElementById("artModal").classList.add("hidden");
  });

  document.getElementById("shopFilters").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-shop-filter]");
    if (!btn) return;
    currentShopFilter = btn.dataset.shopFilter;
    document.querySelectorAll("#shopFilters .filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderShop();
  });

  document.getElementById("shopSearch").addEventListener("input", (e) => {
    shopSearchQuery = e.target.value;
    renderShop();
  });

  document.getElementById("shopSort").addEventListener("change", (e) => {
    currentShopSort = e.target.value;
    renderShop();
  });

  document.getElementById("shopGrid").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-shop-id]");
    if (!btn) return;
    const item = SHOP_ITEMS.find((x) => x.id === btn.dataset.shopId);
    if (!item) return;

    if (item.type === "commission") {
      switchTab("chat");
      document.getElementById("chatInput").value = `Привет, интересует «${item.title}» (${item.priceLabel}).`;
      document.getElementById("chatInput").focus();
    } else {
      addToCart(item.id);
    }
  });

  document.getElementById("openCartBtn").addEventListener("click", () => {
    discountRunBtn.style.transform = "translate(0, 0)";
    document.getElementById("cartModal").classList.remove("hidden");
    if (cart.length === 0) {
      emptyCartOpens += 1;
      if (emptyCartOpens === 5) {
        showToast("Открываешь пустую корзину 5-й раз... Хомяк сочувствует твоей стипендии");
        emptyCartOpens = 0;
      }
    }
  });

  document.getElementById("closeCartBtn").addEventListener("click", () => {
    discountRunBtn.style.transform = "translate(0, 0)";
    document.getElementById("cartModal").classList.add("hidden");
  });

  document.getElementById("cartList").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cart-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.cartAction;
    const entry = cart.find((x) => x.id === id);
    if (!entry) return;

    if (action === "plus") {
      if (entry.qty >= 99) {
        showToast(tr("Больше 99 штук в одну клетку не влезет!", "Max 99 items per hamster cage!"));
        return;
      }
      entry.qty += 1;
      if (entry.qty > 10) showToast(tr("Куда тебе столько, ты их перепродавать на Авито собрался?", "Why so many? Reselling on eBay?"));
    }
    if (action === "minus") entry.qty -= 1;
    if (action === "remove" || entry.qty <= 0) {
      cart = cart.filter((x) => x.id !== id);
    }
    saveCart();
  });

  document.getElementById("applyPromoBtn").addEventListener("click", () => {
    const code = document.getElementById("promoInput").value.trim().toUpperCase();
    const statusEl = document.getElementById("promoStatus");
    if (code === "DOBROTA") {
      promoMultiplier = 1.1;
      statusEl.textContent = tr("Промокод DOBROTA: +10% налог на доброту хомяка!", "Promo DOBROTA: +10% hamster kindness tax!");
      statusEl.classList.remove("hidden");
      renderCart();
      showToast(tr("💖 Промокод DOBROTA применён: цена выросла на 10%!", "💖 DOBROTA applied: price increased by 10%!"));
    } else if (code === "SKIDKA_ZERO" || code === "HOMYAK2026") {
      promoMultiplier = 1;
      renderCart();
      statusEl.textContent = "Промокод активен: скидка 0% (хомяк не торгуется)";
      statusEl.classList.remove("hidden");
      showToast("Промокод применён! Скидка честно составила 0%");
    } else if (!code) {
      showToast("Сначала введи промокод");
    } else {
      showToast("Такого промокода нет. Поищи в пасхалках!");
    }
  });

  document.getElementById("checkoutBtn").addEventListener("click", () => {
    if (cart.length === 0) {
      showToast(tr("Сначала добавь что-нибудь в корзину!", "Add something to cart first!"));
      return;
    }
    let subtotal = 0;
    const names = [];
    cart.forEach((entry) => {
      const p = SHOP_ITEMS.find((x) => x.id === entry.id);
      if (p) {
        subtotal += p.price * entry.qty;
        names.push(`${p.title} ×${entry.qty}`);
      }
    });
    const fullTotal = getCartFinalTotal(subtotal, subtotal >= 6000 ? 0 : 350);
    const total = isMortgage ? Math.max(1, Math.round(fullTotal / 360)) : fullTotal;
    const customer = document.getElementById("orderNameInput").value.trim() || (currentUser ? currentUser.name : tr("Аноним из общаги", "Dorm Anon"));
    const address = document.getElementById("orderAddressInput").value.trim() || "Самовывоз из клетки";
    pendingOrderSummary = {
      title: names.join(", "),
      customer,
      address,
      total,
      date: new Date().toLocaleDateString("ru-RU")
    };
    document.getElementById("cartModal").classList.add("hidden");
    openQrModal(total, isMortgage ? tr("Ипотека на 30 лет (1-й взнос)", "30-Year Mortgage (1st payment)") : tr("Лут из магазина", "Shop Loot"));
  });

  document.querySelectorAll(".role-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      chatRole = btn.dataset.role;
      document.querySelectorAll(".role-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      const createBtn = document.getElementById("createOrderBtn");
      const hint = document.getElementById("roleHint");
      if (chatRole === "artist") {
        createBtn.classList.remove("hidden");
        hint.textContent = tr("Режим мастера: можно выписывать счета.", "Artist mode: you can issue invoices.");
      } else {
        createBtn.classList.add("hidden");
        hint.textContent = tr("Вы пишете от лица заказчика.", "You are writing as a client.");
      }
    });
  });

  document.querySelectorAll(".quick-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("chatInput").value = btn.dataset.msg;
      document.getElementById("chatInput").focus();
    });
  });

  document.getElementById("chatForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const now = Date.now();
    if (now - lastChatSubmitTime < 350) return;
    const input = document.getElementById("chatInput");
    const text = input.value.trim().slice(0, 400);
    if (!text) {
      showToast(tr("Пустое сообщение хомяк не читает!", "Hamster ignores empty messages!"));
      return;
    }
    lastChatSubmitTime = now;

    messages.push({
      type: "text",
      sender: chatRole,
      time: getNowTime(),
      text: text
    });
    input.value = "";
    saveChat();

    const lower = text.toLowerCase();

    if (lower.includes("windows") || lower.includes("bsod")) {
      triggerBsod();
      return;
    }

    if (lower === "босс" || lower === "boss") {
      startBossFight();
      return;
    }

    if (lower.includes("sudo") || lower.includes("взлом")) {
      runHackScreen();
      messages.push({
        type: "text",
        sender: "artist",
        time: getNowTime(),
        text: "Попытка взлома зафиксирована. Хомяк уже выехал."
      });
      saveChat();
      return;
    }

    if (lower.includes("расскажи анекдот")) {
      const typingEl = document.getElementById("chatTyping");
      typingEl.classList.remove("hidden");
      setTimeout(() => {
        typingEl.classList.add("hidden");
        messages.push({
          type: "text",
          sender: "artist",
          time: getNowTime(),
          text: "Забыл."
        });
        saveChat();
      }, 3500);
      return;
    }

    if (chatRole === "buyer") {
      setTimeout(() => {
        messages.push({
          type: "text",
          sender: "artist",
          time: getNowTime(),
          text: getMemeReply(text)
        });
        saveChat();
      }, 450);
    }
  });

  document.getElementById("clearChatBtn").addEventListener("click", () => {
    clearChatCount += 1;
    if (clearChatCount % 3 === 0 && !confirm("Докажи, что ты не робот: хомяк крутой?")) {
      return;
    }
    messages = [
      {
        type: "text",
        sender: "artist",
        time: getNowTime(),
        text: "Все улики уничтожены. Начинаем с чистого листа."
      }
    ];
    saveChat();
  });

  document.getElementById("createOrderBtn").addEventListener("click", () => {
    document.getElementById("orderFormModal").classList.remove("hidden");
  });

  document.getElementById("closeOrderFormModal").addEventListener("click", () => {
    document.getElementById("orderFormModal").classList.add("hidden");
  });

  document.getElementById("orderCreateForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("orderTitleInput").value.trim().slice(0, 80);
    const price = Math.round(Number(document.getElementById("orderPriceInput").value));
    const days = Math.round(Number(document.getElementById("orderDaysInput").value));
    const note = document.getElementById("orderNoteInput").value.trim().slice(0, 200);
    if (!title) {
      showToast(tr("Введи название заказа!", "Enter order title!"));
      return;
    }
    if (!Number.isFinite(price) || price < 100 || price > 1000000) {
      showToast(tr("Цена должна быть от 100 до 1 000 000 ₽", "Price must be between 100 and 1,000,000 ₽"));
      return;
    }
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      showToast(tr("Срок должен быть от 1 до 365 дней", "Turnaround must be 1 to 365 days"));
      return;
    }

    messages.push({
      type: "order",
      orderId: "ord-" + Date.now(),
      title: title,
      price: price,
      days: days,
      note: note,
      paid: false
    });
    saveChat();
    document.getElementById("orderFormModal").classList.add("hidden");
    e.target.reset();
  });

  document.getElementById("chatMessages").addEventListener("click", (e) => {
    const payBtn = e.target.closest("[data-pay-order]");
    if (!payBtn) return;
    const order = messages.find((m) => m.orderId === payBtn.dataset.payOrder);
    if (order) {
      openQrModal(order.price, order.title, order.orderId);
    }
  });

  document.getElementById("closeQrModal").addEventListener("click", () => {
    document.getElementById("qrModal").classList.add("hidden");
  });

  document.getElementById("confirmPayBtn").addEventListener("click", () => {
    if (isProcessingPay) return;
    if (!swearHonest) {
      swearHonest = true;
      document.getElementById("confirmPayBtn").textContent = tr("Мамой клянусь, перевёл!", "I swear I paid!");
      showToast("Подозрительно... Точно перевёл?");
      return;
    }

    if (pendingPayOrderId) {
      const order = messages.find((m) => m.orderId === pendingPayOrderId);
      if (order) {
        order.paid = true;
        ordersHistory.unshift({
          title: order.title,
          customer: "Заказ из чата",
          address: "Онлайн-выдача",
          total: order.price,
          date: new Date().toLocaleDateString("ru-RU")
        });
        localStorage.setItem("hp_orders", JSON.stringify(ordersHistory));
        renderOrdersHistory();
      }
      saveChat();
    } else {
      if (pendingOrderSummary) {
        ordersHistory.unshift(pendingOrderSummary);
        localStorage.setItem("hp_orders", JSON.stringify(ordersHistory));
        renderOrdersHistory();
      }
      cart = [];
      saveCart();
      addCultPoints(15);
      showToast("Деньги ушли на семечки хомяку! Заказ сохранён в истории 🐹");
      unlockAchievement("first_order");
    }
    isProcessingPay = true;
    pendingPayOrderId = null;
    pendingOrderSummary = null;
    document.getElementById("qrModal").classList.add("hidden");
    setTimeout(() => { isProcessingPay = false; }, 300);
  });
});
