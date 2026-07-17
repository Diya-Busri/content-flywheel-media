"use client";

import { RotateCcw, Check, SlidersHorizontal } from "lucide-react";
import { Slider } from "@/components/ui/Slider";
import { Button } from "@/components/ui/Button";
import { PresetCard } from "@/components/feed-studio/PresetCard";
import { CategoryControl } from "@/components/feed-studio/CategoryControl";
import { VisibilityControl } from "@/components/feed-studio/VisibilityControl";
import { LivePreview } from "@/components/feed-studio/LivePreview";
import { feedStudioPresets, interests } from "@/lib/mock-data";
import { useFeedStudio } from "@/lib/feed-studio-context";
import type { PostCategory } from "@/lib/types";

const categoryMeta: { id: PostCategory; label: string; emoji: string }[] = [
  { id: "comedy", label: "Comedy", emoji: "😂" },
  { id: "education", label: "Learning", emoji: "📚" },
  { id: "lifestyle", label: "Lifestyle", emoji: "🌿" },
  { id: "music", label: "Music", emoji: "🎧" },
  { id: "sports", label: "Sports", emoji: "🏔️" },
  { id: "food", label: "Food", emoji: "🍳" },
  { id: "tech", label: "Technology", emoji: "💻" },
  { id: "art", label: "Art & Design", emoji: "🎨" },
  { id: "travel", label: "Travel", emoji: "✈️" },
  { id: "pets", label: "Pets", emoji: "🐾" },
  { id: "news", label: "News", emoji: "📰" },
  { id: "gaming", label: "Gaming", emoji: "🎮" },
];

export default function FeedStudioPage() {
  const { draft, updateDraft, updateCategoryWeight, applyPreset, save, reset, hasUnsavedChanges } =
    useFeedStudio();

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 md:py-10">
      <div className="flex items-start justify-between gap-4 mb-2">
        <div className="flex items-center gap-3">
          <div className="hidden md:flex h-11 w-11 items-center justify-center rounded-full bg-accent/10 text-accent">
            <SlidersHorizontal size={20} />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Feed Studio</h1>
            <p className="text-sm text-fg-muted mt-1 max-w-lg">
              Your feed, your call. Adjust these controls and watch the preview update in real
              time — nothing changes until you save.
            </p>
          </div>
        </div>
        <div className="hidden md:flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={reset}>
            <RotateCcw size={14} /> Reset
          </Button>
          <Button size="sm" onClick={save} disabled={!hasUnsavedChanges}>
            <Check size={14} /> Save configuration
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 mt-8">
        <div className="flex flex-col gap-10 min-w-0">
          <section>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle mb-4">
              Presets
            </h2>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
              {feedStudioPresets.map((preset) => (
                <PresetCard key={preset.id} preset={preset} onApply={() => applyPreset(preset.settings)} />
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle">
              Where your feed comes from
            </h2>
            <Slider
              label="Friends vs. discovery"
              hint="How much of your feed comes from people you know versus new accounts Feed Forward thinks you'll like."
              value={draft.friendsVsDiscovery}
              onChange={(v) => updateDraft({ friendsVsDiscovery: v })}
              leftLabel="Friends"
              rightLabel="Discovery"
            />
            <Slider
              label="Following vs. new creators"
              hint="Balance between accounts you already follow and creators you haven't discovered yet."
              value={draft.followingVsNew}
              onChange={(v) => updateDraft({ followingVsNew: v })}
              leftLabel="Following"
              rightLabel="New creators"
            />
            <Slider
              label="Chronological vs. recommended"
              hint="Chronological shows the newest posts first. Recommended ranks posts by what you're likely to enjoy."
              value={draft.chronologicalVsRecommended}
              onChange={(v) => updateDraft({ chronologicalVsRecommended: v })}
              leftLabel="Newest first"
              rightLabel="Recommended"
            />
          </section>

          <section>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle mb-1">
              Topic preferences
            </h2>
            <p className="text-xs text-fg-muted mb-4">
              Tell us how much of each topic you want to see. This nudges ranking — it
              won&apos;t remove topics entirely.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {categoryMeta.map((cat) => (
                <CategoryControl
                  key={cat.id}
                  label={cat.label}
                  emoji={cat.emoji}
                  value={draft.categoryWeights[cat.id] ?? 50}
                  onChange={(v) => updateCategoryWeight(cat.id, v)}
                />
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle">
              Discovery &amp; repetition
            </h2>
            <Slider
              label="Local content"
              hint="How much weight to give posts from creators and events near you."
              value={draft.localContent}
              onChange={(v) => updateDraft({ localContent: v })}
              leftLabel="Less local"
              rightLabel="More local"
            />
            <Slider
              label="Smaller creator boost"
              hint="Give extra visibility to creators with smaller followings instead of only the most popular accounts."
              value={draft.smallCreatorBoost}
              onChange={(v) => updateDraft({ smallCreatorBoost: v })}
              leftLabel="Off"
              rightLabel="Strong boost"
            />
            <Slider
              label="Repetition reduction"
              hint="Actively avoid showing you similar posts back-to-back, even if they're highly ranked."
              value={draft.repetitionReduction}
              onChange={(v) => updateDraft({ repetitionReduction: v })}
              leftLabel="Allow repeats"
              rightLabel="Keep it varied"
            />
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle mb-1">
              Content visibility
            </h2>
            <VisibilityControl
              label="Political content"
              hint="Control how much civic and political content shows up in your feed."
              value={draft.politicalContent}
              onChange={(v) => updateDraft({ politicalContent: v as typeof draft.politicalContent })}
              options={[
                { value: "hidden", label: "Hidden" },
                { value: "reduced", label: "Reduced" },
                { value: "normal", label: "Normal" },
              ]}
            />
            <VisibilityControl
              label="AI-generated content"
              hint="Choose whether AI-assisted posts are hidden, clearly labeled, or treated like anything else."
              value={draft.aiGeneratedContent}
              onChange={(v) => updateDraft({ aiGeneratedContent: v as typeof draft.aiGeneratedContent })}
              options={[
                { value: "hidden", label: "Hidden" },
                { value: "labeled", label: "Labeled" },
                { value: "normal", label: "Normal" },
              ]}
            />
            <VisibilityControl
              label="Shopping content"
              hint="Control how much product and storefront content appears alongside regular posts."
              value={draft.shoppingContent}
              onChange={(v) => updateDraft({ shoppingContent: v as typeof draft.shoppingContent })}
              options={[
                { value: "hidden", label: "Hidden" },
                { value: "reduced", label: "Reduced" },
                { value: "normal", label: "Normal" },
              ]}
            />
          </section>

          <p className="text-xs text-fg-subtle border-t border-border pt-4">
            Interested in: {interests.slice(0, 4).map((i) => i.label).join(", ")} — manage full
            interests in Discover.
          </p>
        </div>

        <aside className="min-w-0">
          <LivePreview settings={draft} />
        </aside>
      </div>

      <div className="fixed bottom-20 left-0 right-0 md:hidden flex items-center justify-center gap-2 px-4 z-30">
        <div className="flex items-center gap-2 bg-bg-elevated border border-border rounded-full p-1.5 shadow-xl w-full max-w-sm">
          <Button variant="outline" size="sm" className="flex-1" onClick={reset}>
            <RotateCcw size={14} /> Reset
          </Button>
          <Button size="sm" className="flex-1" onClick={save} disabled={!hasUnsavedChanges}>
            <Check size={14} /> Save
          </Button>
        </div>
      </div>
    </div>
  );
}
