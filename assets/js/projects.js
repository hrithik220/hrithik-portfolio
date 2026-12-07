/* The single source of truth for the six live projects.
 *
 * The carousel card and the detailed showcase entry for a project used
 * to carry their own copy, and they disagreed: the carousel said
 * Ominelle was a clothing brand built with Next.js, while the entry
 * below the carousel said it was a jewellery storefront. A visitor
 * scrolling the page could read both and see two different projects.
 *
 * These records fix that. Every project has one set of facts here,
 * and both places that show a project read them from this file. The
 * static HTML in index.html carries the same words, so the page still
 * reads correctly with JavaScript switched off; the script below
 * overwrites the HTML copy with this copy, which means the two can
 * never drift apart silently — if they do, this file wins.
 *
 * Every fact here comes from the owner's own material: the original
 * site (index.legacy.html.bak), the project's own README, or the
 * project's own deployed bundle. Nothing is inferred.
 */
(function (global) {
  'use strict';

  /* `card` is the short text used on the carousel card.
   * `entry` is the longer text used in the detailed showcase entry.
   * `stack` is the one list of technologies, used by both. */
  var PROJECTS = [
    {
      key: 'blood-lagbe',
      title: 'Blood Lagbe',
      stack: 'Laravel · PostgreSQL · Blade · Tailwind CSS',
      card:
        'A blood donation network for Bangladesh that connects people who need blood ' +
        'urgently with nearby donors, matched by blood group and district.',
      entry:
        'A blood donation network for Bangladesh that connects people who need blood ' +
        'urgently with nearby donors. Built end-to-end on Laravel with a PostgreSQL ' +
        'datastore and a Tailwind interface.',
    },
    {
      key: 'hridayu',
      title: 'Hridayu',
      stack: 'React · TensorFlow · Grad-CAM · PostgreSQL',
      card:
        'An AI-assisted cardiac screening and specialist-referral platform for Bangladesh, ' +
        'built on my thesis model for cardiac MRI, with Grad-CAM explainability.',
      entry:
        'An AI-assisted cardiac screening and referral platform for Bangladesh, built on my ' +
        'thesis. A clinic uploads an MRI series; the model returns a prediction, a ' +
        'confidence score and a Grad-CAM heatmap, and the case is triaged.',
    },
    {
      key: 'ominelle',
      title: 'Ominelle',
      stack: 'HTML · CSS · JavaScript · E-commerce',
      card:
        'A production e-commerce platform for a jewellery brand, with a product catalogue, ' +
        'cart state and a working checkout flow.',
      entry:
        'A production e-commerce platform for a jewellery brand, with a responsive product ' +
        'catalogue, structured product pages and a customer-facing ordering flow. A real ' +
        'storefront, not a catalogue demo.',
    },
    {
      key: 'studymate',
      title: 'StudyMate+',
      stack: 'React · Tailwind CSS · JavaScript · AI',
      card:
        'A study companion that turns notes into AI-generated flashcards, builds quizzes and ' +
        'times focus sessions, so revision stays in one place.',
      entry:
        'A study companion that turns notes into AI-generated flashcards, builds interactive ' +
        'quizzes from material and includes a focus timer, so revision sessions stay in ' +
        'one tool.',
    },
    {
      key: 'text-to-handwritten',
      title: 'Text to Handwritten',
      stack: 'JavaScript · Canvas · CSS · Web fonts',
      card:
        'Converts typed text into realistic handwritten page images, with custom handwriting ' +
        'fonts, ink colours and paper styles, rendered to canvas.',
      entry:
        'Converts typed text into realistic handwritten page images. Supports custom ' +
        'handwriting fonts, ink colours and paper styles, rendered to canvas as a page ' +
        'image rather than styled text.',
    },
    {
      key: 'avengers',
      title: 'Avengers Health Monitor',
      stack: 'HTML · CSS · JavaScript · Charting',
      card:
        'A superhero-themed health monitoring app with interactive tracking and live ' +
        'interface updates, built around a tracker for everyday health metrics.',
      entry:
        'A superhero-themed health monitoring app with interactive tracking and real-time ' +
        'interface updates, built as a front-end exercise in live state management and ' +
        'responsive visualisation.',
    },
  ];

  var byKey = {};
  for (var i = 0; i < PROJECTS.length; i++) {
    byKey[PROJECTS[i].key] = PROJECTS[i];
  }

  /* Applies one project's facts to every place on the page that shows
   * it. Each element opts in with `data-project="<key>"` and says
   * which part it wants:
   *
   *   data-project="ominelle"                    the whole entry
   *   data-project="ominelle" data-part="title"  just the title
   *   data-project="ominelle" data-part="stack"  just the technology line
   *   data-project="ominelle" data-part="text"   the long description
   *   data-project="ominelle" data-part="card"   the short description
   *
   * The carousel card uses `card`, the showcase entry uses `text`. The
   * two are written from the same record, so they cannot disagree
   * about the facts; they are only worded differently, because a card
   * has room for one sentence and an entry has room for three. */
  function apply(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll('[data-project]');
    for (var n = 0; n < nodes.length; n++) {
      var el = nodes[n];
      var record = byKey[el.getAttribute('data-project')];
      if (!record) continue;

      var part = el.getAttribute('data-part');

      if (part === 'card') {
        /* The card is the element that holds the title, the stack line
         * and the short text, so the parts inside it are filled in
         * rather than the card's own text. */
        applyParts(el, record);
        continue;
      }
      if (!part || part === 'title') {
        setText(el, record.title);
      }
      if (!part || part === 'stack') {
        setText(el, record.stack);
      }
      if (!part || part === 'text') {
        setText(el, record.entry);
      }
    }
  }

  /* Fills the title, the stack line and the short description inside
   * a card. */
  function applyParts(scope, record) {
    var title = scope.querySelector('[data-part="title"]');
    if (title) title.textContent = record.title;

    var stack = scope.querySelector('[data-part="stack"]');
    if (stack) setText(stack, record.stack);

    var text = scope.querySelector('[data-part="cardtext"]');
    if (text) text.textContent = record.card;
  }

  /* The stack line is a single string in the data but several spans in
   * the markup, one per technology. The line is written back into the
   * element as a whole when it is one element; when it is several, the
   * string is split on the separator and each part is written into one
   * span. */
  function setText(el, value) {
    if (el.children.length && el.getAttribute('data-part') === 'stack') {
      var parts = value.split(' · ');
      var kids = el.children;
      for (var k = 0; k < kids.length; k++) {
        kids[k].textContent = parts[k] !== undefined ? parts[k] : '';
      }
      return;
    }
    el.textContent = value;
  }

  global.PROJECTS = PROJECTS;
  global.applyProjectFacts = apply;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { apply(); });
  } else {
    apply();
  }
})(window);
