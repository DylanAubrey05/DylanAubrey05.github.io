// Progressive enhancements: theme, menu, LA clock, live AR(2) signal,
// active-section nav, reveal-on-scroll, interest panels and photo lightbox.
(function () {
  "use strict";

  var root = document.documentElement;
  var THEME_KEY = "da-theme";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(sel, ctx) {
    return (ctx || document).querySelector(sel);
  }
  function $$(sel, ctx) {
    return Array.prototype.slice.call((ctx || document).querySelectorAll(sel));
  }

  // ---------- Theme ----------
  function currentTheme() {
    return root.getAttribute("data-theme") ||
      (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }
  var themeLabel = $("#theme-label");
  var themeBtn = $("#theme-toggle");
  function syncThemeLabel() {
    var dark = currentTheme() === "dark";
    if (themeLabel) themeLabel.textContent = dark ? "Light" : "Dark";
    if (themeBtn) themeBtn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  }
  syncThemeLabel();
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncThemeLabel);
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (e) {
        /* storage unavailable: theme still applies for this visit */
      }
      syncThemeLabel();
    });
  }

  // ---------- Mobile menu ----------
  var menuBtn = $("#menu-btn");
  var nav = $("#nav");
  function setMenu(open) {
    if (!nav || !menuBtn) return;
    nav.classList.toggle("open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.textContent = open ? "Close" : "Menu";
  }
  if (menuBtn && nav) {
    menuBtn.addEventListener("click", function () {
      setMenu(!nav.classList.contains("open"));
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) setMenu(false);
    });
  }

  // ---------- LA clock ----------
  var clock = $("#clock");
  if (clock) {
    var fmt;
    try {
      fmt = new Intl.DateTimeFormat("en-US", {
        hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Los_Angeles"
      });
    } catch (e) {
      fmt = null;
    }
    var tick = function () {
      if (fmt) clock.textContent = "LA " + fmt.format(new Date());
    };
    tick();
    setInterval(tick, 15000);
  }

  // ---------- Live AR(2) signal (coefficients from the PM2.5 model) ----------
  var trace = $("#signal-trace");
  var head = $("#signal-head");
  var readout = $("#signal-readout");
  if (trace) {
    var MU = 4.3026, PHI1 = 0.5681, PHI2 = -0.1699, SIGMA = 0.62;
    var N = 140;
    var seed = 937; // same seed as the R analysis, for fun
    var rand = function () {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    var gauss = function () {
      var u = 1 - rand(), v = rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    var series = [0, 0];
    var step = function () {
      var n = series.length;
      var y = PHI1 * series[n - 1] + PHI2 * series[n - 2] + SIGMA * gauss();
      series.push(y);
      if (series.length > N) series.shift();
    };
    for (var i = 0; i < N; i++) step();

    var draw = function () {
      var pts = [];
      var dx = 1000 / (N - 1);
      for (var j = 0; j < series.length; j++) {
        var y = 60 - Math.max(-2.8, Math.min(2.8, series[j])) * 18;
        pts.push((j * dx).toFixed(1) + "," + y.toFixed(1));
      }
      trace.setAttribute("points", pts.join(" "));
      var last = series[series.length - 1];
      if (head) head.style.top = ((60 - Math.max(-2.8, Math.min(2.8, last)) * 18) / 120 * 100) + "%";
      if (readout) readout.textContent = "log PM2.5 ≈ " + (MU + last).toFixed(2);
    };
    draw();

    if (!reduceMotion) {
      var visible = true;
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (entries) {
          visible = entries[0].isIntersecting;
        }).observe($("#signal"));
      }
      setInterval(function () {
        if (!visible || document.hidden) return;
        step();
        draw();
      }, 160);
    }
  }

  // SVG (SMIL) animations ignore CSS, so pause them for reduced-motion users.
  if (reduceMotion) {
    $$("svg").forEach(function (svg) {
      if (svg.pauseAnimations) svg.pauseAnimations();
    });
  }

  // ---------- Active section in nav ----------
  var links = $$('.nav a[href^="#"]');
  var sections = links.map(function (a) {
    return document.getElementById(a.getAttribute("href").slice(1));
  }).filter(Boolean);
  if ("IntersectionObserver" in window && sections.length) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (a) {
          a.classList.toggle("active", a.getAttribute("href") === "#" + entry.target.id);
        });
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    sections.forEach(function (s) {
      spy.observe(s);
    });
  }

  // ---------- Reveal on scroll ----------
  var revealables = $$(".reveal");
  if (!reduceMotion && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    revealables.forEach(function (el) {
      io.observe(el);
    });
  } else {
    revealables.forEach(function (el) {
      el.classList.add("visible");
    });
  }

  // ---------- Footer year ----------
  var year = $("#year");
  if (year) year.textContent = String(new Date().getFullYear());

  // ---------- Interest panels (hash-linkable dialogs) ----------
  var panels = $$("dialog.panel");
  var panelIds = panels.map(function (d) {
    return d.id;
  });
  var lastTrigger = null;

  function loadEmbeds(dialog) {
    $$("[data-embed]", dialog).forEach(function (box) {
      if (box.dataset.loaded) return;
      var iframe = document.createElement("iframe");
      iframe.src = box.dataset.embed;
      iframe.title = box.dataset.title || "Embedded content";
      iframe.loading = "lazy";
      iframe.allow = "autoplay";
      box.innerHTML = "";
      box.appendChild(iframe);
      box.dataset.loaded = "1";
    });
  }

  function openPanel(id) {
    var dialog = document.getElementById(id);
    if (!dialog || typeof dialog.showModal !== "function") return;
    panels.forEach(function (d) {
      if (d !== dialog && d.open) d.close();
    });
    if (!dialog.open) {
      dialog.showModal();
      document.body.style.overflow = "hidden";
    }
    loadEmbeds(dialog);
  }

  function clearHash() {
    if (panelIds.indexOf(location.hash.slice(1)) !== -1) {
      history.replaceState(null, "", location.pathname + location.search + "#interests");
    }
  }

  panels.forEach(function (dialog) {
    dialog.addEventListener("close", function () {
      document.body.style.overflow = "";
      clearHash();
      if (lastTrigger) lastTrigger.focus({ preventScroll: true });
    });
    // Click on the dimmed backdrop closes the panel.
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) dialog.close();
    });
  });

  $$("[data-close]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      btn.closest("dialog").close();
    });
  });

  $$('.int-card[href^="#"]').forEach(function (card) {
    card.addEventListener("click", function (e) {
      var id = card.getAttribute("href").slice(1);
      if (panelIds.indexOf(id) === -1 || typeof HTMLDialogElement === "undefined") return;
      e.preventDefault();
      lastTrigger = card;
      history.pushState(null, "", "#" + id);
      openPanel(id);
    });
  });

  function syncFromHash() {
    var id = location.hash.slice(1);
    if (panelIds.indexOf(id) !== -1) {
      lastTrigger = document.querySelector('.int-card[href="#' + id + '"]');
      openPanel(id);
    } else {
      panels.forEach(function (d) {
        if (d.open) d.close();
      });
    }
  }
  window.addEventListener("popstate", syncFromHash);
  syncFromHash();

  // ---------- Photo lightbox ----------
  var lightbox = $("#lightbox");
  var shots = $$(".shot");
  if (lightbox && shots.length) {
    var lbImg = $("#lb-img"), lbCap = $("#lb-caption"), lbCount = $("#lb-count");
    var index = 0;
    var pad = function (n) {
      return (n < 10 ? "0" : "") + n;
    };
    var show = function (i) {
      index = (i + shots.length) % shots.length;
      var shot = shots[index];
      lbImg.src = shot.dataset.full;
      lbImg.alt = shot.querySelector("img").alt;
      lbCap.textContent = shot.dataset.caption || "";
      lbCount.textContent = pad(index + 1) + " / " + pad(shots.length);
    };
    shots.forEach(function (shot, i) {
      shot.addEventListener("click", function () {
        show(i);
        lightbox.showModal();
      });
    });
    $("#lb-prev").addEventListener("click", function () {
      show(index - 1);
    });
    $("#lb-next").addEventListener("click", function () {
      show(index + 1);
    });
    lightbox.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") show(index - 1);
      if (e.key === "ArrowRight") show(index + 1);
    });
    lightbox.addEventListener("close", function () {
      if (shots[index]) shots[index].focus({ preventScroll: true });
    });
    // Escape inside the lightbox should only close the lightbox, not the panel underneath.
    lightbox.addEventListener("cancel", function (e) {
      e.stopPropagation();
    });
  }
})();
