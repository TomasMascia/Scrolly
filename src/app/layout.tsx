import type { Metadata } from "next";
import "./globals.css";
import { ScrollyProvider } from "@/context/ScrollyContext";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Scrolly — Catálogo y Reseñas de Videojuegos",
  description:
    "Catalogá tus videojuegos, creá grupos personalizados, armá tu vitrina de favoritos y compartí reseñas del 1 al 10.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans bg-[#141414] text-[#f2f2f2] min-h-screen flex flex-col">
        <ScrollyProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-white/[0.06] bg-[#121212] mt-24">
            <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#7a7a80]">
              <span className="tracking-wide text-[#c8c8cc] font-medium">Scrolly</span>
              <span>Catálogo comunitario · Reseñas del 1 al 10 ★ · Base de datos propia</span>
            </div>
          </footer>
        </ScrollyProvider>
      </body>
    </html>
  );
}
