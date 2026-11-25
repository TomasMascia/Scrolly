export interface PresetOption {
  label: string;
  url: string;
}

// Portadas panorámicas 3:1 / 16:9 listas para elegir en 1 clic
export const BANNER_PRESETS: PresetOption[] = [
  {
    label: "Ghost Recon Breakpoint",
    url: "https://image.api.playstation.com/vulcan/img/rnd/202109/0713/yde6GT9WPbcAUL1QyqjumHs9.png",
  },
  {
    label: "Death Stranding",
    url: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1850570/library_hero.jpg",
  },
  {
    label: "Elden Ring",
    url: "https://images4.alphacoders.com/115/1151249.jpg",
  },
  {
    label: "Red Dead Redemption 2",
    url: "https://wallpapers.com/images/featured/red-dead-redemption-2-4k-h93m94yxqtqno6jx.jpg",
  },
  {
    label: "The Last of Us Part I",
    url: "https://images8.alphacoders.com/124/1246104.png",
  },
  {
    label: "Cyberpunk 2077",
    url: "https://i.blogs.es/29a8b9/cp77-kv-en-1-/1366_2000.jpeg",
  },
  {
    label: "Ghost of Tsushima",
    url: "https://wallpapercave.com/wp/wp14014194.jpg",
  },
  {
    label: "Skyrim",
    url: "https://images.alphacoders.com/185/185296.jpg",
  },
  {
    label: "Hollow Knight",
    url: "https://gaming-cdn.com/images/products/2198/orig/hollow-knight-pc-mac-steam-cover.jpg?v=1755854893",
  },
];

// Avatares curados listos para elegir si el usuario no sube foto propia todavía
export const AVATAR_PRESETS: PresetOption[] = [
  {
    label: "Ghost",
    url: "https://wallpapercave.com/wp/wp4700072.jpg",
  },
  {
    label: "Elden",
    url: "https://images4.alphacoders.com/115/1151249.jpg",
  },
  {
    label: "Hollow",
    url: "https://gaming-cdn.com/images/products/2198/orig/hollow-knight-pc-mac-steam-cover.jpg?v=1755854893",
  },
  {
    label: "Sekiro",
    url: "https://wallpapercg.com/download/sekiro-shadows-die-twice-4k-wallpaper--19904.jpg",
  },
  {
    label: "Hades",
    url: "https://wallpapercat.com/w/full/5/4/d/85282-2560x1440-desktop-hd-hades-game-wallpaper-image.jpg",
  },
  {
    label: "Cyberpunk",
    url: "https://i.blogs.es/29a8b9/cp77-kv-en-1-/1366_2000.jpeg",
  },
  {
    label: "Minecraft",
    url: "https://wallpapercave.com/wp/wp2570709.jpg",
  },
  {
    label: "God of War",
    url: "https://images2.alphacoders.com/137/1370582.jpeg",
  },
];
