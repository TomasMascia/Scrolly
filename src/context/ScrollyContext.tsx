"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import type {
  Game,
  GameWithStats,
  MiniProfile,
  Profile,
  PublicProfileBundle,
  Review,
  ToastNotice,
  UserGroup,
} from "@/types/scrolly";
import {
  INITIAL_GAMES,
  INITIAL_COMMUNITY_REVIEWS,
  DEFAULT_LOCAL_PROFILE,
  createDefaultGroups,
  slugify,
} from "@/lib/catalog";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";

const STORAGE_KEYS = {
  games: "scrolly_local_games_v1",
  reviews: "scrolly_local_reviews_v1",
  profile: "scrolly_local_profile_v1",
  groups: "scrolly_local_groups_v1",
  loggedIn: "scrolly_local_logged_in_v1",
  likes: "scrolly_local_likes_v1",
  follows: "scrolly_local_follows_v1",
  bannerPosPrefix: "scrolly_banner_pos_",
  onboardingPrefix: "scrolly_onboarded_",
};

const STORAGE_BUCKET = "profile-media";

const SEED_DESCRIPTIONS_BY_SLUG = new Map<string, string>(
  INITIAL_GAMES.filter((g) => Boolean(g.description)).map((g) => [g.slug, g.description!])
);

function extractStoragePath(url?: string | null): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const raw = url.slice(idx + marker.length).split("?")[0];
  return raw ? decodeURIComponent(raw) : null;
}

function compressImageToDataUrl(file: File, kind: "avatar" | "banner"): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Formato de imagen no válido."));
      img.onload = () => {
        const maxWidth = kind === "avatar" ? 360 : 1280;
        const maxHeight = kind === "avatar" ? 360 : 640;
        let { width, height } = img;
        const scale = Math.min(1, maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const quality = kind === "avatar" ? 0.84 : 0.78;
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) {
    return "Correo o contraseña incorrectos. Revisá tus datos e intentá de nuevo.";
  }
  if (m.includes("email not confirmed")) {
    return "Todavía falta confirmar tu cuenta. Revisá tu casilla de Gmail (y spam) y hacé clic en el enlace de confirmación.";
  }
  if (m.includes("user already registered") || m.includes("already been registered")) {
    return "Ya existe una cuenta registrada con ese correo. Probá iniciar sesión.";
  }
  if (m.includes("password should be at least")) {
    return "La contraseña debe tener al menos 6 caracteres.";
  }
  if (m.includes("rate limit") || m.includes("too many requests")) {
    return "Demasiados intentos seguidos. Esperá un minuto y volvé a intentar.";
  }
  if (m.includes("provider is not enabled")) {
    return "El inicio de sesión con Google todavía no está activado en tu panel de Supabase (Authentication → Providers → Google).";
  }
  return message;
}

interface AddGameInput {
  title: string;
  genre: string[];
  price: number;
  image: string;
  banner?: string;
  trailer?: string;
  description?: string;
}

interface ScrollyContextValue {
  mode: "supabase" | "local";
  loading: boolean;
  isAuthenticated: boolean;
  profile: Profile | null;
  games: GameWithStats[];
  reviews: Review[];
  groups: UserGroup[];
  // Social: Likes & Follows
  likedReviewIds: string[];
  followingIds: string[];
  followerIds: string[];
  getReviewLikeCount: (reviewId: string) => number;
  hasLikedReview: (reviewId: string) => boolean;
  toggleReviewLike: (reviewId: string) => Promise<void>;
  isFollowing: (targetUserId: string) => boolean;
  isFollower: (targetUserId: string) => boolean;
  toggleFollow: (targetUserId: string, targetName?: string) => Promise<void>;
  fetchFollowLists: (userId: string) => Promise<{ followers: MiniProfile[]; following: MiniProfile[] }>;
  // Helpers
  notify: (message: string, type?: ToastNotice["type"]) => void;
  getGameBySlug: (slug: string) => GameWithStats | undefined;
  getGameById: (id: number) => GameWithStats | undefined;
  isGameInAnyGroup: (gameId: number) => boolean;
  // Auth
  signInWithGoogle: () => Promise<{ error?: string }>;
  signInWithEmail: (email: string, password: string) => Promise<{ error?: string }>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ error?: string; needsEmailConfirmation?: boolean }>;
  resetPassword: (email: string) => Promise<{ error?: string }>;
  signInDemo: (name?: string, email?: string) => void;
  signOut: () => Promise<void>;
  // Catalog
  addGame: (input: AddGameInput) => Promise<{ game?: Game; error?: string }>;
  // Reviews (1 to 10 with star)
  upsertReview: (gameId: number, rating: number, title: string, body: string) => Promise<{ error?: string }>;
  deleteReview: (reviewId: string) => Promise<void>;
  // Custom Groups
  createGroup: (name: string, description?: string, isPublic?: boolean) => Promise<{ group?: UserGroup; error?: string }>;
  renameGroup: (groupId: string, name: string, description?: string) => Promise<void>;
  toggleGroupVisibility: (groupId: string) => Promise<void>;
  deleteGroup: (groupId: string) => Promise<void>;
  toggleGameInGroup: (groupId: string, gameId: number) => Promise<void>;
  // Custom Profile & Showcase
  checkUsernameAvailable: (username: string) => Promise<boolean>;
  updateProfile: (
    patch: Partial<
      Pick<
        Profile,
        | "displayName"
        | "username"
        | "bio"
        | "avatarUrl"
        | "bannerUrl"
        | "bannerPosition"
        | "showcaseTitle"
        | "onboardingCompleted"
      >
    >,
    options?: { silent?: boolean }
  ) => Promise<{ error?: string }>;
  uploadProfileMedia: (file: File, kind: "avatar" | "banner") => Promise<{ url?: string; error?: string }>;
  deleteProfileMediaUrl: (url?: string | null) => Promise<void>;
  toggleFeaturedGame: (gameId: number) => Promise<void>;
  reorderFeaturedGames: (nextIds: number[]) => Promise<void>;
  toggleFeaturedReview: (reviewId: string) => Promise<void>;
  // Public Profiles
  fetchPublicProfile: (username: string) => Promise<PublicProfileBundle | null>;
}

const ScrollyContext = createContext<ScrollyContextValue | null>(null);

