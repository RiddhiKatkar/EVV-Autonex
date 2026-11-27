const approvedVerbs = new Set([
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

const discouragedVerbs = new Set([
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

const recommendations = {
  "reach": {
    message: "Reach is a hand phase. Absorb it into the action that follows.",
    suggestion: "Manual review required: identify the next visible action."
  },
  "grasp": {
    message: "Grasp is a hand phase. Include it in the action being performed.",
    suggestion: "Manual review required: identify what the hand does after grasping."
  },
  "regrasp": {
    message: "Absorb regrasp into the neighbouring action. If it happens alone in mid-air, the guideline suggests rotate or hold.",
    suggestion: "Check the video to determine whether rotate or hold applies."
  },
  "release": {
    message: "Release belongs to the preceding action. Include it in that action.",
    suggestion: "Manual review required: identify the preceding action."
  },
  "extend arm": {
    message: "Extend arm is a hand phase. Absorb it into the action it leads into.",
    suggestion: "Manual review required: identify the following action."
  },
  "approach": {
    message: "Approach is a hand phase. Absorb it into the action it leads into.",
    suggestion: "Manual review required: identify the following action."
  },
  "straighten": {
    message: "The guideline gives spread as an example of replacing straighten.",
    suggestion: "Consider: spread — only if the visible hand motion matches."
  },
  "put": {
    message: "The quick guide gives drop as the correction when put means letting go.",
    suggestion: "Consider: drop — only if the object falls under gravity without control."
  },
  "clean": {
    message: "Clean describes a result rather than the hand motion (Guideline V1).",
    suggestion: "Use the visible motion instead: wipe, scrub, rinse, or brush."
  },
  "fix": {
    message: "Fix describes an outcome rather than the hand motion (Guideline V1).",
    suggestion: "Use the visible motion instead: fasten, screw, insert, press, or tie."
  },
  "open": {
    message: "Open describes a result rather than the hand motion. It is a last resort.",
    suggestion: "Check whether the visible motion is push, pull, lift, or unscrew."
  },
  "close": {
    message: "Close describes a result rather than the hand motion. It is a last resort.",
    suggestion: "Check whether the visible motion is push, pull, or another specific action."
  },
  "move": {
    message: "Move is too general. Describe the specific hand motion or path.",
    suggestion: "Check the video: carry, slide, push, or pull may fit."
  },
  "discard": {
    message: "Discard is non-specific. Describe how the object is removed.",
    suggestion: "Check whether the visible action is drop, toss, pour, or scrape."
  },
  "inspect": {
    message: "Inspect describes intent rather than a visible hand motion.",
    suggestion: "Manual review required: describe the actual visible hand movement."
  },
  "check": {
    message: "Check describes intent rather than a visible hand motion.",
    suggestion: "Manual review required: describe the actual visible hand movement."
  },
  "examine": {
    message: "Examine describes intent rather than a visible hand motion.",
    suggestion: "Manual review required: describe the actual visible hand movement."
  }
};

const outsideRecommendations = {
  "grip": {
    message: "Usually written as 'hold' (Guideline §1).",
    suggestion: "Use hold with functional_hold set to true or false."
  },
  "support": {
    message: "Usually written as 'hold' (Guideline §1).",
    suggestion: "Use hold with functional_hold set to true or false."
  },
  "steady": {
    message: "Usually written as 'hold' (Guideline §1).",
    suggestion: "Use hold with functional_hold set to true or false."
  },
  "stabilize": {
    message: "Usually written as 'hold' (Guideline §1).",
    suggestion: "Use hold with functional_hold set to true or false."
  },
  "pinch": {
    message: "Pinch was removed in v2.0 (Quick Guide v6).",
    suggestion: "Check whether squeeze, pluck, or pick up describes the motion."
  },
  "toggle": {
    message: "Toggle was removed in v2.0 (Quick Guide v6).",
    suggestion: "Check whether press, push, pull, flip, or slide describes the motion."
  }
};

function normalizeText(text) {
  return (text || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getMainVerb(caption) {
  const words = caption.toLowerCase().match(/[a-z]+/g) || [];
  const phrases = [
    "pick up", "extend arm", "line up", "square up",
    "interact with", "work on", "deal with"
  ];

  for (const phrase of phrases) {
    const parts = phrase.split(" ");
    if (parts.every((part, index) => words[index] === part)) {
      return phrase;
    }
  }

  return words[0] || "";
}

const OBJECT_BOUNDARY_RE = /\s+(?:out of|off of|on top of|in front of|next to|back to|back on|back onto|back into|back in|back down|back up|down onto|down on|down into|up from|up to|away from|closer to|over to|in half|into pieces|and then|from|with|using|onto|into|to|on|in|at|by|for|off|over|under|through|across|around|along|against|toward|towards|between|behind|beside|near|inside|outside|above|below|beneath|upon|via|then|while|until|before|after)\b.*$/i;

const TRAILING_ADVERB_RE = /^(.+?)\s+(?:upside down|forward|forwards|backward|backwards|clockwise|counterclockwise|anti-clockwise|sideways|downward|downwards|upward|upwards|inward|inwards|outward|outwards|aside|away|apart|together|open|shut|closed|upright|out|in|off|up|down|back|slightly|gently|slowly|quickly|carefully|repeatedly|firmly)$/i;

const ORDINAL_POS_RE = /^((?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(?:st|nd|rd|th))(?:\s+[a-z0-9'-]+){0,5})\s+(from\s+the\s+(?:left|right|top|bottom|front|back)(?!\s+hand\b))(?=\s|$)/i;

function extractObject(caption, verb = getMainVerb(caption)) {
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

function validateCaption(caption) {
  const verb = getMainVerb(caption.trim());

  if (!verb) {
    return {
      verb: "",
      status: "empty",
      message: "Enter a caption.",
      suggestion: ""
    };
  }

  if (approvedVerbs.has(verb)) {
    return {
      verb,
      status: "approved",
      message: "This verb is in the recommended list.",
      suggestion: "No correction needed for this verb."
    };
  }

  if (verb === "open" || verb === "close") {
    return {
      verb,
      status: "caution",
      message: recommendations[verb].message,
      suggestion: recommendations[verb].suggestion
    };
  }

  if (discouragedVerbs.has(verb)) {
    const advice = recommendations[verb];

    return {
      verb,
      status: "discouraged",
      message: advice
        ? advice.message
        : "This expression is listed as discouraged in the guideline.",
      suggestion: advice
        ? advice.suggestion
        : "Manual review required: identify the visible hand motion."
    };
  }

  const outsideAdvice = outsideRecommendations[verb];

  return {
    verb,
    status: "outside",
    message: outsideAdvice
      ? outsideAdvice.message
      : "This verb is not in the recommended list.",
    suggestion: outsideAdvice
      ? outsideAdvice.suggestion
      : "Check whether one of the 87 recommended verbs describes the visible motion."
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    normalizeText,
    escapeRegex,
    getMainVerb,
    extractObject,
    validateFieldMatch,
    validateCaption
  };
}
