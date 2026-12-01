import type {
  Game,
  MiniProfile,
  Profile,
  PublicProfileBundle,
  Review,
  ReviewSource,
  UserGroup,
} from "@/types/scrolly";
import { INITIAL_GAMES, slugify } from "@/lib/catalog";
import { STORAGE_BUCKET } from "@/lib/config";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * Repositorio centralizado de acceso a datos (Supabase / PostgreSQL).
 * Si algún día migrás de Supabase a otra base o API propia,
 * solo necesitás reemplazar las implementaciones de este archivo.
 */

const SEED_DESCRIPTIONS_BY_SLUG = new Map<string, string>(
  INITIAL_GAMES.filter((g) => Boolean(g.description)).map((g) => [g.slug, g.description!])
);

export interface AddGameInput {
  title: string;
  genre: string[];
  price: number;
  image: string;
  banner?: string;
  trailer?: string;
  description?: string;
}

export interface AuthUserLite {
  id: string;
  email?: string;
  user_metadata?: Record<string, string>;
}

export function extractStoragePath(url?: string | null): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const raw = url.slice(idx + marker.length).split("?")[0];
  return raw ? decodeURIComponent(raw) : null;
}

export function translateAuthError(message: string): string {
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

/**
 * Comprime imágenes del perfil en el navegador (JPEG liviano ~20-80 KB)
 * ANTES de subirlas a Supabase Storage, ahorrando ~95% de espacio y tráfico.
 */
export function compressImageFile(
  file: File,
  kind: "avatar" | "banner"
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Formato de imagen no válido."));
      img.onload = () => {
        const maxWidth = kind === "avatar" ? 360 : 1280;
        const maxHeight = kind === "avatar" ? 360 : 520;
        let { width, height } = img;
        const scale = Math.min(1, maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("No se pudo procesar la imagen."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const quality = kind === "avatar" ? 0.82 : 0.78;
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve({ blob, dataUrl });
            else reject(new Error("No se pudo comprimir la imagen."));
          },
          "image/jpeg",
          quality
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function parseReviewSource(raw?: string | null, title?: string | null): ReviewSource {
  if (raw === "steam" || raw === "xbox" || raw === "epic" || raw === "scrolly") return raw;
  if (title && /\(steam\)|importada de steam/i.test(title)) return "steam";
  if (title && /\(xbox\)|importada de xbox/i.test(title)) return "xbox";
  return "scrolly";
}

// ============================================================================
// LECTURAS GLOBALES (paginación automática para superar el límite de 1000 filas de Supabase)
// ============================================================================
async function fetchAllGamesFromDb() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const PAGE_SIZE = 1000;
  const allRows: Array<Record<string, unknown>> = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("games")
      .select("id,slug,title,genre,price,image,banner,trailer,description,is_hero,home_order")
      .order("home_order", { ascending: true, nullsFirst: false })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      return allRows.length > 0 ? allRows : null;
    }
    if (!data || data.length === 0) break;

    allRows.push(...(data as Array<Record<string, unknown>>));
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return allRows;
}

async function fetchAllReviewsWithAuthors() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  // 1. Consulta principal especificando explícitamente la FK de autor (evita PGRST201 con review_likes)
  const joinedRes = await supabase
    .from("reviews")
    .select(
      "id,user_id,game_id,rating,title,body,source,created_at,author:profiles!reviews_user_id_fkey(display_name,username,avatar_url)"
    )
    .order("created_at", { ascending: false });

  if (!joinedRes.error && Array.isArray(joinedRes.data)) {
    return (joinedRes.data as Array<Record<string, unknown>>).map((r) => {
      const profRaw = r.author as
        | { display_name?: string; username?: string; avatar_url?: string | null }
        | Array<{ display_name?: string; username?: string; avatar_url?: string | null }>
        | null;
      const prof = Array.isArray(profRaw) ? profRaw[0] : profRaw;
      const titleStr = String(r.title ?? "");
      return {
        id: String(r.id),
        userId: String(r.user_id),
        authorName: prof?.display_name ?? "Jugador",
        authorUsername: prof?.username ?? "jugador",
        authorAvatar: prof?.avatar_url ?? null,
        gameId: Number(r.game_id),
        rating: Number(r.rating),
        title: titleStr,
        body: String(r.body ?? ""),
        source: parseReviewSource(r.source as string | undefined, titleStr),
        createdAt: String(r.created_at),
      };
    });
  }

  // 2. Respaldo infalible si la FK o la columna `source` cambian: traer reviews y profiles por separado y cruzar en memoria
  const [{ data: rawReviews }, { data: rawProfiles }] = await Promise.all([
    supabase.from("reviews").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id,display_name,username,avatar_url"),
  ]);

  if (!Array.isArray(rawReviews)) return null;

  const profById = new Map<
    string,
    { display_name?: string; username?: string; avatar_url?: string | null }
  >();
  for (const p of rawProfiles ?? []) {
    profById.set(String(p.id), p);
  }

  return rawReviews.map((r) => {
    const prof = profById.get(String(r.user_id));
    const titleStr = String(r.title ?? "");
    return {
      id: String(r.id),
      userId: String(r.user_id),
      authorName: prof?.display_name ?? "Jugador",
      authorUsername: prof?.username ?? "jugador",
      authorAvatar: prof?.avatar_url ?? null,
      gameId: Number(r.game_id),
      rating: Number(r.rating),
      title: titleStr,
      body: String(r.body ?? ""),
      source: parseReviewSource(r.source as string | undefined, titleStr),
      createdAt: String(r.created_at),
    };
  });
}

export async function fetchGlobalData() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const [gamesRows, reviews, likeCountsRpc] = await Promise.all([
    fetchAllGamesFromDb(),
    fetchAllReviewsWithAuthors(),
    supabase.rpc("get_review_like_counts"),
  ]);

  const games: Game[] | null =
    gamesRows && gamesRows.length > 0
      ? gamesRows.map((g) => ({
          id: Number(g.id),
          slug: String(g.slug),
          title: String(g.title),
          genre: Array.isArray(g.genre) ? (g.genre as string[]) : [],
          price: Number(g.price ?? 0),
          image: String(g.image ?? ""),
          banner: (g.banner as string | null) ?? null,
          trailer: (g.trailer as string | null) ?? null,
          description:
            typeof g.description === "string" && g.description.trim().length > 0
              ? g.description
              : SEED_DESCRIPTIONS_BY_SLUG.get(String(g.slug)) ?? null,
          isHero: Boolean(g.is_hero),
          homeOrder: typeof g.home_order === "number" ? g.home_order : null,
        }))
      : null;

  let likeCounts: Record<string, number> | null = null;
  if (!likeCountsRpc.error && Array.isArray(likeCountsRpc.data)) {
    const counts: Record<string, number> = {};
    for (const row of likeCountsRpc.data as Array<{ review_id: string; like_count: number }>) {
      counts[String(row.review_id)] = Number(row.like_count ?? 0);
    }
    likeCounts = counts;
  } else {
    const { data: fallbackLikes } = await supabase.from("review_likes").select("review_id");
    if (fallbackLikes) {
      const counts: Record<string, number> = {};
      for (const row of fallbackLikes) {
        const rid = String(row.review_id);
        counts[rid] = (counts[rid] ?? 0) + 1;
      }
      likeCounts = counts;
    }
  }

  return { games, reviews, likeCounts };
}

