import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { FeedStudioProvider } from "@/lib/feed-studio-context";
import { ImmersiveModeProvider } from "@/lib/immersive-mode-context";
import { FollowingProvider } from "@/lib/following-context";
import { InteractiveProvider } from "@/lib/interactive-context";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Feed Forward — Social media that works for you",
  description:
    "Feed Forward is a social platform where you decide what shows up in your feed. Post, discover, and shape your algorithm with Feed Studio.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-bg text-fg">
        <ImmersiveModeProvider>
          <FeedStudioProvider>
            <FollowingProvider>
              <InteractiveProvider>{children}</InteractiveProvider>
            </FollowingProvider>
          </FeedStudioProvider>
        </ImmersiveModeProvider>
      </body>
    </html>
  );
}
