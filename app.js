// ВСТАВЬТЕ ВАШИ КЛЮЧИ ИЗ SUPABASE (Project Settings -> API)
const SUPABASE_URL = "https://elqyusbezthskgvkwips.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVscXl1c2JlenRoc2tndmt3aXBzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgzMTAyNzMsImV4cCI6MjExMzg4NjI3M30.6mgoBBQbJnCG6x70OhDLVoL3JmGfmf_T_pFuNMaNm0o";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    flowType: "implicit",
    detectSessionInUrl: false,
    persistSession: false,
    lock: (_name, _acquireTimeout, fn) => fn()
  }
});



let ASSETS = { situations: [], base_memes: [], unlockable_memes: [], card_backs: [] };
let PROFILE = null;
let INVENTORY = [];
let invSubtab = "meme";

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

async function handleAuth(isRegister) {
  const login = document.getElementById("auth-login").value.trim();
  const password = document.getElementById("auth-pass").value;
  const msg = document.getElementById("auth-msg");
  if (login.length < 3 || password.length < 6) {
    msg.textContent = "Логин от 3 символов, пароль от 6 символов";
    return;
  }
  msg.textContent = "Подключение к облаку...";
  const fakeEmail = `${login.toLowerCase()}@gmail.com`;

  try {
    const res = isRegister
      ? await sb.auth.signUp({ email: fakeEmail, password, options: { data: { username: login } } })
      : await sb.auth.signInWithPassword({ email: fakeEmail, password });

    if (res.error) {
      msg.textContent = "Ошибка: " + res.error.message;
      return;
    }
    await loadUserData();
    showScreen("screen-menu");
    renderShop();
  } catch (err) {
    msg.textContent = "Сбой сети: " + err.message;
  }
}

document.getElementById("btn-login").onclick = () => handleAuth(false);
document.getElementById("btn-register").onclick = () => handleAuth(true);
document.getElementById("btn-logout").onclick = async () => {
  await sb.auth.signOut();
  showScreen("screen-auth");
};

async function loadUserData() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return;
  const { data: prof } = await sb.from("profiles").select("*").eq("id", user.id).single();
  const { data: inv } = await sb.from("user_inventory").select("*");
  PROFILE = prof;
  INVENTORY = inv || [];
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
  await sb.from("profiles").update({ equipped_card_back: "default" }).eq("id", PROFILE.id);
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
        await sb.from("profiles").update({ equipped_card_back: item.item_id }).eq("id", PROFILE.id);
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

  status.textContent = "Открываем кейс...";
  const { data, error } = await sb.rpc("open_case_rpc", {
    p_cost: caseObj.cost, p_currency: caseObj.curr,
    p_item_id: won.id, p_category: caseObj.cat, p_rarity: won.rarity
  });

  if (error) {
    status.textContent = "Ошибка: " + error.message;
    return;
  }
  await loadUserData();
  playRouletteAnimation(caseObj.cat, won, data);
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
	for (let i = 0; i < 29; i++) {
		const it = i === winIdx ? wonItem : pool[Math.floor(Math.random() * pool.length)];
		const div = document.createElement("div");
		div.className = "roulette-item";
		div.style.borderBottomColor = RARITY_COLORS[it.rarity] || "#fff";
		const thumbUrl = `data/thumbs/${it.id}.jpg`;
		div.innerHTML = `<img src="${thumbUrl}" onerror="this.src='${it.url}'" /><span style="color:${RARITY_COLORS[it.rarity]};font-size:12px;font-weight:700">[${it.rarity.toUpperCase()}]</span>`;
		frag.appendChild(div);
	}

    frag.appendChild(div);
  }
  strip.appendChild(frag);

  const cardStep = 150; // 140px ширина + 10px отступ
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
// --- СЕТЕВОЙ СТОЛ (Supabase Realtime Broadcast) ---
let roomChannel = null;
let myPeerId = "";
let isHost = false;
let roomPlayers = {};

let usedMemes = new Set();
let baseDeck = [];
let personalDecks = {};
let sitDeck = [];
let playerHands = {};
let submitted = {};
let votes = {};
let curRound = 0;
let maxRounds = 5;
let myHand = [];
let phase = "SUBMIT";
let hasActed = false;

function genRoomCode() {
  return Math.random().toString(36).substring(2, 7).toUpperCase();
}