export async function fetchUserSessionBundle(
  authUser: AuthUserLite,
  localHints: {
    bannerPos: number;
    onboarded: boolean;
    steamId?: string | null;
    xboxGamertag?: string | null;
    epicUsername?: string | null;
  }
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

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
  // Crear los 3 grupos iniciales solo cuando el perfil es nuevo (respetando si luego el usuario los elimina)
  if (!existingProf && (!groupRows || groupRows.length === 0)) {
    await supabase.from("user_groups").insert([
      {
        user_id: authUser.id,
        name: "Quiero jugar",
        description: "Juegos pendientes en mi radar",
        is_default: true,
        is_public: true,
        sort_order: 1,
      },
      {
        user_id: authUser.id,
        name: "Jugando",
        description: "Lo que estoy jugando ahora",
        is_default: true,
        is_public: true,
        sort_order: 2,
      },
      {
        user_id: authUser.id,
        name: "Jugados",
        description: "Juegos que ya completé o probé",
        is_default: true,
        is_public: true,
        sort_order: 3,
      },
    ]);
    const reloaded = await supabase
      .from("user_groups")
      .select("*, group_games(game_id)")
      .eq("user_id", authUser.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    groupRows = reloaded.data ?? [];
  }

  let profile: Profile;
  if (profRow) {
    const dbBannerPos =
      typeof profRow.banner_position === "number" ? profRow.banner_position : localHints.bannerPos;
    const hasAlreadyCustomized = Boolean(
      profRow.banner_url ||
        (profRow.bio && profRow.bio.trim().length > 0) ||
        (profRow.featured_game_ids && profRow.featured_game_ids.length > 0)
    );
    const dbOnboarded =
      typeof profRow.onboarding_completed === "boolean"
        ? profRow.onboarding_completed
        : localHints.onboarded || hasAlreadyCustomized;

    profile = {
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
      steamId: (profRow.steam_id as string | null | undefined) ?? localHints.steamId ?? null,
      xboxGamertag:
        (profRow.xbox_gamertag as string | null | undefined) ?? localHints.xboxGamertag ?? null,
      epicUsername:
        (profRow.epic_username as string | null | undefined) ?? localHints.epicUsername ?? null,
    };
  } else {
    const emailPrefix = (authUser.email ?? "jugador").split("@")[0];
    const cleanBase = slugify(emailPrefix).replace(/-/g, "_").slice(0, 14) || "player";
    profile = {
      id: authUser.id,
      username: `${cleanBase}_${authUser.id.replace(/-/g, "").slice(0, 5)}`,
      displayName:
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        emailPrefix ||
        "Jugador",
      email: authUser.email,
      bio: "",
      avatarUrl: authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || null,
      bannerUrl: null,
      bannerPosition: 50,
      showcaseTitle: "Mis preferidos",
      featuredGameIds: [],
      featuredReviewIds: [],
      onboardingCompleted: false,
    };
  }

  const groups: UserGroup[] = (groupRows ?? []).map((g) => ({
    id: g.id,
    userId: g.user_id,
    name: g.name,
    description: g.description ?? "",
    isDefault: Boolean(g.is_default),
    isPublic: Boolean(g.is_public),
    sortOrder: Number(g.sort_order ?? 0),
    gameIds: (g.group_games ?? []).map((gg: { game_id: number }) => Number(gg.game_id)),
  }));

  return {
    profile,
    groups,
    likedReviewIds: (myLikesRows ?? []).map((r) => String(r.review_id)),
    followingIds: (myFollowingRows ?? []).map((r) => String(r.following_id)),
    followerIds: (myFollowerRows ?? []).map((r) => String(r.follower_id)),
  };
}

// ============================================================================
// ESCRITURAS: CATÁLOGO, RESEÑAS, SOCIAL, GRUPOS, PERFIL Y STORAGE
// ============================================================================
export async function insertGameInDb(slug: string, input: AddGameInput) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { error: "Supabase no configurado" };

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

  if (error || !data) return { error: error?.message ?? "No se pudo guardar el juego" };

  const game: Game = {
    id: Number(data.id),
    slug: data.slug,
    title: data.title,
    genre: data.genre ?? [],
    price: Number(data.price ?? 0),
    image: data.image ?? "",
    banner: data.banner,
    trailer: data.trailer,
    description: data.description,
  };
  return { game };
}

