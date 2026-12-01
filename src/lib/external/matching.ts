import { normalizeText, slugify } from "@/lib/gameUtils";

// Pines exactos para títulos que no están en Steam o tienen spin-offs confusos
export interface PinnedExternalGame {
  xboxProductId?: string;
  xboxStoreUrl?: string;
  skipSteam?: boolean;
  skipCheapShark?: boolean;
}

export const PINNED_EXTERNAL_GAMES: Record<string, PinnedExternalGame> = {
  "grand-theft-auto-vi": {
    xboxProductId: "9PN8DW2WTFF8",
    xboxStoreUrl:
      "https://www.xbox.com/es-AR/games/store/grand-theft-auto-vi-ultimate-edition/9pn8dw2wtff8",
    skipSteam: true,
    skipCheapShark: true,
  },
  minecraft: {
    xboxProductId: "9NXP44L49SHJ",
    xboxStoreUrl:
      "https://www.xbox.com/es-ar/games/store/minecraft-java-bedrock-edition-for-pc/9nxp44l49shj",
    skipSteam: true,
    skipCheapShark: true,
  },
  "alan-wake-2": {
    skipSteam: true,
    skipCheapShark: true,
  },
};

// Steam App IDs exactos para títulos insignia cuya imagen principal no viene de CDN de Steam
export const KNOWN_STEAM_APP_IDS: Record<string, number> = {
  "tom-clancys-ghost-recon-breakpoint": 2231380,
  "the-evil-within": 268050,
  "civilization-vi": 289070,
  "the-last-of-us-part-i": 1888930,
  "the-last-of-us-part-ii": 2531310,
  "grand-theft-auto-v": 271590,
  "the-witcher-3-wild-hunt": 292030,
  "red-dead-redemption-2": 1174180,
  "elden-ring": 1245620,
  "god-of-war": 1593500,
  "cyberpunk-2077": 1091500,
  "hollow-knight": 367520,
  "baldurs-gate-3": 1086940,
  "hogwarts-legacy": 990080,
  "resident-evil-4-remake": 2050650,
  "marvels-spider-man-remastered": 1817070,
  "dark-souls-iii": 374320,
  "sekiro-shadows-die-twice": 814380,
  "forza-horizon-5": 1551360,
  "doom-eternal": 782330,
  "ghost-of-tsushima-directors-cut": 2215430,
  "horizon-zero-dawn": 1151640,
  cuphead: 268910,
  "dead-cells": 588650,
  hades: 1145360,
  celeste: 504230,
  "portal-2": 620,
  "half-life-alyx": 546560,
  "apex-legends": 1172470,
  "counter-strike-2": 730,
  "dota-2": 570,
  "fallout-new-vegas": 22380,
  terraria: 105600,
  "stardew-valley": 413150,
  "monster-hunter-world": 582010,
  "devil-may-cry-5": 601150,
  subnautica: 264710,
  "sea-of-thieves": 1172620,
  "no-mans-sky": 275850,
  "left-4-dead-2": 550,
  "helldivers-2": 553850,
  "black-myth-wukong": 2358720,
  palworld: 1623730,
  "lies-of-p": 1627720,
  "armored-core-vi-fires-of-rubicon": 1888160,
  starfield: 1716740,
  rust: 252490,
  "the-forest": 242760,
  "sons-of-the-forest": 1326470,
  phasmophobia: 739630,
  "project-zomboid": 108600,
  "deep-rock-galactic": 548430,
  "payday-2": 218620,
  "street-fighter-6": 1364780,
  "tekken-8": 1778820,
  "a-plague-tale": 752590,
  "nier-automata": 524220,
  "persona-5-royal": 1687950,
  "final-fantasy-vii-remake-intergrade": 1462040,
};

const EDITION_NOISE_WORDS = new Set([
  "edition",
  "deluxe",
  "ultimate",
  "standard",
  "complete",
  "definitive",
  "goty",
  "remastered",
  "remake",
  "enhanced",
  "legacy",
  "collection",
  "director",
  "directors",
  "cut",
  "for",
  "pc",
  "windows",
  "xbox",
  "series",
  "one",
  "ps5",
  "ps4",
  "base",
  "game",
  "bundle",
  "digital",
  "launch",
  "special",
  "gold",
  "platinum",
  "anniversary",
  "java",
  "bedrock",
  "premium",
  "cross",
  "gen",
  "the",
  "of",
  "and",
  "part",
  "parte",
]);

