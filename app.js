(function () {
  var CATEGORY_LABELS = { news: "News", rumors: "Rumors", videos: "Videos", music: "Music", sports: "Sports", opinion: "Opinion" };

  function escapeHtml(s) {
    return (s || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // 1. Light/dark theme toggle (syncs desktop + mobile buttons)
  var themeBtns = document.querySelectorAll(".theme-toggle-btn");
  if (themeBtns.length) {
    function applyThemeLabel() {
      var isLight = document.documentElement.getAttribute("data-theme") === "light";
      var label = isLight ? "Switch to dark mode" : "Switch to light mode";
      themeBtns.forEach(function (btn) {
        btn.setAttribute("aria-label", label);
        btn.setAttribute("title", label);
      });
    }
    applyThemeLabel();
    themeBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var isLight = document.documentElement.getAttribute("data-theme") === "light";
        if (isLight) {
          document.documentElement.removeAttribute("data-theme");
          try { localStorage.setItem("uno_theme", "dark"); } catch (e) {}
        } else {
          document.documentElement.setAttribute("data-theme", "light");
          try { localStorage.setItem("uno_theme", "light"); } catch (e) {}
        }
        applyThemeLabel();
      });
    });
  }

  // 2. Relative timestamps (keeps static HTML free of drifting build-time labels)
  function formatRelativeTime(iso) {
    var then = Date.parse(iso);
    if (isNaN(then)) return "";
    var diffHours = (Date.now() - then) / 3600000;
    if (diffHours < 1) return "just now";
    if (diffHours < 24) {
      var h = Math.floor(diffHours);
      return h + " hour" + (h !== 1 ? "s" : "") + " ago";
    }
    var days = Math.floor(diffHours / 24);
    if (days < 7) return days + " day" + (days !== 1 ? "s" : "") + " ago";
    var weeks = Math.floor(days / 7);
    return weeks + " week" + (weeks !== 1 ? "s" : "") + " ago";
  }
  document.querySelectorAll("time.rel-time[datetime]").forEach(function (el) {
    var label = formatRelativeTime(el.getAttribute("datetime"));
    if (!label) return;
    var prefix = el.getAttribute("data-prefix") || "";
    el.textContent = prefix + label;
  });

  // 3. Cookie notice banner
  window.unoCookieConsent = function () {
    try { localStorage.setItem("uno_cookie_notice_seen", "1"); } catch (e) {}
    var b = document.getElementById("uno-cookie-banner");
    if (b) b.hidden = true;
  };
  var cookieBtn = document.getElementById("uno-cookie-consent-btn");
  if (cookieBtn) cookieBtn.addEventListener("click", window.unoCookieConsent);
  try {
    if (!localStorage.getItem("uno_cookie_notice_seen")) {
      var cb = document.getElementById("uno-cookie-banner");
      if (cb) cb.hidden = false;
    }
  } catch (e) {}

  // 4. Ad rail flip rotator (respects prefers-reduced-motion)
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduceMotion) {
    document.querySelectorAll(".ad-slot-flip").forEach(function (rail) {
      var frames = rail.querySelectorAll(".ad-flip-frame");
      if (frames.length < 2) return;
      var i = 0;
      function tick() {
        frames[i].classList.remove("is-visible");
        i = (i + 1) % frames.length;
        frames[i].classList.add("is-visible");
        setTimeout(tick, 2000 + Math.random() * 3000);
      }
      setTimeout(tick, 2000 + Math.random() * 3000);
    });
  }

  // 5. Client-side ad campaign targeting (keeps HTML edge- & browser-cacheable)
  var campaignSlots = document.querySelectorAll("[data-campaign]");
  if (campaignSlots.length) {
    fetch("/api/ad-config", { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.campaigns) return;
        campaignSlots.forEach(function (el) {
          var slug = el.getAttribute("data-campaign");
          var decision = data.campaigns[slug];
          if (decision && decision.eligible === false && decision.placeholderHtml) {
            el.innerHTML = decision.placeholderHtml;
          }
        });
      })
      .catch(function () {
        // Fail open: keep rendered placements if /api/ad-config is unreachable.
      });
  }

  // 6. Disqus click-to-load (article pages only)
  var disqusBtn = document.getElementById("disqus-load-btn");
  if (disqusBtn) {
    disqusBtn.addEventListener("click", function () {
      var loader = document.getElementById("disqus-loader");
      var thread = document.getElementById("disqus_thread");
      var pageUrl = disqusBtn.getAttribute("data-disqus-url");
      var pageId = disqusBtn.getAttribute("data-disqus-id");
      var shortname = disqusBtn.getAttribute("data-disqus-shortname") || "unoent";
      if (thread) thread.style.display = "";
      if (loader) loader.style.display = "none";
      window.disqus_config = function () {
        this.page.url = pageUrl;
        this.page.identifier = pageId;
      };
      var d = document, s = d.createElement("script");
      s.src = "https://" + shortname + ".disqus.com/embed.js";
      s.setAttribute("data-timestamp", +new Date());
      (d.head || d.body).appendChild(s);
    }, { once: true });
  }

  // 7. Live search suggestions (loads lightweight /search-recent.json instead of full 10 MB index)
  var indexPromise = null;
  function loadRecentIndex() {
    if (!indexPromise) {
      indexPromise = fetch("/search-recent.json").then(function (r) { return r.json(); });
    }
    return indexPromise;
  }
  function scoreArticle(a, tokens) {
    var title = (a.title || "").toLowerCase(), excerpt = (a.excerpt || "").toLowerCase(), source = (a.source || "").toLowerCase(), s = 0;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (!t) continue;
      if (title.indexOf(t) !== -1) s += 3;
      if (excerpt.indexOf(t) !== -1) s += 1;
      if (source.indexOf(t) !== -1) s += 1;
    }
    return s;
  }
  document.querySelectorAll(".search-bar").forEach(function (bar) {
    var input = bar.querySelector(".search-input");
    if (!input) return;
    if (bar.classList.contains("header-search")) {
      var toggleBtn = bar.querySelector('button[type="submit"]');
      if (toggleBtn) {
        toggleBtn.addEventListener("click", function (e) {
          if (window.matchMedia("(max-width: 1500px)").matches && !bar.classList.contains("expanded")) {
            e.preventDefault();
            bar.classList.add("expanded");
            input.focus();
          }
        });
        document.addEventListener("click", function (e) {
          if (!bar.contains(e.target) && bar.classList.contains("expanded") && !input.value) {
            bar.classList.remove("expanded");
          }
        });
      }
    }
    var panel = document.createElement("div");
    panel.className = "search-suggest";
    panel.hidden = true;
    bar.appendChild(panel);
    var debounceTimer = null, activeIndex = -1;
    function closePanel() { panel.hidden = true; panel.innerHTML = ""; activeIndex = -1; }
    function highlight(items) {
      items.forEach(function (it, i) { it.classList.toggle("active", i === activeIndex); });
      if (activeIndex > -1 && items[activeIndex]) { items[activeIndex].scrollIntoView({ block: "nearest" }); }
    }
    function renderSuggestions(items, q) {
      activeIndex = -1;
      if (!items.length) {
        panel.innerHTML = '<div class="search-suggest-empty">No recent matches for &ldquo;' + escapeHtml(q) + '&rdquo;</div><a href="/search/?q=' + encodeURIComponent(q) + '" class="search-suggest-viewall">Search full archive for &ldquo;' + escapeHtml(q) + '&rdquo; &rarr;</a>';
        panel.hidden = false;
        return;
      }
      panel.innerHTML = items.map(function (a) {
        var thumb = a.thumbnail
          ? '<img src="' + escapeHtml(a.thumbnail) + '" alt="' + escapeHtml(a.title) + '" loading="lazy" decoding="async">'
          : '<img src="/uno-logo.png" alt="UNO Entertainment" loading="lazy" decoding="async" class="search-suggest-fallback">';
        var cat = CATEGORY_LABELS[a.category];
        return '<a href="/articles/' + encodeURIComponent(a.slug) + '/" class="search-suggest-item">' + thumb + '<span class="search-suggest-text"><span class="search-suggest-title">' + escapeHtml(a.title) + '</span>' + (cat ? '<span class="search-suggest-cat">' + cat + '</span>' : '') + '</span></a>';
      }).join("") + '<a href="/search/?q=' + encodeURIComponent(q) + '" class="search-suggest-viewall">See all results for &ldquo;' + escapeHtml(q) + '&rdquo; &rarr;</a>';
      panel.hidden = false;
    }
    function runQuery(q) {
      loadRecentIndex().then(function (data) {
        var tokens = q.toLowerCase().split(/\s+/).filter(Boolean), scored = [];
        for (var i = 0; i < data.length; i++) {
          var s = scoreArticle(data[i], tokens);
          if (s > 0) scored.push([s, data[i]]);
        }
        scored.sort(function (a, b) {
          if (b[0] !== a[0]) return b[0] - a[0];
          return new Date(b[1].date) - new Date(a[1].date);
        });
        renderSuggestions(scored.slice(0, 6).map(function (p) { return p[1]; }), q);
      }).catch(function () { closePanel(); });
    }
    input.addEventListener("input", function () {
      var q = input.value.trim();
      clearTimeout(debounceTimer);
      if (q.length < 2) { closePanel(); return; }
      debounceTimer = setTimeout(function () { runQuery(q); }, 150);
    });
    input.addEventListener("keydown", function (e) {
      if (panel.hidden) return;
      var items = panel.querySelectorAll(".search-suggest-item");
      if (e.key === "ArrowDown") { e.preventDefault(); activeIndex = Math.min(activeIndex + 1, items.length - 1); highlight(items); }
      else if (e.key === "ArrowUp") { e.preventDefault(); activeIndex = Math.max(activeIndex - 1, -1); highlight(items); }
      else if (e.key === "Enter") { if (activeIndex > -1 && items[activeIndex]) { e.preventDefault(); window.location.href = items[activeIndex].getAttribute("href"); } }
      else if (e.key === "Escape") { closePanel(); }
    });
    input.addEventListener("blur", function () { setTimeout(closePanel, 150); });
    document.addEventListener("click", function (e) { if (!bar.contains(e.target)) closePanel(); });
  });

  // 8. Klaviyo newsletter signup forms & first-visit popup
  var COMPANY_ID = "W6wbWE";
  var LIST_ID = "WNfXVh";
  function isValidEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }
  document.querySelectorAll(".klaviyo-signup-form").forEach(function (form) {
    if (form.dataset.klaviyoBound) return;
    form.dataset.klaviyoBound = "1";
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var status = form.querySelector(".klaviyo-signup-status");
      var btn = form.querySelector(".klaviyo-signup-btn");
      var emailInput = form.querySelector(".klaviyo-signup-input");
      var email = (emailInput.value || "").trim();
      if (!isValidEmail(email)) {
        status.textContent = "Enter a valid email address.";
        status.className = "klaviyo-signup-status is-error";
        return;
      }
      btn.disabled = true;
      var originalLabel = btn.textContent;
      btn.textContent = "Signing up\u2026";
      status.textContent = "";
      status.className = "klaviyo-signup-status";
      fetch("https://a.klaviyo.com/client/subscriptions?company_id=" + COMPANY_ID, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "revision": "2024-10-15"
        },
        body: JSON.stringify({
          data: {
            type: "subscription",
            attributes: {
              custom_source: "unoent.com -- " + (form.getAttribute("data-variant") || "signup"),
              profile: {
                data: {
                  type: "profile",
                  attributes: { email: email }
                }
              }
            },
            relationships: {
              list: { data: { type: "list", id: LIST_ID } }
            }
          }
        })
      }).then(function (res) {
        btn.disabled = false;
        btn.textContent = originalLabel;
        if (res.ok) {
          form.reset();
          status.textContent = "You're in! Check your inbox to confirm.";
          status.className = "klaviyo-signup-status is-success";
          try { localStorage.setItem("uno_klaviyo_popup_seen", "1"); } catch (e) {}
          if (form.getAttribute("data-variant") === "popup" && window.unoKlaviyoPopupClose) {
            setTimeout(window.unoKlaviyoPopupClose, 1400);
          }
        } else {
          status.textContent = "Something went wrong. Please try again.";
          status.className = "klaviyo-signup-status is-error";
        }
      }).catch(function () {
        btn.disabled = false;
        btn.textContent = originalLabel;
        status.textContent = "Something went wrong. Please try again.";
        status.className = "klaviyo-signup-status is-error";
      });
    });
  });

  var popup = document.getElementById("uno-klaviyo-popup");
  if (popup) {
    window.unoKlaviyoPopupClose = function () {
      popup.hidden = true;
      document.documentElement.style.overflow = "";
      try { localStorage.setItem("uno_klaviyo_popup_seen", "1"); } catch (e) {}
    };
    popup.querySelectorAll("[data-klaviyo-dismiss]").forEach(function (el) {
      el.addEventListener("click", window.unoKlaviyoPopupClose);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !popup.hidden) window.unoKlaviyoPopupClose();
    });
    try {
      if (!localStorage.getItem("uno_klaviyo_popup_seen")) {
        setTimeout(function () {
          popup.hidden = false;
          document.documentElement.style.overflow = "hidden";
        }, 4500);
      }
    } catch (e) {}
  }
})();