export function ScrollyProvider({ children }: { children: React.ReactNode }) {
  const supabaseReady = isSupabaseConfigured();
  const mode: "supabase" | "local" = supabaseReady ? "supabase" : "local";

  const [loading, setLoading] = useState(true);
  const [rawGames, setRawGames] = useState<Game[]>(INITIAL_GAMES);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  // Likes & Follows state
  const [reviewLikeCounts, setReviewLikeCounts] = useState<Record<string, number>>({});
  const [likedReviewIds, setLikedReviewIds] = useState<string[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [followerIds, setFollowerIds] = useState<string[]>([]);

  const hydratedOnceRef = useRef(false);
  const lastUserIdRef = useRef<string | null>(null);

  const notify = useCallback((message: string, type: ToastNotice["type"] = "success") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const deleteProfileMediaUrl = useCallback(async (url?: string | null) => {
    const storagePath = extractStoragePath(url);
    if (!storagePath) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
  }, []);

  const hydrateUserSession = useCallback(
    async (authUser: { id: string; email?: string; user_metadata?: Record<string, string> } | null) => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;

      if (!authUser) {
        lastUserIdRef.current = null;
        setIsAuthenticated(false);
        setProfile(null);
        setGroups([]);
        setLikedReviewIds([]);
        setFollowingIds([]);
        setFollowerIds([]);
        return;
      }

      lastUserIdRef.current = authUser.id;
      setIsAuthenticated(true);

      const [
        { data: existingProf },
        { data: existingGroups },
        { data: myLikesRows },
        { data: myFollowingRows },
        { data: myFollowerRows },
      ] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", authUser.id).maybeSingle(),
        supabase
          .from("user_groups")
          .select("*, group_games(game_id)")
          .eq("user_id", authUser.id)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase.from("review_likes").select("review_id").eq("user_id", authUser.id),
        supabase.from("user_follows").select("following_id").eq("follower_id", authUser.id),
        supabase.from("user_follows").select("follower_id").eq("following_id", authUser.id),
      ]);

      if (myLikesRows) {
        setLikedReviewIds(myLikesRows.map((r) => String(r.review_id)));
      }
      if (myFollowingRows) {
        setFollowingIds(myFollowingRows.map((r) => String(r.following_id)));
      }
      if (myFollowerRows) {
        setFollowerIds(myFollowerRows.map((r) => String(r.follower_id)));
      }

      let profRow = existingProf;
      if (!profRow) {
        const emailPrefix = (authUser.email ?? "player").split("@")[0];
        const cleanBase = slugify(emailPrefix).replace(/-/g, "_").slice(0, 14) || "player";
        const fallbackUsername = `${cleanBase}_${authUser.id.replace(/-/g, "").slice(0, 5)}`;
        const fallbackName =
          authUser.user_metadata?.full_name ||
          authUser.user_metadata?.name ||
          emailPrefix ||
          "Jugador";
        const fallbackAvatar =
          authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || null;

        const { data: insertedProf } = await supabase
          .from("profiles")
          .upsert(
            {
              id: authUser.id,
              username: fallbackUsername,
              display_name: fallbackName,
              avatar_url: fallbackAvatar,
            },
            { onConflict: "id" }
          )
          .select("*")
          .maybeSingle();

        profRow = insertedProf;
      }

      let groupRows = existingGroups;
      // Solo crear los 3 grupos iniciales cuando el perfil es recién creado (no re-crearlos si el usuario los borró)
      if (!existingProf && (!groupRows || groupRows.length === 0)) {
        await supabase.from("user_groups").insert([
          { user_id: authUser.id, name: "Quiero jugar", description: "Juegos pendientes en mi radar", is_default: true, is_public: true, sort_order: 1 },
          { user_id: authUser.id, name: "Jugando", description: "Lo que estoy jugando ahora", is_default: true, is_public: true, sort_order: 2 },
          { user_id: authUser.id, name: "Jugados", description: "Juegos que ya completé o probé", is_default: true, is_public: true, sort_order: 3 },
        ]);
        const reloaded = await supabase
          .from("user_groups")
          .select("*, group_games(game_id)")
          .eq("user_id", authUser.id)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true });
        groupRows = reloaded.data ?? [];
      }

      if (profRow) {
        const localBannerPos = Number(
          localStorage.getItem(`${STORAGE_KEYS.bannerPosPrefix}${authUser.id}`) ?? "50"
        );
        const localOnboarded =
          localStorage.getItem(`${STORAGE_KEYS.onboardingPrefix}${authUser.id}`) === "true";

        const dbBannerPos =
          typeof profRow.banner_position === "number" ? profRow.banner_position : localBannerPos;
        const hasAlreadyCustomized = Boolean(
          profRow.banner_url ||
            (profRow.bio && profRow.bio.trim().length > 0) ||
            (profRow.featured_game_ids && profRow.featured_game_ids.length > 0)
        );
        const dbOnboarded =
          typeof profRow.onboarding_completed === "boolean"
            ? profRow.onboarding_completed
            : localOnboarded || hasAlreadyCustomized;

        setProfile({
          id: profRow.id,
          username: profRow.username,
          displayName: profRow.display_name,
          email: authUser.email,
          bio: profRow.bio ?? "",
          avatarUrl: profRow.avatar_url ?? null,
          bannerUrl: profRow.banner_url ?? null,
          bannerPosition: Number.isFinite(dbBannerPos) ? dbBannerPos : 50,
          showcaseTitle: profRow.showcase_title ?? "Mis preferidos",
          featuredGameIds: (profRow.featured_game_ids ?? []).map(Number),
          featuredReviewIds: profRow.featured_review_ids ?? [],
          onboardingCompleted: dbOnboarded,
        });
      } else {
        const emailPrefix = (authUser.email ?? "jugador").split("@")[0];
        const cleanBase = slugify(emailPrefix).replace(/-/g, "_").slice(0, 14) || "player";
        setProfile({
          id: authUser.id,
          username: `${cleanBase}_${authUser.id.replace(/-/g, "").slice(0, 5)}`,
          displayName:
            authUser.user_metadata?.full_name ||
            authUser.user_metadata?.name ||
            emailPrefix ||
            "Jugador",
          email: authUser.email,
          bio: "",
          avatarUrl:
            authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || null,
          bannerUrl: null,
          bannerPosition: 50,
          showcaseTitle: "Mis preferidos",
          featuredGameIds: [],
          featuredReviewIds: [],
          onboardingCompleted: false,
        });
      }

      if (groupRows) {
        setGroups(
          groupRows.map((g) => ({
            id: g.id,
            userId: g.user_id,
            name: g.name,
            description: g.description ?? "",
            isDefault: Boolean(g.is_default),
            isPublic: Boolean(g.is_public),
            sortOrder: Number(g.sort_order ?? 0),
            gameIds: (g.group_games ?? []).map((gg: { game_id: number }) => Number(gg.game_id)),
          }))
        );
      }
    },
    []
  );

  const hydrateSupabase = useCallback(
    async (silent = false) => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;

      // Pintado instantáneo desde caché de sesión (SWR) mientras revalida en segundo plano
      if (!hydratedOnceRef.current) {
        try {
          const cachedRaw = sessionStorage.getItem("scrolly_swr_cache_v1");
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw) as {
              games?: Game[];
              reviews?: Review[];
              likeCounts?: Record<string, number>;
            };
            if (Array.isArray(cached.games) && cached.games.length > 0) {
              setRawGames(cached.games);
            }
            if (Array.isArray(cached.reviews)) {
              setReviews(cached.reviews);
            }
            if (cached.likeCounts) {
              setReviewLikeCounts(cached.likeCounts);
            }
          }
        } catch {
          // Ignorar caché corrupto o bloqueado
        }
      }

      if (!silent && !hydratedOnceRef.current) setLoading(true);
      try {
        // Disparar sesión de usuario EN PARALELO con los datos globales (elimina el waterfall)
        const sessionPromise = supabase.auth
          .getSession()
          .then(({ data }) => hydrateUserSession(data.session?.user ?? null));

        const [
          { data: gamesRows },
          { data: reviewsRows },
          likeCountsRpc,
        ] = await Promise.all([
          supabase
            .from("games")
            .select("id,slug,title,genre,price,image,banner,trailer,description,is_hero,home_order")
            .order("home_order", { ascending: true, nullsFirst: false })
            .order("id", { ascending: true }),
          supabase
            .from("reviews")
            .select(
              "id,user_id,game_id,rating,title,body,created_at,profiles(display_name,username,avatar_url)"
            )
            .order("created_at", { ascending: false }),
          supabase.rpc("get_review_like_counts"),
        ]);

        let nextGames: Game[] | null = null;
        if (gamesRows && gamesRows.length > 0) {
          nextGames = gamesRows.map((g) => ({
            id: Number(g.id),
            slug: g.slug,
            title: g.title,
            genre: g.genre ?? [],
            price: Number(g.price ?? 0),
            image: g.image,
            banner: g.banner,
            trailer: g.trailer,
            // Si alguna fila vieja aún no tiene descripción en Supabase, usar nuestra sinopsis curada
            description:
              g.description && g.description.trim().length > 0
                ? g.description
                : SEED_DESCRIPTIONS_BY_SLUG.get(g.slug) ?? null,
            isHero: Boolean(g.is_hero),
            homeOrder: g.home_order,
          }));
          setRawGames(nextGames);
        }

        let nextReviews: Review[] | null = null;
        if (reviewsRows) {
          nextReviews = reviewsRows.map((r) => {
            const prof = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
            return {
              id: r.id,
              userId: r.user_id,
              authorName: prof?.display_name ?? "Jugador",
              authorUsername: prof?.username ?? "jugador",
              authorAvatar: prof?.avatar_url ?? null,
              gameId: Number(r.game_id),
              rating: Number(r.rating),
              title: r.title ?? "",
              body: r.body,
              createdAt: r.created_at,
            };
          });
          setReviews(nextReviews);
        }

        let nextCounts: Record<string, number> | null = null;
        if (!likeCountsRpc.error && Array.isArray(likeCountsRpc.data)) {
          const counts: Record<string, number> = {};
          for (const row of likeCountsRpc.data as Array<{ review_id: string; like_count: number }>) {
            counts[String(row.review_id)] = Number(row.like_count ?? 0);
          }
          nextCounts = counts;
          setReviewLikeCounts(counts);
        } else {
          // Respaldo si el SQL de la función RPC todavía no se ejecutó
          const { data: fallbackLikes } = await supabase.from("review_likes").select("review_id");
          if (fallbackLikes) {
            const counts: Record<string, number> = {};
            for (const row of fallbackLikes) {
              const rid = String(row.review_id);
              counts[rid] = (counts[rid] ?? 0) + 1;
            }
            nextCounts = counts;
            setReviewLikeCounts(counts);
          }
        }

        // Guardar en caché de sesión para futuras recargas instantáneas
        try {
          sessionStorage.setItem(
            "scrolly_swr_cache_v1",
            JSON.stringify({
              games: nextGames ?? undefined,
              reviews: nextReviews ?? undefined,
              likeCounts: nextCounts ?? undefined,
            })
          );
        } catch {
          // Ignorar si excede cuota
        }

        await sessionPromise;
        hydratedOnceRef.current = true;
      } finally {
        setLoading(false);
      }
    },
    [hydrateUserSession]
  );

  useEffect(() => {
    if (mode === "supabase") {
      hydrateSupabase(false);
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT") {
          hydrateUserSession(null);
        } else if (event === "SIGNED_IN") {
          const nextUid = session?.user?.id ?? null;
          if (nextUid && nextUid !== lastUserIdRef.current) {
            hydrateUserSession(session?.user ?? null);
          }
        } else if (event === "USER_UPDATED") {
          hydrateUserSession(session?.user ?? null);
        }
      });
      return () => {
        sub.subscription.unsubscribe();
      };
    }

    // Local mode hydration (NUNCA iniciar sesión automáticamente al abrir un enlace)
    try {
      const savedGames = localStorage.getItem(STORAGE_KEYS.games);
      if (savedGames) {
        const parsed = JSON.parse(savedGames) as Game[];
        if (Array.isArray(parsed) && parsed.length >= INITIAL_GAMES.length) {
          setRawGames(parsed);
        }
      }

      const savedReviews = localStorage.getItem(STORAGE_KEYS.reviews);
      if (savedReviews) {
        setReviews(JSON.parse(savedReviews));
      }

      const savedLikes = localStorage.getItem(STORAGE_KEYS.likes);
      if (savedLikes) {
        const arr = JSON.parse(savedLikes) as string[];
        setLikedReviewIds(arr);
        const counts: Record<string, number> = {};
        for (const id of arr) counts[id] = 1;
        setReviewLikeCounts(counts);
      }

      const savedFollows = localStorage.getItem(STORAGE_KEYS.follows);
      if (savedFollows) {
        setFollowingIds(JSON.parse(savedFollows));
      }

      // Solo mantener sesión si el usuario inició sesión explícitamente en este navegador
      const loggedFlag = localStorage.getItem(STORAGE_KEYS.loggedIn);
      const isLogged = loggedFlag === "true";

      if (isLogged) {
        const savedProfile = localStorage.getItem(STORAGE_KEYS.profile);
        if (savedProfile) {
          const loadedProfile: Profile = {
            bannerPosition: 50,
            onboardingCompleted: true,
            ...JSON.parse(savedProfile),
          };
          setProfile(loadedProfile);
          setIsAuthenticated(true);

          const savedGroups = localStorage.getItem(STORAGE_KEYS.groups);
          setGroups(savedGroups ? JSON.parse(savedGroups) : createDefaultGroups(loadedProfile.id));
        }
      }
    } catch {
      setProfile(null);
      setGroups([]);
      setIsAuthenticated(false);
    } finally {
      setLoading(false);
    }
  }, [mode, hydrateSupabase, hydrateUserSession]);

  const saveLocal = (key: string, value: unknown) => {
    if (mode !== "local") return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota errors
    }
  };

  // Live community averages (1–10) + O(1) lookup maps
  const { games, gamesBySlug, gamesById } = useMemo(() => {
    const ratingMap = new Map<number, { sum: number; count: number }>();
    for (const r of reviews) {
      const prev = ratingMap.get(r.gameId) ?? { sum: 0, count: 0 };
      prev.sum += r.rating;
      prev.count += 1;
      ratingMap.set(r.gameId, prev);
    }
    const bySlug = new Map<string, GameWithStats>();
    const byId = new Map<number, GameWithStats>();
    const enriched: GameWithStats[] = rawGames.map((g) => {
      const stat = ratingMap.get(g.id);
      const avgRating = stat && stat.count > 0 ? Math.round((stat.sum / stat.count) * 10) / 10 : 0;
      const item: GameWithStats = {
        ...g,
        avgRating,
        reviewCount: stat?.count ?? 0,
      };
      bySlug.set(g.slug, item);
      byId.set(g.id, item);
      return item;
    });
    return { games: enriched, gamesBySlug: bySlug, gamesById: byId };
  }, [rawGames, reviews]);

  const getGameBySlug = useCallback((slug: string) => gamesBySlug.get(slug), [gamesBySlug]);
  const getGameById = useCallback((id: number) => gamesById.get(id), [gamesById]);

  const groupedGameIdSet = useMemo(() => {
    const set = new Set<number>();
    for (const g of groups) {
      for (const id of g.gameIds) set.add(id);
    }
    return set;
  }, [groups]);

  const isGameInAnyGroup = useCallback(
    (gameId: number) => groupedGameIdSet.has(gameId),
    [groupedGameIdSet]
  );

  // =========================================================================
  // SOCIAL: LIKES EN RESEÑAS & SEGUIDORES / SEGUIDOS (búsquedas O(1) con Set)
  // =========================================================================
  const likedReviewSet = useMemo(() => new Set(likedReviewIds), [likedReviewIds]);
  const followingSet = useMemo(() => new Set(followingIds), [followingIds]);
  const followerSet = useMemo(() => new Set(followerIds), [followerIds]);

  const getReviewLikeCount = useCallback(
    (reviewId: string) => reviewLikeCounts[reviewId] ?? 0,
    [reviewLikeCounts]
  );

  const hasLikedReview = useCallback(
    (reviewId: string) => likedReviewSet.has(reviewId),
    [likedReviewSet]
  );

  const toggleReviewLike = async (reviewId: string) => {
    if (!profile || !isAuthenticated) {
      notify("Iniciá sesión para dar like a las reseñas.", "info");
      return;
    }

    const alreadyLiked = likedReviewIds.includes(reviewId);
    const prevLiked = likedReviewIds;
    const prevCounts = reviewLikeCounts;

    const nextLiked = alreadyLiked
      ? likedReviewIds.filter((id) => id !== reviewId)
      : [reviewId, ...likedReviewIds];
    const nextCount = Math.max(0, (reviewLikeCounts[reviewId] ?? 0) + (alreadyLiked ? -1 : 1));

    setLikedReviewIds(nextLiked);
    setReviewLikeCounts((prev) => ({ ...prev, [reviewId]: nextCount }));

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = alreadyLiked
        ? await supabase
            .from("review_likes")
            .delete()
            .match({ user_id: profile.id, review_id: reviewId })
        : await supabase
            .from("review_likes")
            .insert({ user_id: profile.id, review_id: reviewId });

      if (error) {
        setLikedReviewIds(prevLiked);
        setReviewLikeCounts(prevCounts);
        notify(
          error.message.includes("does not exist") || error.message.includes("schema cache")
            ? "Falta correr social_and_descriptions.sql en Supabase para activar Likes."
            : `No se pudo guardar el like: ${error.message}`,
          "error"
        );
      }
    } else {
      saveLocal(STORAGE_KEYS.likes, nextLiked);
    }
  };

  const isFollowing = useCallback(
    (targetUserId: string) => followingSet.has(targetUserId),
    [followingSet]
  );

  const isFollower = useCallback(
    (targetUserId: string) => followerSet.has(targetUserId),
    [followerSet]
  );

  const toggleFollow = async (targetUserId: string, targetName?: string) => {
    if (!profile || !isAuthenticated) {
      notify("Iniciá sesión para seguir a otros usuarios.", "info");
      return;
    }
    if (targetUserId === profile.id) return;

    const currentlyFollowing = followingIds.includes(targetUserId);
    const prevFollowing = followingIds;
    const nextFollowing = currentlyFollowing
      ? followingIds.filter((id) => id !== targetUserId)
      : [...followingIds, targetUserId];

    setFollowingIds(nextFollowing);

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = currentlyFollowing
        ? await supabase
            .from("user_follows")
            .delete()
            .match({ follower_id: profile.id, following_id: targetUserId })
        : await supabase
            .from("user_follows")
            .insert({ follower_id: profile.id, following_id: targetUserId });

      if (error) {
        setFollowingIds(prevFollowing);
        notify(
          error.message.includes("does not exist") || error.message.includes("schema cache")
            ? "Falta correr social_and_descriptions.sql en Supabase para activar Seguidores."
            : `No se pudo actualizar seguimiento: ${error.message}`,
          "error"
        );
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.follows, nextFollowing);
    }

    if (targetName) {
      notify(
        currentlyFollowing ? `Dejaste de seguir a ${targetName}.` : `Ahora seguís a ${targetName}.`,
        "info"
      );
    }
  };

  const fetchFollowLists = useCallback(
    async (userId: string): Promise<{ followers: MiniProfile[]; following: MiniProfile[] }> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { followers: [], following: [] };

      const [{ data: fwrRows }, { data: fwgRows }] = await Promise.all([
        supabase.from("user_follows").select("follower_id").eq("following_id", userId),
        supabase.from("user_follows").select("following_id").eq("follower_id", userId),
      ]);

      const followerIdList = (fwrRows ?? []).map((r) => String(r.follower_id));
      const followingIdList = (fwgRows ?? []).map((r) => String(r.following_id));
      const allIds = Array.from(new Set([...followerIdList, ...followingIdList]));

      if (allIds.length === 0) return { followers: [], following: [] };

      const { data: profRows } = await supabase
        .from("profiles")
        .select("id,username,display_name,avatar_url")
        .in("id", allIds);

      const byId = new Map<string, MiniProfile>();
      for (const p of profRows ?? []) {
        byId.set(p.id, {
          id: p.id,
          username: p.username,
          displayName: p.display_name,
          avatarUrl: p.avatar_url ?? null,
        });
      }

      return {
        followers: followerIdList
          .map((id) => byId.get(id))
          .filter((x): x is MiniProfile => Boolean(x)),
        following: followingIdList
          .map((id) => byId.get(id))
          .filter((x): x is MiniProfile => Boolean(x)),
      };
    },
    []
  );

  // AUTH
  const signInWithGoogle = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return {
        error:
          "Todavía no conectaste Supabase en .env.local. Podés usar el acceso local mientras tanto.",
      };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/perfil`,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) return { error: translateAuthError(error.message) };
    return {};
  };

  const signInWithEmail = async (email: string, password: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      const name = email.split("@")[0] || "Jugador";
      signInDemo(name, email);
      return {};
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) return { error: translateAuthError(error.message) };
    await hydrateUserSession(data.user ?? null);
    notify("¡Bienvenido de vuelta a Scrolly!");
    return {};
  };

  const signUpWithEmail = async (email: string, password: string, displayName: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      const freshProfile: Profile = {
        ...DEFAULT_LOCAL_PROFILE,
        displayName: displayName.trim() || email.split("@")[0],
        username: slugify(displayName.trim() || email.split("@")[0]).replace(/-/g, "_") || "player",
        email: email.trim(),
        avatarUrl: null,
        bannerUrl: null,
        onboardingCompleted: false,
      };
      setProfile(freshProfile);
      setIsAuthenticated(true);
      localStorage.setItem(STORAGE_KEYS.loggedIn, "true");
      saveLocal(STORAGE_KEYS.profile, freshProfile);
      const initialGroups = createDefaultGroups(freshProfile.id);
      setGroups(initialGroups);
      saveLocal(STORAGE_KEYS.groups, initialGroups);
      return {};
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: displayName.trim() },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/perfil?bienvenida=1`,
      },
    });
    if (error) return { error: translateAuthError(error.message) };

    if (data.session) {
      await hydrateUserSession(data.user ?? null);
      notify("¡Cuenta creada! Ahora elegí tus fotos de perfil.");
      return { needsEmailConfirmation: false };
    }

    return { needsEmailConfirmation: true };
  };

  const resetPassword = async (email: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return { error: "Disponible cuando conectes Supabase." };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/perfil`,
    });
    if (error) return { error: translateAuthError(error.message) };
    return {};
  };

  const signInDemo = (name?: string, email?: string) => {
    const nextProfile: Profile = {
      ...(profile ?? DEFAULT_LOCAL_PROFILE),
      displayName: name?.trim() || DEFAULT_LOCAL_PROFILE.displayName,
      username: slugify(name?.trim() || DEFAULT_LOCAL_PROFILE.username).replace(/-/g, "_") || "player",
      email: email?.trim() || DEFAULT_LOCAL_PROFILE.email,
    };
    setProfile(nextProfile);
    setIsAuthenticated(true);
    localStorage.setItem(STORAGE_KEYS.loggedIn, "true");
    saveLocal(STORAGE_KEYS.profile, nextProfile);
    if (groups.length === 0) {
      const initialGroups = createDefaultGroups(nextProfile.id);
      setGroups(initialGroups);
      saveLocal(STORAGE_KEYS.groups, initialGroups);
    }
  };

  const signOut = async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    } else {
      localStorage.setItem(STORAGE_KEYS.loggedIn, "false");
    }
    lastUserIdRef.current = null;
    setIsAuthenticated(false);
    setProfile(null);
    setGroups([]);
    setLikedReviewIds([]);
    setFollowingIds([]);
    setFollowerIds([]);
    notify("Sesión cerrada.", "info");
  };

  // CATALOG
  const addGame = async (input: AddGameInput) => {
    const slug = slugify(input.title);
    if (!slug) return { error: "Ingresá un título válido." };
    if (gamesBySlug.has(slug)) {
      return { error: "Ya existe un juego con ese título en el catálogo." };
    }

    const supabase = getSupabaseBrowserClient();
    if (supabase && isAuthenticated) {
      const { data, error } = await supabase
        .from("games")
        .insert({
          slug,
          title: input.title.trim(),
          genre: input.genre,
          price: input.price,
          image: input.image.trim(),
          banner: input.banner?.trim() || null,
          trailer: input.trailer?.trim() || null,
          description: input.description?.trim() || null,
        })
        .select()
        .single();
      if (error) {
        notify(`Error al guardar juego: ${error.message}`, "error");
        return { error: error.message };
      }
      const created: Game = {
        id: Number(data.id),
        slug: data.slug,
        title: data.title,
        genre: data.genre ?? [],
        price: Number(data.price ?? 0),
        image: data.image,
        banner: data.banner,
        trailer: data.trailer,
        description: data.description,
      };
      setRawGames((prev) => [...prev, created]);
      notify(`"${created.title}" agregado al catálogo.`);
      return { game: created };
    }

    const nextId = rawGames.reduce((max, g) => Math.max(max, g.id), 0) + 1;
    const created: Game = {
      id: nextId,
      slug,
      title: input.title.trim(),
      genre: input.genre,
      price: input.price,
      image: input.image.trim(),
      banner: input.banner?.trim() || undefined,
      trailer: input.trailer?.trim() || undefined,
      description: input.description?.trim() || undefined,
    };
    const next = [...rawGames, created];
    setRawGames(next);
    saveLocal(STORAGE_KEYS.games, next);
    notify(`"${created.title}" agregado al catálogo.`);
    return { game: created };
  };

  // REVIEWS (1 to 10)
  const upsertReview = async (gameId: number, rating: number, title: string, body: string) => {
    if (!profile) return { error: "Iniciá sesión para publicar una reseña." };
    const safeRating = Math.min(10, Math.max(1, Math.round(rating)));

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("reviews")
        .upsert(
          {
            user_id: profile.id,
            game_id: gameId,
            rating: safeRating,
            title: title.trim(),
            body: body.trim(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,game_id" }
        )
        .select()
        .single();
      if (error) {
        notify(`No se pudo guardar la reseña: ${error.message}`, "error");
        return { error: error.message };
      }
      const nextReview: Review = {
        id: data.id,
        userId: profile.id,
        authorName: profile.displayName,
        authorUsername: profile.username,
        authorAvatar: profile.avatarUrl,
        gameId,
        rating: safeRating,
        title: data.title ?? "",
        body: data.body,
        createdAt: data.created_at,
      };
      setReviews((prev) => [nextReview, ...prev.filter((r) => !(r.userId === profile.id && r.gameId === gameId))]);
      notify(`Reseña guardada (${safeRating}/10 ★).`);
      return {};
    }

    const existing = reviews.find((r) => r.userId === profile.id && r.gameId === gameId);
    const nextReview: Review = {
      id: existing?.id ?? `rev-${Date.now()}`,
      userId: profile.id,
      authorName: profile.displayName,
      authorUsername: profile.username,
      authorAvatar: profile.avatarUrl,
      gameId,
      rating: safeRating,
      title: title.trim(),
      body: body.trim(),
      createdAt: new Date().toISOString(),
    };
    const next = [nextReview, ...reviews.filter((r) => r.id !== nextReview.id)];
    setReviews(next);
    saveLocal(STORAGE_KEYS.reviews, next);
    notify(`Reseña publicada (${safeRating}/10 ★).`);
    return {};
  };

  const deleteReview = async (reviewId: string) => {
    const prevReviews = reviews;
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = await supabase.from("reviews").delete().eq("id", reviewId);
      if (error) {
        setReviews(prevReviews);
        notify(`No se pudo eliminar la reseña: ${error.message}`, "error");
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.reviews, prevReviews.filter((r) => r.id !== reviewId));
    }
    notify("Reseña eliminada.", "info");
  };

  // GROUPS
  const createGroup = async (name: string, description = "", isPublic = true) => {
    if (!profile) return { error: "Iniciá sesión para crear grupos." };
    const cleanName = name.trim();
    if (!cleanName) return { error: "Poné un nombre para el grupo." };

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("user_groups")
        .insert({
          user_id: profile.id,
          name: cleanName,
          description: description.trim(),
          is_default: false,
          is_public: isPublic,
          sort_order: groups.length + 1,
        })
        .select()
        .single();
      if (error) {
        notify(`No se pudo crear el grupo: ${error.message}`, "error");
        return { error: error.message };
      }
      const created: UserGroup = {
        id: data.id,
        userId: data.user_id,
        name: data.name,
        description: data.description ?? "",
        isDefault: false,
        isPublic: Boolean(data.is_public),
        sortOrder: data.sort_order,
        gameIds: [],
      };
      setGroups((prev) => [...prev, created]);
      notify(`Grupo "${cleanName}" guardado.`);
      return { group: created };
    }

    const created: UserGroup = {
      id: `grp-${Date.now()}`,
      userId: profile.id,
      name: cleanName,
      description: description.trim(),
      isDefault: false,
      isPublic,
      sortOrder: groups.length + 1,
      gameIds: [],
    };
    const next = [...groups, created];
    setGroups(next);
    saveLocal(STORAGE_KEYS.groups, next);
    notify(`Grupo "${cleanName}" creado.`);
    return { group: created };
  };

  const renameGroup = async (groupId: string, name: string, description = "") => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const prevGroups = groups;
    const next = groups.map((g) =>
      g.id === groupId ? { ...g, name: cleanName, description: description.trim() } : g
    );
    setGroups(next);

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = await supabase
        .from("user_groups")
        .update({ name: cleanName, description: description.trim() })
        .eq("id", groupId);
      if (error) {
        setGroups(prevGroups);
        notify(`No se pudo renombrar el grupo: ${error.message}`, "error");
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.groups, next);
    }
    notify(`Grupo actualizado a "${cleanName}".`);
  };

  const toggleGroupVisibility = async (groupId: string) => {
    const target = groups.find((g) => g.id === groupId);
    if (!target) return;
    const nextPublic = !target.isPublic;
    const prevGroups = groups;
    const next = groups.map((g) => (g.id === groupId ? { ...g, isPublic: nextPublic } : g));
    setGroups(next);

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = await supabase
        .from("user_groups")
        .update({ is_public: nextPublic })
        .eq("id", groupId);
      if (error) {
        setGroups(prevGroups);
        notify(`No se pudo cambiar privacidad: ${error.message}`, "error");
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.groups, next);
    }
    notify(nextPublic ? `"${target.name}" ahora es público.` : `"${target.name}" ahora es privado.`, "info");
  };

  const deleteGroup = async (groupId: string) => {
    const prevGroups = groups;
    const next = groups.filter((g) => g.id !== groupId);
    setGroups(next);

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = await supabase.from("user_groups").delete().eq("id", groupId);
      if (error) {
        setGroups(prevGroups);
        notify(`No se pudo eliminar el grupo: ${error.message}`, "error");
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.groups, next);
    }
    notify("Grupo eliminado.", "info");
  };

  const toggleGameInGroup = async (groupId: string, gameId: number) => {
    const target = groups.find((g) => g.id === groupId);
    if (!target) return;
    const exists = target.gameIds.includes(gameId);
    const prevGroups = groups;
    const next = groups.map((g) => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        gameIds: exists ? g.gameIds.filter((id) => id !== gameId) : [...g.gameIds, gameId],
      };
    });
    setGroups(next);

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = exists
        ? await supabase.from("group_games").delete().match({ group_id: groupId, game_id: gameId })
        : await supabase.from("group_games").insert({ group_id: groupId, game_id: gameId });
      if (error) {
        setGroups(prevGroups);
        notify(`No se pudo actualizar el grupo: ${error.message}`, "error");
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.groups, next);
    }
  };

  // PROFILE & SHOWCASE
  const checkUsernameAvailable = async (rawUsername: string) => {
    const clean = rawUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (clean.length < 3) return false;
    if (profile && clean === profile.username.toLowerCase()) return true;

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return true;

    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", clean)
      .maybeSingle();
    return !data;
  };

  const updateProfile = async (
    patch: Partial<
      Pick<
        Profile,
        | "displayName"
        | "username"
        | "bio"
        | "avatarUrl"
        | "bannerUrl"
        | "bannerPosition"
        | "showcaseTitle"
        | "onboardingCompleted"
      >
    >,
    options?: { silent?: boolean }
  ) => {
    if (!profile) return { error: "No hay sesión activa." };
    const prevAvatarUrl = profile.avatarUrl;
    const prevBannerUrl = profile.bannerUrl;

    const cleanUsername = (patch.username ?? profile.username)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "");

    const updated: Profile = {
      ...profile,
      ...patch,
      username: cleanUsername || profile.username,
    };

    try {
      localStorage.setItem(`${STORAGE_KEYS.bannerPosPrefix}${profile.id}`, String(updated.bannerPosition));
      if (updated.onboardingCompleted) {
        localStorage.setItem(`${STORAGE_KEYS.onboardingPrefix}${profile.id}`, "true");
      }
    } catch {
      // ignore
    }

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = await supabase
        .from("profiles")
        .update({
          display_name: updated.displayName,
          username: updated.username,
          bio: updated.bio,
          avatar_url: updated.avatarUrl,
          banner_url: updated.bannerUrl,
          banner_position: updated.bannerPosition,
          showcase_title: updated.showcaseTitle,
          onboarding_completed: updated.onboardingCompleted,
          updated_at: new Date().toISOString(),
        })
        .eq("id", profile.id);

      if (error) {
        const msg = error.message.toLowerCase().includes("duplicate")
          ? "Ese nombre de usuario (@) ya está ocupado. Probá otro."
          : `Error al guardar en Supabase: ${error.message}`;
        notify(msg, "error");
        return { error: msg };
      }

      const toDelete: string[] = [];
      if (patch.avatarUrl !== undefined && prevAvatarUrl && prevAvatarUrl !== updated.avatarUrl) {
        const oldPath = extractStoragePath(prevAvatarUrl);
        if (oldPath) toDelete.push(oldPath);
      }
      if (patch.bannerUrl !== undefined && prevBannerUrl && prevBannerUrl !== updated.bannerUrl) {
        const oldPath = extractStoragePath(prevBannerUrl);
        if (oldPath) toDelete.push(oldPath);
      }
      if (toDelete.length > 0) {
        await supabase.storage.from(STORAGE_BUCKET).remove(toDelete);
      }
    }

    setProfile(updated);
    saveLocal(STORAGE_KEYS.profile, updated);

    setReviews((prev) => {
      const synced = prev.map((r) =>
        r.userId === updated.id
          ? {
              ...r,
              authorName: updated.displayName,
              authorUsername: updated.username,
              authorAvatar: updated.avatarUrl,
            }
          : r
      );
      saveLocal(STORAGE_KEYS.reviews, synced);
      return synced;
    });

    if (!options?.silent) {
      notify("Cambios guardados en tu perfil.");
    }
    return {};
  };

  const uploadProfileMedia = async (file: File, kind: "avatar" | "banner") => {
    if (!profile) return { error: "Iniciá sesión primero." };
    if (!file.type.startsWith("image/")) {
      const err = "Seleccioná un archivo de imagen (JPG, PNG o WebP).";
      notify(err, "error");
      return { error: err };
    }
    if (file.size > 10 * 1024 * 1024) {
      const err = "La imagen supera los 10 MB. Elegí una más liviana.";
      notify(err, "error");
      return { error: err };
    }

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const filePath = `${profile.id}/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(filePath, file, { upsert: false, contentType: file.type });

      if (!error) {
        const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
        return { url: data.publicUrl };
      }

      try {
        const compressed = await compressImageToDataUrl(file, kind);
        return { url: compressed };
      } catch {
        notify(`Error al subir imagen: ${error.message}`, "error");
        return { error: error.message };
      }
    }

    try {
      const compressed = await compressImageToDataUrl(file, kind);
      return { url: compressed };
    } catch {
      return { error: "No se pudo leer la imagen." };
    }
  };

  const toggleFeaturedGame = async (gameId: number) => {
    if (!profile) return;
    const exists = profile.featuredGameIds.includes(gameId);
    if (!exists) {
      const hasMyReview = reviews.some(
        (r) => r.userId === profile.id && r.gameId === gameId
      );
      if (!hasMyReview) {
        notify("Solo podés sumar a tu vitrina juegos que ya tengan una reseña tuya.", "info");
        return;
      }
      if (profile.featuredGameIds.length >= 6) {
        notify("Tu marco admite hasta 6 juegos preferidos. Quitá uno para sumar otro.", "info");
        return;
      }
    }
    const nextIds = exists
      ? profile.featuredGameIds.filter((id) => id !== gameId)
      : [...profile.featuredGameIds, gameId];

    await reorderFeaturedGames(nextIds);
  };

  const reorderFeaturedGames = async (nextIds: number[]) => {
    if (!profile) return;
    const prevProfile = profile;
    const limited = nextIds.slice(0, 6);
    const updated = { ...profile, featuredGameIds: limited };
    setProfile(updated);

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = await supabase
        .from("profiles")
        .update({ featured_game_ids: limited, updated_at: new Date().toISOString() })
        .eq("id", profile.id);
      if (error) {
        setProfile(prevProfile);
        notify(`No se pudo guardar tu marco de preferidos: ${error.message}`, "error");
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.profile, updated);
    }
  };

  const toggleFeaturedReview = async (reviewId: string) => {
    if (!profile) return;
    const exists = profile.featuredReviewIds.includes(reviewId);
    if (!exists && profile.featuredReviewIds.length >= 4) {
      notify("Podés fijar hasta 4 reseñas en tu vitrina.", "info");
      return;
    }
    const prevProfile = profile;
    const nextIds = exists
      ? profile.featuredReviewIds.filter((id) => id !== reviewId)
      : [...profile.featuredReviewIds, reviewId];
    const updated = { ...profile, featuredReviewIds: nextIds };
    setProfile(updated);

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = await supabase
        .from("profiles")
        .update({ featured_review_ids: nextIds, updated_at: new Date().toISOString() })
        .eq("id", profile.id);
      if (error) {
        setProfile(prevProfile);
        notify(`No se pudo guardar la reseña fijada: ${error.message}`, "error");
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.profile, updated);
    }
    notify(exists ? "Reseña quitada de tu vitrina." : "Reseña fijada en tu vitrina.");
  };

  // PUBLIC PROFILE LOOKUP (/u/[username])
  const fetchPublicProfile = useCallback(
    async (targetUsername: string): Promise<PublicProfileBundle | null> => {
      const clean = decodeURIComponent(targetUsername).trim().toLowerCase();

      if (profile && profile.username.toLowerCase() === clean) {
        return {
          profile,
          groups: groups.filter((g) => g.isPublic),
          reviews: reviews.filter((r) => r.userId === profile.id),
          followersCount: followerIds.length,
          followingCount: followingIds.length,
        };
      }

      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { data: profRow } = await supabase
          .from("profiles")
          .select("*")
          .ilike("username", clean)
          .maybeSingle();

        if (!profRow) return null;

        const [
          { data: groupRows },
          { data: revRows },
          { count: followersCnt },
          { count: followingCnt },
        ] = await Promise.all([
          supabase
            .from("user_groups")
            .select("*, group_games(game_id)")
            .eq("user_id", profRow.id)
            .eq("is_public", true)
            .order("sort_order", { ascending: true }),
          supabase
            .from("reviews")
            .select("*")
            .eq("user_id", profRow.id)
            .order("created_at", { ascending: false }),
          supabase
            .from("user_follows")
            .select("*", { count: "exact", head: true })
            .eq("following_id", profRow.id),
          supabase
            .from("user_follows")
            .select("*", { count: "exact", head: true })
            .eq("follower_id", profRow.id),
        ]);

        const publicProfile: Profile = {
          id: profRow.id,
          username: profRow.username,
          displayName: profRow.display_name,
          bio: profRow.bio ?? "",
          avatarUrl: profRow.avatar_url ?? null,
          bannerUrl: profRow.banner_url ?? null,
          bannerPosition: typeof profRow.banner_position === "number" ? profRow.banner_position : 50,
          showcaseTitle: profRow.showcase_title ?? "Mis preferidos",
          featuredGameIds: (profRow.featured_game_ids ?? []).map(Number),
          featuredReviewIds: profRow.featured_review_ids ?? [],
          onboardingCompleted: true,
        };

        return {
          profile: publicProfile,
          groups: (groupRows ?? []).map((g) => ({
            id: g.id,
            userId: g.user_id,
            name: g.name,
            description: g.description ?? "",
            isDefault: Boolean(g.is_default),
            isPublic: Boolean(g.is_public),
            sortOrder: Number(g.sort_order ?? 0),
            gameIds: (g.group_games ?? []).map((gg: { game_id: number }) => Number(gg.game_id)),
          })),
          reviews: (revRows ?? []).map((r) => ({
            id: r.id,
            userId: r.user_id,
            authorName: publicProfile.displayName,
            authorUsername: publicProfile.username,
            authorAvatar: publicProfile.avatarUrl,
            gameId: Number(r.game_id),
            rating: Number(r.rating),
            title: r.title ?? "",
            body: r.body,
            createdAt: r.created_at,
          })),
          followersCount: followersCnt ?? 0,
          followingCount: followingCnt ?? 0,
        };
      }

      const userReviews = reviews.filter((r) => r.authorUsername.toLowerCase() === clean);
      if (userReviews.length === 0) return null;
      const sample = userReviews[0];
      return {
        profile: {
          id: sample.userId,
          username: sample.authorUsername,
          displayName: sample.authorName,
          bio: "Miembro de la comunidad Scrolly.",
          avatarUrl: sample.authorAvatar,
          bannerUrl: null,
          bannerPosition: 50,
          showcaseTitle: "Preferidos",
          featuredGameIds: userReviews.map((r) => r.gameId).slice(0, 4),
          featuredReviewIds: userReviews.map((r) => r.id).slice(0, 2),
          onboardingCompleted: true,
        },
        groups: [],
        reviews: userReviews,
        followersCount: 0,
        followingCount: 0,
      };
    },
    [profile, groups, reviews, followerIds.length, followingIds.length]
  );

  const value: ScrollyContextValue = {
    mode,
    loading,
    isAuthenticated,
    profile,
    games,
    reviews,
    groups,
    likedReviewIds,
    followingIds,
    followerIds,
    getReviewLikeCount,
    hasLikedReview,
    toggleReviewLike,
    isFollowing,
    isFollower,
    toggleFollow,
    fetchFollowLists,
    notify,
    getGameBySlug,
    getGameById,
    isGameInAnyGroup,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
    signInDemo,
    signOut,
    addGame,
    upsertReview,
    deleteReview,
    createGroup,
    renameGroup,
    toggleGroupVisibility,
    deleteGroup,
    toggleGameInGroup,
    checkUsernameAvailable,
    updateProfile,
    uploadProfileMedia,
    deleteProfileMediaUrl,
    toggleFeaturedGame,
    reorderFeaturedGames,
    toggleFeaturedReview,
    fetchPublicProfile,
  };

  return (
    <ScrollyContext.Provider value={value}>
      {children}

      {/* Notificaciones minimalistas (Toasts) */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-[60] flex flex-col gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-2.5 rounded-lg border text-xs shadow-2xl backdrop-blur-md transition-all ${
                t.type === "error"
                  ? "bg-[#2a1517]/95 border-red-500/30 text-red-200"
                  : t.type === "info"
                  ? "bg-[#1a1a1d]/95 border-white/15 text-[#d4d4d8]"
                  : "bg-[#1a1a1d]/95 border-white/20 text-white"
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
      )}
    </ScrollyContext.Provider>
  );
}

export function useScrolly() {
  const ctx = useContext(ScrollyContext);
  if (!ctx) throw new Error("useScrolly debe usarse dentro de ScrollyProvider");
  return ctx;
}
