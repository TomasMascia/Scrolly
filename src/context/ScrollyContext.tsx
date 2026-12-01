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
  ReviewSource,
  ToastNotice,
  UserGroup,
} from "@/types/scrolly";
import { INITIAL_GAMES, DEFAULT_LOCAL_PROFILE, createDefaultGroups, slugify } from "@/lib/catalog";
import { MAX_FEATURED_GAMES, MAX_FEATURED_REVIEWS } from "@/lib/config";
import type { SteamImportedReviewItem } from "@/app/api/steam-user-reviews/route";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  type AddGameInput,
  type AuthUserLite,
  checkUsernameAvailableInDb,
  createGroupInDb,
  deleteGroupInDb,
  deleteReviewInDb,
  fetchFollowListsFromDb,
  fetchGlobalData,
  fetchPublicProfileFromDb,
  fetchUserSessionBundle,
  insertGameInDb,
  removeStoragePaths,
  toggleFollowInDb,
  toggleGameInGroupDb,
  toggleLikeInDb,
  translateAuthError,
  updateFeaturedGamesInDb,
  updateFeaturedReviewsInDb,
  updateGroupInDb,
  updateProfileInDb,
  uploadCompressedProfileMedia,
  upsertReviewInDb,
} from "@/lib/db/scrollyRepo";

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
  linkedPrefix: "scrolly_linked_",
  swrCache: "scrolly_swr_cache_v1",
};

interface ScrollyContextValue {
  mode: "supabase" | "local";
  loading: boolean;
  isAuthenticated: boolean;
  profile: Profile | null;
  games: GameWithStats[];
  reviews: Review[];
  groups: UserGroup[];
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
  notify: (message: string, type?: ToastNotice["type"]) => void;
  getGameBySlug: (slug: string) => GameWithStats | undefined;
  getGameById: (id: number) => GameWithStats | undefined;
  isGameInAnyGroup: (gameId: number) => boolean;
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
  addGame: (input: AddGameInput) => Promise<{ game?: Game; error?: string }>;
  upsertReview: (
    gameId: number,
    rating: number,
    title: string,
    body: string,
    source?: ReviewSource,
    options?: { silent?: boolean }
  ) => Promise<{ error?: string }>;
  syncSteamReviews: (
    steamIdOverride?: string,
    options?: { silent?: boolean }
  ) => Promise<{
    synced: number;
    totalFound: number;
    skippedNative: number;
    unmatchedTitles: string[];
    personaName?: string;
    error?: string;
  }>;
  deleteReview: (reviewId: string) => Promise<void>;
  createGroup: (name: string, description?: string, isPublic?: boolean) => Promise<{ group?: UserGroup; error?: string }>;
  renameGroup: (groupId: string, name: string, description?: string) => Promise<void>;
  toggleGroupVisibility: (groupId: string) => Promise<void>;
  deleteGroup: (groupId: string) => Promise<void>;
  toggleGameInGroup: (groupId: string, gameId: number) => Promise<void>;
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
        | "steamId"
        | "xboxGamertag"
        | "epicUsername"
      >
    >,
    options?: { silent?: boolean }
  ) => Promise<{ error?: string }>;
  uploadProfileMedia: (file: File, kind: "avatar" | "banner") => Promise<{ url?: string; error?: string }>;
  deleteProfileMediaUrl: (url?: string | null) => Promise<void>;
  toggleFeaturedGame: (gameId: number) => Promise<void>;
  reorderFeaturedGames: (nextIds: number[]) => Promise<void>;
  toggleFeaturedReview: (reviewId: string) => Promise<void>;
  fetchPublicProfile: (username: string) => Promise<PublicProfileBundle | null>;
}

const ScrollyContext = createContext<ScrollyContextValue | null>(null);

