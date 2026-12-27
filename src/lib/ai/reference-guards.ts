import type {
  GenieDishMemory,
  GenieRestaurantMemory,
} from "@/types/genie";

const ORDINAL_PATTERNS: Array<{ pattern: RegExp; index: number }> = [
  { pattern: /\b(first|1st)\b|#1\b/i, index: 1 },
  { pattern: /\b(second|2nd)\b|#2\b/i, index: 2 },
  { pattern: /\b(third|3rd)\b|#3\b/i, index: 3 },
  { pattern: /\b(fourth|4th)\b|#4\b/i, index: 4 },
  { pattern: /\b(fifth|5th)\b|#5\b/i, index: 5 },
];

const LEADING_NUMBERED_SHORTHAND_RE = /^\s*([1-5])\s*[.):-]\s*/;

const VARIANT_SUFFIX_RE =
  /\s*\(\s*(regular|combo|large|small|special)\s*\)\s*$/i;

const REQUESTED_VARIANT_KEYWORDS = [
  "small",
  "medium",
  "large",
  "mini",
  "half",
  "full",
  "regular",
  "combo",
  "special",
] as const;

const KNOWN_CATALOG_PARENTHESIZED_RE =
  /\(\s*(regular|combo|large|special)\s*\)/i;

export type DishMentionResolution =
  | { kind: "none" }
  | { kind: "unique"; dish: GenieDishMemory }
  | {
      kind: "ambiguous";
      candidates: GenieDishMemory[];
      unavailableVariant?: string;
    };

function capitalizeWord(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Detects an explicit parenthesized or bare variant/size keyword in the user's
 * message (excluding words already part of the dish's base name).
 */
export function detectRequestedVariantKeyword(
  text: string,
  baseName: string
): string | null {
  const lowerText = text.toLowerCase();
  const lowerBase = baseName.toLowerCase();

  for (const keyword of REQUESTED_VARIANT_KEYWORDS) {
    if (new RegExp(`\\b${keyword}\\b`, "i").test(lowerBase)) {
      continue;
    }

    const parenRe = new RegExp(`\\(\\s*${keyword}\\s*\\)`, "i");
    const bareRe = new RegExp(`\\b${keyword}\\b`, "i");
    if (parenRe.test(lowerText) || bareRe.test(lowerText)) {
      return capitalizeWord(keyword);
    }
  }

  return null;
}

function hasDuplicateDishNames(dishes: GenieDishMemory[]): boolean {
  const seen = new Set<string>();
  for (const dish of dishes) {
    const key = dish.name.trim().toLowerCase();
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

export function stripDishVariant(name: string): string {
  return name.replace(VARIANT_SUFFIX_RE, "").replace(/\s+/g, " ").trim();
}

export function hasVariantSuffix(name: string): boolean {
  return VARIANT_SUFFIX_RE.test(name);
}

export function mentionsKnownRestaurant(
  text: string,
  restaurants: GenieRestaurantMemory[]
): boolean {
  if (/\bR\d{3}\b/i.test(text)) return true;
  const lower = text.toLowerCase();
  return restaurants.some(
    (r) => r.name.length >= 3 && lower.includes(r.name.toLowerCase())
  );
}

export function parseOrdinalReference(text: string): number | null {
  const leadingMatch = text.match(LEADING_NUMBERED_SHORTHAND_RE);
  if (leadingMatch) {
    return Number.parseInt(leadingMatch[1], 10);
  }

  for (const entry of ORDINAL_PATTERNS) {
    if (entry.pattern.test(text)) {
      return entry.index;
    }
  }
  return null;
}

export function isCartEditIntent(text: string): boolean {
  const lower = text.toLowerCase();
  return /\b(remove|delete|drop|clear|reduce|decrease|lower|change\s+(?:the\s+)?(?:qty|quantity)|set\s+(?:the\s+)?(?:qty|quantity)|swap|replace|take\s+out|from\s+(?:my\s+)?cart|in\s+(?:my\s+)?cart)\b/.test(
    lower
  );
}

export function inferOrdinalTarget(
  text: string,
  lastListKind?: "restaurants" | "dishes",
  hasActiveCartItems = false
): "restaurants" | "dishes" | "cart" | null {
  const lower = text.toLowerCase();

  if (/\b(restaurant|spot|place|cafe|kitchen|hotel|menu)\b/.test(lower)) {
    return "restaurants";
  }

  if (hasActiveCartItems && isCartEditIntent(lower)) {
    return "cart";
  }

  if (
    /\b(dish|item|meal|plate|bowl|food|curry|biryani|dosa|noodle)\b/.test(lower)
  ) {
    return "dishes";
  }

  return lastListKind ?? null;
}

export function hasSpecificDishSelector(text: string): boolean {
  const lower = text.toLowerCase();
  if (parseOrdinalReference(lower) !== null) return true;
  if (
    /\b(cheapest|lowest|mildest|spiciest|hottest|highest|top|best|least spicy|most spicy)\b/.test(
      lower
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Returns true when the user asks to add/order a dish using only a generic
 * pronoun ("that", "it", "one") without naming a dish or ordinal.
 */
export function isGenericPronounAddRequest(text: string): boolean {
  const normalized = text
    .replace(LEADING_NUMBERED_SHORTHAND_RE, "")
    .toLowerCase()
    .replace(/[^\w\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return false;
  }

  // If the original message carries a leading numbered shorthand ("1. Let's get that")
  // or another explicit selector, ordinal handling resolves it first.
  if (hasSpecificDishSelector(text)) {
    return false;
  }

  return (
    /^(let'?s get|add|i'?ll take|order|grab|put|throw)\s+(that|it|this|that one|this one|one)(\s+(one|to my cart|to cart|in my cart|in|please|pls|now|for me))*$/.test(
      normalized
    ) ||
    /^(yes,?\s+)?add\s+(that|it|this)(\s+one)?(\s+(to my cart|to cart|please))?$/.test(
      normalized
    )
  );
}

/**
 * Returns true when the user asks a pronoun-based spice question
 * ("Is it spicy?", "How spicy is that?") without naming a specific dish.
 */
export function isPronounSpiceQuestion(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .replace(/[^\w\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return (
    /^(is\s+(it|that|this)(\s+one)?\s+(too\s+)?spicy|how\s+spicy\s+is\s+(it|that|this)(\s+one)?)$/.test(
      normalized
    )
  );
}

export function explicitlyMentionsCart(text: string): boolean {
  return /\b(cart|bag|basket)\b/i.test(text);
}

/**
 * Detects fresh hunger / open-ended food-discovery requests
 * ("I'm starving", "so hungry", "feed me", "need food", etc.).
 * Returns false whenever the user explicitly asks about their cart/bag/basket.
 */
export function isHungerDiscoveryRequest(text: string): boolean {
  if (explicitlyMentionsCart(text)) {
    return false;
  }

  const normalized = text
    .toLowerCase()
    .replace(/[^\w\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return false;

  if (/\b(not|n't|aint|no longer)\s+(hungry|starving)\b/.test(normalized)) {
    return false;
  }

  return /\b(i'?m starving|starving|so hungry|really hungry|super hungry|very hungry|hungry|feed me|need food|want food|need dinner|need lunch|need breakfast|what'?s good to eat|help me pick food|bhookh|bhook|khana chahiye)\b/.test(
    normalized
  );
}

/**
 * Detects Hindi-English code-mixed (Hinglish) ordering requests such as:
 * "Bhai, ₹300 ke andar spicy veg food chahiye", "Peanuts nahi hona chahiye",
 * "Isko do kar do", "Paneer ko less spicy dish se swap karo".
 */
export function isHinglishRequest(text: string): boolean {
  const lower = text.toLowerCase();
  return /\b(bhai|yaar|chahiye|nahi|mat|hona|kar do|kardo|isko|isse|usko|andar|zyada|kam|theek|accha|achha|bhookh|bhook|khana|swad|dikhana|dikhao|swap karo|hatao|hatado|rakho|le lo|de do)\b/.test(
    lower
  );
}

export interface HinglishParsedHints {
  detected: boolean;
  maxBudget: number | null;
  requestedQuantity: number | null;
  excludedAllergens: string[];
  wantsLessSpicy: boolean;
  wantsSwap: boolean;
  isFollowUpEdit: boolean;
}

const HINGLISH_NUMBER_WORDS: Record<string, number> = {
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  chaar: 4,
  paanch: 5,
  panch: 5,
};

/**
 * Extracts deterministic safety/edit hints from Hinglish queries without ever
 * weakening backend validation or human-approval boundaries.
 */
export function parseHinglishHints(text: string): HinglishParsedHints {
  const lower = text.toLowerCase();
  const detected = isHinglishRequest(lower);

  let maxBudget: number | null = null;
  const budgetMatch =
    lower.match(/(?:₹|rs\.?|inr)?\s*(\d{2,5})\s*(?:ke andar|ke neeche|ke niche|tak|se kam|under|max)/i) ??
    lower.match(/(?:under|below|andar)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})\b/i);
  if (budgetMatch) {
    const num = Number(budgetMatch[1]);
    if (Number.isFinite(num) && num > 0) maxBudget = num;
  }

  let requestedQuantity: number | null = null;
  const qtyNumMatch = lower.match(/\b(?:isko|isse|usko|qty|quantity)?\s*(\d{1,2})\s*(?:kar do|kardo|chahiye|pieces?)\b/i);
  if (qtyNumMatch) {
    const q = Number(qtyNumMatch[1]);
    if (q >= 1 && q <= 50) requestedQuantity = q;
  } else {
    for (const [word, val] of Object.entries(HINGLISH_NUMBER_WORDS)) {
      if (new RegExp(`\\b${word}\\s+(?:kar do|kardo|plate|plates|piece|pieces)\\b`, "i").test(lower)) {
        requestedQuantity = val;
        break;
      }
    }
  }

  const excludedAllergens: string[] = [];
  const allergenPatterns: Array<[string, RegExp]> = [
    ["peanut", /\bpeanuts?\b.*\b(nahi|mat|na|without|avoid|no)\b|\b(no|without|bina)\b.*\bpeanuts?\b/i],
    ["dairy", /\b(dairy|milk|doodh|paneer nahi)\b.*\b(nahi|mat|na|avoid|no)\b|\b(no|without|bina)\b.*\b(dairy|milk)\b/i],
    ["egg", /\b(egg|eggs|anda|ande)\b.*\b(nahi|mat|na|avoid|no)\b|\b(no|without|bina)\b.*\b(egg|eggs|anda)\b/i],
    ["gluten", /\bgluten\b.*\b(nahi|mat|na|avoid|no)\b|\b(no|without|bina)\b.*\bgluten\b/i],
    ["shellfish", /\b(shellfish|prawn|prawns|shrimp|jhinga)\b.*\b(nahi|mat|na|avoid|no)\b|\b(no|without|bina)\b.*\b(shellfish|prawn)\b/i],
    ["soy", /\bsoy\b.*\b(nahi|mat|na|avoid|no)\b|\b(no|without|bina)\b.*\bsoy\b/i],
    ["tree_nut", /\b(tree[_\s]?nuts?|almonds?|cashews?|badam|kaju)\b.*\b(nahi|mat|na|avoid|no)\b|\b(no|without|bina)\b.*\b(tree[_\s]?nuts?|almonds?|cashews?)\b/i],
  ];
  for (const [code, re] of allergenPatterns) {
    if (re.test(lower)) excludedAllergens.push(code);
  }

  const wantsLessSpicy = /\b(less spicy|kam teekha|kam spicy|mild|zyada teekha nahi|spicy nahi)\b/i.test(lower);
  const wantsSwap = /\b(swap|replace|badal do|badaldo|ke badle)\b/i.test(lower);
  const isFollowUpEdit =
    wantsSwap ||
    wantsLessSpicy ||
    requestedQuantity !== null ||
    /\b(isko|isse|usko|hatao|hatado)\b/i.test(lower);

  return {
    detected,
    maxBudget,
    requestedQuantity,
    excludedAllergens,
    wantsLessSpicy,
    wantsSwap,
    isFollowUpEdit,
  };
}

/**
 * Merges consecutive same-role Gemini conversation turns while preserving
 * exact message order, text parts, function responses, and thought signatures.
 */
export function normalizeGeminiContents<
  T extends { role: "user" | "model"; parts: unknown[] },
>(contents: T[]): T[] {
  const normalized: T[] = [];

  for (const entry of contents) {
    if (!entry.parts || entry.parts.length === 0) {
      continue;
    }

    const previous = normalized[normalized.length - 1];
    if (previous && previous.role === entry.role) {
      previous.parts = [...previous.parts, ...entry.parts];
    } else {
      normalized.push({
        ...entry,
        parts: [...entry.parts],
      });
    }
  }

  return normalized;
}

/**
 * Variant-aware dish matching against the authoritative dish list.
 * - Exact full name WITH variant (e.g., "Veg Hakka Noodles (Combo)") resolves
 *   uniquely when only one matching row exists.
 * - Base-name-only requests (e.g., "Add Veg Hakka Noodles") return "ambiguous"
 *   whenever multiple variants/rows share that base name.
 */
export function resolveDishMention(
  text: string,
  dishes: GenieDishMemory[]
): DishMentionResolution {
  if (dishes.length === 0) return { kind: "none" };
  const lower = text.toLowerCase().trim();

  // 1. Check explicit variant-qualified matches first (longest full name wins).
  const fullVariantMatches = dishes.filter(
    (dish) =>
      hasVariantSuffix(dish.name) && lower.includes(dish.name.toLowerCase())
  );
  if (fullVariantMatches.length === 1) {
    return { kind: "unique", dish: fullVariantMatches[0] };
  }
  if (fullVariantMatches.length > 1) {
    const maxLen = Math.max(...fullVariantMatches.map((d) => d.name.length));
    const longest = fullVariantMatches.filter((d) => d.name.length === maxLen);
    if (longest.length === 1) {
      return { kind: "unique", dish: longest[0] };
    }
    return { kind: "ambiguous", candidates: longest };
  }

  // If the user explicitly typed a valid catalog parenthesized suffix
  // (e.g., "(Combo)" or "(Large)") and no exact variant matched in memory,
  // NEVER fall back to base-name matching. Return "none" so the agent checks
  // the authoritative full menu first.
  if (KNOWN_CATALOG_PARENTHESIZED_RE.test(lower)) {
    return { kind: "none" };
  }

  // 2. Check base-name matches across ALL variants sharing the same base dish.
  const matchedBaseNames = new Set<string>();
  for (const dish of dishes) {
    const base = stripDishVariant(dish.name).toLowerCase();
    if (base.length >= 3 && lower.includes(base)) {
      matchedBaseNames.add(base);
    }
  }

  if (matchedBaseNames.size === 0) {
    return { kind: "none" };
  }

  // Prefer the longest matched base name (so specific dish names win).
  const sortedBases = Array.from(matchedBaseNames).sort(
    (a, b) => b.length - a.length
  );
  const targetBase = sortedBases[0];
  const familyVariants = dishes.filter(
    (dish) => stripDishVariant(dish.name).toLowerCase() === targetBase
  );

  // 3. Check if the user asked for a specific variant/size keyword (bare or
  //    parenthesized, such as "Small", "Medium", "Large", "Mini", "Half",
  //    "Full", "Regular", "Combo", "Special").
  const requestedVariant = detectRequestedVariantKeyword(lower, targetBase);
  if (requestedVariant) {
    const variantRe = new RegExp(`\\(\\s*${requestedVariant}\\s*\\)`, "i");
    const matchingVariantRows = familyVariants.filter((dish) =>
      variantRe.test(dish.name)
    );

    if (matchingVariantRows.length === 1) {
      return { kind: "unique", dish: matchingVariantRows[0] };
    }

    if (matchingVariantRows.length > 1) {
      return { kind: "ambiguous", candidates: matchingVariantRows };
    }

    // Requested variant does NOT exist on this menu — never silently pick
    // another variant or invent one; surface the real options honestly.
    return {
      kind: "ambiguous",
      candidates: familyVariants,
      unavailableVariant: requestedVariant,
    };
  }

  if (familyVariants.length === 1) {
    return { kind: "unique", dish: familyVariants[0] };
  }

  return { kind: "ambiguous", candidates: familyVariants };
}

/**
 * Backward-compatible helper returning only a uniquely resolved dish.
 */
export function findUniqueDishMention(
  text: string,
  dishes: GenieDishMemory[]
): GenieDishMemory | null {
  const result = resolveDishMention(text, dishes);
  return result.kind === "unique" ? result.dish : null;
}

export function formatDishVariantLine(
  dish: GenieDishMemory,
  index?: number,
  includeRestaurant = false
): string {
  const prefix = index !== undefined ? `${index}. ` : "- ";
  const restaurantSuffix =
    includeRestaurant && dish.restaurantName
      ? ` at **${dish.restaurantName}**`
      : "";
  return `${prefix}**${dish.name}**${restaurantSuffix} — ₹${dish.price} · Rating ${dish.rating}/5 · Spice ${dish.spiceLevel}/5 · ${dish.prepMinutes} min`;
}

export function buildVariantClarification(
  candidates: GenieDishMemory[],
  unavailableVariant?: string,
  preferredRestaurantId?: string
): string {
  // When multiple restaurants were fetched in the same turn, prefer genuine
  // variants from the focused restaurant so unrelated restaurants are not mixed
  // together as equivalent substitutes.
  const scoped =
    preferredRestaurantId &&
    candidates.some((d) => d.restaurantId === preferredRestaurantId)
      ? candidates.filter((d) => d.restaurantId === preferredRestaurantId)
      : candidates;

  const baseName = stripDishVariant(scoped[0]?.name ?? "this dish");
  const visible = scoped.slice(0, 6);
  const lines = visible
    .map((dish, idx) => formatDishVariantLine(dish, idx + 1, true))
    .join("\n");
  const duplicateNames = hasDuplicateDishNames(visible);

  const uniqueRestaurants = new Set(
    scoped.map((d) => d.restaurantName).filter(Boolean)
  );
  const restaurantLabel =
    uniqueRestaurants.size === 1
      ? ` at **${Array.from(uniqueRestaurants)[0]}**`
      : "";

  const header = unavailableVariant
    ? `**${unavailableVariant}** isn't available for **${baseName}**${restaurantLabel}. Here are the **${scoped.length}** available options:`
    : `There are **${scoped.length}** options for **${baseName}**${restaurantLabel}. Which one would you like?`;

  const footer = duplicateNames
    ? `Reply with the **number** you'd like (for example, \`1\`) before I add anything — more than one option shares the same name.`
    : `Please choose an available option by name or number before I add anything.`;

  return `${header}\n\n${lines}\n\n${footer}`;
}

export function buildOutOfRangeOrdinalReply(params: {
  target: "restaurants" | "dishes";
  ordinal: number;
  restaurants: GenieRestaurantMemory[];
  dishes: GenieDishMemory[];
}): string | null {
  if (params.target === "restaurants") {
    const count = params.restaurants.length;
    if (count === 0 || params.ordinal <= count) return null;

    if (count === 1) {
      const only = params.restaurants[0];
      return `I only found **1** matching restaurant (**${only.name}**, rating ${only.rating}). There isn't a #${params.ordinal} option in the current list — would you like to see **${only.name}**'s menu or broaden your search?`;
    }

    const list = params.restaurants
      .map(
        (r, idx) =>
          `${idx + 1}. **${r.name}** (${r.cuisine}, rating ${r.rating})`
      )
      .join("\n");
    return `I only have **${count}** matching restaurants in the current list:\n\n${list}\n\nWhich one would you like to explore?`;
  }

  const count = params.dishes.length;
  if (count === 0 || params.ordinal <= count) return null;

  if (count === 1) {
    const only = params.dishes[0];
    return `I only have **1** matching dish (${formatDishVariantLine(only)}). There isn't a #${params.ordinal} option — would you like this one or should I look for more dishes?`;
  }

  const list = params.dishes
    .slice(0, 5)
    .map((d, idx) => formatDishVariantLine(d, idx + 1))
    .join("\n");
  return `I only have **${count}** dishes in the current list:\n\n${list}\n\nWhich one did you mean?`;
}

export function buildAmbiguousDishClarification(
  dishes: GenieDishMemory[],
  purpose: "add" | "spice" = "add"
): string {
  const visible = dishes.slice(0, 5);
  const options = visible
    .map((d, idx) => formatDishVariantLine(d, idx + 1))
    .join("\n");
  const duplicateNames = hasDuplicateDishNames(visible);

  if (purpose === "spice") {
    return `Which dish should I check the spice level for?\n\n${options}\n\n${
      duplicateNames
        ? "Reply with the **number** you'd like."
        : "Reply with the exact dish name or number."
    }`;
  }

  return `Which dish would you like to add?\n\n${options}\n\n${
    duplicateNames
      ? "Reply with the **number** you'd like (more than one option shares the same name)."
      : "Reply with the exact dish name or number."
  }`;
}
