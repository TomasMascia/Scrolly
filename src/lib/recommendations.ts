import type { GameWithStats } from "@/types/scrolly";

interface SagaRule {
  id: string;
  name: string;
  patterns: RegExp[];
}

// Reglas curadas de sagas/franquicias conocidas para evitar falsos positivos
const SAGA_RULES: SagaRule[] = [
  { id: "the-last-of-us", name: "The Last of Us", patterns: [/\bthe last of us\b/i] },
  { id: "grand-theft-auto", name: "Grand Theft Auto", patterns: [/\bgrand theft auto\b/i, /\bgta\b/i] },
  { id: "red-dead", name: "Red Dead", patterns: [/\bred dead\b/i] },
  { id: "the-witcher", name: "The Witcher", patterns: [/\bthe witcher\b/i] },
  { id: "elden-ring", name: "Elden Ring", patterns: [/\belden ring\b/i] },
  { id: "dark-souls", name: "Dark Souls", patterns: [/\bdark souls\b/i] },
  { id: "god-of-war", name: "God of War", patterns: [/\bgod of war\b/i] },
  { id: "spider-man", name: "Marvel's Spider-Man", patterns: [/spider[- ]?man/i] },
  { id: "resident-evil", name: "Resident Evil", patterns: [/\bresident evil\b/i] },
  { id: "silent-hill", name: "Silent Hill", patterns: [/\bsilent hill\b/i] },
  { id: "ghost-of", name: "Ghost (Sucker Punch)", patterns: [/\bghost of (tsushima|y[oō]tei)\b/i] },
  { id: "horizon", name: "Horizon", patterns: [/\bhorizon\s+(zero dawn|forbidden west|call of the mountain)\b/i] },
  { id: "death-stranding", name: "Death Stranding", patterns: [/\bdeath stranding\b/i] },
  { id: "tomb-raider", name: "Tomb Raider", patterns: [/\btomb raider\b/i] },
  { id: "the-forest", name: "The Forest", patterns: [/^the forest$/i, /\bsons of the forest\b/i] },
  { id: "a-plague-tale", name: "A Plague Tale", patterns: [/\ba plague tale\b/i] },
  { id: "alan-wake", name: "Alan Wake", patterns: [/\balan wake\b/i] },
  { id: "final-fantasy", name: "Final Fantasy", patterns: [/\bfinal fantasy\b/i] },
  { id: "persona", name: "Persona", patterns: [/\bpersona\s*\d/i] },
  { id: "yakuza", name: "Yakuza / Like a Dragon", patterns: [/\byakuza\b/i, /\blike a dragon\b/i] },
  { id: "assassins-creed", name: "Assassin's Creed", patterns: [/assassin['’]?s creed/i] },
  { id: "batman-arkham", name: "Batman: Arkham", patterns: [/\bbatman:\s*arkham\b/i] },
  { id: "middle-earth", name: "Middle-earth", patterns: [/\bmiddle[- ]earth\b/i] },
  { id: "star-wars-jedi", name: "Star Wars Jedi", patterns: [/\bstar wars jedi\b/i] },
  { id: "ghost-recon", name: "Ghost Recon", patterns: [/\bghost recon\b/i] },
  { id: "rainbow-six", name: "Rainbow Six", patterns: [/\brainbow six\b/i] },
  { id: "splinter-cell", name: "Splinter Cell", patterns: [/\bsplinter cell\b/i] },
  { id: "the-division", name: "The Division", patterns: [/\bthe division\b/i] },
  { id: "doom", name: "DOOM", patterns: [/^doom\b/i] },
  { id: "bioshock", name: "BioShock", patterns: [/\bbioshock\b/i] },
  { id: "dishonored", name: "Dishonored", patterns: [/\bdishonored\b/i] },
  { id: "metro", name: "Metro", patterns: [/^metro(\s|:)/i] },
  { id: "halo", name: "Halo", patterns: [/^halo(\s|:)/i] },
  { id: "wolfenstein", name: "Wolfenstein", patterns: [/\bwolfenstein\b/i] },
  { id: "borderlands", name: "Borderlands", patterns: [/\bborderlands\b/i] },
  { id: "far-cry", name: "Far Cry", patterns: [/\bfar cry\b/i] },
  { id: "crysis", name: "Crysis", patterns: [/\bcrysis\b/i] },
  { id: "half-life", name: "Half-Life", patterns: [/\bhalf[- ]life\b/i] },
  { id: "portal", name: "Portal", patterns: [/^portal(\s*\d|$)/i] },
  { id: "left-4-dead", name: "Left 4 Dead", patterns: [/\bleft 4 dead\b/i] },
  { id: "mass-effect", name: "Mass Effect", patterns: [/\bmass effect\b/i] },
  { id: "dragon-age", name: "Dragon Age", patterns: [/\bdragon age\b/i] },
  { id: "fallout", name: "Fallout", patterns: [/\bfallout\b/i] },
  { id: "elder-scrolls", name: "The Elder Scrolls", patterns: [/\belder scrolls\b/i, /\bskyrim\b/i] },
  { id: "monster-hunter", name: "Monster Hunter", patterns: [/\bmonster hunter\b/i] },
  { id: "devil-may-cry", name: "Devil May Cry", patterns: [/\bdevil may cry\b/i] },
  { id: "metal-gear", name: "Metal Gear", patterns: [/\bmetal gear\b/i] },
  { id: "little-nightmares", name: "Little Nightmares", patterns: [/\blittle nightmares\b/i] },
  { id: "outlast", name: "Outlast", patterns: [/\boutlast\b/i] },
  { id: "subnautica", name: "Subnautica", patterns: [/\bsubnautica\b/i] },
  { id: "hollow-knight", name: "Hollow Knight", patterns: [/\bhollow knight\b/i] },
  { id: "hades", name: "Hades", patterns: [/^hades(\s|$)/i] },
  { id: "dead-space", name: "Dead Space", patterns: [/\bdead space\b/i] },
  { id: "mafia", name: "Mafia", patterns: [/^mafia(\s|:|$)/i] },
  { id: "uncharted", name: "Uncharted", patterns: [/\buncharted\b/i] },
  { id: "ratchet-clank", name: "Ratchet & Clank", patterns: [/ratchet\s*&\s*clank/i] },
  { id: "forza", name: "Forza", patterns: [/^forza\b/i] },
  { id: "civilization", name: "Civilization", patterns: [/\bcivilization\b/i] },
  { id: "street-fighter", name: "Street Fighter", patterns: [/\bstreet fighter\b/i] },
  { id: "tekken", name: "Tekken", patterns: [/\btekken\b/i] },
  { id: "mortal-kombat", name: "Mortal Kombat", patterns: [/\bmortal kombat\b/i] },
  { id: "diablo", name: "Diablo", patterns: [/^diablo\b/i] },
  { id: "nier", name: "NieR", patterns: [/^nier\b/i] },
  { id: "kingdom-hearts", name: "Kingdom Hearts", patterns: [/\bkingdom hearts\b/i] },
  { id: "hitman", name: "Hitman", patterns: [/^hitman\b/i] },
  { id: "payday", name: "PAYDAY", patterns: [/^payday\b/i] },
  { id: "helldivers", name: "Helldivers", patterns: [/\bhelldivers\b/i] },
  { id: "risk-of-rain", name: "Risk of Rain", patterns: [/\brisk of rain\b/i] },
  { id: "ori", name: "Ori", patterns: [/^ori and the\b/i] },
  { id: "blasphemous", name: "Blasphemous", patterns: [/^blasphemous\b/i] },
  { id: "remnant", name: "Remnant", patterns: [/^remnant\b/i] },
  { id: "nioh", name: "Nioh", patterns: [/^nioh\b/i] },
  { id: "slay-the-spire", name: "Slay the Spire", patterns: [/\bslay the spire\b/i] },
  { id: "age-of-empires", name: "Age of Empires", patterns: [/\bage of empires\b/i] },
  { id: "total-war", name: "Total War", patterns: [/\btotal war\b/i] },
  { id: "warhammer", name: "Warhammer", patterns: [/\bwarhammer\b/i] },
  { id: "gears-of-war", name: "Gears of War", patterns: [/\bgears(\s+of\s+war|\s+\d|\s*:)/i] },
  { id: "dying-light", name: "Dying Light", patterns: [/\bdying light\b/i] },
  { id: "watch-dogs", name: "Watch Dogs", patterns: [/\bwatch[\s_]?dogs\b/i] },
  { id: "life-is-strange", name: "Life is Strange", patterns: [/\blife is strange\b/i] },
  { id: "kingdom-come", name: "Kingdom Come", patterns: [/\bkingdom come\b/i] },
  { id: "stalker", name: "S.T.A.L.K.E.R.", patterns: [/s\.t\.a\.l\.k\.e\.r/i] },
  { id: "frostpunk", name: "Frostpunk", patterns: [/^frostpunk\b/i] },
  { id: "path-of-exile", name: "Path of Exile", patterns: [/\bpath of exile\b/i] },
  { id: "darkest-dungeon", name: "Darkest Dungeon", patterns: [/\bdarkest dungeon\b/i] },
  { id: "divinity", name: "Divinity", patterns: [/^divinity\b/i] },
  { id: "baldurs-gate", name: "Baldur's Gate", patterns: [/baldur['’]?s gate/i] },
  { id: "call-of-duty", name: "Call of Duty", patterns: [/\bcall of duty\b/i] },
  { id: "battlefield", name: "Battlefield", patterns: [/^battlefield\b/i] },
  { id: "counter-strike", name: "Counter-Strike", patterns: [/\bcounter[- ]strike\b/i] },
  { id: "zelda", name: "The Legend of Zelda", patterns: [/\blegend of zelda\b/i] },
  { id: "super-mario", name: "Super Mario", patterns: [/\bsuper mario\b/i, /\bmario kart\b/i] },
  { id: "metroid", name: "Metroid", patterns: [/\bmetroid\b/i] },
  { id: "sonic", name: "Sonic", patterns: [/^sonic\b/i] },
  { id: "crash-bandicoot", name: "Crash Bandicoot", patterns: [/\bcrash bandicoot\b/i] },
  { id: "need-for-speed", name: "Need for Speed", patterns: [/\bneed for speed\b/i] },
  { id: "gran-turismo", name: "Gran Turismo", patterns: [/\bgran turismo\b/i] },
  { id: "f1", name: "F1", patterns: [/^f1\s+\d{2,4}/i] },
  { id: "ea-fc", name: "EA Sports FC", patterns: [/\bea sports fc\b/i, /\bfifa\s+\d/i] },
  { id: "nba-2k", name: "NBA 2K", patterns: [/\bnba 2k\b/i] },
  { id: "sniper-elite", name: "Sniper Elite", patterns: [/\bsniper elite\b/i] },
  { id: "amnesia", name: "Amnesia", patterns: [/^amnesia\b/i] },
  { id: "fnaf", name: "Five Nights at Freddy's", patterns: [/\bfive nights at freddy/i] },
  { id: "max-payne", name: "Max Payne", patterns: [/\bmax payne\b/i] },
  { id: "deus-ex", name: "Deus Ex", patterns: [/\bdeus ex\b/i] },
  { id: "dragons-dogma", name: "Dragon's Dogma", patterns: [/dragon['’]?s dogma/i] },
  { id: "shin-megami", name: "Shin Megami Tensei", patterns: [/\bshin megami tensei\b/i] },
  { id: "octopath", name: "Octopath Traveler", patterns: [/\boctopath traveler\b/i] },
  { id: "dragon-quest", name: "Dragon Quest", patterns: [/\bdragon quest\b/i] },
  { id: "cyberpunk", name: "Cyberpunk", patterns: [/^cyberpunk\b/i] },
  { id: "armored-core", name: "Armored Core", patterns: [/\barmored core\b/i] },
  { id: "star-wars", name: "Star Wars", patterns: [/\bstar wars\b/i] },
];

const GENERIC_STEMS = new Set([
  "the",
  "super",
  "star",
  "dark",
  "dead",
  "project",
  "world",
  "war",
  "dragon",
  "shadow",
  "ghost",
  "monster",
  "final",
  "metal",
  "little",
  "deep",
  "black",
  "marvel",
  "marvels",
  "tom clancy",
  "tom clancys",
]);

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFallbackSagaStem(title: string): { id: string; name: string } | null {
  const cleaned = title
    .replace(/\s*\(\d{4}\)\s*$/i, "")
    .replace(
      /\b(remastered|remake|definitive edition|complete edition|director['’]?s cut|game of the year|goty|legendary edition|royal|golden|reload|intergrade|redux)\b/gi,
      ""
    )
    .replace(/\s*[:\-–—]\s+.*$/, "")
    .replace(/\s+\b(part|parte)\s*(\d+|i|ii|iii|iv|v|vi|vii|viii|ix|x)\b\s*$/i, "")
    .replace(/\s+\b(\d+|i|ii|iii|iv|v|vi|vii|viii|ix|x)\b\s*$/i, "")
    .trim();

  const norm = normalizeText(cleaned);
  if (norm.length < 4 || GENERIC_STEMS.has(norm)) return null;
  return { id: `auto:${norm}`, name: cleaned };
}

function getSagaIdentity(title: string): { id: string; name: string } | null {
  for (const rule of SAGA_RULES) {
    if (rule.patterns.some((p) => p.test(title))) {
      return { id: rule.id, name: rule.name };
    }
  }
  return extractFallbackSagaStem(title);
}

const ROMAN_ORDER: Record<string, number> = {
  i: 1,
  ii: 2,
  iii: 3,
  iv: 4,
  v: 5,
  vi: 6,
  vii: 7,
  viii: 8,
  ix: 9,
  x: 10,
  xi: 11,
  xii: 12,
  xiii: 13,
  xiv: 14,
  xv: 15,
  xvi: 16,
};

function getPartOrder(title: string): number {
  const norm = normalizeText(title);
  const partMatch = norm.match(/\b(?:part|parte)\s+(\d+|i|ii|iii|iv|v|vi|vii|viii|ix|x)\b/);
  if (partMatch?.[1]) {
    return ROMAN_ORDER[partMatch[1]] ?? Number(partMatch[1]) ?? 50;
  }
  const numMatch = norm.match(/\b(\d+|ii|iii|iv|v|vi|vii|viii|ix|x|xv|xvi)\b/);
  if (numMatch?.[1]) {
    const val = ROMAN_ORDER[numMatch[1]] ?? Number(numMatch[1]);
    if (val >= 1 && val <= 30) return val;
  }
  if (/\b(zero|0|origins)\b/.test(norm)) return 0;
  if (/\b(ragnarok|forbidden west|requiem|survivor|eternal|infinite|village|silksong|nightreign|yotei|miles morales|sons of the forest|below zero|shadow of war|shadow of the tomb raider)\b/.test(norm)) {
    return 15;
  }
  if (/\b(rise of the tomb raider|arkham city|last light|the dark ages)\b/.test(norm)) {
    return 10;
  }
  return 1;
}

export interface SagaInfo {
  name: string;
  otherGames: GameWithStats[];
  totalInCatalog: number;
}

export function getGameSagaInfo(
  game: GameWithStats,
  allGames: GameWithStats[]
): SagaInfo | null {
  const identity = getSagaIdentity(game.title);
  if (!identity) return null;

  const others = allGames
    .filter((candidate) => {
      if (candidate.id === game.id) return false;
      const candId = getSagaIdentity(candidate.title);
      return candId?.id === identity.id;
    })
    .sort((a, b) => {
      const orderDiff = getPartOrder(a.title) - getPartOrder(b.title);
      if (orderDiff !== 0) return orderDiff;
      return b.avgRating - a.avgRating || a.title.localeCompare(b.title, "es");
    });

  if (others.length === 0) return null;

  return {
    name: identity.name,
    otherGames: others,
    totalInCatalog: others.length + 1,
  };
}

// Palabras clave temáticas en descripciones en español para afinar recomendaciones del mismo estilo
const THEME_KEYWORDS = [
  "zombi",
  "infectad",
  "supervivencia",
  "postapocalip",
  "mundo abierto",
  "sigilo",
  "souls",
  "fromsoftware",
  "roguelike",
  "metroidvania",
  "cooperativo",
  "multijugador",
  "terror",
  "horror",
  "psicologico",
  "samurai",
  "katana",
  "medieval",
  "fantasia",
  "ciberpunk",
  "espacial",
  "alienigena",
  "tactico",
  "disparos",
  "carreras",
  "autos",
  "lucha",
  "turnos",
  "estrategia",
  "constru",
  "granja",
  "plataformas",
  "narrativ",
  "investigacion",
  "venganza",
  "superheroe",
  "mitologia",
  "vampiro",
  "pirata",
  "western",
  "forajido",
];

function extractThemes(description?: string | null): Set<string> {
  const result = new Set<string>();
  if (!description) return result;
  const norm = normalizeText(description);
  for (const kw of THEME_KEYWORDS) {
    if (norm.includes(kw)) result.add(kw);
  }
  return result;
}

export function getSimilarGames(
  game: GameWithStats,
  allGames: GameWithStats[],
  excludeIds: Set<number>,
  limit = 4
): GameWithStats[] {
  const baseGenres = new Set(game.genre.map((g) => g.toLowerCase()));
  const primaryGenre = game.genre[0]?.toLowerCase() ?? "";
  const baseThemes = extractThemes(game.description);

  const scored: Array<{ game: GameWithStats; score: number }> = [];

  for (const cand of allGames) {
    if (cand.id === game.id || excludeIds.has(cand.id)) continue;

    let sharedGenres = 0;
    for (const g of cand.genre) {
      if (baseGenres.has(g.toLowerCase())) sharedGenres += 1;
    }

    if (sharedGenres === 0 && baseGenres.size > 0) continue;

    const unionSize = new Set([
      ...baseGenres,
      ...cand.genre.map((g) => g.toLowerCase()),
    ]).size;

    const jaccard = unionSize > 0 ? sharedGenres / unionSize : 0;
    let score = sharedGenres * 4.5 + jaccard * 5.0;

    if (primaryGenre && cand.genre[0]?.toLowerCase() === primaryGenre) {
      score += 2.2;
    }

    if (baseThemes.size > 0 && cand.description) {
      const candThemes = extractThemes(cand.description);
      let sharedThemes = 0;
      for (const kw of baseThemes) {
        if (candThemes.has(kw)) sharedThemes += 1;
      }
      score += Math.min(sharedThemes, 3) * 1.4;
    }

    // Desempate sutil por calidad/actividad en Scrolly
    score += cand.avgRating * 0.22 + Math.min(cand.reviewCount, 5) * 0.14;

    scored.push({ game: cand, score });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.game.avgRating - a.game.avgRating ||
      a.game.id - b.game.id
  );

  return scored.slice(0, limit).map((item) => item.game);
}
