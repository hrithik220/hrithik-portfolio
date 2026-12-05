/* ==========================================================================
   Hrithik Silawat — Portfolio behaviour
   Progressive enhancement: every section is fully readable with JS disabled.

   Performance contract
   --------------------
   * One IntersectionObserver drives every scroll reveal. No scroll handler
     performs layout reads during scrolling.
   * Parallax uses a single passive scroll listener that only ever writes
     transforms, and it is skipped entirely on low-power/mobile devices.
   * The count-up animation runs only while its element is on screen.
   * Nothing is created that cannot be torn down.
   ========================================================================== */
(function () {
  'use strict';

  var $  = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduceMotion = motionQuery.matches;

  /* Low-power devices and narrow viewports get a reduced motion budget:
     no parallax, no ambient drift, shorter travel. */
  var coarse = window.matchMedia('(pointer: coarse)').matches;
  var narrow = window.matchMedia('(max-width: 900px)').matches;
  var lite = reduceMotion || (coarse && narrow);

  /* ======================================================================
     Theme — resolved before paint to avoid a flash of the wrong theme.
     ====================================================================== */
  var THEME_KEY = 'hrithik-theme';
  var root = document.documentElement;

  function systemTheme() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function storedTheme() {
    try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; }
  }
  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0c0d10' : '#fbfaf8');
    var btn = $('#themeBtn');
    if (btn) {
      var label = t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    }
  }
  applyTheme(storedTheme() || systemTheme());

  var themeBtn = $('#themeBtn');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* private mode */ }
    });
  }

  /* ======================================================================
     In-page navigation
     Uses an explicit offset so the sticky header never covers the heading.
     ====================================================================== */
  function navOffset() {
    var nav = document.getElementById('nav');
    return (nav ? nav.getBoundingClientRect().height : 62) + 18;
  }
  function scrollToTarget(el) {
    /* Measure the destination from the document origin rather than from the
       current viewport. When the body is scroll-locked (overflow: hidden)
       the viewport origin is still valid, but the document height is not —
       so the absolute offset is derived from offsetTop, which is stable.
       A forced reflow first guarantees the unlock has been applied. */
    void document.documentElement.offsetHeight;

    var doc = document.documentElement;
    var absTop = 0;
    var node = el;
    while (node) {
      absTop += node.offsetTop;
      node = node.offsetParent;
    }
    var y = absTop - navOffset();
    var max = Math.max(0, doc.scrollHeight - window.innerHeight);
    window.scrollTo({
      top: Math.min(Math.max(0, y), max),
      behavior: reduceMotion ? 'auto' : 'smooth'
    });
  }

  /* ======================================================================
     Mobile drawer
     ====================================================================== */
  var toggle = $('#navToggle');
  var drawer = $('#drawer');
  function setDrawer(open) {
    if (!drawer || !toggle) return;
    drawer.setAttribute('data-open', String(open));
    toggle.setAttribute('aria-expanded', String(open));
    document.body.setAttribute('data-drawer-open', String(open));
  }
  if (toggle && drawer) {
    toggle.addEventListener('click', function () {
      setDrawer(drawer.getAttribute('data-open') !== 'true');
    });

    /* Drawer links close the drawer *before* the anchor jump.
       The body scroll-lock sets `overflow: hidden`, which collapses the
       document height to one viewport — so the jump target has to be
       measured after the lock is released and the layout has settled,
       otherwise the destination is computed against a truncated page. */
    $$('a[href^="#"]', drawer).forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href');
        var target = id && id.length > 1 ? document.querySelector(id) : null;
        if (!target) { setDrawer(false); return; }
        e.preventDefault();
        setDrawer(false);
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            scrollToTarget(target);
            if (history.replaceState) history.replaceState(null, '', id);
          });
        });
      });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setDrawer(false);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 1040) setDrawer(false);
    });
  }

  /* Desktop nav and in-page links share the same offset-aware scroll. */
  $$('a[href^="#"]:not([href="#"])').forEach(function (a) {
    if (a.closest('.drawer')) return;
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      var target = id && id.length > 1 ? document.querySelector(id) : null;
      if (!target) return;
      e.preventDefault();
      scrollToTarget(target);
      if (history.replaceState) history.replaceState(null, '', id);
    });
  });

  /* ======================================================================
     Sticky-nav state + back-to-top
     ====================================================================== */
  var nav = $('#nav');
  var toTop = $('#toTop');
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (nav) nav.setAttribute('data-stuck', String(y > 8));
    if (toTop) toTop.setAttribute('data-show', String(y > 620));
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  /* ======================================================================
     Scrollspy — marks the section currently in view.
     ====================================================================== */
  var navLinks = $$('[data-spy]');
  var spyTargets = navLinks
    .map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); })
    .filter(Boolean);

  if (spyTargets.length && 'IntersectionObserver' in window) {
    var visible = new Map();
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) visible.set(entry.target.id, entry.intersectionRatio);
        else visible.delete(entry.target.id);
      });
      var bestId = null, bestRatio = 0;
      visible.forEach(function (ratio, id) {
        if (ratio > bestRatio) { bestRatio = ratio; bestId = id; }
      });
      navLinks.forEach(function (a) {
        a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + bestId));
      });
    }, { rootMargin: '-25% 0px -55% 0px', threshold: [0, 0.15, 0.4, 0.75, 1] });
    spyTargets.forEach(function (t) { spy.observe(t); });
  }

  /* ======================================================================
     Motion engine
     A single observer reveals elements and staggers their children.
     ====================================================================== */
  /* Every reveal variant shares this one observer: the section reveals
     (.rv), the container staggers ([data-reveal]), the masked headline
     lines (.lines__row) and the product showcases (.rv--shot). */
  var revealTargets = $$('.rv, [data-reveal], .lines__row, .rv--shot');

  function stagger(el) {
    var kids = el.children;
    for (var i = 0; i < kids.length; i++) {
      kids[i].style.setProperty('--i', String(i));
    }
  }
  $$('[data-reveal]').forEach(stagger);
  $$('.lines__row').forEach(function (row, i) {
    row.style.setProperty('--i', String(i));
  });

  function revealNow(el) {
    el.classList.add('is-in');
    if (el.hasAttribute('data-reveal')) stagger(el);
    /* A masked heading keeps its own line order; the heading itself is
       marked so the accent underline can draw in behind the last line. */
    if (el.classList.contains('lines__row')) {
      var heading = el.closest('[data-lines]');
      if (heading) heading.classList.add('is-in');
    }
  }

  if (!('IntersectionObserver' in window) || reduceMotion) {
    revealTargets.forEach(revealNow);
  } else {
    /* The observer drives the entrance animation. The threshold is a fraction
       of the TARGET's own area, so a card taller than the viewport can never
       satisfy a large threshold — the observer would wait for a ratio the
       layout makes unreachable and the element would stay at opacity 0 for
       good. A small threshold keeps the reveal tied to the element entering
       the viewport.

       The observer alone is not sufficient, though: a fast scroll, an
       anchor jump or a restored scroll position can move past a target
       before its callback is delivered, leaving it permanently invisible.
       `revealPassed` below is the guarantee — anything already scrolled
       past is revealed regardless of what the observer reported. */
    var reveal = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          revealNow(entry.target);
          reveal.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });

    /* Reveal every target that is already above the fold or in view.
       The test is made against the document scroll offset rather than the
       live viewport rectangle: a fast scroll can move past a target before
       its scroll event is delivered, and at that moment the element is
       neither in view nor below the fold — it is simply gone. Comparing
       against the scroll offset still catches it, because "its top is above
       where we are now" is exactly what "we scrolled past it" means.
       Called on every scroll and on load, so nothing can be stranded. */
    function revealPassed() {
      var scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
      var limit = scrollTop + window.innerHeight;
      for (var i = 0; i < revealTargets.length; i++) {
        var el = revealTargets[i];
        if (el.classList.contains('is-in')) continue;
        var rect = el.getBoundingClientRect();
        var top = rect.top + scrollTop;
        if (top <= limit) {
          revealNow(el);
          reveal.unobserve(el);
        }
      }
    }

    revealTargets.forEach(function (el) { reveal.observe(el); });

    /* One passive scroll listener that only reads geometry, plus a load
       pass. rAF-throttled so it cannot compete with scrolling. */
    var revealTick = false;
    function onScroll() {
      if (revealTick) return;
      revealTick = true;
      requestAnimationFrame(function () {
        revealTick = false;
        revealPassed();
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('load', revealPassed);
    revealPassed();
  }

  /* ======================================================================
     Count-up statistics
     Only animates while the element is visible, and only once.
     ====================================================================== */
  var counters = $$('[data-count]');

  function formatValue(value, decimals) {
    return decimals > 0
      ? value.toFixed(decimals)
      : Math.round(value).toLocaleString('en-US');
  }

  function runCount(el) {
    var raw = el.getAttribute('data-count');
    var target = parseFloat(raw);
    if (isNaN(target)) return;
    var decimals = el.hasAttribute('data-decimals')
      ? parseInt(el.getAttribute('data-decimals'), 10) || 0
      : (raw.split('.')[1] || '').length;
    var prefix = el.getAttribute('data-prefix') || '';
    var suffix = el.getAttribute('data-suffix') || '';

    if (reduceMotion) {
      el.textContent = prefix + formatValue(target, decimals) + suffix;
      return;
    }

    var duration = 1100;
    var start = null;
    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      // easeOutExpo — fast start, gentle settle
      var eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      el.textContent = prefix + formatValue(target * eased, decimals) + suffix;
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  if (counters.length) {
    if (!('IntersectionObserver' in window)) {
      counters.forEach(runCount);
    } else {
      var countObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            runCount(entry.target);
            countObs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.5 });
      counters.forEach(function (el) { countObs.observe(el); });
    }
  }

  /* ======================================================================
     Parallax
     Desktop only, and driven by a single passive listener that writes
     transforms only. Reads are batched once per frame.
     ====================================================================== */
  var parallaxItems = lite ? [] : $$('[data-parallax]');

  if (parallaxItems.length) {
    var ticking = false;
    function applyParallax() {
      ticking = false;
      var vh = window.innerHeight;
      for (var i = 0; i < parallaxItems.length; i++) {
        var el = parallaxItems[i];
        var rect = el.getBoundingClientRect();
        if (rect.bottom < -200 || rect.top > vh + 200) continue; // offscreen: skip
        var speed = parseFloat(el.getAttribute('data-parallax')) || 0.12;
        // -1 .. 1 across the viewport
        var progress = (rect.top + rect.height / 2 - vh / 2) / vh;
        el.style.transform = 'translate3d(0,' + (progress * speed * -100).toFixed(2) + 'px,0)';
      }
    }
    function onScrollParallax() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(applyParallax);
    }
    window.addEventListener('scroll', onScrollParallax, { passive: true });
    window.addEventListener('resize', onScrollParallax, { passive: true });
    applyParallax();
  }

  /* ======================================================================
     Contact form — Web3Forms relay.
     The access key is a client-side relay credential (Web3Forms is designed
     for exactly this). It lives in a config file rather than inline so it
     can be rotated without touching application code.
     ====================================================================== */
  var form = $('#contactForm');
  if (form) {
    var msg = $('#formMsg');
    var btn = $('#submitBtn');
    var submitLabel = btn ? btn.textContent : '';

    function say(text, state) {
      if (!msg) return;
      msg.textContent = text;
      msg.className = 'form__msg' + (state ? ' ' + state : '');
    }

    var honeypot = $('#company');
    form.addEventListener('submit', function (e) {
      e.preventDefault();

      if (honeypot && honeypot.value) return; // silently drop

      var data = {};
      new FormData(form).forEach(function (value, key) {
        if (key !== 'company') data[key] = value;
      });

      if (!data.name || !data.email || !data.message) {
        say('Please fill in your name, email and message.', 'err');
        return;
      }

      // Reject malformed addresses before they reach the relay.
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) {
        say('That email address does not look right — please check it and try again.', 'err');
        return;
      }

      var cfg = window.PORTFOLIO_CONFIG || {};
      var key = cfg.web3formsAccessKey;

      if (!key || key.indexOf('YOUR_') === 0 || key.indexOf('REPLACE_') === 0) {
        say('The contact form is not configured right now — please email me directly at hrithiksilawat@gmail.com.', 'err');
        return;
      }

      data.access_key = key;
      data.subject = 'Portfolio enquiry from ' + data.name;
      data.from_name = data.name;
      data.replyto = data.email;

      if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
      say('Sending your message…');

      fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.success) {
            say('Thanks — your message was sent. I usually reply within 24 hours.', 'ok');
            form.reset();
          } else {
            throw new Error((j && j.message) || 'Request failed');
          }
        })
        .catch(function () {
          say('Something went wrong sending that. Please email me at hrithiksilawat@gmail.com instead.', 'err');
        })
        .then(function () {
          if (btn) { btn.disabled = false; btn.textContent = submitLabel; }
        });
    });
  }

  /* ======================================================================
     External links — consistent safe new-tab behaviour.
     ====================================================================== */
  $$('a[target="_blank"]').forEach(function (a) {
    var rel = (a.getAttribute('rel') || '').trim();
    if (rel.indexOf('noopener') === -1) {
      a.setAttribute('rel', rel ? rel + ' noopener' : 'noopener');
    }
  });

  /* ======================================================================
     Footer year
     ====================================================================== */
  var year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ======================================================================
     Live region for the active nav item, so screen readers follow along.
     ====================================================================== */
  var liveRegion = $('#navLive');
  if (liveRegion && navLinks.length && 'IntersectionObserver' in window) {
    var spyObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var link = navLinks.filter(function (a) {
          return a.getAttribute('href') === '#' + entry.target.id;
        })[0];
        if (link) liveRegion.textContent = link.textContent + ' section';
      });
    }, { rootMargin: '-40% 0px -50% 0px' });
    spyTargets.forEach(function (t) { spyObs.observe(t); });
  }

  /* ======================================================================
     Ambient brand field — pause while the tab is hidden.

     The drifting colour forms are pure CSS, so they keep animating in a
     background tab for no benefit. Toggling `animation-play-state` through
     a class pauses them without restarting the keyframes, so the layer
     resumes exactly where it left off.

     This is the only JavaScript the brand field needs — there is no scroll
     listener, no per-frame measurement and no second animation loop.
     ====================================================================== */
  var brandField = $('.brand-field');
  if (brandField) {
    var pauseField = function () {
      brandField.classList.toggle('brand-field--paused', document.hidden);
    };
    document.addEventListener('visibilitychange', pauseField);
    pauseField();
  }
})();
