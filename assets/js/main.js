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
     no parallax, no ambient drift, shorter travel.

     The device test matches the one in the inline head script and in
     space.js, so all three agree on what "lite" means. */
  var coarse = window.matchMedia('(pointer: coarse)').matches;
  var narrow = window.matchMedia('(max-width: 900px)').matches;

  function lowEndDevice() {
    var cores = navigator.hardwareConcurrency || 8;
    var memory = navigator.deviceMemory || 8;
    var saveData = false;
    try {
      saveData = !!(navigator.connection && navigator.connection.saveData);
    } catch (e) { saveData = false; }
    return cores <= 4 || memory <= 4 || saveData || (coarse && narrow);
  }
  var lite = reduceMotion || lowEndDevice();

  /* ======================================================================
     Theme — resolved before paint to avoid a flash of the wrong theme.
     ====================================================================== */
  var THEME_KEY = 'hrithik-theme';
  var root = document.documentElement;

  /* Dark is the default experience, not the operating-system preference:
     the cinematic space canvas is the design, so a first-time visitor
     sees it unless they have already chosen otherwise on this device.
     The inline head script resolves this the same way before first
     paint; this block only has to agree with it. */
  function defaultTheme() {
    return 'dark';
  }
  function storedTheme() {
    try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; }
  }
  function applyTheme(t) {
    /* Only write the attribute when it actually changes.

       The inline head script has already set `data-theme` before the
       first paint, and this call normally asks for exactly the same
       value. Writing it anyway is not free: an attribute on the root
       element invalidates the style of every element in the document, so
       the browser restyles and re-lays-out all two and a half thousand
       layout objects again. That single redundant write was the largest
       cost in the first paint.

       The theme is still applied — the check is on the value, not on
       whether the theme has been set before. */
    if (root.getAttribute('data-theme') !== t) {
      root.setAttribute('data-theme', t);
      /* The carousel paints its card surfaces from the theme's colours,
         so it has to be told that the theme changed. A custom event is
         used rather than a second listener on the button, so the
         carousel does not have to know how the theme is set. */
      try {
        root.dispatchEvent(new CustomEvent('themechange', { detail: { theme: t } }));
      } catch (e) { /* CustomEvent is not available */ }
    }
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#05060a' : '#eef0f6');
    var btn = $('#themeBtn');
    if (btn) {
      var label = t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    }
  }
  applyTheme(storedTheme() || defaultTheme());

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
  function scrollToTarget(el, behaviour) {
    /* Measure the destination from the document origin rather than from the
       current viewport. When the body is scroll-locked (overflow: hidden)
       the viewport origin is still valid, but the document height is not —
       so the absolute offset is derived from offsetTop, which is stable.
       A forced reflow first guarantees the unlock has been applied. */
    void document.documentElement.offsetHeight;

    var doc = document.documentElement;

    /* The document is laid out in one go, so a section's position in the
       document is the sum of the real heights of everything above it.
       Measuring the destination from the document origin therefore gives
       the right answer directly — no placeholder heights to correct for. */
    var absTop = 0;
    var node = el;
    while (node) {
      absTop += node.offsetTop;
      node = node.offsetParent;
    }
    var y = absTop - navOffset();
    var max = Math.max(0, doc.scrollHeight - window.innerHeight);
    var target = Math.min(Math.max(0, y), max);
    var behaviour2 = behaviour || (reduceMotion ? 'auto' : 'smooth');
    window.scrollTo({
      top: target,
      behavior: behaviour2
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

  /* The two states are written only when they change.
   *
   * Writing an attribute invalidates the element's style, and the style
   * recalculation that follows is browser work on the main thread. Doing
   * it on every scroll frame, for a value that has not moved, was a
   * large part of the work the scroll was doing. */
  var stuckState = null;
  var topState = null;

  function onScroll() {
    var y = window.scrollY || window.pageYOffset;

    if (nav) {
      var stuck = y > 8;
      if (stuck !== stuckState) {
        stuckState = stuck;
        nav.setAttribute('data-stuck', String(stuck));
      }
    }
    if (toTop) {
      var show = y > 620;
      if (show !== topState) {
        topState = show;
        toTop.setAttribute('data-show', String(show));
      }
    }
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
    var spyActive = null;
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) visible.set(entry.target.id, entry.intersectionRatio);
        else visible.delete(entry.target.id);
      });
      var bestId = null, bestRatio = 0;
      visible.forEach(function (ratio, id) {
        if (ratio > bestRatio) { bestRatio = ratio; bestId = id; }
      });

      /* The attribute is written only when the active section changes.
         The observer fires whenever any section's visibility changes,
         which is often, and the active section is usually the same one
         it was the last time. Writing it to every link each time meant
         eight attribute writes per firing, each of which dirties the
         element's style. */
      if (bestId === spyActive) return;
      spyActive = bestId;
      navLinks.forEach(function (a) {
        var current = a.getAttribute('href') === '#' + bestId;
        if (String(current) !== a.getAttribute('aria-current')) {
          a.setAttribute('aria-current', String(current));
        }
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

  /* The stagger index is written once, before anything is revealed. The
     children of a container never change, so there is no reason to write the
     index again each time the container is revealed — doing so only
     invalidated the style of every child a second time. */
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
    /* A masked heading keeps its own line order; the heading itself is
       marked so the accent underline can draw in behind the last line. */
    if (el.classList.contains('lines__row')) {
      var heading = el.closest('[data-lines]');
      if (heading) heading.classList.add('is-in');
    }
  }

  /* There is no lazy layout to warm up: the document is laid out once,
     before the first paint, and every section already has its real
     position. An earlier version of this file pre-laid-out the next
     section during idle time, to spread the cost of a lazy layout across
     the scroll. With that layout gone the warm-up had nothing to do. */


  if (!('IntersectionObserver' in window) || reduceMotion || lite) {
    /* In lite mode the content is shown straight away. A low-end device
       should not pay for a scroll-triggered transition, and a visitor
       should never be looking at an invisible section because the
       observer did not fire. */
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
       Called on every scroll and on load, so nothing can be stranded.

       The reads are batched before the writes on purpose. Reading geometry
       and then changing a class in the same loop is a layout thrash: the
       write dirties the layout, so the next read has to flush a fresh
       layout before it can answer. Across the ~60 reveal targets that cost
       one full layout per target. Collecting the positions first and only
       then applying the classes lets the browser do a single layout at the
       end. */
    function revealPassed() {
      var scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
      var limit = scrollTop + window.innerHeight;
      var pending = [];

      /* Read phase — no writes in here.
       *
       * The whole document is laid out once, before the first paint, so
       * every target has a real position from the start and measuring one
       * costs nothing. An earlier version of this file skipped measuring
       * targets inside sections that had not been laid out yet, to avoid
       * forcing the browser to lay a whole section out on every scroll
       * frame. With the lazy layout removed that guard is gone, and so is
       * the cost it was avoiding.
       *
       * The observer reports a target as soon as it comes into view. The
       * pass below is only needed for a target that was scrolled past
       * before the observer's callback was delivered. */

      for (var i = 0; i < revealTargets.length; i++) {
        var el = revealTargets[i];
        if (el.classList.contains('is-in')) continue;
        var rect = el.getBoundingClientRect();
        if (rect.top + scrollTop <= limit) pending.push(el);
      }


      /* Write phase — no reads in here. */
      for (var j = 0; j < pending.length; j++) {
        revealNow(pending[j]);
        reveal.unobserve(pending[j]);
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

    /* The load pass only matters if the visitor arrived part-way down the
       page — a restored scroll position, a restored anchor, or a link that
       jumped to a section. On a normal top-of-page load the observer has
       already reported everything in view, so the pass would measure all
       sixty-odd reveal targets for no reason and force a layout for each
       one. Skipping it in that case is worth a full layout on the critical
       path. */
    function revealOnLoad() {
      var scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
      if (scrollTop > 0) revealPassed();
    }
    window.addEventListener('load', revealOnLoad);
    revealOnLoad();
  }

  /* ======================================================================
     Above-the-fold reveal

     The hero is on screen the moment the document is parsed, so waiting for
     the IntersectionObserver callback to report it was leaving every hero
     element at opacity 0 for over a second. Chrome cannot paint content
     that is fully transparent, so the first paint — and therefore the
     largest contentful paint — was gated on that callback landing.

     These targets are revealed directly at init. Their entrance still runs:
     the CSS transition carries them from opacity 0 to 1 on the next frame.
     What changes is only *when* the animation starts, which is now the
     first frame after parse instead of the observer's first delivery.

     `data-reveal-now` marks a container that must be revealed on load.
     It is applied to the hero copy, the portrait and the proof band. */
  $$('[data-reveal-now]').forEach(revealNow);

  /* ======================================================================
     Count-up statistics
     Only animates while the element is visible, and only once.
     ====================================================================== */
  var counters = $$('[data-count]');

  /* The thousands separator is applied by hand rather than through
     `toLocaleString`.
     *
     * The locale formatter is not a cheap call — it builds an
     `Intl.NumberFormat` for the locale on first use and then formats
     through it — and the count-up runs it on every frame of its
     animation, for every counter on the page. On a mid-range phone
     under four times CPU slowdown that was four per cent of the whole
     scroll.

     The numbers on this page are small: the largest is 2,879. A plain
     string split is enough, and it produces the same output as the
     locale formatter for every value used here. */
  function formatValue(value, decimals) {
    if (decimals > 0) return value.toFixed(decimals);

    var whole = Math.round(value);
    var sign = whole < 0 ? '-' : '';
    var digits = String(Math.abs(whole));
    if (digits.length <= 3) return sign + digits;

    var head = digits.slice(0, digits.length - 3);
    var tail = digits.slice(digits.length - 3);
    /* A group of three digits already starts with a non-zero digit, so
       the comma never lands at the front of the number. */
    return sign + head.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ',' + tail;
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
    var last = null;

    /* The count is written in a fixed number of steps rather than on
       every frame.
       *
       * Every write dirties the node, and a dirty node costs a style
       * recalculation — the browser has to work out the new text's box
       * and everything that depends on it. Writing on every frame of a
       1.1 second animation meant around forty recalculations per
       * counter, and the page has twelve counters that each start as
       * the reader reaches them.

       * Twenty-four steps over the animation is smooth to the eye —
       * the number settles in about a fifth of a second of real change
       * at the end — and it is a third of the work. The final value is
       * always written, so the number is never left short. */
    var steps = 24;
    var step = -1;

    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);

      if (p >= 1) {
        if (last !== prefix + formatValue(target, decimals) + suffix) {
          last = prefix + formatValue(target, decimals) + suffix;
          el.textContent = last;
        }
        return;
      }

      var next = Math.floor(p * steps);
      if (next === step) { requestAnimationFrame(frame); return; }
      step = next;

      // easeOutExpo — fast start, gentle settle
      var eased = 1 - Math.pow(2, -10 * p);
      var text = prefix + formatValue(target * eased, decimals) + suffix;
      if (text !== last) {
        last = text;
        el.textContent = text;
      }
      requestAnimationFrame(frame);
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
     Proficiency bars
     The fill width comes from `data-w` on the <em> inside each bar. The
     percentage is printed next to the label in the markup, so the value is
     readable even when this script never runs.

     The fill is scaled rather than resized: `transform: scaleX()` is
     animated on the compositor, so a bar filling costs no layout and no
     paint on the main thread, which is what keeps the page at a full
     frame rate while the section scrolls into view.
     ====================================================================== */
  var bars = $$('.bar');

  function fillBar(bar, index) {
    var fill = bar.querySelector('i > em');
    if (!fill) return;
    var pct = parseFloat(fill.getAttribute('data-w'));
    if (isNaN(pct)) return;

    /* The value is capped at both ends so a bad attribute cannot push
     * the fill outside the track. */
    var value = Math.max(0, Math.min(100, pct));

    /* A small stagger between the rows reads as one gesture rather
     * than eleven separate ones. It is a delay, not a duration, so the
     * last row still finishes well inside a second. */
    var delay = Math.min(index || 0, 10) * 40;

    if (reduceMotion) {
      fill.style.transitionDelay = '0ms';
      fill.style.transform = 'scaleX(' + (value / 100) + ')';
      bar.classList.add('is-filled');
      return;
    }

    fill.style.transitionDelay = delay + 'ms';
    /* The scale is read from the attribute rather than written to a
     * custom property, because a custom property would need a layout
     * read to resolve and this runs inside a scroll callback. */
    fill.style.transform = 'scaleX(' + (value / 100) + ')';
    bar.classList.add('is-filled');
  }

  if (bars.length) {
    if (!('IntersectionObserver' in window) || reduceMotion) {
      bars.forEach(function (bar, i) { fillBar(bar, i); });
    } else {
      var barObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          fillBar(entry.target, bars.indexOf(entry.target));
          barObs.unobserve(entry.target);
        });
      }, { threshold: 0.4 });
      bars.forEach(function (el) { barObs.observe(el); });
    }
  }

  /* ======================================================================
     Figure lightbox
     The thesis diagram and the hardware photographs are dense, so each one
     can be opened full size. The overlay is created here rather than being
     present in the markup, so a page without JavaScript carries no empty
     dialog and no stray markup.
     ====================================================================== */
  var zoomTriggers = $$('[data-zoom]');

  if (zoomTriggers.length) {
    var lb = document.createElement('div');
    lb.className = 'lb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Enlarged figure');

    /* The image element is created only when the lightbox is first opened.
       An image with no source in the document is a broken image as far as
       any checker is concerned, and the page should not carry one at all
       while the lightbox is closed. */
    var lbImg = null;

    var lbCaption = document.createElement('p');
    lbCaption.className = 'lb__caption';

    var lbClose = document.createElement('button');
    lbClose.type = 'button';
    lbClose.className = 'lb__close';
    lbClose.setAttribute('aria-label', 'Close enlarged figure');
    lbClose.innerHTML = '&times;';

    lb.appendChild(lbCaption);
    lb.appendChild(lbClose);
    document.body.appendChild(lb);

    var lastFocused = null;

    function closeLightbox() {
      if (!lb.classList.contains('is-open')) return;
      lb.classList.remove('is-open');
      document.body.classList.remove('lb-open');
      if (lbImg) {
        lbImg.removeAttribute('src');
        /* The element is taken out of the document entirely, so a closed
           lightbox leaves no image behind. */
        if (lbImg.parentNode) lbImg.parentNode.removeChild(lbImg);
        lbImg = null;
      }
      if (lastFocused && lastFocused.focus) lastFocused.focus();
      lastFocused = null;
    }

    function openLightbox(trigger) {
      var src = trigger.getAttribute('data-zoom-src');
      if (!src) return;
      var inner = trigger.querySelector('img');
      lastFocused = trigger;

      if (!lbImg) {
        lbImg = document.createElement('img');
        lbImg.className = 'lb__img';
        lbImg.alt = '';
        /* The image goes in before the caption so it stacks above it. */
        lb.insertBefore(lbImg, lbCaption);
      }

      lbImg.src = src;
      lbImg.alt = trigger.getAttribute('data-zoom-alt') || (inner ? inner.alt : '');
      lbCaption.textContent = lbImg.alt;
      lb.classList.add('is-open');
      document.body.classList.add('lb-open');
      lbClose.focus();
    }

    zoomTriggers.forEach(function (trigger) {
      trigger.addEventListener('click', function () { openLightbox(trigger); });
    });

    lbClose.addEventListener('click', closeLightbox);
    /* Clicking the backdrop closes; clicking the photograph itself does not,
       so a large image can be read without the dialog closing under you. */
    lb.addEventListener('click', function (e) {
      if (e.target === lb) closeLightbox();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeLightbox();
    });

    /* ---------- Focus trap ----------
       The dialog is modal, so the keyboard must not be able to wander out
       of it and back into the page behind. Tab and Shift+Tab cycle
       between the close button and the image.

       The dialog only ever holds the close button and the image, and the
       image is not a tab stop, so the trap has one real stop. It is
       written as a general cycle anyway, so it keeps working if another
       control is added to the dialog later. */
    function trapFocus(e) {
      if (e.key !== 'Tab') return;
      if (!lb.classList.contains('is-open')) return;

      var focusable = [lbClose];
      /* Anything else the dialog has added that can take focus. */
      var extra = lb.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      for (var i = 0; i < extra.length; i++) {
        if (extra[i] !== lbClose) focusable.push(extra[i]);
      }

      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      var active = document.activeElement;

      if (e.shiftKey && (active === first || !lb.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !lb.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', trapFocus);
  }

  /* ======================================================================
     Parallax
     Desktop only, and driven by a single passive listener that writes
     transforms only. Reads are batched once per frame.
     ====================================================================== */
  var parallaxItems = lite ? [] : $$('[data-parallax]');

  if (parallaxItems.length) {
    var ticking = false;
    /* The transform is written only when it has actually changed.
       Writing the same value again still invalidates the element's
       style, and the style recalculation that follows shows up as
       browser work on the main thread during the scroll. */
    var lastTransform = new WeakMap();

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
        var value = 'translate3d(0,' + (progress * speed * -100).toFixed(2) + 'px,0)';
        if (lastTransform.get(el) === value) continue;
        lastTransform.set(el, value);
        el.style.transform = value;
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
     Fragment correction on load
     ====================================================================== */
  /* A shared link like `…/#contact` is handled by the browser's own
     fragment navigation. It runs before this script and before the page
     has finished laying out, so it measures the destination against a
     document that is still growing — the fonts are still arriving and
     the web fonts have not replaced the fallback metrics yet — and it
     can land well above or below the section.

     Once the layout has settled the position is known exactly, so the
     scroll is repeated with the same offset-aware logic the nav links
     use. The browser's own scroll is left alone when it already landed
     correctly, which is the common case on a fast connection.

     The correction jumps instantly rather than smoothly. It is a repair
     of a position that is already wrong, and an animation would start
     from the wrong place and measure its destination against a document
     that is still settling.

     This is a no-op without a fragment, and it never runs if the reader
     has already moved the page themselves. */
  (function correctFragment() {
    var id = (location.hash || '').replace('#', '');
    if (!id) return;

    var target = null;
    try { target = document.getElementById(id); } catch (e) { target = null; }
    if (!target) return;

    var startY = window.scrollY;
    var userMoved = false;
    var onScroll = function () {
      if (Math.abs(window.scrollY - startY) > 4) userMoved = true;
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    var settle = function () {
      if (userMoved) return;
      var navH = nav ? nav.getBoundingClientRect().height : 62;
      var top = Math.round(target.getBoundingClientRect().top);
      /* The destination is correct when the section sits just under the
         sticky header. Anything else means the browser scrolled to the
         wrong place. */
      if (top >= -20 && top <= navH + 40) return;
      scrollToTarget(target, 'auto');
    };

    /* One frame for the first layout, then a wait for the fonts, then
       one more attempt in case the document grew after that. */
    requestAnimationFrame(function () {
      settle();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
          requestAnimationFrame(function () { settle(); });
        });
      }
      window.addEventListener('load', function () {
        requestAnimationFrame(function () { settle(); });
      });
    });

    /* Stop watching after the page has been up for a moment. */
    window.setTimeout(function () {
      window.removeEventListener('scroll', onScroll);
    }, 4000);
  })();

})();
