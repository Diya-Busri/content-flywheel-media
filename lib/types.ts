import type { MediaAssetKey } from "./media";

export type PostFormat = "video" | "photo" | "carousel" | "text";

export interface User {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  avatarInitial: string;
  bio: string;
  followers: number;
  following: number;
  posts: number;
  isCreator: boolean;
  isVerified: boolean;
  isFollowing: boolean;
  isCloseFriend: boolean;
  location?: string;
  tags: string[];
}

export interface FollowingPreferences {
  closeFriendsPriority: boolean;
  creatorGrouping: boolean;
  autoplayPreference: "tap" | "always" | "wifi";
  maxPostsPerCreatorQuickCatchUp: number;
  mutedAccountIds: string[];
}

export interface CarouselItem {
  id: string;
  gradient: string;
  caption?: string;
}

export interface Post {
  id: string;
  authorId: string;
  format: PostFormat;
  createdAt: string;
  caption: string;
  tags: string[];
  category: PostCategory;
  gradient: string;
  mediaAsset?: MediaAssetKey;
  carouselItems?: CarouselItem[];
  likeCount: number;
  commentCount: number;
  shareCount: number;
  saveCount: number;
  liked: boolean;
  saved: boolean;
  isAiGenerated: boolean;
  isShopping: boolean;
  isPolitical: boolean;
  isLocal: boolean;
  isFromSmallCreator: boolean;
  isFollowedAuthor: boolean;
  location?: string;
  durationLabel?: string;
}

export type PostCategory =
  | "comedy"
  | "education"
  | "lifestyle"
  | "music"
  | "sports"
  | "food"
  | "tech"
  | "art"
  | "travel"
  | "pets"
  | "news"
  | "gaming";

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  text: string;
  createdAt: string;
  likeCount: number;
}

export type NotificationType =
  | "follow"
  | "like"
  | "comment"
  | "mention"
  | "community";

export interface AppNotification {
  id: string;
  type: NotificationType;
  actorIds: string[];
  postId?: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface Message {
  id: string;
  senderId: string;
  text: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  messages: Message[];
  unread: boolean;
}

export interface Interest {
  id: string;
  label: string;
  emoji: string;
}

export interface FeedStudioSettings {
  friendsVsDiscovery: number; // 0 = friends only, 100 = discovery only
  followingVsNew: number; // 0 = following only, 100 = new creators only
  chronologicalVsRecommended: number; // 0 = chronological, 100 = recommended
  categoryWeights: Partial<Record<PostCategory, number>>;
  localContent: number; // 0-100
  smallCreatorBoost: number; // 0-100
  repetitionReduction: number; // 0-100
  politicalContent: "hidden" | "reduced" | "normal";
  aiGeneratedContent: "hidden" | "labeled" | "normal";
  shoppingContent: "hidden" | "reduced" | "normal";
}

export interface FeedStudioPreset {
  id: string;
  name: string;
  description: string;
  settings: FeedStudioSettings;
}

/** Minimal shape shared by Post and InteractivePost so engagement UI can be reused across both. */
export interface Engageable {
  id: string;
  commentCount: number;
  likeCount: number;
  shareCount: number;
  saveCount: number;
  liked: boolean;
  saved: boolean;
}

export type InteractiveFormat = "choose" | "predict" | "continue";
export type InteractiveStatus = "open" | "closed" | "resolved";

export interface ChooseOption {
  id: string;
  label: string;
  voteCount: number;
}

export interface PredictionOutcome {
  id: string;
  label: string;
  voteCount: number;
}

export interface ContinueSubmission {
  id: string;
  authorId: string;
  text: string;
  supportCount: number;
  isSelected: boolean;
}

export interface InteractivePost extends Engageable {
  authorId: string;
  format: InteractiveFormat;
  createdAt: string;
  prompt: string;
  tags: string[];
  category: PostCategory;
  gradient: string;
  mediaAsset?: MediaAssetKey;
  location?: string;

  chooseOptions?: ChooseOption[];
  predictionOptions?: PredictionOutcome[];
  correctOutcomeId?: string;
  submissions?: ContinueSubmission[];

  participantCount: number;
  closesAt: string;
  status: InteractiveStatus;
  /** Plain-English summary of what happened, shown once status is "resolved". */
  resultSummary?: string;
  /** Label + implied link (to the creator's profile) for an earlier part in a series. */
  previousPartLabel?: string;
  /** Label describing the creator's follow-up post once results are in. */
  resultFollowUpLabel?: string;

  isAiGenerated: boolean;
  isShopping: boolean;
  isPolitical: boolean;
  isLocal: boolean;
  isFromSmallCreator: boolean;
  isFollowedAuthor: boolean;
}

export type FeedItem =
  | { kind: "post"; id: string; post: Post }
  | { kind: "interactive"; id: string; post: InteractivePost };

export interface InteractiveParticipation {
  votes: Record<string, string>;
  predictions: Record<string, string>;
  submittedIds: Record<string, string>;
  supportedIds: Record<string, string[]>;
  followingResults: string[];
}