export function ScrollyProvider({ children }: { children: React.ReactNode }) {
  const mode: "supabase" | "local" = isSupabaseConfigured() ? "supabase" : "local";

  const [loading, setLoading] = useState(true);
  const [rawGames, setRawGames] = useState<Game[]>(INITIAL_GAMES);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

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

  const saveLocal = useCallback(
    (key: string, value: unknown) => {
      if (mode !== "local") return;
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Ignore quota errors
      }
    },
    [mode]
  );

  const deleteProfileMediaUrl = useCallback(async (url?: string | null) => {
    await removeStoragePaths([url]);
  }, []);

  const hydrateUserSession = useCallback(async (authUser: AuthUserLite | null) => {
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

    const localBannerPos = Number(
      localStorage.getItem(`${STORAGE_KEYS.bannerPosPrefix}${authUser.id}`) ?? "50"
    );
    const localOnboarded =
      localStorage.getItem(`${STORAGE_KEYS.onboardingPrefix}${authUser.id}`) === "true";

    let localLinked: {
      steamId?: string | null;
      xboxGamertag?: string | null;
      epicUsername?: string | null;
    } = {};
    try {
      const rawLinked = localStorage.getItem(`${STORAGE_KEYS.linkedPrefix}${authUser.id}`);
      if (rawLinked) localLinked = JSON.parse(rawLinked);
    } catch {
      // ignore
    }

    const bundle = await fetchUserSessionBundle(authUser, {
      bannerPos: localBannerPos,
      onboarded: localOnboarded,
      steamId: localLinked.steamId ?? null,
      xboxGamertag: localLinked.xboxGamertag ?? null,
      epicUsername: localLinked.epicUsername ?? null,
    });
    if (!bundle) return;

    setProfile(bundle.profile);
    setGroups(bundle.groups);
    setLikedReviewIds(bundle.likedReviewIds);
    setFollowingIds(bundle.followingIds);
    setFollowerIds(bundle.followerIds);
  }, []);

  const hydrateSupabase = useCallback(
    async (silent = false) => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;

      // Pintado instantáneo desde caché de sesión (SWR)
      if (!hydratedOnceRef.current) {
        try {
          const cachedRaw = sessionStorage.getItem(STORAGE_KEYS.swrCache);
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw) as {
              games?: Game[];
              reviews?: Review[];
              likeCounts?: Record<string, number>;
            };
            if (Array.isArray(cached.games) && cached.games.length > 0) setRawGames(cached.games);
            if (Array.isArray(cached.reviews)) setReviews(cached.reviews);
            if (cached.likeCounts) setReviewLikeCounts(cached.likeCounts);
          }
        } catch {
          // ignore
        }
      }

      if (!silent && !hydratedOnceRef.current) setLoading(true);
      try {
        const sessionPromise = supabase.auth
          .getSession()
          .then(({ data }) => hydrateUserSession(data.session?.user ?? null));

        const globalData = await fetchGlobalData();
        if (globalData) {
          if (globalData.games) setRawGames(globalData.games);
          if (globalData.reviews) setReviews(globalData.reviews);
          if (globalData.likeCounts) setReviewLikeCounts(globalData.likeCounts);
          try {
            sessionStorage.setItem(
              STORAGE_KEYS.swrCache,
              JSON.stringify({
                games: globalData.games ?? undefined,
                reviews: globalData.reviews ?? undefined,
                likeCounts: globalData.likeCounts ?? undefined,
              })
            );
          } catch {
            // ignore
          }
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
      return () => sub.subscription.unsubscribe();
    }

    // Modo local (nunca inicia sesión automáticamente)
    try {
      const savedGames = localStorage.getItem(STORAGE_KEYS.games);
      if (savedGames) {
        const parsed = JSON.parse(savedGames) as Game[];
        if (Array.isArray(parsed) && parsed.length >= INITIAL_GAMES.length) setRawGames(parsed);
      }
      const savedReviews = localStorage.getItem(STORAGE_KEYS.reviews);
      if (savedReviews) setReviews(JSON.parse(savedReviews));
      const savedLikes = localStorage.getItem(STORAGE_KEYS.likes);
      if (savedLikes) {
        const arr = JSON.parse(savedLikes) as string[];
        setLikedReviewIds(arr);
        const counts: Record<string, number> = {};
        for (const id of arr) counts[id] = 1;
        setReviewLikeCounts(counts);
      }
      const savedFollows = localStorage.getItem(STORAGE_KEYS.follows);
      if (savedFollows) setFollowingIds(JSON.parse(savedFollows));

      if (localStorage.getItem(STORAGE_KEYS.loggedIn) === "true") {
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

  // Promedios comunitarios en vivo + mapas O(1)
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
      const item: GameWithStats = { ...g, avgRating, reviewCount: stat?.count ?? 0 };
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

  // Social: búsquedas O(1) con Set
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
  const isFollowing = useCallback(
    (targetUserId: string) => followingSet.has(targetUserId),
    [followingSet]
  );
  const isFollower = useCallback(
    (targetUserId: string) => followerSet.has(targetUserId),
    [followerSet]
  );

  const toggleReviewLike = async (reviewId: string) => {
    if (!profile || !isAuthenticated) {
      notify("Iniciá sesión para dar like a las reseñas.", "info");
      return;
    }
    const alreadyLiked = likedReviewSet.has(reviewId);
    const prevLiked = likedReviewIds;
    const prevCounts = reviewLikeCounts;
    const nextLiked = alreadyLiked
      ? likedReviewIds.filter((id) => id !== reviewId)
      : [reviewId, ...likedReviewIds];
    const nextCount = Math.max(0, (reviewLikeCounts[reviewId] ?? 0) + (alreadyLiked ? -1 : 1));

    setLikedReviewIds(nextLiked);
    setReviewLikeCounts((prev) => ({ ...prev, [reviewId]: nextCount }));

    if (mode === "supabase") {
      const { error } = await toggleLikeInDb(profile.id, reviewId, alreadyLiked);
      if (error) {
        setLikedReviewIds(prevLiked);
        setReviewLikeCounts(prevCounts);
        notify(`No se pudo guardar el like: ${error}`, "error");
      }
    } else {
      saveLocal(STORAGE_KEYS.likes, nextLiked);
    }
  };

  const toggleFollow = async (targetUserId: string, targetName?: string) => {
    if (!profile || !isAuthenticated) {
      notify("Iniciá sesión para seguir a otros usuarios.", "info");
      return;
    }
    if (targetUserId === profile.id) return;

    const currentlyFollowing = followingSet.has(targetUserId);
    const prevFollowing = followingIds;
    const nextFollowing = currentlyFollowing
      ? followingIds.filter((id) => id !== targetUserId)
      : [...followingIds, targetUserId];

    setFollowingIds(nextFollowing);

    if (mode === "supabase") {
      const { error } = await toggleFollowInDb(profile.id, targetUserId, currentlyFollowing);
      if (error) {
        setFollowingIds(prevFollowing);
        notify(`No se pudo actualizar seguimiento: ${error}`, "error");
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
    async (userId: string) => fetchFollowListsFromDb(userId),
    []
  );

  // AUTH
  const signInWithGoogle = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return { error: "Supabase no está configurado en el entorno." };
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

  const signInWithEmail = async (email: string, password: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return { error: "Supabase no está configurado en el entorno." };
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
      return { error: "Supabase no está configurado en el entorno." };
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
    if (!supabase) return { error: "Disponible cuando conectes Supabase." };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/perfil`,
    });
    if (error) return { error: translateAuthError(error.message) };
    return {};
  };

  const signOut = async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    else localStorage.setItem(STORAGE_KEYS.loggedIn, "false");
    lastUserIdRef.current = null;
    setIsAuthenticated(false);
    setProfile(null);
    setGroups([]);
    setLikedReviewIds([]);
    setFollowingIds([]);
    setFollowerIds([]);
    notify("Sesión cerrada.", "info");
  };

  // CATÁLOGO
  const addGame = async (input: AddGameInput) => {
    const slug = slugify(input.title);
    if (!slug) return { error: "Ingresá un título válido." };
    if (gamesBySlug.has(slug)) return { error: "Ya existe un juego con ese título en el catálogo." };

    if (mode === "supabase" && isAuthenticated) {
      const res = await insertGameInDb(slug, input);
      if (res.error || !res.game) {
        notify(`Error al guardar juego: ${res.error}`, "error");
        return { error: res.error };
      }
      setRawGames((prev) => [...prev, res.game!]);
      notify(`"${res.game.title}" agregado al catálogo.`);
      return { game: res.game };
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

  // RESEÑAS
  const upsertReview = async (
    gameId: number,
    rating: number,
    title: string,
    body: string,
    source: ReviewSource = "scrolly",
    options?: { silent?: boolean }
  ) => {
    if (!profile) return { error: "Iniciá sesión para publicar una reseña." };
    const safeRating = Math.min(10, Math.max(1, Math.round(rating)));

    if (mode === "supabase") {
      const res = await upsertReviewInDb(profile, gameId, safeRating, title, body, source);
      if (res.error || !res.review) {
        if (!options?.silent) notify(`No se pudo guardar la reseña: ${res.error}`, "error");
        return { error: res.error };
      }
      setReviews((prev) => [
        res.review!,
        ...prev.filter((r) => !(r.userId === profile.id && r.gameId === gameId)),
      ]);
      try {
        sessionStorage.removeItem(STORAGE_KEYS.swrCache);
      } catch {
        // ignore
      }
      if (!options?.silent) notify(`Reseña guardada (${safeRating}/10 ★).`);
      return {};
    }

    const existing = reviews.find((r) => r.userId === profile.id && r.gameId === gameId);
    const nextReview: Review = {
      id: existing?.id ?? `rev-${Date.now()}-${gameId}`,
      userId: profile.id,
      authorName: profile.displayName,
      authorUsername: profile.username,
      authorAvatar: profile.avatarUrl,
      gameId,
      rating: safeRating,
      title: title.trim(),
      body: body.trim(),
      source,
      createdAt: new Date().toISOString(),
    };
    setReviews((prev) => {
      const next = [nextReview, ...prev.filter((r) => !(r.userId === profile.id && r.gameId === gameId))];
      saveLocal(STORAGE_KEYS.reviews, next);
      return next;
    });
    if (!options?.silent) notify(`Reseña publicada (${safeRating}/10 ★).`);
    return {};
  };

  // VERIFICACIÓN EN VIVO DE RESEÑAS DE STEAM (sin guardarlas como reseñas de Scrolly)
  const syncSteamReviews: ScrollyContextValue["syncSteamReviews"] = async (
    steamIdOverride,
    options
  ) => {
    if (!profile) {
      return {
        synced: 0,
        totalFound: 0,
        skippedNative: 0,
        unmatchedTitles: [],
        error: "Iniciá sesión primero.",
      };
    }
    const targetSteamId = (steamIdOverride ?? profile.steamId ?? "").trim();
    if (!targetSteamId) {
      return {
        synced: 0,
        totalFound: 0,
        skippedNative: 0,
        unmatchedTitles: [],
        error: "No tenés una cuenta de Steam vinculada.",
      };
    }

    try {
      const res = await fetch(
        `/api/steam-user-reviews?steamId=${encodeURIComponent(targetSteamId)}`
      );
      const data = await res.json();
      if (!res.ok) {
        const errMsg = data.error || "No pudimos leer tus reseñas de Steam.";
        if (!options?.silent) notify(errMsg, "error");
        return {
          synced: 0,
          totalFound: 0,
          skippedNative: 0,
          unmatchedTitles: [],
          error: errMsg,
        };
      }

      const list: SteamImportedReviewItem[] = Array.isArray(data.reviews) ? data.reviews : [];
      const personaName: string | undefined = data.personaName || undefined;

      if (!options?.silent) {
        if (list.length > 0) {
          notify(
            `Steam vinculado: se ${
              list.length === 1 ? "muestra 1 reseña" : `muestran ${list.length} reseñas`
            } de Steam en tu perfil.`
          );
        } else {
          notify(
            "Steam vinculado. No encontramos reseñas públicas en ese perfil.",
            "info"
          );
        }
      }

      return {
        synced: list.length,
        totalFound: list.length,
        skippedNative: 0,
        unmatchedTitles: [],
        personaName,
      };
    } catch {
      const errMsg = "Error de conexión al consultar Steam.";
      if (!options?.silent) notify(errMsg, "error");
      return {
        synced: 0,
        totalFound: 0,
        skippedNative: 0,
        unmatchedTitles: [],
        error: errMsg,
      };
    }
  };

  const deleteReview = async (reviewId: string) => {
    const prevReviews = reviews;
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));

    if (mode === "supabase") {
      const { error } = await deleteReviewInDb(reviewId);
      if (error) {
        setReviews(prevReviews);
        notify(`No se pudo eliminar la reseña: ${error}`, "error");
        return;
      }
      try {
        sessionStorage.removeItem(STORAGE_KEYS.swrCache);
      } catch {
        // ignore
      }
    } else {
      saveLocal(STORAGE_KEYS.reviews, prevReviews.filter((r) => r.id !== reviewId));
    }
    notify("Reseña eliminada.", "info");
  };

  // GRUPOS
  const createGroup = async (name: string, description = "", isPublic = true) => {
    if (!profile) return { error: "Iniciá sesión para crear grupos." };
    const cleanName = name.trim();
    if (!cleanName) return { error: "Poné un nombre para el grupo." };

    if (mode === "supabase") {
      const res = await createGroupInDb(
        profile.id,
        cleanName,
        description.trim(),
        isPublic,
        groups.length + 1
      );
      if (res.error || !res.group) {
        notify(`No se pudo crear el grupo: ${res.error}`, "error");
        return { error: res.error };
      }
      setGroups((prev) => [...prev, res.group!]);
      notify(`Grupo "${cleanName}" guardado.`);
      return { group: res.group };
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

    if (mode === "supabase") {
      const { error } = await updateGroupInDb(groupId, {
        name: cleanName,
        description: description.trim(),
      });
      if (error) {
        setGroups(prevGroups);
        notify(`No se pudo renombrar el grupo: ${error}`, "error");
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

    if (mode === "supabase") {
      const { error } = await updateGroupInDb(groupId, { is_public: nextPublic });
      if (error) {
        setGroups(prevGroups);
        notify(`No se pudo cambiar privacidad: ${error}`, "error");
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.groups, next);
    }
    notify(
      nextPublic ? `"${target.name}" ahora es público.` : `"${target.name}" ahora es privado.`,
      "info"
    );
  };

  const deleteGroup = async (groupId: string) => {
    const prevGroups = groups;
    const next = groups.filter((g) => g.id !== groupId);
    setGroups(next);

    if (mode === "supabase") {
      const { error } = await deleteGroupInDb(groupId);
      if (error) {
        setGroups(prevGroups);
        notify(`No se pudo eliminar el grupo: ${error}`, "error");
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
    const next = groups.map((g) =>
      g.id === groupId
        ? {
            ...g,
            gameIds: exists ? g.gameIds.filter((id) => id !== gameId) : [...g.gameIds, gameId],
          }
        : g
    );
    setGroups(next);

    if (mode === "supabase") {
      const { error } = await toggleGameInGroupDb(groupId, gameId, exists);
      if (error) {
        setGroups(prevGroups);
        notify(`No se pudo actualizar el grupo: ${error}`, "error");
      }
    } else {
      saveLocal(STORAGE_KEYS.groups, next);
    }
  };

  // PERFIL Y VITRINA
  const checkUsernameAvailable = async (rawUsername: string) => {
    const clean = rawUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (clean.length < 3) return false;
    if (profile && clean === profile.username.toLowerCase()) return true;
    return checkUsernameAvailableInDb(clean);
  };

  const updateProfile: ScrollyContextValue["updateProfile"] = async (patch, options) => {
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
      localStorage.setItem(
        `${STORAGE_KEYS.bannerPosPrefix}${profile.id}`,
        String(updated.bannerPosition)
      );
      if (updated.onboardingCompleted) {
        localStorage.setItem(`${STORAGE_KEYS.onboardingPrefix}${profile.id}`, "true");
      }
      localStorage.setItem(
        `${STORAGE_KEYS.linkedPrefix}${profile.id}`,
        JSON.stringify({
          steamId: updated.steamId ?? null,
          xboxGamertag: updated.xboxGamertag ?? null,
          epicUsername: updated.epicUsername ?? null,
        })
      );
    } catch {
      // ignore
    }

    if (mode === "supabase") {
      const { error } = await updateProfileInDb(updated);
      if (error) {
        const msg = error.toLowerCase().includes("duplicate")
          ? "Ese nombre de usuario (@) ya está ocupado. Probá otro."
          : `Error al guardar en Supabase: ${error}`;
        notify(msg, "error");
        return { error: msg };
      }

      const toDelete: Array<string | null> = [];
      if (patch.avatarUrl !== undefined && prevAvatarUrl && prevAvatarUrl !== updated.avatarUrl) {
        toDelete.push(prevAvatarUrl);
      }
      if (patch.bannerUrl !== undefined && prevBannerUrl && prevBannerUrl !== updated.bannerUrl) {
        toDelete.push(prevBannerUrl);
      }
      if (toDelete.length > 0) await removeStoragePaths(toDelete);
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

    if (!options?.silent) notify("Cambios guardados en tu perfil.");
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

    try {
      return await uploadCompressedProfileMedia(profile.id, file, kind);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "No se pudo procesar la imagen.";
      notify(msg, "error");
      return { error: msg };
    }
  };

  const reorderFeaturedGames = async (nextIds: number[]) => {
    if (!profile) return;
    const prevProfile = profile;
    const limited = nextIds.slice(0, MAX_FEATURED_GAMES);
    const updated = { ...profile, featuredGameIds: limited };
    setProfile(updated);

    if (mode === "supabase") {
      const { error } = await updateFeaturedGamesInDb(profile.id, limited);
      if (error) {
        setProfile(prevProfile);
        notify(`No se pudo guardar tu vitrina: ${error}`, "error");
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.profile, updated);
    }
    notify("Marco de preferidos actualizado.");
  };

  const toggleFeaturedGame = async (gameId: number) => {
    if (!profile) return;
    const exists = profile.featuredGameIds.includes(gameId);
    if (!exists) {
      const hasMyReview = reviews.some((r) => r.userId === profile.id && r.gameId === gameId);
      if (!hasMyReview) {
        notify("Solo podés sumar a tu vitrina juegos que ya tengan una reseña tuya.", "info");
        return;
      }
      if (profile.featuredGameIds.length >= MAX_FEATURED_GAMES) {
        notify(
          `Tu marco admite hasta ${MAX_FEATURED_GAMES} juegos preferidos. Quitá uno para sumar otro.`,
          "info"
        );
        return;
      }
    }
    const nextIds = exists
      ? profile.featuredGameIds.filter((id) => id !== gameId)
      : [...profile.featuredGameIds, gameId];
    await reorderFeaturedGames(nextIds);
  };

  const toggleFeaturedReview = async (reviewId: string) => {
    if (!profile) return;
    const exists = profile.featuredReviewIds.includes(reviewId);
    if (!exists && profile.featuredReviewIds.length >= MAX_FEATURED_REVIEWS) {
      notify(`Podés fijar hasta ${MAX_FEATURED_REVIEWS} reseñas en tu vitrina.`, "info");
      return;
    }
    const prevProfile = profile;
    const nextIds = exists
      ? profile.featuredReviewIds.filter((id) => id !== reviewId)
      : [...profile.featuredReviewIds, reviewId];
    const updated = { ...profile, featuredReviewIds: nextIds };
    setProfile(updated);

    if (mode === "supabase") {
      const { error } = await updateFeaturedReviewsInDb(profile.id, nextIds);
      if (error) {
        setProfile(prevProfile);
        notify(`No se pudo guardar la reseña fijada: ${error}`, "error");
        return;
      }
    } else {
      saveLocal(STORAGE_KEYS.profile, updated);
    }
    notify(exists ? "Reseña quitada de tu vitrina." : "Reseña fijada en tu vitrina.");
  };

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
      if (mode === "supabase") {
        return fetchPublicProfileFromDb(clean);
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
    [mode, profile, groups, reviews, followerIds.length, followingIds.length]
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
    syncSteamReviews,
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
