import { NextResponse } from "next/server";

/**
 * Paso 1 de Steam OpenID 2.0 (oficial, gratuito y sin API Key).
 * Redirige al inicio de sesión oficial de Steam para verificar el SteamID64 del usuario.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const returnTo = `${origin}/api/steam-auth/callback`;

  const params = new URLSearchParams({
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.mode": "checkid_setup",
    "openid.return_to": returnTo,
    "openid.realm": origin,
    "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
    "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
  });

  return NextResponse.redirect(`https://steamcommunity.com/openid/login?${params.toString()}`);
}
