/* ==========================================================================
   Hrithik - the 3D carousel.

   Everything here is optional enhancement. If this file never loads, the
   page still reads as a complete portfolio: the carousel falls back to a
   horizontal list of cards.

   Performance contract
   --------------------
   * No animation loop at all. The carousel moves by changing a single
     custom property, `--i`, on the stage, and the browser does the
     perspective maths from that one number.
   * The device pixel ratio is never a factor, because nothing is painted.
   * No layout is read while the carousel is being moved.

   The file used to also drive a parallax starfield, a drifting eclipse
   halo and a cursor glow on a full-viewport canvas. That layer was
   removed; the reasoning is recorded in the comment below.
   ========================================================================== */

(function () {
  'use strict';

  var $  = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var root = document.documentElement;

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarse = window.matchMedia('(pointer: coarse)').matches;
  var narrow = window.matchMedia('(max-width: 900px)').matches;

  /* ======================================================================
     Lite mode

     A low-end device gets the same composition without the motion. The
     class is applied before first paint by an inline snippet in the
     document head, so this block only has to agree with it. It switches
     the 3D deck to a native scroll-snap track, which is set in
     `carousel.css`.
     ====================================================================== */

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

  if (lite && !root.classList.contains('lite-mode')) {
    root.classList.add('lite-mode');
  }

  /* ======================================================================
     The decorative canvas layer was removed here.

     It drew a parallax starfield and a drifting eclipse halo on a
     full-viewport canvas, driven by one requestAnimationFrame loop. Three
     things made it worth removing rather than tuning.

     The design direction asks for a calm, professional surface — a plain
     canvas, at most a faint static monochrome texture, and a very slow
     starfield in dark mode only if it costs no performance. The halo was
     an indigo radial glow at 10% and 16% alpha with a drifting
     animation, which is the aurora treatment the direction rules out.

     It also cost frames. The loop repainted a full-viewport canvas on
     every frame, and the measured cost on a throttled laptop was a
     51fps scroll with a 115ms long task — both outside the budget. On a
     phone the same loop held the scroll near 73fps but still produced a
     long task over 100ms.

     And it was a second background system. `background.css` already
     provides the quiet layer the direction asks for: a 3% dot grid and a
     4% single-hue vignette, both static, both cheap. Having a starfield
     wash and a dot-grid vignette painted at the same time meant the page
     had two different notions of how deep the background should be.

     The carousel below is unaffected. It was never part of this loop.
     ====================================================================== */


  /* ======================================================================
     The 3D carousel

     One state variable, `--i` on the stage. The browser does the
     perspective maths from that single number, so moving the carousel
     never triggers a layout.

     On a touch device the deck is a native scroll-snap track instead —
     a scrolling 3D track fights the gesture, and scroll-jacking is not
     worth it.
     ====================================================================== */
  var stage = $('#carouselStage');
  var dotsWrap = $('#carouselDots');
  var rootEl = $('[data-carousel]');

  if (stage && rootEl) {
    var cards = $$('.carousel__card', stage);
    var active = 0;
    /* The scrolling deck is used on a touch pointer *and* on a narrow
       viewport. The stylesheet makes the same decision, so the script
       and the layout always agree. */
    var flowQuery = window.matchMedia('(pointer: coarse), (max-width: 900px)');
    var touchMode = flowQuery.matches;

    /* The colour the card body takes at a given depth.
     *
     * The card is a translucent panel, so fading the card faded its text
     * along with it. The text now sits on its own surface, and the
     * surface is darkened as the card moves back. That keeps the depth
     * the deck was built for and keeps every card's text at the same
     * contrast, whatever happens to be behind the card.
     *
     * The two colours are read from the stylesheet rather than hard-coded
     * here, so the surface follows the theme when the reader switches
     * between the light and dark themes. */
    var surfaceColours = null;

    function readSurfaceColours() {
      var probe = cards[0];
      if (!probe) return null;
      /* The translucent panel is the `.pcard` inside the card, not the
         card itself, so that is where the colour has to be read from. */
      var panel = probe.querySelector('.pcard');
      if (!panel) return null;
      var card = getComputedStyle(panel);
      /* The page colour behind the deck, which is what the surface is
         mixed towards as the card goes back.

         It is read from the `--canvas` custom property rather than from
         the body's background. The body paints `background: var(--canvas)`,
         but that rule lives under the theme's attribute selector, so the
         body's *computed* background was still the previous theme's colour
         at the moment the carousel repainted itself. The custom property
         on the root element is the source of truth and is always current,
         so the surface never mixes a light panel over a dark page. */
      var rootStyle = getComputedStyle(document.documentElement);
      var page = rootStyle.getPropertyValue('--canvas').trim();
      if (!page) page = getComputedStyle(document.body).backgroundColor;
      return {
        card: card.backgroundColor,
        page: page
      };
    }

    function parseRgba(value) {
      var raw = String(value || '').trim();
      if (!raw) return null;
      /* A hex colour has no alpha channel, so it is opaque. */
      var hex = raw.match(/^#([0-9a-f]{3,8})$/i);
      if (hex) {
        var h = hex[1];
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        if (h.length === 6) h = h + 'ff';
        if (h.length !== 8) return null;
        return {
          r: parseInt(h.slice(0, 2), 16),
          g: parseInt(h.slice(2, 4), 16),
          b: parseInt(h.slice(4, 6), 16),
          a: parseInt(h.slice(6, 8), 16) / 255
        };
      }
      var m = raw.match(/[\d.]+/g);
      if (!m) return null;
      return {
        r: Number(m[0]),
        g: Number(m[1]),
        b: Number(m[2]),
        a: m.length > 3 ? Number(m[3]) : 1
      };
    }

    function mix(a, b, t) {
      return [
        Math.round(a.r + (b.r - a.r) * t),
        Math.round(a.g + (b.g - a.g) * t),
        Math.round(a.b + (b.b - a.b) * t)
      ];
    }

    /* `mix` returns a plain [r, g, b] array, so the result has to be
       turned back into a colour object before it can be mixed again.
       Passing the array straight back into `mix` gave `undefined` on every
       channel, which is where the `rgb(NaN,NaN,NaN)` surface came from. */
    function asRgb(triple) {
      return { r: triple[0], g: triple[1], b: triple[2], a: 1 };
    }

    function surfaceFor(abs) {
      if (!surfaceColours) surfaceColours = readSurfaceColours();
      if (!surfaceColours) return '';
      var card = parseRgba(surfaceColours.card);
      var page = parseRgba(surfaceColours.page);
      if (!card || !page) return '';
      /* A transparent panel colour would mix to NaN and the browser would
         drop the whole declaration. Fall back to the page colour, which
         is always opaque, so the surface is always a valid colour. */
      if (!isFinite(card.r + card.g + card.b)) return '';
      if (card.a === 0) card = { r: page.r, g: page.g, b: page.b, a: 1 };
      /* The card's own colour is translucent over the page. Resolve it
         against the page first, so the mix that follows works on solid
         colours. */
      var solid = asRgb(mix(page, card, card.a));
      /* A card one step back is dimmed by a tenth, two steps by a fifth.
         The text on it keeps its own colour, so its contrast only ever
         improves as the surface darkens in the dark theme and degrades
         very slightly in the light one. */
      var t = Math.min(abs, 3) * 0.1;
      var out = mix(solid, page, t);
      return 'rgb(' + out[0] + ',' + out[1] + ',' + out[2] + ')';
    }

    /* The theme can change while the page is open, and the surface has
       to follow it. */
    if (window.matchMedia) {
      var themeQuery = window.matchMedia('(prefers-color-scheme: dark)');
      var onThemeChange = function () {
        surfaceColours = null;
        writeState();
      };
      if (typeof themeQuery.addEventListener === 'function') {
        themeQuery.addEventListener('change', onThemeChange);
      } else if (typeof themeQuery.addListener === 'function') {
        themeQuery.addListener(onThemeChange);
      }
    }

    function writeState() {
      stage.style.setProperty('--i', String(active));
      var flow = flowQuery.matches;
      for (var i = 0; i < cards.length; i++) {
        var card = cards[i];
        var offset = parseFloat(card.getAttribute('data-offset')) || i;
        var shift = offset - active;
        var abs = Math.abs(shift);
        card.style.setProperty('--offset', String(offset));
        if (flow) {
          /* In the scrolling deck every card is the same size and fully
             visible; the perspective values would only shrink it. */
          card.style.setProperty('--depth', '0');
          card.style.setProperty('--scale', '1');
          card.style.setProperty('--fade', '1');
          card.style.setProperty('--body-surface', '');
        } else {
          card.style.setProperty('--depth', String(Math.min(abs, 3) * 120));
          card.style.setProperty('--scale', (1 - Math.min(abs, 3) * 0.12).toFixed(3));
          /* The fade gives the deck its depth. It used to run all the way
             down to zero, so a card two steps to the side sat at 0.24 and
             its text was genuinely hard to read — Lighthouse measured the
             composited result at 1.4:1 against the page. The fade now
             stops at 0.45 for the cards that are still on screen, which
             keeps the depth without making the text unreadable, and a
             card more than 2.4 steps away is hidden outright.

             The fade applies to the card's visual panel only. The body
             keeps its own surface, which is darkened with the depth, so
             the text on it never changes opacity. */
          var fade = abs > 2.4 ? 0 : Math.max(0.45, 1 - Math.min(abs, 3) * 0.38);
          card.style.setProperty('--fade', fade.toFixed(3));
          card.style.setProperty('--body-surface', surfaceFor(abs));
        }
        var isActive = (i === active);
        if (isActive) card.setAttribute('data-active', 'true');
        else card.removeAttribute('data-active');
      }
      if (dotsWrap) {
        var dots = $$('.carousel__dot', dotsWrap);
        for (var d = 0; d < dots.length; d++) {
          if (d === active) dots[d].setAttribute('aria-current', 'true');
          else dots[d].removeAttribute('aria-current');
        }
      }
      if (flow) {
        var el = cards[active];
        if (el && stage.scrollTo) {
          scrollStageTo(el);
        }
      }
    }

    /* ---------- Moving the deck on a touch device ----------
       The stage is a native scroll-snap track, so the browser owns the
       gesture: the visitor swipes and the browser snaps.

       The buttons have to work on that track too, and this is where
       they used not to. The programmatic scroll asked for a smooth
       animation, and a smooth animation on a snap container is a
       request the browser is entitled to refuse: WebKit cancels it
       and snaps to the nearest position instead. The deck therefore
       moved to the wrong card, or not at all, and because the scroll
       handler then read the real scroll position back, the active
       index followed whatever the browser had decided. On a narrow
       phone the tap appeared to do nothing at all.

       The fix is to stop asking for an animation. The stage is
       scrolled to the card's snap position in one step, which is what
       the browser would have done anyway, and which the snap engine
       accepts without argument.

       The scroll handler is held off while that happens. It exists to
       turn a visitor's swipe into an active index, and a programmatic
       move is not a swipe: without the hold, the handler would read the
       intermediate scroll position and set the active index to
       whichever card it happened to pass over. */
    var programmaticScroll = false;

    function scrollStageTo(el) {
      if (!el) return;
      /* The card's own snap position is the centre of the stage less
         half the card's width, measured from the card's offset. That is
         the position the browser snaps to, so asking for it exactly
         means the browser has nothing to correct. */
      var left = el.offsetLeft - (stage.clientWidth - el.clientWidth) / 2;
      var max = stage.scrollWidth - stage.clientWidth;
      if (left < 0) left = 0;
      if (left > max) left = max;
      programmaticScroll = true;
      stage.scrollTo({ left: left, behavior: 'auto' });
      /* The hold is released on the next frame, once the scroll event
         that this move caused has been delivered. */
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { programmaticScroll = false; });
      });
    }

    /* The deck changes shape when the viewport crosses the breakpoint,
       so the state is rewritten when it does. */
    if (typeof flowQuery.addEventListener === 'function') {
      flowQuery.addEventListener('change', function () {
        touchMode = flowQuery.matches;
        writeState();
      });
    }

    /* The card surfaces are painted from the theme's colours, so they
       have to be repainted when the theme changes. */
    stage.addEventListener('carousel:refresh', function () {
      surfaceColours = null;
      writeState();
    });

    /* The theme attribute can be changed by anything: the toggle button,
       the inline head script, a script that sets `data-theme` directly,
       or a test harness. An observer catches every one of those, where
       listening only for the custom `themechange` event would miss the
       cases that do not dispatch it — and a card surface left over from
       the previous theme is a text-on-dark contrast failure waiting to
       happen. */
    if (typeof MutationObserver === 'function') {
      var themeObserver = new MutationObserver(function () {
        surfaceColours = null;
        writeState();
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme']
      });
    }

    function go(delta) {
      var next = active + delta;
      if (next < 0) next = cards.length - 1;
      if (next >= cards.length) next = 0;
      active = next;
      writeState();
    }

    function goTo(index) {
      if (index < 0 || index >= cards.length) return;
      active = index;
      writeState();
    }

    /* ---------- Dots ---------- */
    if (dotsWrap) {
      for (var i = 0; i < cards.length; i++) {
        (function (index) {
          var dot = document.createElement('button');
          dot.className = 'carousel__dot';
          dot.type = 'button';
          dot.setAttribute('role', 'tab');
          dot.setAttribute('aria-label', 'Project ' + (index + 1));
          dot.addEventListener('click', function () { goTo(index); });
          dotsWrap.appendChild(dot);
        })(i);
      }
    }

    /* ---------- Buttons ---------- */
    var prevBtn = $('[data-carousel-prev]', rootEl);
    var nextBtn = $('[data-carousel-next]', rootEl);
    if (prevBtn) prevBtn.addEventListener('click', function () { go(-1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { go(1); });

    /* ---------- Keyboard ----------
       The stage is focusable, so a visitor can tab to it and use the
       arrow keys. The buttons remain the primary route for everyone
       else. */
    stage.setAttribute('tabindex', '0');
    stage.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      else if (e.key === 'Home') { e.preventDefault(); goTo(0); }
      else if (e.key === 'End') { e.preventDefault(); goTo(cards.length - 1); }
    });

    /* ---------- Drag ----------
       Pointer drag on a fine-pointer device. The pointer capture keeps
       the gesture alive even when the cursor leaves the card. */
    if (!flowQuery.matches && window.matchMedia('(pointer: fine)').matches) {
      var dragging = false;
      var startX = 0;

      stage.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'touch') return;
        dragging = true;
        startX = e.clientX;
        stage.style.cursor = 'grabbing';
      });

      stage.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var dx = e.clientX - startX;
        if (Math.abs(dx) > 70) {
          go(dx < 0 ? 1 : -1);
          dragging = false;
          stage.style.cursor = '';
        }
      });

      function endDrag() {
        dragging = false;
        stage.style.cursor = '';
      }
      stage.addEventListener('pointerup', endDrag);
      stage.addEventListener('pointercancel', endDrag);
      stage.addEventListener('pointerleave', endDrag);
    }

    /* ---------- Touch: the scroll position is the state ----------
       On a touch device the deck is a scroll-snap track, so the browser
       owns the gesture. The active index follows the scroll position
       and is never set by the script while the visitor is dragging.

       The listener is attached whether or not the device is a touch
       device, because the deck changes shape when the window is
       resized across the breakpoint: a desktop browser narrowed to a
       phone's width becomes a scroll-snap track, and the active index
       has to follow the scroll position there too. */
    var scrollTicking2 = false;
    stage.addEventListener('scroll', function () {
      /* A move the script made is not a swipe. Without this the
         handler would read the position mid-move, set the active
         index to whichever card it happened to pass, and then the
         script would scroll again to that card. The two would push
         the deck back and forth and the buttons would look stuck. */
      if (programmaticScroll) return;
      if (scrollTicking2) return;
      scrollTicking2 = true;
      requestAnimationFrame(function () {
        scrollTicking2 = false;
        /* The active index only follows the scroll position on the
         * scrolling deck. On the 3D deck the cards are placed by
         * transform and the stage does not scroll, so there is no
         * position to read.
         *
         * The mode is read from the media query itself, which is what
         * the rest of this file uses. The variable `flow` that this
         * used to refer to was local to writeState, and was not in
         * scope here — so the handler threw "flow is not defined" on
         * every scroll, which put an error in the console of the live
         * site. */
        if (!flowQuery.matches) return;
        var mid = stage.scrollLeft + stage.clientWidth / 2;
        var best = 0;
        var bestDist = Infinity;
        for (var i = 0; i < cards.length; i++) {
          var c = cards[i];
          var centre = c.offsetLeft + c.clientWidth / 2;
          var d = Math.abs(centre - mid);
          if (d < bestDist) { bestDist = d; best = i; }
        }
        if (best !== active) { active = best; writeState(); }
      });
    }, { passive: true });

    /* The initial state is written after the first paint, not before.

       Each card's position is a 3D transform built from a `calc()` of
       custom properties, so writing the state invalidates the layout of
       the whole carousel — six cards with a perspective transform and a
       pixel-based deck gap. Doing that before the page was presented
       pushed the first paint out by a couple of hundred milliseconds.

       The stylesheet already places the first card in the centre and the
       others to either side, because the custom properties have the same
       defaults in CSS as they get from the script. So the first frame is
       already correct, and the script's write only confirms it.

       The `no-js` class is NOT removed here. It is removed by an inline
       script in the document head, before the first paint, because the
       stylesheet uses it to keep every revealable element visible. Leaving
       it on until after the paint would re-hide the whole page for a
       frame and then reveal it again — a layout shift of the entire
       document, measured at CLS 0.40 on desktop and 0.57 on mobile.

       `requestAnimationFrame` after the first frame is the earliest point
       at which the browser has presented the page. */
    function writeStateWhenPainted() {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          writeState();
        });
      });
    }
    writeStateWhenPainted();
  }

  /* The starfield's boot and resize handling went with it. There is no
     canvas to size and no loop to synchronise, so the file now does one
     thing: it drives the carousel. */

  /* Expose the carousel state for the verification suite, so the tests
     can assert on the real state rather than on the DOM alone. */
  window.__portfolioSpace = {
    get lite() { return lite; },
    get carouselActive() {
      var stageEl = $('#carouselStage');
      return stageEl ? parseFloat(stageEl.style.getPropertyValue('--i')) || 0 : 0;
    }
  };

  /* The card surfaces are painted from the theme's colours, so they have
     to be repainted when the theme changes. The event is turned into a
     `carousel:refresh`, which the carousel listens for, so the carousel
     does not have to know how the theme is set. */
  document.documentElement.addEventListener('themechange', function () {
    var stageEl = $('#carouselStage');
    if (!stageEl) return;
    var event = new Event('carousel:refresh');
    stageEl.dispatchEvent(event);
  });

})();
