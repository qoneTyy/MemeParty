const { Client, Account, Databases, ID, Query } = Appwrite;

const APPWRITE_ENDPOINT = "https://" + "fra.cloud.appwrite.io/v1";
const APPWRITE_PROJECT  = "6b309ea50015c407606e";
const DB_ID             = "6b30a17b002621413ae5";
const COL_PROFILES      = "6b30a18d001e5d40f47d";
const COL_INVENTORY     = "6b30a3d80008289e03aa";
const COL_EVENTS        = "6b30a55f001bdee05e20";

const START_COINS       = 20;

const client = new Client()
  .setEndpoint(APPWRITE_ENDPOINT)
  .setProject(APPWRITE_PROJECT);

const account = new Account(client);
const databases = new Databases(client);

let ASSETS = { situations: [], base_memes: [], unlockable_memes: [], card_backs: [] };
let PROFILE = null;
let INVENTORY = [];
let invSubtab = "meme";
let isRegisterMode = false;

const RARITY_COLORS = { common: "#adb5bd", rare: "#ffb703", epic: "#9d4edd", legendary: "#ef233c" };
const CASES = [
  { id: "meme_basic", title: "Мем-Кейс: Базовый", cat: "meme", cost: 100, curr: "coins", elite: false },
  { id: "meme_elite", title: "Мем-Кейс: Элитный (x2 шанс)", cat: "meme", cost: 300, curr: "coins", elite: true },
  { id: "back_style", title: "Кейс Рубашек: Стиль", cat: "card_back", cost: 150, curr: "coins", elite: false },
  { id: "back_royal", title: "Кейс Рубашек: Королевский", cat: "card_back", cost: 450, curr: "coins", elite: true }
];

fetch("assets.json").then(r => r.json()).then(data => { ASSETS = data; });

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function setAuthMode(registerMode) {
  isRegisterMode = registerMode;
  const tabLogin = document.getElementById("tab-auth-login");
  const tabReg = document.getElementById("tab-auth-reg");
  const loginInput = document.getElementById("auth-login");
  const passInput = document.getElementById("auth-pass");
  const submitBtn = document.getElementById("btn-auth-submit");
  const msg = document.getElementById("auth-msg");

  tabLogin.classList.toggle("active", !registerMode);
  tabReg.classList.toggle("active", registerMode);
  loginInput.classList.toggle("hidden", !registerMode);
  passInput.autocomplete = registerMode ? "new-password" : "current-password";
  submitBtn.textContent = registerMode ? "СОЗДАТЬ АККАУНТ" : "ВОЙТИ В ИГРУ";
  submitBtn.className = registerMode ? "btn btn-success btn-lg" : "btn btn-primary btn-lg";
  msg.textContent = "";
  document.getElementById("btn-resend-verif").classList.add("hidden");
}

document.getElementById("tab-auth-login").onclick = () => setAuthMode(false);
document.getElementById("tab-auth-reg").onclick = () => setAuthMode(true);

async function ensureProfileAndEnter(user, fallbackLogin = "") {
  const displayName = user.name || fallbackLogin || (user.email ? user.email.split("@")[0] : "Игрок");
  try {
    await databases.getDocument(DB_ID, COL_PROFILES, user.$id);
  } catch (_) {
    await databases.createDocument(DB_ID, COL_PROFILES, user.$id, {
      username: displayName,
      coins: START_COINS,
      gems: 0,
      equipped_card_back: "default"
    });
  }

  await loadUserData();
  document.getElementById("auth-msg").textContent = "";
  showScreen("screen-menu");
  renderShop();
}

function showUnverifiedNotice(userEmail) {
  const msg = document.getElementById("auth-msg");
  const btnResend = document.getElementById("btn-resend-verif");
  const redirectUrl = window.location.origin + window.location.pathname;

  msg.style.color = "#ffd166";
  msg.textContent = "Ваша почта ещё не подтверждена! Откройте письмо и перейдите по ссылке.";
  btnResend.classList.remove("hidden");
  btnResend.onclick = async () => {
    btnResend.disabled = true;
    try {
      await account.createVerification(redirectUrl);
      msg.style.color = "#06d6a0";
      msg.textContent = "Письмо отправлено повторно на " + userEmail + "!";
    } catch (e) {
      msg.style.color = "#ffd166";
      msg.textContent = "Ошибка отправки: " + (e.message || e);
    } finally {
      btnResend.disabled = false;
    }
  };
}