const SPINOFF_WORDS = new Set([
  "legends",
  "dungeons",
  "earth",
  "vr",
  "vfr",
  "demo",
  "trial",
  "beta",
  "prologue",
  "soundtrack",
  "ost",
  "artbook",
  "dlc",
  "season",
  "pass",
  "expansion",
  "upgrade",
  "skin",
  "starter",
  "coins",
  "points",
  "credits",
  "wars",
  "tactics",
  "mobile",
  "arena",
  "kart",
  "party",
  "survivors",
  "nightreign",
  "silksong",
  "ragnarok",
  "requiem",
  "village",
  "eternal",
  "infinite",
  "miles",
  "morales",
  "below",
  "zero",
  "alyx",
  "origins",
  "odyssey",
  "valhalla",
  "mirage",
  "shadows",
  "wildlands",
  "breakpoint",
]);

const ROMAN_TO_ARABIC: Record<string, string> = {
  i: "1",
  ii: "2",
  iii: "3",
  iv: "4",
  v: "5",
  vi: "6",
  vii: "7",
  viii: "8",
  ix: "9",
  x: "10",
  xi: "11",
  xii: "12",
  xiii: "13",
  xiv: "14",
  xv: "15",
  xvi: "16",
};

export function stripPlatformTags(str: string): string {
  return str
    .replace(
      /\b(xbox\s+series\s+x\s*\|\s*s|xbox\s+series\s+x\s*\/\s*s|xbox\s+series\s+x|xbox\s+series\s+s|xbox\s+one|ps5|ps4|for\s+windows|for\s+pc|pc\s+edition)\b/gi,
      " "
    )
    .replace(/\b(tom\s+clancy['’]?s|sid\s+meier['’]?s|marvel['’]?s)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildCleanSearchTerm(title: string): string {
  return title
    .replace(
      /\b(remastered|remake|definitive edition|complete edition|director['’]?s cut|intergrade|game of the year|goty)\b/gi,
      ""
    )
    .replace(/\s*\(\d{4}\)\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function toStoreSlug(str: string): string {
  return slugify(str);
}

function extractSeqNumbers(tokens: string[]): string[] {
  const nums: string[] = [];
  for (const t of tokens) {
    if (ROMAN_TO_ARABIC[t]) {
      nums.push(ROMAN_TO_ARABIC[t]);
    } else if (/^\d{1,2}$/.test(t)) {
      nums.push(String(Number(t)));
    }
  }
  return nums;
}

export function titlesMatch(query: string, candidate: string): boolean {
  const a = normalizeText(stripPlatformTags(query));
  const b = normalizeText(stripPlatformTags(candidate));
  if (!a || !b) return false;
  if (a === b) return true;

  const tokensA = a.split(" ");
  const tokensB = b.split(" ");

  // 1. Coincidencia estricta de entregas en ambas direcciones (romanos <-> arábigos)
  if (extractSeqNumbers(tokensA).join(" ") !== extractSeqNumbers(tokensB).join(" ")) {
    return false;
  }

  // 2. Bloquear spin-offs o contenido extra no solicitado
  const setA = new Set(tokensA);
  for (const t of tokensB) {
    if (SPINOFF_WORDS.has(t) && !setA.has(t)) {
      return false;
    }
  }

  // 3. Comparar palabras núcleo (sin ruido de edición/plataforma)
  const coreA = tokensA.filter((w) => w.length > 1 && !EDITION_NOISE_WORDS.has(w));
  const coreB = tokensB.filter((w) => w.length > 1 && !EDITION_NOISE_WORDS.has(w));
  if (coreA.length === 0 || coreB.length === 0) return false;

  const setCoreB = new Set(coreB);
  const matchedA = coreA.filter((w) => setCoreB.has(w)).length;
  if (matchedA / coreA.length < 0.8) return false;

  const setCoreA = new Set(coreA);
  const extraInB = coreB.filter((w) => !setCoreA.has(w)).length;
  if (coreA.length === 1 && extraInB > 0) return false;
  if (extraInB > 2) return false;

  return true;
}

export function translateSteamVerdict(text?: string | null): string | null {
  if (!text) return null;
  const map: Record<string, string> = {
    "Overwhelmingly Positive": "Extremadamente positivas",
    "Very Positive": "Muy positivas",
    Positive: "Positivas",
    "Mostly Positive": "Mayormente positivas",
    Mixed: "Variadas",
    "Mostly Negative": "Mayormente negativas",
    Negative: "Negativas",
    "Very Negative": "Muy negativas",
    "Overwhelmingly Negative": "Extremadamente negativas",
  };
  return map[text] ?? text;
}
