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

export const INITIAL_COMMUNITY_REVIEWS: Review[] = [
  {
    id: "seed-rev-1",
    userId: "community-1",
    authorName: "Mateo R.",
    authorUsername: "mateo_r",
    authorAvatar: null,
    gameId: 1,
    rating: 8,
    title: "Táctico y muy inmersivo en modo sin HUD",
    body: "Si desactivás las ayudas y lo jugás en modo inmersivo con amigos, la exploración de Auroa cambia por completo. Muy sólido para infiltración táctica.",
    createdAt: "2026-11-18T19:30:00.000Z",
  },
  {
    id: "seed-rev-2",
    userId: "community-2",
    authorName: "Lucía V.",
    authorUsername: "luciav",
    authorAvatar: null,
    gameId: 12,
    rating: 10,
    title: "Dirección de arte y exploración inolvidables",
    body: "Cada rincón de las Tierras Intermedias recompensa la curiosidad sin llevarte de la mano. Una obra maestra moderna del diseño de mundo abierto.",
    createdAt: "2026-11-20T15:10:00.000Z",
  },
  {
    id: "seed-rev-3",
    userId: "community-3",
    authorName: "Julián K.",
    authorUsername: "juliank",
    authorAvatar: null,
    gameId: 11,
    rating: 10,
    title: "El mundo más vivo jamás construido",
    body: "El ritmo pausado, los personajes y el nivel de detalle ambiental hacen que volver a montar con Arthur Morgan sea siempre especial.",
    createdAt: "2026-11-19T22:45:00.000Z",
  },
  {
    id: "seed-rev-4",
    userId: "community-1",
    authorName: "Mateo R.",
    authorUsername: "mateo_r",
    authorAvatar: null,
    gameId: 2,
    rating: 9,
    title: "Infinito, relajante y atemporal",
    body: "Pasaron más de diez años y sigue siendo el lugar perfecto para desconectar construyendo en un servidor con amigos.",
    createdAt: "2026-11-17T12:00:00.000Z",
  },
  {
    id: "seed-rev-5",
    userId: "community-2",
    authorName: "Lucía V.",
    authorUsername: "luciav",
    authorAvatar: null,
    gameId: 7,
    rating: 9,
    title: "Narrativa cinematográfica en su punto justo",
    body: "El remake potencia todavía más las actuaciones y la tensión en cada encuentro. Uno de los mejores cierres de historia en videojuegos.",
    createdAt: "2026-11-21T18:20:00.000Z",
  },
  {
    id: "seed-rev-6",
    userId: "community-3",
    authorName: "Julián K.",
    authorUsername: "juliank",
    authorAvatar: null,
    gameId: 4,
    rating: 9,
    title: "Siempre se vuelve a Skyrim",
    body: "La banda sonora y la sensación de salir de Helgen hacia cualquier dirección siguen siendo insuperables.",
    createdAt: "2026-11-16T20:15:00.000Z",
  },
  {
    id: "seed-rev-7",
    userId: "community-2",
    authorName: "Lucía V.",
    authorUsername: "luciav",
    authorAvatar: null,
    gameId: 15,
    rating: 10,
    title: "Precisión, atmósfera y música perfecta",
    body: "Hallownest se siente enorme, melancólico y justo. El mejor metroidvania moderno por escándalo.",
    createdAt: "2026-11-22T11:05:00.000Z",
  },
  {
    id: "seed-rev-8",
    userId: "community-1",
    authorName: "Mateo R.",
    authorUsername: "mateo_r",
    authorAvatar: null,
    gameId: 3,
    rating: 8,
    title: "Terror clásico con mucha personalidad",
    body: "Un survival horror exigente, turbio y con manejo real de munición. Ideal si extrañabas la tensión de Resident Evil 4.",
    createdAt: "2026-11-15T23:00:00.000Z",
  },
];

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