async function initAppAuth() {
  const params = new URLSearchParams(window.location.search);
  const userId = params.get("userId");
  const secret = params.get("secret");
  const msg = document.getElementById("auth-msg");

  if (userId && secret) {
    setAuthMode(false);
    msg.style.color = "#ffd166";
    msg.textContent = "Подтверждаем вашу почту...";
    try {
      await account.updateVerification(userId, secret);
      msg.style.color = "#06d6a0";
      msg.textContent = "Почта успешно подтверждена! Входим в игру...";
    } catch (err) {
      msg.textContent = "Ошибка подтверждения: " + (err.message || err);
    } finally {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  try {
    const user = await account.get();
    if (!user.emailVerification) {
      showUnverifiedNotice(user.email);
      return;
    }
    await ensureProfileAndEnter(user);
  } catch (_) {
    // Активной сессии нет — остаёмся на экране входа
  }
}
initAppAuth();

async function handleAuth() {
  const email = document.getElementById("auth-email").value.trim();
  const login = document.getElementById("auth-login").value.trim();
  const password = document.getElementById("auth-pass").value;
  const msg = document.getElementById("auth-msg");
  const submitBtn = document.getElementById("btn-auth-submit");
  const btnResend = document.getElementById("btn-resend-verif");

  msg.style.color = "#ffd166";
  btnResend.classList.add("hidden");

  if (!email.includes("@") || !email.includes(".")) {
    msg.textContent = "Введите корректную электронную почту";
    return;
  }
  if (isRegisterMode && login.length < 3) {
    msg.textContent = "Для регистрации укажите игровой никнейм (от 3 символов)";
    return;
  }
  if (password.length < 8) {
    msg.textContent = "Пароль должен быть не короче 8 символов";
    return;
  }

  submitBtn.disabled = true;
  msg.textContent = "Подключение к облаку...";

  const redirectUrl = window.location.origin + window.location.pathname;

  try {
    try { await account.deleteSession("current"); } catch (_) {}

    if (isRegisterMode) {
      await account.create(ID.unique(), email, password, login);
      await account.createEmailPasswordSession(email, password);
      await account.createVerification(redirectUrl);
      try { await account.deleteSession("current"); } catch (_) {}

      setAuthMode(false);
      msg.style.color = "#06d6a0";
      msg.textContent = "Аккаунт создан! Мы отправили письмо на " + email + ". Перейдите по ссылке в письме (проверьте Спам), затем войдите.";
      return;
    }

    await account.createEmailPasswordSession(email, password);
    const user = await account.get();

    if (!user.emailVerification) {
      showUnverifiedNotice(email);
      return;
    }

    await ensureProfileAndEnter(user, login);
  } catch (err) {
    msg.textContent = "Ошибка: " + (err.message || err);
  } finally {
    submitBtn.disabled = false;
  }
}

document.getElementById("btn-auth-submit").onclick = () => handleAuth();
document.getElementById("btn-logout").onclick = async () => {
  try { await account.deleteSession("current"); } catch (_) {}
  stopRoomSync();
  if (unsubscribeRoom) { unsubscribeRoom(); unsubscribeRoom = null; }
  currentRoomCode = "";
  showScreen("screen-auth");
};
async function loadUserData() {
  const user = await account.get();
  if (!user) return;
  const prof = await databases.getDocument(DB_ID, COL_PROFILES, user.$id);
  const invRes = await databases.listDocuments(DB_ID, COL_INVENTORY, [
    Query.equal("user_id", user.$id),
    Query.limit(500)
  ]);
  PROFILE = prof;
  INVENTORY = invRes.documents || [];
  document.getElementById("hud-username").textContent = PROFILE.username;
  document.getElementById("hud-coins").textContent = PROFILE.coins;
  document.getElementById("hud-gems").textContent = PROFILE.gems;
}

document.querySelectorAll(".dock-btn[data-tab]").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".dock-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.dataset.tab;
    document.getElementById(`tab-${tab}`).classList.add("active");
    if (tab === "inventory") renderInventory();
    if (tab === "shop") renderShop();
  };
});

document.getElementById("sub-memes").onclick = (e) => {
  invSubtab = "meme";
  document.querySelectorAll(".seg-btn").forEach(b => b.classList.remove("active"));
  e.target.classList.add("active");
  renderInventory();
};
document.getElementById("sub-backs").onclick = (e) => {
  invSubtab = "card_back";
  document.querySelectorAll(".seg-btn").forEach(b => b.classList.remove("active"));
  e.target.classList.add("active");
  renderInventory();
};