function joinRealtimeChannel(code, asHost, onConnected) {
  if (roomChannel) {
    sb.removeChannel(roomChannel);
    roomChannel = null;
  }
  myPeerId = PROFILE.id;
  isHost = asHost;

  roomChannel = sb.channel("room-" + code, {
    config: { broadcast: { self: true } }
  });

  roomChannel.on("broadcast", { event: "game_msg" }, payload => {
    const msg = payload.payload;
    if (isHost) {
      handleHostMessage(msg.senderId, msg);
    }
    handleClientMessage(msg);
  });

  roomChannel.subscribe(status => {
    if (status === "SUBSCRIBED") {
      onConnected();
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
      alert("Ошибка подключения к каналу комнаты: " + status);
    }
  });
}

function sendMsg(msg) {
  if (!roomChannel) return;
  msg.senderId = myPeerId;
  roomChannel.send({
    type: "broadcast",
    event: "game_msg",
    payload: msg
  });
}

document.getElementById("btn-create-room").onclick = () => {
  const btn = document.getElementById("btn-create-room");
  const codeBox = document.getElementById("host-code-box");
  btn.disabled = true;
  btn.textContent = "Создание комнаты...";
  codeBox.classList.remove("hidden");
  codeBox.textContent = "Подключение к комнате...";

  const code = genRoomCode();
  joinRealtimeChannel(code, true, () => {
    btn.textContent = "Комната открыта";
    const myUnlocks = INVENTORY.filter(i => i.category === "meme").map(i => i.item_id);
    roomPlayers = {};
    roomPlayers[myPeerId] = {
      name: PROFILE.username,
      score: 0,
      cardBack: PROFILE.equipped_card_back,
      unlocks: myUnlocks
    };
    codeBox.textContent = `КОД КОМНАТЫ: ${code}`;
    document.getElementById("btn-start-match").classList.remove("hidden");
    renderLobbyPlayers("host-players-list");
  });
};

document.getElementById("btn-join-room").onclick = () => {
  const code = document.getElementById("join-code-input").value.trim().toUpperCase();
  if (!code) return;
  const st = document.getElementById("join-status");
  st.textContent = "Подключение к комнате...";

  joinRealtimeChannel(code, false, () => {
    st.textContent = "Вы в лобби! Ожидаем старта хоста...";
    const myUnlocks = INVENTORY.filter(i => i.category === "meme").map(i => i.item_id);
    sendMsg({
      type: "HELLO",
      name: PROFILE.username,
      cardBack: PROFILE.equipped_card_back,
      unlocks: myUnlocks
    });
  });
};

function renderLobbyPlayers(elId) {
  const box = document.getElementById(elId);
  const list = Object.values(roomPlayers);
  box.innerHTML = `<strong>Игроки (${list.length}/6):</strong><br>` + list.map(p => `• ${p.name}`).join("<br>");
}

function handleHostMessage(senderId, msg) {
  if (msg.type === "HELLO") {
    if (Object.keys(roomPlayers).length >= 6 && !roomPlayers[senderId]) return;
    roomPlayers[senderId] = {
      name: msg.name,
      score: 0,
      cardBack: msg.cardBack,
      unlocks: msg.unlocks || []
    };
    sendMsg({ type: "LOBBY", players: roomPlayers });
  } else if (msg.type === "SUBMIT") {
    if (!playerHands[senderId]) return;
    playerHands[senderId] = playerHands[senderId].filter(id => id !== msg.memeId);
    submitted[senderId] = msg.memeId;
    sendMsg({ type: "FACEDOWN", backId: roomPlayers[senderId].cardBack });

    if (Object.keys(submitted).length >= Object.keys(roomPlayers).length) {
      setTimeout(() => {
        const shuffled = Object.entries(submitted).sort(() => Math.random() - 0.5);
        sendMsg({ type: "REVEAL", cards: shuffled });
      }, 500);
    }
  } else if (msg.type === "VOTE") {
    votes[senderId] = msg.targetId;
    if (Object.keys(votes).length >= Object.keys(roomPlayers).length) {
      const tally = {};
      Object.values(votes).forEach(t => tally[t] = (tally[t] || 0) + 1);
      const winId = Object.keys(tally).reduce((a, b) => tally[a] > tally[b] ? a : b);
      roomPlayers[winId].score += 1;
      sendMsg({ type: "ROUND_WIN", winId, players: roomPlayers });
    }
  }
}

document.getElementById("btn-start-match").onclick = () => {
  usedMemes.clear();
  baseDeck = [...ASSETS.base_memes].sort(() => Math.random() - 0.5);
  sitDeck = [...ASSETS.situations].sort(() => Math.random() - 0.5);
  const uniqueUnlocks = new Set();

  Object.entries(roomPlayers).forEach(([id, p]) => {
    p.score = 0;
    playerHands[id] = [];
    personalDecks[id] = [...p.unlocks].sort(() => Math.random() - 0.5);
    p.unlocks.forEach(u => uniqueUnlocks.add(u));
  });

  const totalCards = ASSETS.base_memes.length + uniqueUnlocks.size;
  const pCount = Math.max(1, Object.keys(roomPlayers).length);
  maxRounds = Math.max(2, Math.min(15, Math.floor((totalCards * 0.85) / pCount) - 5));
  curRound = 0;
  startHostRound();
};

