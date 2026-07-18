/**
 * Minimal cross-app domain types. Deliberately small — this grows as real
 * backend complexity (auth, posts, social graph) actually gets built, not
 * ahead of it. See the production architecture audit for the full proposed
 * schema this will eventually track.
 */

export type PostFormat = "video" | "photo" | "carousel" | "text";

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  isPrivate: boolean;
}

export interface Post {
  id: string;
  authorId: string;
  format: PostFormat;
  caption: string;
  createdAt: string;
}
