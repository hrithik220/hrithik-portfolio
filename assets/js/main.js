/* ==========================================================================
   Hrithik Silawat — Portfolio behaviour
   Progressive enhancement only: every section is readable with JS disabled.
   ========================================================================== */
(function () {
  'use strict';

  var $  = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------------------
     In-page navigation.
     Uses an explicit offset so the sticky header never covers the section
     heading, and so the destination is identical on every browser.
     --------------------------------------------------------------------- */
  function navOffset() {
    var nav = document.getElementById('nav');
    return (nav ? nav.getBoundingClientRect().height : 62) + 18;
  }
  function scrollToTarget(el) {
    var y = window.scrollY + el.getBoundingClientRect().top - navOffset();
    var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({
      top: Math.min(Math.max(0, y), max),
      behavior: reduceMotion ? 'auto' : 'smooth'
    });
  }

  /* ---------------------------------------------------------------------
     Theme — resolved before paint to avoid a flash of the wrong theme.
     --------------------------------------------------------------------- */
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
      btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      btn.setAttribute('title', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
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

  /* ---------------------------------------------------------------------
     Mobile drawer
     --------------------------------------------------------------------- */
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

    /* Drawer links must close the drawer *before* the browser performs the
       anchor jump. While the body carries the scroll lock the jump is
       measured against a locked document, which lands on the wrong offset. */
    $$('a[href^="#"]', drawer).forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href');
        var target = id && id.length > 1 ? document.querySelector(id) : null;
        if (!target) { setDrawer(false); return; }

        e.preventDefault();
        setDrawer(false);

        // Let the scroll lock lift before scrolling.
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
    if (a.closest('.drawer')) return; // handled above
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      var target = id && id.length > 1 ? document.querySelector(id) : null;
      if (!target) return;
      e.preventDefault();
      scrollToTarget(target);
      if (history.replaceState) history.replaceState(null, '', id);
    });
  });

  /* ---------------------------------------------------------------------
     Sticky-nav state + back-to-top
     --------------------------------------------------------------------- */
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

  /* ---------------------------------------------------------------------
     Scrollspy — marks the section currently in view.
     --------------------------------------------------------------------- */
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

  /* ---------------------------------------------------------------------
     Reveal on scroll
     --------------------------------------------------------------------- */
  var revealables = $$('.rv');
  if (revealables.length) {
    if (!('IntersectionObserver' in window) || reduceMotion) {
      revealables.forEach(function (el) { el.classList.add('v'); });
    } else {
      var reveal = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('v');
            reveal.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      revealables.forEach(function (el) { reveal.observe(el); });
    }
  }

  /* ---------------------------------------------------------------------
     Contact form — Web3Forms relay.
     The access key is a client-side relay credential (Web3Forms is designed
     for exactly this). It is kept in a config file rather than inline so it
     can be rotated without touching application code.
     --------------------------------------------------------------------- */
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

    // Honeypot: bots fill hidden fields, humans do not.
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

  /* ---------------------------------------------------------------------
     External links — mark safe new-tab behaviour consistently.
     --------------------------------------------------------------------- */
  $$('a[target="_blank"]').forEach(function (a) {
    var rel = (a.getAttribute('rel') || '').trim();
    if (rel.indexOf('noopener') === -1) {
      a.setAttribute('rel', rel ? rel + ' noopener' : 'noopener');
    }
  });

  /* ---------------------------------------------------------------------
     Footer year
     --------------------------------------------------------------------- */
  var year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
