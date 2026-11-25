"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lock, User, Eye, EyeOff, CheckCircle2 } from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";

export default function LoginPage() {
  const router = useRouter();
  const {
    mode,
    isAuthenticated,
    profile,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
    signInDemo,
  } = useScrolly();

  const [tab, setTab] = useState<"login" | "register" | "reset">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isAuthenticated && profile && tab === "login") {
      router.replace("/perfil");
    }
  }, [isAuthenticated, profile, tab, router]);

  const handleGoogle = async () => {
    setError("");
    setMessage("");
    const res = await signInWithGoogle();
    if (res.error) setError(res.error);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    if (tab === "reset") {
      const res = await resetPassword(email);
      setSubmitting(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      setMessage("Te enviamos un enlace a tu correo para restablecer tu contraseña.");
      return;
    }

    if (tab === "login") {
      const res = await signInWithEmail(email, password);
      setSubmitting(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      router.push("/perfil");
      return;
    }

    // Registro con Gmail / correo
    const res = await signUpWithEmail(email, password, displayName);
    setSubmitting(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.needsEmailConfirmation) {
      setMessage(
        "¡Cuenta registrada! Abrí tu casilla de Gmail y confirmá el correo. Al entrar vas a poder elegir tu foto de perfil y portada alargada."
      );
      return;
    }

    // Sesión lista de inmediato -> ir directo al asistente de fotos del perfil
    router.push("/perfil?bienvenida=1");
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#181818] p-7 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-1.5">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#7a7a80]">
            Scrolly
          </p>
          <h1 className="text-xl font-medium text-white">
            {tab === "login"
              ? "Iniciar sesión"
              : tab === "register"
              ? "Crear tu cuenta"
              : "Recuperar contraseña"}
          </h1>
          <p className="text-xs text-[#8e8e93]">
            {tab === "register"
              ? "Al crear tu cuenta vas a poder elegir tu foto de perfil, portada alargada y favoritos."
              : "Guardá tus grupos, reseñas del 1 al 10 ★ y tu vitrina de preferidos."}
          </p>
        </div>

        {tab !== "reset" && (
          <>
            {/* Botón Google OAuth */}
            <button
              type="button"
              onClick={handleGoogle}
              className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-lg bg-white text-[#121212] text-sm font-medium hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>Continuar con Google</span>
            </button>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-white/[0.08]" />
              <span className="text-[11px] text-[#7a7a80]">o con tu correo (Gmail)</span>
              <div className="h-px flex-1 bg-white/[0.08]" />
            </div>

            {/* Selector Login / Registro */}
            <div className="grid grid-cols-2 rounded-lg bg-[#121212] p-1 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setTab("login");
                  setError("");
                  setMessage("");
                }}
                className={`py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                  tab === "login"
                    ? "bg-[#242426] text-white font-medium"
                    : "text-[#8e8e93] hover:text-white"
                }`}
              >
                Ya tengo cuenta
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("register");
                  setError("");
                  setMessage("");
                }}
                className={`py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                  tab === "register"
                    ? "bg-[#242426] text-white font-medium"
                    : "text-[#8e8e93] hover:text-white"
                }`}
              >
                Crear cuenta
              </button>
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === "register" && (
            <div className="relative">
              <User className="w-4 h-4 text-[#6e6e73] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Tu nombre o gamertag"
                className="w-full bg-[#121212] border border-white/10 rounded-lg pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
              />
            </div>
          )}

          <div className="relative">
            <Mail className="w-4 h-4 text-[#6e6e73] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu.correo@gmail.com"
              className="w-full bg-[#121212] border border-white/10 rounded-lg pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
            />
          </div>

          {tab !== "reset" && (
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6e6e73] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPass ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Contraseña (mín. 6 caracteres)"
                className="w-full bg-[#121212] border border-white/10 rounded-lg pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
              />
              <button
                type="button"
                onClick={() => setShowPass((p) => !p)}
                aria-label="Mostrar u ocultar contraseña"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6e6e73] hover:text-white cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 leading-relaxed">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 leading-relaxed flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-[#27272a] border border-white/15 text-sm font-medium text-white hover:bg-white hover:text-[#121212] disabled:opacity-40 transition-colors cursor-pointer"
          >
            {submitting
              ? "Procesando..."
              : tab === "login"
              ? "Entrar con correo"
              : tab === "register"
              ? "Crear cuenta y personalizar perfil"
              : "Enviar enlace de recuperación"}
          </button>

          <div className="text-center pt-1">
            {tab === "login" ? (
              <button
                type="button"
                onClick={() => {
                  setTab("reset");
                  setError("");
                  setMessage("");
                }}
                className="text-[11px] text-[#7a7a80] hover:text-white transition-colors cursor-pointer"
              >
                ¿Olvidaste tu contraseña?
              </button>
            ) : tab === "reset" ? (
              <button
                type="button"
                onClick={() => {
                  setTab("login");
                  setError("");
                  setMessage("");
                }}
                className="text-[11px] text-[#a1a1a6] hover:text-white transition-colors cursor-pointer"
              >
                ← Volver a iniciar sesión
              </button>
            ) : null}
          </div>
        </form>

        {mode === "local" && (
          <div className="pt-4 border-t border-white/[0.07] space-y-2.5 text-center">
            <p className="text-[11px] text-[#7a7a80] leading-relaxed">
              Supabase todavía no está conectado en <code className="text-[#b4b4ba]">.env.local</code>.
            </p>
            <button
              type="button"
              onClick={() => {
                signInDemo();
                router.push("/perfil");
              }}
              className="text-xs text-white underline underline-offset-4 hover:text-neutral-300 cursor-pointer"
            >
              Entrar en modo local de prueba →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
