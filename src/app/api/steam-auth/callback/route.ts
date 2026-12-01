import { NextResponse } from "next/server";

/**
 * Paso 2 de Steam OpenID 2.0:
 * Valida la firma directamente con Steam (`check_authentication`) y extrae el SteamID64 verificado.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const mode = url.searchParams.get("openid.mode");

  if (mode !== "id_res") {
    return NextResponse.redirect(`${origin}/perfil?steamError=cancelled`);
  }

  // Verificar firma criptográfica con el servidor de Steam
  const verifyParams = new URLSearchParams();
  url.searchParams.forEach((value, key) => {
    verifyParams.set(key, value);
  });
  verifyParams.set("openid.mode", "check_authentication");

  try {
    const verifyRes = await fetch("https://steamcommunity.com/openid/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: verifyParams.toString(),
      signal: AbortSignal.timeout(5000),
    });

    const bodyText = await verifyRes.text();
    if (!bodyText.includes("is_valid:true")) {
      return NextResponse.redirect(`${origin}/perfil?steamError=invalid`);
    }

    const claimedId = url.searchParams.get("openid.claimed_id") ?? "";
    const match = claimedId.match(/\/openid\/id\/(\d{17})$/);
    if (!match?.[1]) {
      return NextResponse.redirect(`${origin}/perfil?steamError=noid`);
    }

    return NextResponse.redirect(`${origin}/perfil?steamId=${match[1]}`);
  } catch {
    return NextResponse.redirect(`${origin}/perfil?steamError=network`);
  }
}
