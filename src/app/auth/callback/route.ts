import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  let next = searchParams.get("next") ?? "/perfil";

  if (code) {
    const supabase = await getSupabaseServerClient();
    if (supabase) {
      const { data } = await supabase.auth.exchangeCodeForSession(code);
      const user = data?.user;
      if (user) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("banner_url, bio, featured_game_ids")
          .eq("id", user.id)
          .maybeSingle();

        // Si el perfil es nuevo (todavía sin portada ni bio ni preferidos), abrir bienvenida para elegir fotos
        const isFreshProfile =
          !prof ||
          (!prof.banner_url &&
            (!prof.bio || prof.bio.trim() === "") &&
            (!prof.featured_game_ids || prof.featured_game_ids.length === 0));

        if (isFreshProfile && next === "/perfil") {
          next = "/perfil?bienvenida=1";
        }
      }
    }
  }

  return NextResponse.redirect(`${origin}${next}`);
}
