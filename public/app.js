const tabsEl = document.getElementById("tabs");
const feedEl = document.getElementById("feed");
const statusEl = document.getElementById("status");
const searchEl = document.getElementById("search");
const refreshBtn = document.getElementById("refresh");
const themeBtn = document.getElementById("theme");

let categories = [];
let activeCategory = localStorage.getItem("pulse.category") || null;
let articles = [];

// --- theme ---------------------------------------------------------------
const savedTheme = localStorage.getItem("pulse.theme");
if (savedTheme) document.documentElement.dataset.theme = savedTheme;

themeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("pulse.theme", next);
});

// --- helpers --------------------------------------------------------------
function timeAgo(iso) {
  if (!iso) return "";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function showStatus(message, isError = false) {
  statusEl.hidden = !message;
  statusEl.textContent = message || "";
  statusEl.classList.toggle("error", isError);
}

function showSkeletons(n = 6) {
  feedEl.replaceChildren(
    ...Array.from({ length: n }, () => {
      const d = document.createElement("div");
      d.className = "skeleton";
      return d;
    })
  );
}

// --- rendering ------------------------------------------------------------
function renderArticles() {
  const query = searchEl.value.trim().toLowerCase();
  const visible = query
    ? articles.filter(
        (a) =>
          a.title.toLowerCase().includes(query) ||
          a.summary.toLowerCase().includes(query) ||
          a.source.toLowerCase().includes(query)
      )
    : articles;

  if (!visible.length) {
    feedEl.innerHTML = `<div class="empty">No stories${query ? " match your filter" : " available right now"}.</div>`;
    return;
  }

  feedEl.replaceChildren(
    ...visible.map((a) => {
      const card = document.createElement("article");
      card.className = "card";

      const body = document.createElement("div");
      body.className = "card-body";

      const meta = document.createElement("div");
      meta.className = "card-meta";
      const badge = document.createElement("span");
      badge.className = "source-badge";
      badge.textContent = a.source;
      meta.append(badge, document.createTextNode(timeAgo(a.publishedAt)));

      const h2 = document.createElement("h2");
      const link = document.createElement("a");
      link.href = a.link;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = a.title;
      h2.append(link);

      body.append(meta, h2);
      if (a.summary) {
        const p = document.createElement("p");
        p.textContent = a.summary;
        body.append(p);
      }
      card.append(body);

      if (a.image) {
        const img = document.createElement("img");
        img.className = "card-thumb";
        img.src = a.image;
        img.alt = "";
        img.loading = "lazy";
        img.onerror = () => img.remove();
        card.append(img);
      }
      return card;
    })
  );
}

function renderTabs() {
  tabsEl.replaceChildren(
    ...categories.map((c) => {
      const btn = document.createElement("button");
      btn.className = "tab" + (c.id === activeCategory ? " active" : "");
      btn.textContent = `${c.icon} ${c.label}`;
      btn.addEventListener("click", () => {
        activeCategory = c.id;
        localStorage.setItem("pulse.category", c.id);
        renderTabs();
        loadNews();
      });
      return btn;
    })
  );
}

// --- data loading -----------------------------------------------------------
async function loadNews(force = false) {
  showStatus("");
  showSkeletons();
  refreshBtn.classList.add("spinning");
  try {
    const params = new URLSearchParams({ category: activeCategory });
    if (force) params.set("refresh", "1");
    const res = await fetch(`/api/news?${params}`);
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    const data = await res.json();
    articles = data.articles;
    renderArticles();
    if (data.errors?.length && !articles.length) {
      showStatus(`All feeds failed: ${data.errors.join("; ")}`, true);
    } else if (data.errors?.length) {
      showStatus(`Some sources were unreachable: ${data.errors.map((e) => e.split(":")[0]).join(", ")}`);
    }
  } catch (err) {
    feedEl.innerHTML = "";
    showStatus(`Could not load news: ${err.message}`, true);
  } finally {
    refreshBtn.classList.remove("spinning");
  }
}

async function init() {
  const res = await fetch("/api/categories");
  categories = await res.json();
  if (!categories.find((c) => c.id === activeCategory)) {
    activeCategory = categories[0].id;
  }
  renderTabs();
  loadNews();
}

refreshBtn.addEventListener("click", () => loadNews(true));
searchEl.addEventListener("input", renderArticles);

init();