export async function upsertReviewInDb(
  profile: Profile,
  gameId: number,
  rating: number,
  title: string,
  body: string,
  source: ReviewSource = "scrolly"
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { error: "Supabase no configurado" };

  const basePayload = {
    user_id: profile.id,
    game_id: gameId,
    rating,
    title: title.trim(),
    body: body.trim(),
    updated_at: new Date().toISOString(),
  };

  let res = await supabase
    .from("reviews")
    .upsert({ ...basePayload, source }, { onConflict: "user_id,game_id" })
    .select()
    .single();

  // Respaldo si todavía no existe la columna `source` en Supabase
  if (res.error && res.error.message.includes("source")) {
    res = await supabase
      .from("reviews")
      .upsert(basePayload, { onConflict: "user_id,game_id" })
      .select()
      .single();
  }

  if (res.error || !res.data) return { error: res.error?.message ?? "No se pudo guardar la reseña" };

  const review: Review = {
    id: res.data.id,
    userId: profile.id,
    authorName: profile.displayName,
    authorUsername: profile.username,
    authorAvatar: profile.avatarUrl,
    gameId,
    rating,
    title: res.data.title ?? "",
    body: res.data.body,
    source: parseReviewSource(res.data.source ?? source, res.data.title),
    createdAt: res.data.created_at,
  };
  return { review };
}

