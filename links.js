(function () {
  "use strict";

  const board = document.getElementById("board");
  const searchInput = document.getElementById("search");
  const searchStatus = document.getElementById("searchStatus");
  const emptyMessage = document.getElementById("empty");
  const totalSummary = document.getElementById("totalSummary");
  const themeToggle = document.getElementById("themeToggle");

  const FAVICON_API = "https://www.google.com/s2/favicons?domain=";
  const FALLBACK_ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Ccircle cx='8' cy='8' r='5.5' fill='none' stroke='%239aa4b2' stroke-width='1.5'/%3E%3Ccircle cx='8' cy='8' r='2' fill='%239aa4b2'/%3E%3C/svg%3E";

  /* ---------- tema claro/escuro ---------- */

  const THEME_KEY = "links-theme";
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    // "only light" impede o Brave/Chromium de forçar dark sobre o tema claro
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = theme === "dark" ? "dark" : "only light";
  }

  applyTheme(localStorage.getItem(THEME_KEY) || (systemDark.matches ? "dark" : "light"));

  systemDark.addEventListener("change", (e) => {
    if (!localStorage.getItem(THEME_KEY)) applyTheme(e.matches ? "dark" : "light");
  });

  themeToggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  });

  /* ---------- renderização dos cards ---------- */

  const fragment = document.createDocumentFragment();
  let totalLinks = 0;

  const cards = (Array.isArray(window.LINKS) ? window.LINKS : []).map((group) => {
    const card = document.createElement("section");
    card.className = "card";

    const header = document.createElement("div");
    header.className = "card-header";

    const title = document.createElement("h2");
    title.textContent = group.category;
    header.appendChild(title);

    const count = document.createElement("span");
    count.className = "card-count";
    count.textContent = String(group.items.length);
    header.appendChild(count);

    const list = document.createElement("ul");
    const items = group.items.map((item) => {
      const li = document.createElement("li");
      if (item.url) {
        const a = document.createElement("a");
        a.href = item.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";

        const img = document.createElement("img");
        img.className = "favicon";
        img.loading = "lazy";
        img.alt = "";
        img.width = 16;
        img.height = 16;
        let host = "";
        try { host = new URL(item.url).hostname; } catch { /* url inválida */ }
        img.src = host ? `${FAVICON_API}${encodeURIComponent(host)}` : FALLBACK_ICON;
        img.onerror = () => { img.onerror = null; img.src = FALLBACK_ICON; };
        a.appendChild(img);

        const text = document.createElement("span");
        text.className = "link-text";
        text.textContent = item.title;
        a.appendChild(text);

        li.appendChild(a);
        list.appendChild(li);
        totalLinks++;
        return { el: li, textEl: text, text: item.title.toLowerCase() };
      }
      li.className = "plain";
      const span = document.createElement("span");
      span.textContent = item.title;
      li.appendChild(span);
      list.appendChild(li);
      return { el: li, textEl: null, text: item.title.toLowerCase() };
    });

    card.append(header, list);
    fragment.appendChild(card);

    return {
      el: card,
      countBadge: count,
      category: group.category.toLowerCase(),
      items,
    };
  });

  board.appendChild(fragment);

  /* ---------- masonry: distribui os cards em wrappers de coluna ---------- */

  let currentCols = 0;
  const columnHeights = new Map(); // card.el -> altura conhecida (fallback pra cards ocultos)

  function columnsFor(width) {
    if (width > 1500) return 4;
    if (width > 1100) return 3;
    if (width > 640) return 2;
    return 1;
  }

  function layoutMasonry(force) {
    const cols = columnsFor(window.innerWidth);
    if (!force && cols === currentCols) return;
    currentCols = cols;
    board.textContent = "";
    const colEls = Array.from({ length: cols }, () => {
      const col = document.createElement("div");
      col.className = "board-col";
      board.appendChild(col);
      return col;
    });
    const heights = new Array(cols).fill(0);
    for (const card of cards) {
      const hidden = card.el.classList.contains("hidden");
      const h = columnHeights.get(card.el) || 0;
      const target = heights.indexOf(Math.min(...heights));
      colEls[target].appendChild(card.el);
      if (!hidden) {
        const measured = card.el.getBoundingClientRect().height + 14;
        columnHeights.set(card.el, measured);
        heights[target] += measured;
      } else {
        heights[target] += h;
      }
    }
  }

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => layoutMasonry(false), 150);
  });

  layoutMasonry(true);
  totalSummary.textContent = `${cards.length} categorias · ${totalLinks} links`;

  /* ---------- busca ---------- */

  function highlight(el, query) {
    const text = el.textContent;
    if (!query) {
      el.textContent = text;
      return;
    }
    el.textContent = "";
    const lower = text.toLowerCase();
    let index = 0;
    let found = lower.indexOf(query);
    while (found !== -1) {
      el.append(text.slice(index, found));
      const mark = document.createElement("mark");
      mark.textContent = text.slice(found, found + query.length);
      el.appendChild(mark);
      index = found + query.length;
      found = lower.indexOf(query, index);
    }
    el.append(text.slice(index));
  }

  function runSearch() {
    const tokens = searchInput.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let visibleLinks = 0;

    for (const card of cards) {
      let visibleCount = 0;
      for (const item of card.items) {
        const match =
          tokens.length === 0 ||
          tokens.every((t) => item.text.includes(t)) ||
          tokens.every((t) => card.category.includes(t));
        item.el.classList.toggle("hidden", !match);
        if (match) {
          visibleCount++;
          if (item.textEl) visibleLinks++;
          highlight(item.textEl || item.el.firstElementChild, tokens[0] || "");
        } else {
          highlight(item.textEl || item.el.firstElementChild, "");
        }
      }
      card.el.classList.toggle("hidden", visibleCount === 0);
      card.countBadge.textContent = visibleCount === card.items.length
        ? String(card.items.length)
        : `${visibleCount}/${card.items.length}`;
    }

    emptyMessage.hidden = visibleLinks > 0 || tokens.length === 0;
    searchStatus.textContent = tokens.length === 0
      ? ""
      : `${visibleLinks} link(s) encontrado(s) para “${searchInput.value.trim()}”`;
    layoutMasonry(true);
  }

  searchInput.addEventListener("input", runSearch);

  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
    }
  });
})();
