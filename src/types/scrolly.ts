export interface Game {
  id: number;
  slug: string;
  title: string;
  genre: string[];
  price: number;
  image: string;
  banner?: string | null;
  trailer?: string | null;
  description?: string | null;
  isHero?: boolean;
  homeOrder?: number | null;
}

export interface GameWithStats extends Game {
  avgRating: number;
  reviewCount: number;
}

export type ReviewSource = "scrolly" | "steam" | "xbox" | "epic";

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  bannerPosition: number; // 0 (top) to 100 (bottom), default 50
  showcaseTitle: string;
  featuredGameIds: number[];
  featuredReviewIds: string[];
  onboardingCompleted: boolean;
  steamId?: string | null;
  xboxGamertag?: string | null;
  epicUsername?: string | null;
}

export interface Review {
  id: string;
  userId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string | null;
  gameId: number;
  rating: number; // 1 to 10
  title: string;
  body: string;
  source?: ReviewSource;
  createdAt: string;
}

export interface UserGroup {
  id: string;
  userId: string;
  name: string;
  description: string;
  isDefault: boolean;
  isPublic: boolean;
  sortOrder: number;
  gameIds: number[];
}

export interface MiniProfile {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface PublicProfileBundle {
  profile: Profile;
  groups: UserGroup[];
  reviews: Review[];
  followersCount: number;
  followingCount: number;
}

export interface ToastNotice {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}