function drawCard(pid) {
  const pDeck = personalDecks[pid] || [];
  if (pDeck.length > 0 && Math.random() < 0.35) {
    while (pDeck.length > 0) {
      const cId = pDeck.pop();
      if (!usedMemes.has(cId)) { usedMemes.add(cId); return cId; }
    }
  }
  while (baseDeck.length > 0) {
    const item = baseDeck.pop();
    if (!usedMemes.has(item.id)) { usedMemes.add(item.id); return item.id; }
  }
  return ASSETS.base_memes[Math.floor(Math.random() * ASSETS.base_memes.length)].id;
}
function startHostRound() {
  curRound++;
  if (curRound > maxRounds) {
    const ranking = Object.entries(roomPlayers)
      .map(([id, p]) => ({ id, name: p.name, score: p.score }))
      .sort((a, b) => b.score - a.score);
    const n = ranking.length;
    const rewards = {};
    ranking.forEach((p, idx) => {
      if (n >= 5) rewards[p.id] = idx === 0 ? 50 : idx === 1 ? 25 : idx === 2 ? 15 : 0;
      else if (n >= 3) rewards[p.id] = idx === 0 ? 40 : 0;
      else rewards[p.id] = idx === 0 ? 20 : 0;
    });
    sendMsg({ type: "GAME_OVER", ranking, rewards });
    return;
  }

  submitted = {};
  votes = {};
  if (sitDeck.length === 0) sitDeck = [...ASSETS.situations].sort(() => Math.random() - 0.5);
  const sit = sitDeck.pop();

  Object.keys(roomPlayers).forEach(pid => {
    while (playerHands[pid].length < 6) playerHands[pid].push(drawCard(pid));
  });

  sendMsg({
    type: "NEW_ROUND",
    sit,
    round: curRound,
    max: maxRounds,
    players: roomPlayers,
    hands: playerHands
  });
}

document.getElementById("btn-next-round").onclick = () => { if (isHost) startHostRound(); };
document.getElementById("btn-leave-table").onclick = () => location.reload();

function handleClientMessage(msg) {
  if (msg.type === "LOBBY") {
    roomPlayers = msg.players;
    renderLobbyPlayers(isHost ? "host-players-list" : "join-players-list");
  } else if (msg.type === "NEW_ROUND") {
    showScreen("screen-table");
    roomPlayers = msg.players;
    updateScoreboard();
    phase = "SUBMIT";
    hasActed = false;
    document.getElementById("btn-next-round").classList.add("hidden");
    document.getElementById("situation-text").textContent = msg.sit;
    document.getElementById("table-phase").textContent = `Раунд ${msg.round} из ${msg.max} — Выберите мем!`;
    document.getElementById("table-cards-zone").innerHTML = "";
    if (msg.hands && msg.hands[myPeerId]) {
      myHand = msg.hands[myPeerId];
      renderHand();
    }
  } else if (msg.type === "FACEDOWN") {
    if (phase !== "SUBMIT") return;
    const c = document.createElement("div");
    c.className = "meme-card card-back";
    const backUrl = findItemUrl(msg.backId, "card_back");
    if (backUrl) c.innerHTML = `<img src="${backUrl}" />`;
    document.getElementById("table-cards-zone").appendChild(c);
  } else if (msg.type === "REVEAL") {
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
    phase = "RESULT";
    roomPlayers = msg.players;
    updateScoreboard();
    document.getElementById("table-phase").textContent = `Победитель раунда: ${roomPlayers[msg.winId].name} (+1 очко)!`;
    if (isHost) document.getElementById("btn-next-round").classList.remove("hidden");
  } else if (msg.type === "GAME_OVER") {
    phase = "OVER";
    document.getElementById("btn-next-round").classList.add("hidden");
    const myPrize = msg.rewards[myPeerId] || 0;
    if (myPrize > 0) sb.rpc("claim_match_reward", { p_amount: myPrize }).then(() => loadUserData());
    document.getElementById("table-phase").textContent = myPrize > 0
      ? `ФИНАЛ! Чемпион: ${msg.ranking[0].name} | Ваша награда: +${myPrize} монет!`
      : `ФИНАЛ! Чемпион: ${msg.ranking[0].name}`;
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
