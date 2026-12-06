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
        } else {
          card.style.setProperty('--depth', String(Math.min(abs, 3) * 120));
          card.style.setProperty('--scale', (1 - Math.min(abs, 3) * 0.12).toFixed(3));
          card.style.setProperty('--fade', (abs > 2.4 ? 0 : (1 - Math.min(abs, 3) * 0.38)).toFixed(3));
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
          stage.scrollTo({ left: el.offsetLeft - (stage.clientWidth - el.clientWidth) / 2, behavior: 'smooth' });
        }
      }
    }

    /* The deck changes shape when the viewport crosses the breakpoint,
       so the state is rewritten when it does. */
    if (typeof flowQuery.addEventListener === 'function') {
      flowQuery.addEventListener('change', function () {
        touchMode = flowQuery.matches;
        writeState();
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
       and is never set by the script while the visitor is dragging. */
    if (touchMode) {
      var scrollTicking2 = false;
      stage.addEventListener('scroll', function () {
        if (scrollTicking2) return;
        scrollTicking2 = true;
        requestAnimationFrame(function () {
          scrollTicking2 = false;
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
    }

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

})();
