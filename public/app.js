(function () {
  "use strict";

  var ICON_ATTRS =
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  var ICONS = {
    prev: "<svg " + ICON_ATTRS + '><path d="M6 5v14"/><path d="M19 5l-9 7 9 7z"/></svg>',
    play: "<svg " + ICON_ATTRS + '><path d="M4 5l8 7-8 7z"/><path d="M15 5v14M19 5v14"/></svg>',
    next: "<svg " + ICON_ATTRS + '><path d="M18 5v14"/><path d="M5 5l9 7-9 7z"/></svg>',
    stop: "<svg " + ICON_ATTRS + '><rect x="6" y="6" width="12" height="12"/></svg>',
    volDown:
      "<svg " + ICON_ATTRS + '><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z"/><path d="M17 12h4"/></svg>',
    volUp:
      "<svg " + ICON_ATTRS + '><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z"/><path d="M17 12h4M19 10v4"/></svg>',
    mute:
      "<svg " + ICON_ATTRS + '><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/></svg>',
    lock: "<svg " + ICON_ATTRS + '><rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    notepad: "<svg " + ICON_ATTRS + '><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7"/></svg>',
    calc:
      "<svg " + ICON_ATTRS + '><rect x="5" y="3" width="14" height="18"/><path d="M8 7h8M8 12h1.5M11.25 12h1.5M14.5 12H16M8 16h1.5M11.25 16h1.5M14.5 16H16"/></svg>',
    task: "<svg " + ICON_ATTRS + '><rect x="3" y="5" width="18" height="14"/><path d="M3 9h18M7 14h4M14 14h3"/></svg>',
    browser:
      "<svg " + ICON_ATTRS + '><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
    snip: "<svg " + ICON_ATTRS + '><circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8 8.5L20 18M8 15.5L20 6"/></svg>',
    terminal:
      "<svg " + ICON_ATTRS + '><rect x="3" y="4" width="18" height="16"/><path d="M7 9l3 3-3 3M12.5 15H17"/></svg>',
    ask: "<svg " + ICON_ATTRS + '><path d="M12 3l5.5 9-5.5 9-5.5-9z"/><path d="M12 9v3.5"/><circle cx="12" cy="15.5" r=".7" fill="currentColor"/></svg>',
    list: "<svg " + ICON_ATTRS + '><path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="2.4"/></svg>',
    sliders:
      "<svg " + ICON_ATTRS + '><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
    folder: "<svg " + ICON_ATTRS + '><path d="M3 6h6l2 2h10v11H3z"/></svg>',
    doc: "<svg " + ICON_ATTRS + '><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/></svg>',
    reload: "<svg " + ICON_ATTRS + '><path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/></svg>',
    clock: "<svg " + ICON_ATTRS + '><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>',
    game: "<svg " + ICON_ATTRS + '><rect x="2.5" y="7" width="19" height="10" rx="4.5"/><path d="M7 10v4M5 12h4"/><path d="M15.5 11h.01M18 13h.01" stroke-width="2.6"/></svg>',
    dot: "<svg " + ICON_ATTRS + '><circle cx="12" cy="12" r="3"/></svg>',
  };

  var $ = function (id) {
    return document.getElementById(id);
  };
  var PAGE_KEY = "adjutant.pageId";
  var companion = new URLSearchParams(location.search).has("companion");
  if (companion) document.body.classList.add("companion");

  var app = {
    deck: null,
    pageIndex: 0,
    state: { asks: 0 },
    connected: false,
    ws: null,
  };
  var toastTimer = null;

  function pad(number) {
    return String(number).padStart(2, "0");
  }

  function esc(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function hexToRgb(hex) {
    var value = parseInt(hex.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255].join(", ");
  }

  function applyTheme(color) {
    var root = document.documentElement.style;
    root.setProperty("--accent", color);
    root.setProperty("--accent-rgb", hexToRgb(color));
  }

  function nowClock() {
    var date = new Date();
    return {
      time: pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds()),
      date: date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()),
    };
  }

  function hintFor(button) {
    if (button.hint) return button.hint;
    var action = button.action || {};
    if (action.type === "key") return action.keys;
    if (action.type === "open") return action.target;
    if (action.type === "lock") return "WIN + L";
    if (action.type === "run") return "SHELL";
    if (action.type === "reload") return "APPLY EDITS";
    if (action.type === "trim") return "CLOSE EXTRA APPS";
    if (action.type === "ask") return "CHANGE REQUEST";
    if (action.type === "requests") return "INBOX LOG";
    return "";
  }

  function toast(message, isError) {
    var el = $("toast");
    el.textContent = message;
    el.classList.toggle("err", Boolean(isError));
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("show");
    }, 2200);
  }

  function setConnected(online) {
    app.connected = online;
    var status = $("connStatus");
    status.classList.toggle("offline", !online);
    $("connText").textContent = online ? "ONLINE" : "OFFLINE";
  }

  function clampPage() {
    var pages = app.deck.pages;
    var saved = localStorage.getItem(PAGE_KEY);
    var index = pages.findIndex(function (page) {
      return page.id === saved;
    });
    if (index >= 0) {
      app.pageIndex = index;
    } else if (app.pageIndex >= pages.length) {
      app.pageIndex = 0;
    }
  }

  function navigate(index) {
    if (!app.deck) return;
    var count = app.deck.pages.length;
    app.pageIndex = ((index % count) + count) % count;
    localStorage.setItem(PAGE_KEY, app.deck.pages[app.pageIndex].id);
    renderPage();
  }

  function step(delta) {
    navigate(app.pageIndex + delta);
  }

  function renderTabs() {
    var tabs = $("tabs");
    tabs.innerHTML = "";
    app.deck.pages.forEach(function (page, index) {
      var tab = document.createElement("button");
      tab.type = "button";
      tab.className = "tab" + (index === app.pageIndex ? " active" : "");
      tab.textContent = page.name;
      tab.setAttribute("aria-current", index === app.pageIndex ? "page" : "false");
      tab.addEventListener("click", function () {
        navigate(index);
      });
      tabs.appendChild(tab);
    });
  }

  function navTile(direction, label, destination, arrow) {
    var el = document.createElement("button");
    el.type = "button";
    el.className = "tile nav";
    el.dataset.nav = direction;
    el.innerHTML =
      '<span class="arrow" aria-hidden="true">' +
      arrow +
      '</span><span class="t-label">' +
      label +
      '</span><span class="t-val">' +
      esc(destination) +
      "</span>";
    el.setAttribute("aria-label", label + " page: " + destination);
    el.addEventListener("click", function () {
      step(direction === "next" ? 1 : -1);
    });
    return el;
  }

  function contentTile(button, index) {
    var el = document.createElement("button");
    el.type = "button";
    el.className = "tile";
    el.dataset.buttonId = button.id;
    if (button.state) el.dataset.state = button.state;
    var icon = ICONS[button.icon] || ICONS.dot;
    el.innerHTML =
      '<span class="t-top"><span class="t-num">' +
      pad(index + 1) +
      '</span><span class="t-icon">' +
      icon +
      '</span></span><span class="t-label">' +
      esc(button.label) +
      '</span><span class="t-val"></span>';
    el.querySelector(".t-val").textContent = hintFor(button);
    el.setAttribute("aria-label", button.label);
    el.addEventListener("click", function () {
      press(button);
    });
    return el;
  }

  function renderPage() {
    if (!app.deck) return;
    var page = app.deck.pages[app.pageIndex];
    var count = app.deck.pages.length;
    applyTheme(page.color);
    $("brandTitle").textContent = app.deck.title;
    $("brandSub").textContent = app.deck.subtitle || "";
    document.title = app.deck.title + " // " + page.name;
    $("pageCount").textContent = "PAGE " + pad(app.pageIndex + 1) + "/" + pad(count);
    $("footPage").textContent = page.name;
    renderTabs();

    var grid = $("grid");
    grid.innerHTML = "";
    if (count > 1) {
      var prev = app.deck.pages[(app.pageIndex - 1 + count) % count];
      grid.appendChild(navTile("prev", "PREV", prev.name, "\u2039"));
    }
    page.buttons.forEach(function (button, index) {
      grid.appendChild(contentTile(button, index));
    });
    if (count > 1) {
      var next = app.deck.pages[(app.pageIndex + 1) % count];
      grid.appendChild(navTile("next", "NEXT", next.name, "\u203A"));
    }
    updateStateDom();
    var stage = $("stage");
    if (stage) stage.scrollTop = 0;
  }

  function updateStateDom() {
    var clock = nowClock();
    document.querySelectorAll(".tile[data-state]").forEach(function (el) {
      var val = el.querySelector(".t-val");
      if (!val) return;
      var key = el.dataset.state;
      if (key === "time" || key === "clock") val.textContent = clock.time;
      else if (key === "date") val.textContent = clock.date;
      else if (key === "asks") val.textContent = (app.state.asks || 0) + " QUEUED";
      else if (key in app.state) val.textContent = String(app.state[key]);
      else val.textContent = "";
    });
    $("askCount").textContent = String(app.state.asks || 0);
    $("footClock").textContent = clock.time;
  }

  function flashTile(buttonId) {
    var el = document.querySelector('.tile[data-button-id="' + buttonId + '"]');
    if (!el) return;
    el.classList.add("pressed");
    setTimeout(function () {
      el.classList.remove("pressed");
    }, 140);
  }

  function focusAsk() {
    var input = $("askInput");
    input.focus();
    input.select();
  }

  async function press(button) {
    var type = button.action ? button.action.type : "";
    if (type === "ask") {
      focusAsk();
      flashTile(button.id);
      return;
    }
    if (type === "requests") {
      flashTile(button.id);
      openAsks();
      return;
    }
    if (type === "none") {
      flashTile(button.id);
      return;
    }
    if (type === "trim") {
      flashTile(button.id);
      openTrim(button);
      return;
    }
    await sendPress(button.id);
  }

  var trimButton = null;

  function openTrim(button) {
    trimButton = button;
    $("trimOverlay").hidden = false;
  }

  function closeTrim() {
    $("trimOverlay").hidden = true;
    trimButton = null;
  }

  async function confirmTrim(mode) {
    var button = trimButton;
    closeTrim();
    if (!button) return;
    toast(mode === "close" ? "CLOSING EXTRA APPS\u2026" : "MINIMIZING WINDOWS\u2026");
    await sendPress(button.id, { mode: mode });
  }

  async function sendPress(buttonId, extra) {
    if (!app.deck) return;
    var page = app.deck.pages[app.pageIndex];
    var payload = { pageId: page.id, buttonId: buttonId };
    if (extra) {
      Object.keys(extra).forEach(function (key) {
        payload[key] = extra[key];
      });
    }
    flashTile(buttonId);
    try {
      var res = await fetch("/api/press", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      var data = await res.json();
      if (data.ok) toast(data.message || "OK");
      else toast(data.error || "FAILED", true);
    } catch (error) {
      toast("HELPER OFFLINE", true);
    }
  }

  async function refreshState() {
    try {
      var res = await fetch("/api/state");
      if (!res.ok) return;
      app.state = await res.json();
      updateStateDom();
    } catch (error) {
      // The socket updates the state when the helper comes back.
    }
  }

  async function openAsks() {
    var overlay = $("asksOverlay");
    var list = $("askList");
    overlay.hidden = false;
    list.innerHTML = '<div class="ask-empty">LOADING\u2026</div>';
    try {
      var res = await fetch("/api/asks?limit=20");
      var data = await res.json();
      list.innerHTML = "";
      if (!data.asks || data.asks.length === 0) {
        list.innerHTML = '<div class="ask-empty">NO REQUESTS YET \u2014 TYPE ONE IN THE ASK BAR</div>';
        return;
      }
      data.asks.forEach(function (ask) {
        var item = document.createElement("div");
        item.className = "ask-item";
        item.innerHTML =
          '<div class="ask-meta"><span>#' +
          esc(ask.id) +
          "</span><span>" +
          esc(ask.at) +
          '</span><span class="ask-status">' +
          esc(ask.status) +
          '</span></div><div class="ask-text">' +
          esc(ask.text) +
          "</div>";
        list.appendChild(item);
      });
    } catch (error) {
      list.innerHTML = '<div class="ask-empty">HELPER OFFLINE</div>';
    }
  }

  function closeAsks() {
    $("asksOverlay").hidden = true;
  }

  function connectSocket() {
    var proto = location.protocol === "https:" ? "wss://" : "ws://";
    var ws;
    try {
      ws = new WebSocket(proto + location.host + "/ws");
    } catch (error) {
      setTimeout(connectSocket, 1500);
      return;
    }
    app.ws = ws;
    ws.onopen = function () {
      setConnected(true);
    };
    ws.onclose = function () {
      setConnected(false);
      setTimeout(connectSocket, 1500);
    };
    ws.onerror = function () {
      try {
        ws.close();
      } catch (error) {
        // Ignore close errors; onclose schedules a retry.
      }
    };
    ws.onmessage = function (event) {
      var message;
      try {
        message = JSON.parse(event.data);
      } catch (error) {
        return;
      }
      if (message.type === "deck" && message.deck) {
        app.deck = message.deck;
        clampPage();
        renderPage();
      } else if (message.type === "state" && message.state) {
        app.state = message.state;
        updateStateDom();
      }
    };
  }

  async function loadDeck() {
    try {
      var res = await fetch("/api/deck");
      if (!res.ok) throw new Error("Bad response");
      app.deck = await res.json();
      clampPage();
      renderPage();
    } catch (error) {
      setConnected(false);
      setTimeout(loadDeck, 1500);
    }
  }

  function wireEvents() {
    $("askbar").addEventListener("submit", async function (event) {
      event.preventDefault();
      var input = $("askInput");
      var text = input.value.trim();
      if (!text) {
        focusAsk();
        return;
      }
      var send = $("askSend");
      send.disabled = true;
      try {
        var page = app.deck ? app.deck.pages[app.pageIndex] : null;
        var res = await fetch("/api/ask", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: text, page: page ? page.id : "" }),
        });
        var data = await res.json();
        if (data.ok) {
          input.value = "";
          toast(data.message || "ASK SAVED");
          refreshState();
        } else {
          toast(data.error || "ASK FAILED", true);
        }
      } catch (error) {
        toast("HELPER OFFLINE \u2014 ASK NOT SENT", true);
      } finally {
        send.disabled = false;
      }
    });

    $("asksClose").addEventListener("click", closeAsks);
    $("asksOverlay").addEventListener("click", function (event) {
      if (event.target === $("asksOverlay")) closeAsks();
    });

    $("trimX").addEventListener("click", closeTrim);
    $("trimCancel").addEventListener("click", closeTrim);
    $("trimOverlay").addEventListener("click", function (event) {
      if (event.target === $("trimOverlay")) closeTrim();
    });
    $("trimCloseApps").addEventListener("click", function () {
      confirmTrim("close");
    });
    $("trimMinimize").addEventListener("click", function () {
      confirmTrim("minimize");
    });

    document.addEventListener("keydown", function (event) {
      var tag = (event.target && event.target.tagName) || "";
      var typing = tag === "INPUT" || tag === "TEXTAREA";
      if (event.key === "Escape") {
        closeAsks();
        closeTrim();
        if (typing) event.target.blur();
        return;
      }
      if (typing) return;
      if (event.key === "ArrowLeft") step(-1);
      else if (event.key === "ArrowRight") step(1);
      else if (event.key === "/") {
        event.preventDefault();
        focusAsk();
      }
    });

    setInterval(function () {
      if (!app.deck) return;
      var clock = nowClock();
      document.querySelectorAll(".tile[data-state]").forEach(function (el) {
        var key = el.dataset.state;
        var val = el.querySelector(".t-val");
        if (!val) return;
        if (key === "time" || key === "clock") val.textContent = clock.time;
        else if (key === "date") val.textContent = clock.date;
      });
      $("footClock").textContent = clock.time;
    }, 500);
  }

  $("footHost").textContent = location.host;
  wireEvents();
  loadDeck();
  connectSocket();
})();
