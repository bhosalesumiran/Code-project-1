const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const connEl = document.getElementById("conn");
const themeBtn = document.getElementById("theme");
const addForm = document.getElementById("add-form");
const addInput = document.getElementById("add-input");
const sumCount = document.getElementById("sum-count");
const sumUp = document.getElementById("sum-up");
const sumDown = document.getElementById("sum-down");
const sumTime = document.getElementById("sum-time");

// symbol -> last rendered price, so we can flash on change
const lastPrice = new Map();
// symbols the user added this session, replayed on reconnect/reload
const userAdded = JSON.parse(localStorage.getItem("ticker.added") || "[]");

// --- theme ---------------------------------------------------------------
const savedTheme = localStorage.getItem("ticker.theme");
if (savedTheme) document.documentElement.dataset.theme = savedTheme;
themeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("ticker.theme", next);
});

// --- helpers --------------------------------------------------------------
function fmtPrice(p) {
  const digits = Math.abs(p) < 10 ? 4 : 2;
  return p.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function showStatus(message, isError = false) {
  statusEl.hidden = !message;
  statusEl.textContent = message || "";
  statusEl.classList.toggle("error", isError);
}

function setConnected(ok) {
  connEl.classList.toggle("live", ok);
  connEl.title = ok ? "Streaming live" : "Reconnecting…";
}

// Build an SVG sparkline path scaled to the card width.
function sparkPath(history, w, h) {
  if (history.length < 2) return "";
  const min = Math.min(...history);
  const max = Math.max(...history);
  const span = max - min || 1;
  const step = w / (history.length - 1);
  return history
    .map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${(h - ((v - min) / span) * h).toFixed(1)}`)
    .join(" ");
}

// --- rendering ------------------------------------------------------------
function cardFor(q) {
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.symbol = q.symbol;
  card.innerHTML = `
    <div class="card-head">
      <div>
        <div class="card-sym"></div>
        <div class="card-name"></div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;">
        <span class="card-type"></span>
        <button class="remove" title="Stop tracking">✕</button>
      </div>
    </div>
    <div class="price"></div>
    <div class="change"></div>
    <svg class="spark" viewBox="0 0 100 48" preserveAspectRatio="none">
      <path fill="none" stroke-width="2" vector-effect="non-scaling-stroke" />
    </svg>
    <div class="tags"><span class="flag"></span><span class="updated"></span></div>`;
  card.querySelector(".remove").addEventListener("click", () => removeSymbol(q.symbol));
  return card;
}

function updateCard(card, q) {
  const up = q.change >= 0;
  card.querySelector(".card-sym").textContent = q.symbol.toUpperCase().replace(/\.US$/, "");
  card.querySelector(".card-name").textContent = q.name;
  card.querySelector(".card-type").textContent = q.type;

  const priceEl = card.querySelector(".price");
  const prev = lastPrice.get(q.symbol);
  priceEl.textContent = fmtPrice(q.price);
  if (prev != null && q.price !== prev) {
    const dir = q.price > prev ? "flash-up" : "flash-down";
    priceEl.classList.remove("flash-up", "flash-down");
    void priceEl.offsetWidth; // restart the transition
    priceEl.classList.add(dir);
    setTimeout(() => priceEl.classList.remove(dir), 600);
  }
  lastPrice.set(q.symbol, q.price);

  const changeEl = card.querySelector(".change");
  changeEl.className = `change ${up ? "up" : "down"}`;
  changeEl.innerHTML = `<span class="arrow">${up ? "▲" : "▼"}</span>${up ? "+" : ""}${fmtPrice(q.change)} (${up ? "+" : ""}${q.changePct.toFixed(2)}%)`;

  const path = card.querySelector(".spark path");
  path.setAttribute("d", sparkPath(q.history, 100, 48));
  path.setAttribute("stroke", up ? "var(--up)" : "var(--down)");

  const flag = card.querySelector(".flag");
  flag.className = q.source === "live" ? "live-flag" : "sim-flag";
  flag.textContent = q.source === "live" ? "LIVE" : "SIM";
  card.querySelector(".updated").textContent = new Date(q.updatedAt).toLocaleTimeString();
}

function render(quotes) {
  const present = new Set(quotes.map((q) => q.symbol));
  for (const card of [...boardEl.children]) {
    if (!present.has(card.dataset.symbol)) card.remove();
  }
  for (const q of quotes) {
    let card = boardEl.querySelector(`[data-symbol="${CSS.escape(q.symbol)}"]`);
    if (!card) {
      card = cardFor(q);
      boardEl.append(card);
    }
    updateCard(card, q);
  }
  sumCount.textContent = quotes.length;
  sumUp.textContent = quotes.filter((q) => q.change > 0).length;
  sumDown.textContent = quotes.filter((q) => q.change < 0).length;
  sumTime.textContent = quotes.length ? new Date().toLocaleTimeString() : "—";
}

// --- actions --------------------------------------------------------------
async function addSymbol(symbol) {
  const res = await fetch("/api/symbols", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Server responded ${res.status}`);
  if (!userAdded.includes(symbol)) {
    userAdded.push(symbol);
    localStorage.setItem("ticker.added", JSON.stringify(userAdded));
  }
  return data;
}

async function removeSymbol(symbol) {
  await fetch(`/api/symbols/${encodeURIComponent(symbol)}`, { method: "DELETE" });
  const i = userAdded.indexOf(symbol);
  if (i >= 0) {
    userAdded.splice(i, 1);
    localStorage.setItem("ticker.added", JSON.stringify(userAdded));
  }
  lastPrice.delete(symbol);
}

addForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const symbol = addInput.value.trim();
  if (!symbol) return;
  showStatus("");
  try {
    await addSymbol(symbol);
    addInput.value = "";
  } catch (err) {
    showStatus(err.message, true);
  }
});

// --- live stream ----------------------------------------------------------
function connect() {
  const stream = new EventSource("/api/stream");
  stream.addEventListener("snapshot", (e) => {
    setConnected(true);
    render(JSON.parse(e.data));
  });
  stream.addEventListener("tick", (e) => {
    setConnected(true);
    render(JSON.parse(e.data));
  });
  stream.onerror = () => {
    setConnected(false);
    // EventSource reconnects on its own; nothing else to do.
  };
}

async function init() {
  // Re-add anything the user tracked previously before opening the stream.
  for (const symbol of [...userAdded]) {
    try {
      await addSymbol(symbol);
    } catch {
      const i = userAdded.indexOf(symbol);
      if (i >= 0) userAdded.splice(i, 1);
    }
  }
  localStorage.setItem("ticker.added", JSON.stringify(userAdded));
  connect();
}

init();