document.getElementById("btn-equip-default").onclick = async () => {
  await databases.updateDocument(DB_ID, COL_PROFILES, PROFILE.$id, { equipped_card_back: "default" });
  await loadUserData();
  renderInventory();
};

function findItemUrl(itemId, cat) {
  const list = cat === "meme" ? [...ASSETS.unlockable_memes, ...ASSETS.base_memes] : ASSETS.card_backs;
  const found = list.find(i => i.id === itemId);
  return found ? found.url : "";
}

function renderInventory() {
  const grid = document.getElementById("inventory-grid");
  const backCtrl = document.getElementById("backs-controls");
  grid.innerHTML = "";
  backCtrl.classList.toggle("hidden", invSubtab !== "card_back");
  if (invSubtab === "card_back") {
    document.getElementById("current-back-label").textContent = `Надета: ${PROFILE.equipped_card_back} `;
  }

  const items = INVENTORY.filter(i => i.category === invSubtab);
  if (items.length === 0) {
    grid.innerHTML = `<p class="hint">Пусто — откройте кейс в магазине!</p>`;
    return;
  }

  items.forEach(item => {
    const slot = document.createElement("div");
    slot.style.cssText = "display:flex; flex-direction:column; align-items:center; gap:8px;";
    const card = document.createElement("div");
    card.className = `meme-card rarity-${item.rarity}`;
    const url = findItemUrl(item.item_id, invSubtab);
    if (url) card.innerHTML = `<img src="${url}" />`;

    const lbl = document.createElement("span");
    lbl.style.color = RARITY_COLORS[item.rarity] || "#fff";
    lbl.style.fontWeight = "700";
    lbl.textContent = `[${item.rarity.toUpperCase()}]`;

    slot.append(card, lbl);
    if (invSubtab === "card_back") {
      const btn = document.createElement("button");
      const isEq = PROFILE.equipped_card_back === item.item_id;
      btn.className = "btn btn-primary btn-sm";
      btn.textContent = isEq ? "Надето" : "Надеть";
      btn.disabled = isEq;
      btn.onclick = async () => {
        await databases.updateDocument(DB_ID, COL_PROFILES, PROFILE.$id, { equipped_card_back: item.item_id });
        await loadUserData();
        renderInventory();
      };
      slot.appendChild(btn);
    }
    grid.appendChild(slot);
  });
}
function renderShop() {
  const list = document.getElementById("cases-list");
  list.innerHTML = "";
  CASES.forEach(c => {
    const el = document.createElement("div");
    el.className = "case-card";
    el.innerHTML = `<h3>${c.title}</h3>`;
    const btn = document.createElement("button");
    btn.className = "btn btn-success";
    btn.textContent = `Открыть (${c.cost} монет)`;
    btn.onclick = () => triggerOpenCase(c);
    el.appendChild(btn);
    list.appendChild(el);
  });
}

function rollLoot(caseObj) {
  const pool = caseObj.cat === "meme" ? ASSETS.unlockable_memes : ASSETS.card_backs;
  if (!pool || pool.length === 0) return null;

  let weights = caseObj.cat === "meme"
    ? (caseObj.elite ? { epic: 65, legendary: 25, rare: 10 } : { epic: 75, legendary: 20, rare: 5 })
    : (caseObj.elite ? { common: 65, rare: 25, epic: 8, legendary: 2 } : { common: 82, rare: 14.5, epic: 2.8, legendary: 0.7 });

  const r = Math.random() * 100;
  let acc = 0, chosenRarity = "epic";
  for (const [rar, w] of Object.entries(weights)) {
    acc += w;
    if (r <= acc) { chosenRarity = rar; break; }
  }
  const subPool = pool.filter(i => i.rarity === chosenRarity);
  const finalPool = subPool.length > 0 ? subPool : pool;
  return finalPool[Math.floor(Math.random() * finalPool.length)];
}

