import catalogData from "../../data/scrolly_catalog.json";
import type { Game, Review, UserGroup, Profile } from "@/types/scrolly";

export const INITIAL_GAMES: Game[] = catalogData as Game[];

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getYouTubeEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("youtu.be")) {
      const id = parsed.pathname.replace("/", "");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    const v = parsed.searchParams.get("v");
    if (v) return `https://www.youtube.com/embed/${v}`;
  } catch {
    return null;
  }
  return null;
}

export function getAllGenres(games: Game[]): string[] {
  const set = new Set<string>();
  for (const game of games) {
    for (const g of game.genre) set.add(g);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
}

// Sin reseñas ficticias: solo se muestran reseñas reales creadas por usuarios
export const INITIAL_COMMUNITY_REVIEWS: Review[] = [];

export const DEFAULT_LOCAL_PROFILE: Profile = {
  id: "local-player",
  username: "tomas",
  displayName: "Tomás",
  email: "tomas@gmail.com",
  bio: "Catalogando mundos abiertos, shooters tácticos y RPGs. Fan del minimalismo y las buenas historias.",
  avatarUrl: null,
  bannerUrl: "https://image.api.playstation.com/vulcan/img/rnd/202109/0713/yde6GT9WPbcAUL1QyqjumHs9.png",
  bannerPosition: 50,
  showcaseTitle: "Mis preferidos",
  featuredGameIds: [1, 11, 12, 7],
  featuredReviewIds: [],
  onboardingCompleted: true,
};

export function createDefaultGroups(userId: string): UserGroup[] {
  return [
    {
      id: `grp-want-${userId}`,
      userId,
      name: "Quiero jugar",
      description: "Pendientes que tengo en la mira",
      isDefault: true,
      isPublic: true,
      sortOrder: 1,
      gameIds: [16, 46, 48],
    },
    {
      id: `grp-playing-${userId}`,
      userId,
      name: "Jugando",
      description: "En rotación actual",
      isDefault: true,
      isPublic: true,
      sortOrder: 2,
      gameIds: [1, 12],
    },
    {
      id: `grp-played-${userId}`,
      userId,
      name: "Jugados",
      description: "Juegos completados o probados",
      isDefault: true,
      isPublic: true,
      sortOrder: 3,
      gameIds: [2, 4, 7, 11],
    },
    {
      id: `grp-multi-${userId}`,
      userId,
      name: "Multijugador",
      description: "Para jugar en squad o cooperativo",
      isDefault: false,
      isPublic: true,
      sortOrder: 4,
      gameIds: [6, 33, 45, 54],
    },
  ];
}
