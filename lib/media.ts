export type MediaAssetKey =
  | "comedy"
  | "university"
  | "fashion"
  | "gaming"
  | "food"
  | "tech"
  | "fitness"
  | "casual";

interface MediaAsset {
  video: string;
  poster: string;
  label: string;
}

export const mediaAssets: Record<MediaAssetKey, MediaAsset> = {
  comedy: { video: "/media/video/comedy.mp4", poster: "/media/poster/comedy.jpg", label: "Comedy" },
  university: { video: "/media/video/university.mp4", poster: "/media/poster/university.jpg", label: "Campus life" },
  fashion: { video: "/media/video/fashion.mp4", poster: "/media/poster/fashion.jpg", label: "Fashion" },
  gaming: { video: "/media/video/gaming.mp4", poster: "/media/poster/gaming.jpg", label: "Gaming" },
  food: { video: "/media/video/food.mp4", poster: "/media/poster/food.jpg", label: "Food" },
  tech: { video: "/media/video/tech.mp4", poster: "/media/poster/tech.jpg", label: "Technology" },
  fitness: { video: "/media/video/fitness.mp4", poster: "/media/poster/fitness.jpg", label: "Fitness" },
  casual: { video: "/media/video/casual.mp4", poster: "/media/poster/casual.jpg", label: "Everyday life" },
};