async function triggerOpenCase(caseObj) {
  const status = document.getElementById("shop-status");
  const won = rollLoot(caseObj);
  if (!won) { status.textContent = "Нет загруженных картинок в этой категории"; return; }
  if (PROFILE.coins < caseObj.cost) { status.textContent = "Недостаточно монет!"; return; }

  status.textContent = "Открываем кейс...";
  try {
    const isDuplicate = INVENTORY.some(i => i.item_id === won.id && i.category === caseObj.cat);
    const refundCoins = isDuplicate ? Math.floor(caseObj.cost * 0.5) : 0;
    const newCoins = PROFILE.coins - caseObj.cost + refundCoins;

    await databases.updateDocument(DB_ID, COL_PROFILES, PROFILE.$id, { coins: newCoins });

    if (!isDuplicate) {
      await databases.createDocument(DB_ID, COL_INVENTORY, ID.unique(), {
        user_id: PROFILE.$id,
        item_id: won.id,
        category: caseObj.cat,
        rarity: won.rarity
      });
    }

    await loadUserData();
    status.textContent = "";
    playRouletteAnimation(caseObj.cat, won, { is_duplicate: isDuplicate, refund_coins: refundCoins });
  } catch (err) {
    status.textContent = "Ошибка: " + (err.message || err);
  }
}

function playRouletteAnimation(cat, wonItem, rpcRes) {
  const modal = document.getElementById("roulette-modal");
  const viewport = document.getElementById("roulette-viewport");
  const strip = document.getElementById("roulette-strip");
  const showcase = document.getElementById("roulette-showcase");
  const header = document.getElementById("roulette-header");
  const resLbl = document.getElementById("roulette-result");
  const closeBtn = document.getElementById("btn-close-roulette");

  modal.classList.remove("hidden");
  viewport.classList.remove("hidden");
  showcase.classList.add("hidden");
  closeBtn.classList.add("hidden");
  header.textContent = "ОТКРЫТИЕ КЕЙСА...";
  resLbl.textContent = "Крутим рулетку...";
  strip.style.transition = "none";
  strip.style.transform = "translate3d(0px, 0px, 0px)";
  strip.innerHTML = "";

  const pool = cat === "meme" ? ASSETS.unlockable_memes : ASSETS.card_backs;
  const winIdx = 24;
  const frag = document.createDocumentFragment();

  for (let i = 0; i < 29; i++) {
    const it = i === winIdx ? wonItem : pool[Math.floor(Math.random() * pool.length)];
    const div = document.createElement("div");
    div.className = "roulette-item";
    div.style.borderBottomColor = RARITY_COLORS[it.rarity] || "#fff";
    const thumbUrl = `data/thumbs/${it.id}.jpg`;
    div.innerHTML = `<img src="${thumbUrl}" onerror="this.src='${it.url}'" /><span style="color:${RARITY_COLORS[it.rarity]};font-size:12px;font-weight:700">[${it.rarity.toUpperCase()}]</span>`;
    frag.appendChild(div);
  }
  strip.appendChild(frag);

  const cardStep = 150;
  const offset = (Math.random() - 0.5) * 70;
  const targetX = -(winIdx * cardStep + 70 - viewport.clientWidth / 2 + offset);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      strip.style.transition = "transform 4.2s cubic-bezier(0.12, 0.85, 0.22, 1)";
      strip.style.transform = `translate3d(${targetX}px, 0px, 0px)`;
    });
  });

  setTimeout(() => {
    viewport.classList.add("hidden");
    strip.innerHTML = "";
    showcase.classList.remove("hidden");
    showcase.innerHTML = `<div class="meme-card rarity-${wonItem.rarity}" style="margin:auto"><img src="${wonItem.url}" /></div>`;
    header.textContent = "ВАШ ВЫИГРЫШ:";
    resLbl.style.color = RARITY_COLORS[wonItem.rarity];
    resLbl.textContent = rpcRes.is_duplicate
      ? `ДУБЛИКАТ [${wonItem.rarity.toUpperCase()}] (+${rpcRes.refund_coins} монет компенсации)`
      : `[${wonItem.rarity.toUpperCase()}]`;
    closeBtn.classList.remove("hidden");
  }, 4600);
}

