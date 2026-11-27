(() => {
  if (window.__evvDirectLoaded) return;
  window.__evvDirectLoaded = true;

  const approved = new Set([
    "hold", "pick up", "drop", "transfer", "place", "toss",
    "receive", "carry", "push", "slide", "lift", "pull", "lower",
    "rotate", "flip", "tilt", "bend", "tear", "crack", "stretch",
    "peel", "untangle", "break", "pluck", "fold", "unfasten",
    "insert", "unfold", "hook", "extract", "roll", "unroll", "unhook",
    "wrap", "unscrew", "fasten", "screw", "unwrap", "tie", "untie",
    "tuck", "untuck", "rub", "knead", "shake", "stroke", "tap",
    "press", "strike", "touch", "squeeze", "pour", "dip", "rinse",
    "type", "swipe", "twist", "scroll", "cut", "chop", "slice",
    "pierce", "hammer", "pry", "sand", "wipe", "brush", "spread",
    "sweep", "mark", "scrub", "scrape", "stir", "scoop", "spray",
    "blow", "dispense", "feed", "guide", "thread", "loop", "shave",
    "iron", "curl", "grind", "comb", "pipe"
  ]);

  const discouraged = new Set([
    "reach", "grasp", "regrasp", "release", "extend arm", "approach",
    "prepare", "finish", "complete", "inspect", "check", "examine",
    "verify", "organize", "grade", "select", "choose", "isolate",
    "sort", "fill", "align", "arrange", "straighten", "line up",
    "square up", "reposition", "shift", "adjust", "rearrange", "tidy",
    "handle", "manipulate", "use", "process", "perform", "work",
    "work on", "interact with", "deal with", "operate", "apply",
    "move", "go", "do", "make", "discard", "sew", "knit", "stitch",
    "put", "clean", "fix"
  ]);

  const advice = {
    "reach": ["Reach is a hand phase. Absorb it into the action that follows.", "Manual review required: identify the next visible action."],
    "grasp": ["Grasp is a hand phase. Include it in the action being performed.", "Manual review required: identify the next visible action."],
    "regrasp": ["Absorb regrasp into the neighbouring action.", "Check whether rotate or hold applies."],
    "release": ["Release belongs to the preceding action.", "Manual review required: identify the preceding action."],
    "extend arm": ["Extend arm is a hand phase. Absorb it into the action it leads into.", "Manual review required: identify the following action."],
    "approach": ["Approach is a hand phase. Absorb it into the action it leads into.", "Manual review required: identify the following action."],
    "straighten": ["The quick guide gives spread as an example of replacing straighten.", "Consider spread only if the visible hand motion matches."],
    "move": ["Move is too general. Describe the specific hand motion or path.", "Check whether carry, slide, push, or pull fits the video."],
    "discard": ["Discard is non-specific. Describe how the object is removed.", "Check whether drop, toss, pour, or scrape fits the video."],
    "open": ["Open describes a result rather than the hand motion. It is a last resort.", "Check whether push, pull, lift, or unscrew describes the motion."],
    "close": ["Close describes a result rather than the hand motion. It is a last resort.", "Check whether push or pull describes the motion."],
    "put": ["The quick guide gives drop as the correction when put means letting go.", "Consider drop only if the object falls without control."],
    "clean": ["Clean describes a result rather than the hand motion (Guideline V1).", "Use the visible motion instead: wipe, scrub, rinse, or brush."],
    "fix": ["Fix describes an outcome rather than the hand motion (Guideline V1).", "Use the visible motion instead: fasten, screw, insert, press, or tie."]
  };

  const outsideAdvice = {
    "grip": ["Usually written as 'hold' (Guideline §1).", "Use hold with functional_hold set to true or false."],
    "support": ["Usually written as 'hold' (Guideline §1).", "Use hold with functional_hold set to true or false."],
    "steady": ["Usually written as 'hold' (Guideline §1).", "Use hold with functional_hold set to true or false."],
    "stabilize": ["Usually written as 'hold' (Guideline §1).", "Use hold with functional_hold set to true or false."],
    "pinch": ["Pinch was removed in v2.0 (Quick Guide v6).", "Check whether squeeze, pluck, or pick up describes the motion."],
    "toggle": ["Toggle was removed in v2.0 (Quick Guide v6).", "Check whether press, push, pull, flip, or slide describes the motion."]
  };

  const handNames = ["BOTH_HANDS", "LEFT_HAND", "RIGHT_HAND"];
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  function normalizeText(text) {
    return (text || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function getVerb(caption) {
    const words = caption.toLowerCase().match(/[a-z]+/g) || [];
    const phrases = [
      "pick up", "extend arm", "line up", "square up",
      "interact with", "work on", "deal with"
    ];

    for (const phrase of phrases) {
      const parts = phrase.split(" ");
      if (parts.every((part, i) => words[i] === part)) return phrase;
    }

    return words[0] || "";
  }

  const OBJECT_BOUNDARY_RE = /\s+(?:out of|off of|on top of|in front of|next to|back to|back on|back onto|back into|back in|back down|back up|down onto|down on|down into|up from|up to|away from|closer to|over to|in half|into pieces|and then|from|with|using|onto|into|to|on|in|at|by|for|off|over|under|through|across|around|along|against|toward|towards|between|behind|beside|near|inside|outside|above|below|beneath|upon|via|then|while|until|before|after)\b.*$/i;

  const TRAILING_ADVERB_RE = /^(.+?)\s+(?:upside down|forward|forwards|backward|backwards|clockwise|counterclockwise|anti-clockwise|sideways|downward|downwards|upward|upwards|inward|inwards|outward|outwards|aside|away|apart|together|open|shut|closed|upright|out|in|off|up|down|back|slightly|gently|slowly|quickly|carefully|repeatedly|firmly)$/i;

  const ORDINAL_POS_RE = /^((?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(?:st|nd|rd|th))(?:\s+[a-z0-9'-]+){0,5})\s+(from\s+the\s+(?:left|right|top|bottom|front|back)(?!\s+hand\b))(?=\s|$)/i;

  function extractObject(caption, verb = getVerb(caption)) {
    const cleaned = (caption || "").trim().replace(/\s+/g, " ").replace(/[.,;!?]+$/, "");
    if (!cleaned || !verb) return "";

    const verbPattern = new RegExp(
      "^" + verb.split(/\s+/).map(escapeRegex).join("\\s+") + "(?=\\s|$)",
      "i"
    );
    let rest = cleaned.replace(verbPattern, "").trim();
    if (!rest) return "";

    rest = rest.replace(/^(?:the|a|an)\s+/i, "").trim();

    let savedPosFrom = null;
    const posMatch = rest.match(ORDINAL_POS_RE);
    if (posMatch && !OBJECT_BOUNDARY_RE.test("x " + posMatch[1])) {
      savedPosFrom = posMatch[2];
      rest = rest.replace(ORDINAL_POS_RE, "$1 __EVV_POS_FROM__");
    }

    rest = rest.replace(OBJECT_BOUNDARY_RE, "").trim();

    while (TRAILING_ADVERB_RE.test(rest)) {
      rest = rest.replace(TRAILING_ADVERB_RE, "$1").trim();
    }

    if (savedPosFrom) {
      rest = rest.replace("__EVV_POS_FROM__", savedPosFrom);
    }

    return rest.replace(/[.,;!?]+$/, "").trim();
  }

  function validateFieldMatch(actualValue, expectedValue, fieldLabel) {
    const expectedNorm = normalizeText(expectedValue);
    const actualNorm = normalizeText(actualValue);

    if (!expectedNorm) {
      return { status: "SKIP", expected: "", actual: actualValue || "", message: "" };
    }

    if (!actualNorm) {
      return {
        status: "MISSING",
        expected: expectedValue,
        actual: "",
        message: `Empty · expected "${expectedValue}"`
      };
    }

    if (actualNorm === expectedNorm) {
      return {
        status: "MATCH",
        expected: expectedValue,
        actual: actualValue,
        message: "Matches caption"
      };
    }

    return {
      status: "MISMATCH",
      expected: expectedValue,
      actual: actualValue,
      message: `Mismatch · expected "${expectedValue}"`
    };
  }

  function validate(caption) {
    const verb = getVerb(caption.trim());

    if (!verb) {
      return { status: "EMPTY", verb: "", message: "No caption entered." };
    }

    if (approved.has(verb)) {
      return {
        status: "APPROVED",
        verb,
        message: "This verb is in the recommended list."
      };
    }

    if (verb === "open" || verb === "close") {
      return {
        status: "CAUTION",
        verb,
        message: advice[verb][0],
        suggestion: advice[verb][1]
      };
    }

    if (discouraged.has(verb) || advice[verb]) {
      return {
        status: "DISCOURAGED",
        verb,
        message: advice[verb]?.[0] || "This expression is discouraged by the guideline.",
        suggestion: advice[verb]?.[1] || "Manual review required: identify the visible hand motion."
      };
    }

    return {
      status: "OUTSIDE LIST",
      verb,
      message: outsideAdvice[verb]?.[0] || "This verb is not in the recommended list.",
      suggestion: outsideAdvice[verb]?.[1] || "Check whether a recommended verb describes the visible motion."
    };
  }

  const host = document.createElement("div");
  host.id = "evv-direct-host";
  document.body.appendChild(host);

  const root = host.attachShadow({ mode: "open" });

  root.innerHTML = `
    <style>
      * { box-sizing: border-box; }

      #launcher {
        position: fixed;
        top: 7px;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 5px 11px;
        background: #171a28;
        color: #f1f2fa;
        border: 1px solid #3c4060;
        border-radius: 999px;
        box-shadow: 0 6px 20px #0008;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 11px;
        font-weight: 700;
        cursor: grab;
        user-select: none;
        z-index: 2147483647;
      }

      #launcher:active { cursor: grabbing; }

      .pill-brand {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        color: #d7cbff;
        letter-spacing: 0.4px;
      }

      .pill-chip {
        padding: 2px 7px;
        border-radius: 999px;
        font-size: 10px;
        font-weight: 800;
      }

      .chip-ok { background: #123a32; color: #5ce2ae; }
      .chip-err { background: #451e2b; color: #ff8296; }
      .chip-warn { background: #49341d; color: #ffc46c; }
      .chip-muted { background: #292c3e; color: #a7abc4; }

      .pill-toggle {
        color: #b7c2f5;
        font-size: 10px;
        font-weight: 700;
        padding-left: 4px;
        border-left: 1px solid #343854;
      }

      #panel {
        position: fixed;
        top: 46px;
        left: 50%;
        transform: translateX(-50%);
        width: 330px;
        height: auto;
        min-width: 280px;
        max-width: 92vw;
        max-height: 75vh;
        overflow: auto;
        display: none;
        background: #11131d;
        color: #f1f2fa;
        border: 1px solid #34364f;
        border-radius: 13px;
        box-shadow: 0 12px 45px #000a;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 12px;
        z-index: 2147483647;
      }

      #header {
        background: linear-gradient(110deg, #242039, #202c46);
        padding: 10px 12px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        position: sticky;
        top: 0;
        z-index: 2;
        cursor: move;
        user-select: none;
      }

      .brand { display: flex; align-items: center; gap: 8px; }
      .logo {
        width: 26px;
        height: 26px;
        border-radius: 8px;
        background: linear-gradient(135deg, #8156ec, #367eea);
        display: grid;
        place-items: center;
        font-size: 14px;
      }

      .brand-name { font-size: 11px; font-weight: 800; letter-spacing: 0.8px; }
      .brand-sub { font-size: 9px; color: #9699b6; margin-top: 2px; }

      button {
        cursor: pointer;
        border: 1px solid #494563;
        border-radius: 7px;
        padding: 7px 10px;
        color: white;
        background: #34334c;
        font-weight: 700;
        font-size: 11px;
      }

      button:disabled { opacity: .45; cursor: not-allowed; }
      #minimize { width: 24px; height: 24px; padding: 0; font-size: 15px; line-height: 1; }

      .tabs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        padding: 9px 12px 0;
      }

      .tab-btn {
        background: #1b1e2e;
        border: 1px solid #30344b;
        color: #a9adc6;
        padding: 6px 8px;
        font-size: 11px;
      }

      .tab-btn.active {
        background: #302851;
        border-color: #6b52ad;
        color: #ffffff;
      }

      #content { padding: 10px 12px 12px; }
      .tab-pane { display: none; }
      .tab-pane.active { display: block; }

      .section-title {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.8px;
        color: #aaaac3;
      }

      #summary, .info {
        background: #1c2030;
        border: 1px solid #30364e;
        border-radius: 8px;
        padding: 8px;
        color: #b6bad2;
        font-size: 11px;
        line-height: 1.4;
        margin: 8px 0;
      }

      .item {
        background: #1d2030;
        border: 1px solid #30354b;
        border-radius: 10px;
        padding: 10px;
        margin-bottom: 8px;
      }

      .name { color: #c7c7dc; font-size: 10px; font-weight: 800; margin-bottom: 6px; }
      .caption { color: #f0eff9; font-size: 11px; line-height: 1.4; overflow-wrap: anywhere; }
      .divider { height: 1px; background: #303349; margin: 8px 0; }

      .status {
        display: inline-block;
        padding: 4px 7px;
        border-radius: 5px;
        font-size: 9px;
        font-weight: 800;
      }

      .approved, .marked { background: #123a32; color: #5ce2ae; }
      .discouraged, .not-marked { background: #451e2b; color: #ff8296; }
      .caution { background: #49341d; color: #ffc46c; }
      .outside { background: #30274c; color: #c6a6ff; }
      .empty { background: #30313c; color: #b8b9c9; }

      .message {
        color: #c5c6d8;
        font-size: 11px;
        line-height: 1.4;
        margin-top: 6px;
      }

      .suggestion {
        color: #a9b9f5;
        background: #202a42;
        padding: 7px;
        border-radius: 6px;
        margin-top: 7px;
        font-size: 10px;
        line-height: 1.4;
      }

      .summary-field-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-top: 6px;
        padding: 5px 7px;
        border-radius: 6px;
        font-size: 10px;
        background: #151826;
        border: 1px solid #2b3047;
      }

      .summary-field-row.ok { border-color: #1f6353; color: #5ce2ae; }
      .summary-field-row.err { border-color: #7c2d45; color: #ff8296; }
      .summary-fix-btn {
        padding: 3px 7px;
        font-size: 10px;
        background: #45336f;
        border-color: #7154ad;
        flex-shrink: 0;
      }

      .tool-section {
        padding: 10px;
        background: #191d2b;
        border: 1px solid #383650;
        border-radius: 10px;
      }

      .tool-title { font-size: 11px; font-weight: 800; margin-bottom: 8px; }

      .field-label {
        display: block;
        color: #aaaac3;
        font-size: 10px;
        margin: 8px 0 4px;
      }

      .tool-input {
        width: 100%;
        padding: 8px;
        border-radius: 7px;
        border: 1px solid #41445b;
        background: #11131d;
        color: white;
        outline: none;
        font-size: 11px;
      }

      .tool-input:focus { border-color: #8156ec; }
      .tool-button { width: 100%; margin-top: 8px; }
      #preview-button { background: #45336f; border-color: #7154ad; }
      #replace-button { background: #176348; border-color: #2b9a70; }

      #find-status {
        font-size: 11px;
        color: #b9bdd2;
        line-height: 1.45;
        margin-top: 8px;
        white-space: pre-wrap;
      }

      #match-list {
        max-height: 120px;
        overflow-y: auto;
        font-size: 10px;
        color: #c8c9dc;
        margin-top: 6px;
        line-height: 1.5;
        white-space: pre-wrap;
      }

      #footer {
        color: #737a98;
        font-size: 9px;
        text-align: center;
        padding: 10px 4px 2px;
      }
    </style>

    <div id="launcher" role="button" tabindex="0" title="Drag to move · Click to toggle drawer">
      <span class="pill-brand">✦ EVV</span>
      <span id="pill-chip" class="pill-chip chip-muted">Scanning…</span>
      <span id="pill-toggle" class="pill-toggle">Find &amp; Replace ▾</span>
    </div>

    <section id="panel">
      <div id="header">
        <div class="brand">
          <div class="logo">✦</div>
          <div>
            <div class="brand-name">ENCORD VERB VALIDATOR</div>
            <div class="brand-sub">INLINE VALIDATION · FIND &amp; REPLACE</div>
          </div>
        </div>
        <button id="minimize" title="Collapse drawer">×</button>
      </div>

      <div class="tabs">
        <button id="tab-find" class="tab-btn active" type="button">Find &amp; Replace</button>
        <button id="tab-summary" class="tab-btn" type="button">Segment Summary</button>
      </div>

      <div id="content">
        <div id="pane-find" class="tab-pane active">
          <div class="tool-section">
            <div class="tool-title">✦ Search across all segments</div>

            <label class="field-label" for="find-input">Find word or phrase</label>
            <input id="find-input" class="tool-input" placeholder="Enter word or phrase">

            <label class="field-label" for="replace-input">Replace with</label>
            <input id="replace-input" class="tool-input" placeholder="Enter replacement">

            <button id="preview-button" class="tool-button">Preview matches</button>
            <button id="replace-button" class="tool-button" disabled>Replace all</button>

            <div id="find-status">
              Search all three caption fields across segments. Preview before replacing.
            </div>
            <div id="match-list"></div>
          </div>
        </div>

        <div id="pane-summary" class="tab-pane">
          <div id="summary">Searching for caption fields...</div>
          <div id="results"></div>
          <div id="hold-results"></div>
        </div>

        <div id="footer">INLINE SIDEBAR BADGES ACTIVE · ZERO VIDEO OVERLAP</div>
      </div>
    </section>
  `;

  const panel = root.querySelector("#panel");
  const results = root.querySelector("#results");
  const summary = root.querySelector("#summary");
  const holdResults = root.querySelector("#hold-results");
  const launcher = root.querySelector("#launcher");
  const pillChip = root.querySelector("#pill-chip");
  const pillToggle = root.querySelector("#pill-toggle");
  const tabFind = root.querySelector("#tab-find");
  const tabSummary = root.querySelector("#tab-summary");
  const paneFind = root.querySelector("#pane-find");
  const paneSummary = root.querySelector("#pane-summary");
  const findInput = root.querySelector("#find-input");
  const replaceInput = root.querySelector("#replace-input");
  const previewButton = root.querySelector("#preview-button");
  const replaceButton = root.querySelector("#replace-button");
  const findStatus = root.querySelector("#find-status");
  const matchList = root.querySelector("#match-list");

  function normalizeAria(el) {
    return (el.getAttribute("aria-label") || "")
      .trim().toUpperCase().replace(/[\s-]+/g, "_");
  }

  function matchesToken(label, token) {
    return new RegExp(`(?:^|[_:])${token}(?:$|[_:])`).test(label);
  }

  function findCommonAncestor(elements) {
    if (!elements.length) return null;
    if (elements.length === 1) return elements[0].parentElement;

    let current = elements[0].parentElement;
    while (current && current !== document.body) {
      if (elements.every(el => current.contains(el))) return current;
      current = current.parentElement;
    }

    return elements[0].parentElement;
  }

  // Read the selected Functional Hold option using Encord's aria attributes.
  function getFunctionalHold(hand) {
    const buttons = [...document.querySelectorAll(
      'button[aria-label][aria-pressed]'
    )].filter(btn => !host.contains(btn) && !btn.closest(".evv-inline-badge"));

    const matching = buttons.filter(button => {
      const label = (button.getAttribute("aria-label") || "").toLowerCase();
      return label.includes(hand.toLowerCase()) &&
        label.includes("functional_hold");
    });

    const container = findCommonAncestor(matching);

    const selected = matching.find(button =>
      button.getAttribute("aria-pressed") === "true"
    );

    if (!selected) return { marked: false, value: null, container };

    const label = selected.getAttribute("aria-label") || "";
    const match = label.match(/functional_hold:\s*(true|false)/i);

    if (!match) return { marked: false, value: null, container };

    return {
      marked: true,
      value: match[1].toLowerCase(),
      container
    };
  }

  function elementHasFieldLabel(el, token, boundary) {
    const aria = normalizeAria(el);
    if (matchesToken(aria, token)) return true;

    const name = (el.getAttribute("name") || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
    if (matchesToken(name, token)) return true;

    let wrapper = el.parentElement;
    for (let depth = 0; depth < 3 && wrapper && wrapper !== boundary; depth++) {
      const innerInputs = wrapper.querySelectorAll("textarea, input");
      if (innerInputs.length > 1) break;

      const labelNodes = wrapper.querySelectorAll("label, span, div, p, strong");
      for (const node of labelNodes) {
        if (node.closest(".evv-inline-badge") || node.querySelector("textarea, input")) continue;
        const txt = (node.textContent || "").trim().toUpperCase();
        if (txt === token) return true;
      }

      wrapper = wrapper.parentElement;
    }

    return false;
  }

  function findHandFields() {
    const allInputs = [...document.querySelectorAll(
      'textarea, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])'
    )].filter(el => !host.contains(el) && !el.closest(".evv-inline-badge"));

    const captionFieldSet = new Set();
    const byHand = new Map();

    handNames.forEach(hand => {
      byHand.set(hand, {
        hand,
        captionField: null,
        verbField: null,
        objectField: null,
        hold: getFunctionalHold(hand)
      });
    });

    const usedFields = new Set();

    for (const el of allInputs) {
      const label = normalizeAria(el);
      const hand = handNames.find(name => label.includes(name));
      if (!hand) continue;

      const entry = byHand.get(hand);
      if (matchesToken(label, "CAPTION") && !entry.captionField) {
        entry.captionField = el;
        captionFieldSet.add(el);
        usedFields.add(el);
      } else if (matchesToken(label, "VERB") && !entry.verbField) {
        entry.verbField = el;
        usedFields.add(el);
      } else if (matchesToken(label, "OBJECT") && !entry.objectField) {
        entry.objectField = el;
        usedFields.add(el);
      }
    }

    for (const el of allInputs) {
      if (matchesToken(normalizeAria(el), "CAPTION")) {
        captionFieldSet.add(el);
      }
    }

    for (const hand of handNames) {
      const entry = byHand.get(hand);
      if (!entry.captionField) continue;
      if (entry.verbField && entry.objectField) continue;

      let ancestor = entry.captionField.parentElement;
      for (let depth = 0; depth < 8 && ancestor && ancestor !== document.body; depth++) {
        const captionsInside = [...captionFieldSet].filter(cf => ancestor.contains(cf));
        if (captionsInside.length > 1) break;

        const candidates = [...ancestor.querySelectorAll(
          'textarea, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])'
        )].filter(el =>
          !host.contains(el) &&
          !el.closest(".evv-inline-badge") &&
          !usedFields.has(el)
        );

        if (!entry.verbField) {
          const verbMatch = candidates.find(el => elementHasFieldLabel(el, "VERB", ancestor));
          if (verbMatch) {
            entry.verbField = verbMatch;
            usedFields.add(verbMatch);
          }
        }

        if (!entry.objectField) {
          const objMatch = candidates.find(el => elementHasFieldLabel(el, "OBJECT", ancestor));
          if (objMatch) {
            entry.objectField = objMatch;
            usedFields.add(objMatch);
          }
        }

        if (entry.verbField && entry.objectField) break;
        ancestor = ancestor.parentElement;
      }
    }

    return handNames.map(hand => byHand.get(hand));
  }

  function findCaptions() {
    return findHandFields()
      .filter(item => item.captionField)
      .map(item => ({ hand: item.hand, field: item.captionField }));
  }

  function getSegmentNumber() {
    const match = document.body.innerText.match(/\bSEGMENT\s+(\d+)\b/i);
    return match ? Number(match[1]) : null;
  }

  function upsertInlineBadge(anchorContainer, roleKey, renderKey, buildFn, activeBadges) {
    if (!anchorContainer) return null;

    let badge = [...anchorContainer.children].find(
      child => child.classList?.contains("evv-inline-badge") && child.dataset.evvRole === roleKey
    );

    if (badge && badge.dataset.evvKey === renderKey) {
      activeBadges.add(badge);
      return badge;
    }

    if (!badge) {
      badge = document.createElement("div");
      badge.dataset.evvBadge = "true";
      badge.dataset.evvRole = roleKey;
      anchorContainer.appendChild(badge);
    }

    badge.dataset.evvKey = renderKey;
    badge.replaceChildren();
    buildFn(badge);
    activeBadges.add(badge);
    return badge;
  }

  function cleanupStaleBadges(activeBadges) {
    document.querySelectorAll(".evv-inline-badge").forEach(badge => {
      if (!activeBadges.has(badge)) {
        badge.remove();
      }
    });
  }

  async function applySuggestedValue(field, value, buttonEl, errorNoteEl) {
    if (buttonEl) buttonEl.disabled = true;
    try {
      await setFieldValue(field, value);
      update();
    } catch (error) {
      if (buttonEl) buttonEl.disabled = false;
      if (errorNoteEl) {
        errorNoteEl.textContent = error.message;
      }
    }
  }

  function buildFieldMatchBadge(badge, matchResult, targetField, fieldType) {
    const tone = matchResult.status === "MATCH" ? "evv-inline-ok" : "evv-inline-err";
    badge.className = `evv-inline-badge ${tone}`;

    const row = document.createElement("div");
    row.className = "evv-inline-row";

    const text = document.createElement("span");
    text.className = "evv-inline-text";
    text.textContent = matchResult.status === "MATCH"
      ? `✓ ${matchResult.message}`
      : `✕ ${matchResult.message}`;
    row.appendChild(text);

    if (matchResult.status === "MISSING" || matchResult.status === "MISMATCH") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "evv-inline-btn";
      btn.textContent = matchResult.status === "MISSING" ? "Fill" : "Fix";

      const note = document.createElement("div");
      note.className = "evv-inline-note";

      btn.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        applySuggestedValue(targetField, matchResult.expected, btn, note);
      });

      row.appendChild(btn);
      badge.appendChild(row);
      badge.appendChild(note);
      return;
    }

    badge.appendChild(row);
  }

  function update() {
    const handEntries = findHandFields();
    const detectedEntries = handEntries.filter(
      item => item.captionField || item.verbField || item.objectField
    );
    const captionCount = handEntries.filter(item => item.captionField).length;
    const segment = getSegmentNumber();

    const activeBadges = new Set();
    let issueCount = 0;
    let warnCount = 0;

    summary.textContent =
      `Segment ${segment ?? "not detected"} · ${captionCount}/3 caption fields detected`;

    results.replaceChildren();
    holdResults.replaceChildren();

    detectedEntries.forEach(entry => {
      const { hand, captionField, verbField, objectField, hold } = entry;
      const caption = captionField ? (captionField.value || "") : "";
      const result = validate(caption);
      const expectedVerb = result.verb;
      const expectedObject = expectedVerb ? extractObject(caption, expectedVerb) : "";

      const verbMatch = (captionField && verbField && expectedVerb)
        ? validateFieldMatch(verbField.value || "", expectedVerb, "VERB")
        : { status: "SKIP", expected: "", actual: "", message: "" };

      const objectMatch = (captionField && objectField && expectedObject)
        ? validateFieldMatch(objectField.value || "", expectedObject, "OBJECT")
        : { status: "SKIP", expected: "", actual: "", message: "" };

      // 1. Inline CAPTION badge (only when caption has text)
      if (captionField && caption.trim()) {
        const tone =
          result.status === "APPROVED" ? "evv-inline-ok" :
          result.status === "CAUTION" ? "evv-inline-warn" :
          result.status === "DISCOURAGED" ? "evv-inline-err" :
          "evv-inline-info";

        if (result.status === "DISCOURAGED") issueCount++;
        else if (result.status === "CAUTION" || result.status === "OUTSIDE LIST") warnCount++;

        const symbol =
          result.status === "APPROVED" ? "✓" :
          result.status === "CAUTION" ? "⚠" :
          result.status === "DISCOURAGED" ? "✕" : "◆";

        const captionKey = `${result.status}|${result.verb}|${result.message}|${result.suggestion || ""}`;
        upsertInlineBadge(
          captionField.parentElement,
          `${hand}-CAPTION`,
          captionKey,
          badge => {
            badge.className = `evv-inline-badge ${tone}`;
            const row = document.createElement("div");
            row.className = "evv-inline-row";

            const text = document.createElement("span");
            text.className = "evv-inline-text";
            text.textContent = `${symbol} ${result.status} · ${result.verb.toUpperCase()}`;
            row.appendChild(text);
            badge.appendChild(row);

            if (result.status !== "APPROVED") {
              const note = document.createElement("div");
              note.className = "evv-inline-note";
              note.textContent = result.suggestion
                ? `${result.message} (${result.suggestion})`
                : result.message;
              badge.appendChild(note);
            }
          },
          activeBadges
        );
      }

      // 2. Inline VERB match badge
      if (verbField && verbMatch.status !== "SKIP") {
        if (verbMatch.status !== "MATCH") issueCount++;
        const verbKey = `${verbMatch.status}|${verbMatch.expected}|${verbMatch.actual}`;
        upsertInlineBadge(
          verbField.parentElement,
          `${hand}-VERB`,
          verbKey,
          badge => buildFieldMatchBadge(badge, verbMatch, verbField, "VERB"),
          activeBadges
        );
      }

      // 3. Inline OBJECT match badge
      if (objectField && objectMatch.status !== "SKIP") {
        if (objectMatch.status !== "MATCH") issueCount++;
        const objKey = `${objectMatch.status}|${objectMatch.expected}|${objectMatch.actual}`;
        upsertInlineBadge(
          objectField.parentElement,
          `${hand}-OBJECT`,
          objKey,
          badge => buildFieldMatchBadge(badge, objectMatch, objectField, "OBJECT"),
          activeBadges
        );
      }

      // 4. Inline FUNCTIONAL_HOLD badge (required when hold; must be empty otherwise)
      if (result.verb === "hold") {
        if (!hold.marked) issueCount++;
        const holdAnchor = hold.container?.parentElement || hold.container;
        if (holdAnchor) {
          const holdKey = `${hold.marked}|${hold.value || ""}`;
          upsertInlineBadge(
            holdAnchor,
            `${hand}-HOLD`,
            holdKey,
            badge => {
              badge.className = `evv-inline-badge ${hold.marked ? "evv-inline-ok" : "evv-inline-err"}`;
              const row = document.createElement("div");
              row.className = "evv-inline-row";
              const text = document.createElement("span");
              text.className = "evv-inline-text";
              text.textContent = hold.marked
                ? `✓ Functional Hold: ${hold.value}`
                : "✕ Verb is 'hold' — mark true or false";
              row.appendChild(text);
              badge.appendChild(row);
            },
            activeBadges
          );
        }
      } else if (result.verb && hold.marked) {
        issueCount++;
        const holdAnchor = hold.container?.parentElement || hold.container;
        if (holdAnchor) {
          const holdKey = `NON_HOLD|${hold.value || ""}`;
          upsertInlineBadge(
            holdAnchor,
            `${hand}-HOLD`,
            holdKey,
            badge => {
              badge.className = "evv-inline-badge evv-inline-err";
              const row = document.createElement("div");
              row.className = "evv-inline-row";
              const text = document.createElement("span");
              text.className = "evv-inline-text";
              text.textContent = `✕ Functional Hold must be empty unless verb is 'hold' (currently ${hold.value})`;
              row.appendChild(text);
              badge.appendChild(row);
            },
            activeBadges
          );
        }
      }

      // Build compact Segment Summary card (only for detected hands)
      const item = document.createElement("div");
      item.className = "item";

      const name = document.createElement("div");
      name.className = "name";
      name.textContent = hand.replace("_", " ");
      item.appendChild(name);

      if (!captionField) {
        const missing = document.createElement("div");
        missing.className = "message";
        missing.textContent = "Caption field not detected.";
        item.appendChild(missing);
        results.appendChild(item);
        return;
      }

      const captionText = document.createElement("div");
      captionText.className = "caption";
      captionText.textContent = caption || "Caption is empty.";

      const divider = document.createElement("div");
      divider.className = "divider";

      const status = document.createElement("span");
      status.className = "status " +
        (result.status === "APPROVED" ? "approved" :
         result.status === "DISCOURAGED" ? "discouraged" :
         result.status === "CAUTION" ? "caution" :
         result.status === "OUTSIDE LIST" ? "outside" : "empty");

      status.textContent =
        result.status + (result.verb ? " · " + result.verb.toUpperCase() : "");

      const message = document.createElement("div");
      message.className = "message";
      message.textContent = result.message;

      item.append(captionText, divider, status, message);

      if (result.suggestion) {
        const suggestion = document.createElement("div");
        suggestion.className = "suggestion";
        suggestion.textContent = "✦ " + result.suggestion;
        item.appendChild(suggestion);
      }

      if (verbField && verbMatch.status !== "SKIP") {
        const row = document.createElement("div");
        row.className = `summary-field-row ${verbMatch.status === "MATCH" ? "ok" : "err"}`;
        const lbl = document.createElement("span");
        lbl.textContent = `VERB: ${verbMatch.message}`;
        row.appendChild(lbl);

        if (verbMatch.status !== "MATCH") {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "summary-fix-btn";
          btn.textContent = verbMatch.status === "MISSING" ? "Fill" : "Fix";
          btn.addEventListener("click", () => applySuggestedValue(verbField, verbMatch.expected, btn));
          row.appendChild(btn);
        }
        item.appendChild(row);
      }

      if (objectField && objectMatch.status !== "SKIP") {
        const row = document.createElement("div");
        row.className = `summary-field-row ${objectMatch.status === "MATCH" ? "ok" : "err"}`;
        const lbl = document.createElement("span");
        lbl.textContent = `OBJECT: ${objectMatch.message}`;
        row.appendChild(lbl);

        if (objectMatch.status !== "MATCH") {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "summary-fix-btn";
          btn.textContent = objectMatch.status === "MISSING" ? "Fill" : "Fix";
          btn.addEventListener("click", () => applySuggestedValue(objectField, objectMatch.expected, btn));
          row.appendChild(btn);
        }
        item.appendChild(row);
      }

      results.appendChild(item);

      if (result.verb === "hold") {
        const holdItem = document.createElement("div");
        holdItem.className = "item";

        const holdName = document.createElement("div");
        holdName.className = "name";
        holdName.textContent = hand.replace("_", " ") + " · FUNCTIONAL_HOLD";

        const holdState = hold;
        const holdStatus = document.createElement("span");
        holdStatus.className = "status " + (holdState.marked ? "marked" : "not-marked");
        holdStatus.textContent = holdState.marked
          ? "MARKED · " + holdState.value.toUpperCase()
          : "NOT MARKED";

        const holdMessage = document.createElement("div");
        holdMessage.className = "message";
        holdMessage.textContent = holdState.marked
          ? `Functional Hold is marked as ${holdState.value}.`
          : "The caption uses hold, but neither true nor false is selected in Functional Hold.";

        holdItem.append(holdName, holdStatus, holdMessage);
        holdResults.appendChild(holdItem);
      } else if (result.verb && hold.marked) {
        const holdItem = document.createElement("div");
        holdItem.className = "item";

        const holdName = document.createElement("div");
        holdName.className = "name";
        holdName.textContent = hand.replace("_", " ") + " · FUNCTIONAL_HOLD";

        const holdStatus = document.createElement("span");
        holdStatus.className = "status not-marked";
        holdStatus.textContent = "SHOULD BE EMPTY · " + hold.value.toUpperCase();

        const holdMessage = document.createElement("div");
        holdMessage.className = "message";
        holdMessage.textContent =
          `Functional Hold is marked as ${hold.value}, but must be left unselected unless the main verb is 'hold'.`;

        holdItem.append(holdName, holdStatus, holdMessage);
        holdResults.appendChild(holdItem);
      }
    });

    if (!detectedEntries.length) {
      const emptyNote = document.createElement("div");
      emptyNote.className = "info";
      emptyNote.textContent = "No active hand fields detected in the current segment.";
      results.appendChild(emptyNote);
    }

    cleanupStaleBadges(activeBadges);

    // Update top-bar pill chip
    const totalProblems = issueCount + warnCount;
    if (!captionCount) {
      pillChip.className = "pill-chip chip-muted";
      pillChip.textContent = "No active fields";
    } else if (issueCount > 0) {
      pillChip.className = "pill-chip chip-err";
      pillChip.textContent = `✕ ${totalProblems} ${totalProblems === 1 ? "issue" : "issues"}`;
    } else if (warnCount > 0) {
      pillChip.className = "pill-chip chip-warn";
      pillChip.textContent = `⚠ ${warnCount} ${warnCount === 1 ? "notice" : "notices"}`;
    } else {
      pillChip.className = "pill-chip chip-ok";
      pillChip.textContent = "✓ OK";
    }
  }

  function sendNavigationKey(direction) {
    const key = direction === "next" ? "]" : "[";
    const code = direction === "next" ? "BracketRight" : "BracketLeft";
    const keyCode = direction === "next" ? 221 : 219;

    const target = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : document.body;

    target.dispatchEvent(new KeyboardEvent("keydown", {
      key, code, keyCode, which: keyCode,
      bubbles: true, cancelable: true
    }));

    target.dispatchEvent(new KeyboardEvent("keyup", {
      key, code, keyCode, which: keyCode,
      bubbles: true, cancelable: true
    }));
  }

  async function moveSegment(direction) {
    const before = getSegmentNumber();

    if (before === null) {
      throw new Error("Could not identify the current segment.");
    }

    document.activeElement?.blur();
    sendNavigationKey(direction);

    for (let i = 0; i < 30; i++) {
      await wait(100);
      const after = getSegmentNumber();
      if (after !== null && after !== before) return after;
    }

    throw new Error("Segment navigation did not respond to the shortcut.");
  }

  function makeMatcher(search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(
      `(^|[^\\p{L}\\p{N}_])(${escaped})(?=$|[^\\p{L}\\p{N}_])`,
      "giu"
    );
  }

  function countMatches(text, search) {
    return [...text.matchAll(makeMatcher(search))].length;
  }

  function replaceMatches(text, search, replacement) {
    return text.replace(makeMatcher(search), (whole, prefix) =>
      prefix + replacement
    );
  }

  async function setFieldValue(field, value) {
    let proto = null;
    if (field instanceof HTMLTextAreaElement) {
      proto = HTMLTextAreaElement.prototype;
    } else if (field instanceof HTMLInputElement) {
      proto = HTMLInputElement.prototype;
    } else {
      throw new Error("The matched field is not a text input or textarea.");
    }

    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");

    if (!descriptor?.set) {
      throw new Error("Could not access the native field value setter.");
    }

    field.focus();
    descriptor.set.call(field, value);

    field.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      cancelable: true,
      inputType: "insertText",
      data: null
    }));

    field.dispatchEvent(new Event("change", { bubbles: true }));

    await wait(180);

    if (field.value !== value) {
      throw new Error("Encord did not retain the updated value in the field.");
    }

    field.blur();
    await wait(180);

    if (field.value !== value) {
      throw new Error("The field value reverted after losing focus.");
    }
  }

  async function goToFirstSegment() {
    let current = getSegmentNumber();

    if (current === null) {
      throw new Error("Open an Encord segment before starting.");
    }

    let steps = 0;

    while (current > 1 && steps < 1000) {
      current = await moveSegment("previous");
      steps++;
    }

    if (current !== 1) throw new Error("Could not reach Segment 1.");
  }

  async function scanAllSegments(search, shouldReplace = false, replacement = "") {
    const originalSegment = getSegmentNumber();

    if (originalSegment === null) {
      throw new Error("Open a segment before starting.");
    }

    const matches = [];
    let totalSegments = 0;
    let totalReplacements = 0;
    let totalFailures = 0;

    await goToFirstSegment();

    let current = 1;

    while (totalSegments < 2000) {
      const fields = findCaptions();
      totalSegments++;

      for (const entry of fields) {
        const oldValue = entry.field.value || "";
        const count = countMatches(oldValue, search);

        if (!count) continue;

        const matchInfo = {
          segment: current,
          hand: entry.hand,
          count,
          status: "FOUND"
        };

        if (shouldReplace) {
          const newValue = replaceMatches(oldValue, search, replacement);

          if (newValue !== oldValue) {
            try {
              await setFieldValue(entry.field, newValue);
              matchInfo.status = "FIELD UPDATED";
              totalReplacements += count;
            } catch (error) {
              matchInfo.status = "FAILED: " + error.message;
              totalFailures += count;
            }
          }
        }

        matches.push(matchInfo);
      }

      const total = matches.reduce((sum, item) => sum + item.count, 0);

      findStatus.textContent =
        `${shouldReplace ? "Replacing" : "Scanning"}...\n` +
        `Current segment: ${current}\n` +
        `Segments checked: ${totalSegments}\n` +
        `Matches found: ${total}\n` +
        `Field updates verified: ${totalReplacements}\n` +
        `Failures: ${totalFailures}`;

      await wait(100);

      try {
        const next = await moveSegment("next");
        if (next <= current) break;
        current = next;
      } catch {
        break;
      }
    }

    const last = getSegmentNumber();

    if (last !== null && last > originalSegment) {
      for (let i = 0; i < last - originalSegment; i++) {
        try {
          await moveSegment("previous");
        } catch {
          break;
        }
      }
    }

    return {
      matches,
      totalSegments,
      totalReplacements,
      totalFailures
    };
  }

  let previewData = null;
  let busy = false;

  function setBusy(value) {
    busy = value;
    previewButton.disabled = value;
    findInput.disabled = value;
    replaceInput.disabled = value;
    replaceButton.disabled = value || !previewData;
  }

  previewButton.addEventListener("click", async () => {
    if (busy) return;

    const search = findInput.value.trim();

    if (!search) {
      findStatus.textContent = "Please enter a word or phrase to find.";
      return;
    }

    previewData = null;
    replaceButton.disabled = true;
    matchList.textContent = "";
    setBusy(true);

    try {
      const result = await scanAllSegments(search);
      previewData = {
        search,
        replacement: replaceInput.value
      };

      const total = result.matches.reduce((sum, item) => sum + item.count, 0);

      findStatus.textContent =
        `Preview complete.\n` +
        `Segments checked: ${result.totalSegments}\n` +
        `Matching captions: ${result.matches.length}\n` +
        `Total occurrences: ${total}\n\n` +
        `Review the matches before selecting Replace All.`;

      matchList.textContent = result.matches.length
        ? result.matches.map(item =>
            `Segment ${item.segment} · ${item.hand} · ${item.count} match(es)`
          ).join("\n")
        : "No matches found.";

      replaceButton.disabled = total === 0;
    } catch (error) {
      findStatus.textContent = "Preview stopped: " + error.message;
      previewData = null;
    } finally {
      setBusy(false);
    }
  });

  replaceButton.addEventListener("click", async () => {
    if (busy || !previewData) return;

    const search = findInput.value.trim();
    const replacement = replaceInput.value;

    if (!search) {
      findStatus.textContent = "Enter a word or phrase to find.";
      return;
    }

    if (search === replacement) {
      findStatus.textContent = "The find and replacement values are identical.";
      return;
    }

    if (!replacement.trim()) {
      findStatus.textContent = "Enter a replacement value.";
      return;
    }

    const confirmed = window.confirm(
      `Replace "${search}" with "${replacement}" in all matching captions?\n\n` +
      "This includes BOTH_HANDS, LEFT_HAND and RIGHT_HAND across segments."
    );

    if (!confirmed) return;

    setBusy(true);
    previewData = null;
    replaceButton.disabled = true;
    matchList.textContent = "";

    try {
      const result = await scanAllSegments(search, true, replacement);

      findStatus.textContent =
        `Replacement pass finished.\n` +
        `Segments checked: ${result.totalSegments}\n` +
        `Matching captions: ${result.matches.length}\n` +
        `Field updates verified: ${result.totalReplacements}\n` +
        `Failures: ${result.totalFailures}\n\n` +
        `Field verification does not guarantee server save. Review the affected captions in Encord.`;

      matchList.textContent = result.matches.map(item =>
        `Segment ${item.segment} · ${item.hand} · ${item.status}`
      ).join("\n") || "No matches found.";
    } catch (error) {
      findStatus.textContent =
        "Replacement stopped: " + error.message +
        "\nInspect the captions already visited before continuing.";
    } finally {
      setBusy(false);
      update();
    }
  });

  findInput.addEventListener("input", () => {
    previewData = null;
    replaceButton.disabled = true;
  });

  replaceInput.addEventListener("input", () => {
    previewData = null;
    replaceButton.disabled = true;
  });

  let updateScheduled = false;

  function scheduleUpdate() {
    if (updateScheduled) return;
    updateScheduled = true;

    requestAnimationFrame(() => {
      updateScheduled = false;
      update();
    });
  }

  document.addEventListener("input", event => {
    if (
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLInputElement
    ) {
      if (host.contains(event.target)) return;
      scheduleUpdate();
    }
  }, true);

  document.addEventListener("change", event => {
    if (event.target instanceof Node && host.contains(event.target)) return;
    scheduleUpdate();
  }, true);

  function isExtensionNode(node) {
    if (!node) return false;
    if (node === host) return true;
    if (node.nodeType === 1) {
      return host.contains(node) || node.classList?.contains("evv-inline-badge") || Boolean(node.closest?.(".evv-inline-badge"));
    }
    return Boolean(node.parentElement && isExtensionNode(node.parentElement));
  }

  const observer = new MutationObserver(records => {
    const pageChanged = records.some(record => {
      if (isExtensionNode(record.target)) return false;
      if (record.type === "attributes") return true;

      return [...record.addedNodes, ...record.removedNodes].some(node => !isExtensionNode(node));
    });

    if (pageChanged) scheduleUpdate();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-label", "aria-pressed"]
  });

  function setDrawerOpen(open) {
    panel.style.display = open ? "block" : "none";
    pillToggle.textContent = open ? "Find & Replace ▴" : "Find & Replace ▾";
    if (open) update();
  }

  function switchTab(tabName) {
    const isFind = tabName === "find";
    tabFind.classList.toggle("active", isFind);
    tabSummary.classList.toggle("active", !isFind);
    paneFind.classList.toggle("active", isFind);
    paneSummary.classList.toggle("active", !isFind);
  }

  tabFind.addEventListener("click", () => switchTab("find"));
  tabSummary.addEventListener("click", () => switchTab("summary"));

  root.querySelector("#minimize").addEventListener("click", () => setDrawerOpen(false));

  // Draggable + clickable top pill
  let pillDragging = false;
  let pillMoved = false;
  let pillStartX = 0;
  let pillStartY = 0;
  let pillOffsetX = 0;
  let pillOffsetY = 0;

  launcher.addEventListener("pointerdown", event => {
    pillDragging = true;
    pillMoved = false;
    pillStartX = event.clientX;
    pillStartY = event.clientY;
    const rect = launcher.getBoundingClientRect();
    pillOffsetX = event.clientX - rect.left;
    pillOffsetY = event.clientY - rect.top;
    launcher.setPointerCapture(event.pointerId);
  });

  launcher.addEventListener("pointermove", event => {
    if (!pillDragging) return;
    if (!pillMoved && Math.hypot(event.clientX - pillStartX, event.clientY - pillStartY) < 4) return;
    pillMoved = true;

    launcher.style.transform = "none";
    launcher.style.left = Math.max(0, Math.min(window.innerWidth - launcher.offsetWidth, event.clientX - pillOffsetX)) + "px";
    launcher.style.top = Math.max(0, Math.min(window.innerHeight - launcher.offsetHeight, event.clientY - pillOffsetY)) + "px";
  });

  launcher.addEventListener("pointerup", () => {
    if (pillDragging && !pillMoved) {
      setDrawerOpen(panel.style.display !== "block");
    }
    pillDragging = false;
  });

  launcher.addEventListener("pointercancel", () => {
    pillDragging = false;
  });

  launcher.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setDrawerOpen(panel.style.display !== "block");
    }
  });

  // Draggable drawer header
  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;

  const header = root.querySelector("#header");

  header.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;

    dragging = true;
    const rect = panel.getBoundingClientRect();
    offsetX = event.clientX - rect.left;
    offsetY = event.clientY - rect.top;
    panel.style.transform = "none";
    panel.style.left = rect.left + "px";
    panel.style.top = rect.top + "px";
    header.setPointerCapture(event.pointerId);
  });

  header.addEventListener("pointermove", event => {
    if (!dragging) return;

    panel.style.left = Math.max(0, event.clientX - offsetX) + "px";
    panel.style.top = Math.max(0, event.clientY - offsetY) + "px";
    panel.style.right = "auto";
  });

  header.addEventListener("pointerup", () => dragging = false);
  header.addEventListener("pointercancel", () => dragging = false);

  update();
})();