export async function deleteReviewInDb(reviewId: string) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};
  const { error } = await supabase.from("reviews").delete().eq("id", reviewId);
  return { error: error?.message };
}

export async function toggleLikeInDb(userId: string, reviewId: string, alreadyLiked: boolean) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};
  const { error } = alreadyLiked
    ? await supabase.from("review_likes").delete().match({ user_id: userId, review_id: reviewId })
    : await supabase.from("review_likes").insert({ user_id: userId, review_id: reviewId });
  return { error: error?.message };
}

export async function toggleFollowInDb(
  followerId: string,
  followingId: string,
  currentlyFollowing: boolean
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};
  const { error } = currentlyFollowing
    ? await supabase
        .from("user_follows")
        .delete()
        .match({ follower_id: followerId, following_id: followingId })
    : await supabase
        .from("user_follows")
        .insert({ follower_id: followerId, following_id: followingId });
  return { error: error?.message };
}

export async function fetchFollowListsFromDb(
  userId: string
): Promise<{ followers: MiniProfile[]; following: MiniProfile[] }> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { followers: [], following: [] };

  const [{ data: fwrRows }, { data: fwgRows }] = await Promise.all([
    supabase.from("user_follows").select("follower_id").eq("following_id", userId),
    supabase.from("user_follows").select("following_id").eq("follower_id", userId),
  ]);

  const followerIds = (fwrRows ?? []).map((r) => String(r.follower_id));
  const followingIds = (fwgRows ?? []).map((r) => String(r.following_id));
  const allIds = Array.from(new Set([...followerIds, ...followingIds]));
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
    followers: followerIds.map((id) => byId.get(id)).filter((x): x is MiniProfile => Boolean(x)),
    following: followingIds.map((id) => byId.get(id)).filter((x): x is MiniProfile => Boolean(x)),
  };
}

export async function createGroupInDb(
  userId: string,
  name: string,
  description: string,
  isPublic: boolean,
  sortOrder: number
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { error: "Supabase no configurado" };

  const { data, error } = await supabase
    .from("user_groups")
    .insert({
      user_id: userId,
      name,
      description,
      is_default: false,
      is_public: isPublic,
      sort_order: sortOrder,
    })
    .select()
    .single();

  if (error || !data) return { error: error?.message ?? "No se pudo crear el grupo" };

  const group: UserGroup = {
    id: data.id,
    userId: data.user_id,
    name: data.name,
    description: data.description ?? "",
    isDefault: false,
    isPublic: Boolean(data.is_public),
    sortOrder: data.sort_order,
    gameIds: [],
  };
  return { group };
}