document.getElementById("btn-close-roulette").onclick = () => {
  document.getElementById("roulette-modal").classList.add("hidden");
};
async function handleClientMessage(msg) {
  if (msg.type === "LOBBY") {
    roomPlayers = msg.players;
    renderLobbyPlayers(isHost ? "host-players-list" : "join-players-list");
  } else if (msg.type === "NEW_ROUND") {
    showScreen("screen-table");
    roomPlayers = msg.players;
    if (!isHost) curRound = msg.round;
    updateScoreboard();
    phase = "SUBMIT";
    hasActed = false;
    document.getElementById("btn-next-round").classList.add("hidden");
    document.getElementById("btn-restart-match").classList.add("hidden");
    document.getElementById("situation-text").textContent = msg.sit;
    document.getElementById("table-phase").textContent = `Раунд ${msg.round} из ${msg.max} — Выберите мем!`;
    document.getElementById("table-cards-zone").innerHTML = "";
    if (msg.hands && msg.hands[myPeerId]) {
      myHand = msg.hands[myPeerId];
      renderHand();
    }
  } else if (msg.type === "FACEDOWN") {
    if (phase !== "SUBMIT") return;
    if (msg.round && msg.round !== curRound) return;
    const zone = document.getElementById("table-cards-zone");
    zone.innerHTML = "";
    const backsList = msg.backs || (msg.backId ? [msg.backId] : []);
    backsList.forEach(backId => {
      const c = document.createElement("div");
      c.className = "meme-card card-back";
      const backUrl = findItemUrl(backId, "card_back");
      if (backUrl) c.innerHTML = `<img src="${backUrl}" />`;
      zone.appendChild(c);
    });
  } else if (msg.type === "REVEAL") {
    if (msg.round && msg.round !== curRound) return;
    phase = "VOTE";
    hasActed = false;
    document.getElementById("table-phase").textContent = "Голосование! Нажмите на самый смешной мем (не свой)";
    const zone = document.getElementById("table-cards-zone");
    zone.innerHTML = "";
    msg.cards.forEach(([ownerId, memeId]) => {
      const c = createMemeCardEl(memeId);
      c.onclick = () => {
        if (phase !== "VOTE" || hasActed) return;
        if (ownerId === myPeerId) {
          document.getElementById("table-phase").textContent = "За свою карту голосовать нельзя!";
          return;
        }
        hasActed = true;
        document.getElementById("table-phase").textContent = "Голос принят! Ждём остальных...";
        sendMsg({ type: "VOTE", targetId: ownerId });
      };
      zone.appendChild(c);
    });
  } else if (msg.type === "ROUND_WIN") {
    if (msg.round && msg.round !== curRound) return;
    phase = "RESULT";
    roomPlayers = msg.players;
    updateScoreboard();
    document.getElementById("table-phase").textContent = `Победитель раунда: ${roomPlayers[msg.winId].name} (+1 очко)!`;
    if (isHost) document.getElementById("btn-next-round").classList.remove("hidden");
  } else if (msg.type === "GAME_OVER") {
    phase = "OVER";
    document.getElementById("btn-next-round").classList.add("hidden");
    if (isHost) document.getElementById("btn-restart-match").classList.remove("hidden");

    const myPrize = msg.rewards[myPeerId] || 0;
    if (myPrize > 0) {
      await databases.updateDocument(DB_ID, COL_PROFILES, PROFILE.$id, {
        coins: PROFILE.coins + myPrize
      });
      await loadUserData();
    }
    const champName = msg.ranking[0] ? msg.ranking[0].name : "Игрок";
    document.getElementById("table-phase").textContent = myPrize > 0
      ? `ФИНАЛ! Чемпион: ${champName} | Ваша награда: +${myPrize} монет!`
      : `ФИНАЛ! Чемпион: ${champName}`;
    document.getElementById("table-scoreboard").innerHTML = "<strong>ИТОГИ:</strong><br>" +
      msg.ranking.map((p, i) => `${i + 1}. ${p.name}: ${p.score} очк. ${msg.rewards[p.id] ? `(+${msg.rewards[p.id]} м.)` : ""}`).join("<br>");
  }
}

function createMemeCardEl(memeId) {
  const all = [...ASSETS.base_memes, ...ASSETS.unlockable_memes];
  const info = all.find(m => m.id === memeId) || { url: "", rarity: "common" };
  const div = document.createElement("div");
  div.className = `meme-card rarity-${info.rarity}`;
  div.innerHTML = `<img src="${info.url}" />`;
  return div;
}

function renderHand() {
  const zone = document.getElementById("player-hand-zone");
  zone.innerHTML = "";
  myHand.forEach((memeId, idx) => {
    const c = createMemeCardEl(memeId);
    c.onclick = () => {
      if (phase !== "SUBMIT" || hasActed) return;
      hasActed = true;
      myHand.splice(idx, 1);
      renderHand();
      document.getElementById("table-phase").textContent = "Карта сброшена! Ждём остальных...";
      sendMsg({ type: "SUBMIT", memeId });
    };
    zone.appendChild(c);
  });
}

function updateScoreboard() {
  document.getElementById("table-scoreboard").innerHTML = "<strong>СЧЁТ:</strong><br>" +
    Object.values(roomPlayers).map(p => `${p.name}: ${p.score}`).join("<br>");
}