export async function updateGroupInDb(
  groupId: string,
  patch: { name?: string; description?: string; is_public?: boolean }
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};
  const { error } = await supabase.from("user_groups").update(patch).eq("id", groupId);
  return { error: error?.message };
}

export async function deleteGroupInDb(groupId: string) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};
  const { error } = await supabase.from("user_groups").delete().eq("id", groupId);
  return { error: error?.message };
}

export async function toggleGameInGroupDb(groupId: string, gameId: number, exists: boolean) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};
  const { error } = exists
    ? await supabase.from("group_games").delete().match({ group_id: groupId, game_id: gameId })
    : await supabase.from("group_games").insert({ group_id: groupId, game_id: gameId });
  return { error: error?.message };
}

export async function checkUsernameAvailableInDb(cleanUsername: string): Promise<boolean> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return true;
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", cleanUsername)
    .maybeSingle();
  return !data;
}

export async function updateProfileInDb(updated: Profile) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};

  const basePayload = {
    display_name: updated.displayName,
    username: updated.username,
    bio: updated.bio,
    avatar_url: updated.avatarUrl,
    banner_url: updated.bannerUrl,
    banner_position: updated.bannerPosition,
    showcase_title: updated.showcaseTitle,
    onboarding_completed: updated.onboardingCompleted,
    updated_at: new Date().toISOString(),
  };

  let { error } = await supabase
    .from("profiles")
    .update({
      ...basePayload,
      steam_id: updated.steamId ?? null,
      xbox_gamertag: updated.xboxGamertag ?? null,
      epic_username: updated.epicUsername ?? null,
    })
    .eq("id", updated.id);

  // Respaldo si todavía no se corrió la migración de columnas de cuentas vinculadas
  if (error && /steam_id|xbox_gamertag|epic_username/i.test(error.message)) {
    const retry = await supabase
      .from("profiles")
      .update(basePayload)
      .eq("id", updated.id);
    error = retry.error;
  }

  return { error: error?.message };
}

export async function updateFeaturedGamesInDb(userId: string, featuredGameIds: number[]) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};
  const { error } = await supabase
    .from("profiles")
    .update({ featured_game_ids: featuredGameIds, updated_at: new Date().toISOString() })
    .eq("id", userId);
  return { error: error?.message };
}

export async function updateFeaturedReviewsInDb(userId: string, featuredReviewIds: string[]) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};
  const { error } = await supabase
    .from("profiles")
    .update({ featured_review_ids: featuredReviewIds, updated_at: new Date().toISOString() })
    .eq("id", userId);
  return { error: error?.message };
}

export async function uploadCompressedProfileMedia(
  userId: string,
  file: File,
  kind: "avatar" | "banner"
): Promise<{ url?: string; error?: string }> {
  const { blob, dataUrl } = await compressImageFile(file, kind);
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { url: dataUrl };

  const filePath = `${userId}/${kind}-${Date.now()}.jpg`;
  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, blob, { upsert: false, contentType: "image/jpeg" });

  if (!error) {
    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
    return { url: data.publicUrl };
  }

  return { url: dataUrl };
}

export async function removeStoragePaths(urls: Array<string | null | undefined>) {
  const paths = urls.map(extractStoragePath).filter((p): p is string => Boolean(p));
  if (paths.length === 0) return;
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  await supabase.storage.from(STORAGE_BUCKET).remove(paths);
}

export async function fetchPublicProfileFromDb(
  cleanUsername: string
): Promise<PublicProfileBundle | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const { data: profRow } = await supabase
    .from("profiles")
    .select("*")
    .ilike("username", cleanUsername)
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
    steamId: (profRow.steam_id as string | null | undefined) ?? null,
    xboxGamertag: (profRow.xbox_gamertag as string | null | undefined) ?? null,
    epicUsername: (profRow.epic_username as string | null | undefined) ?? null,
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
      source: parseReviewSource(r.source, r.title),
      createdAt: r.created_at,
    })),
    followersCount: followersCnt ?? 0,
    followingCount: followingCnt ?? 0,
  };
}
