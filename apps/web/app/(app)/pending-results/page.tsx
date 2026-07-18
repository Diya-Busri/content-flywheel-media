"use client";

import Link from "next/link";
import { ArrowLeft, Vote, TrendingUp, PenLine, Award, CheckCircle2 } from "lucide-react";
import { PendingResultCard } from "@/components/interactive/PendingResultCard";
import { useInteractive } from "@/lib/interactive-context";
import { buildPendingResults } from "@/lib/interactive-engine";

const sections = [
  {
    key: "votesAwaitingOutcome" as const,
    title: "Votes awaiting outcomes",
    icon: Vote,
    empty: "No open votes right now.",
  },
  {
    key: "predictionsAwaitingResults" as const,
    title: "Predictions awaiting results",
    icon: TrendingUp,
    empty: "No pending predictions.",
  },
  {
    key: "continuedStories" as const,
    title: "Stories you helped continue",
    icon: PenLine,
    empty: "You haven't joined a Continue post yet.",
  },
  {
    key: "selectedContributions" as const,
    title: "Selected contributions",
    icon: Award,
    empty: "None of your ideas have been picked yet.",
  },
  {
    key: "completedOutcomes" as const,
    title: "Completed outcomes",
    icon: CheckCircle2,
    empty: "Nothing resolved yet.",
  },
];

export default function PendingResultsPage() {
  const { posts, participation } = useInteractive();
  const groups = buildPendingResults(posts, participation);

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <Link href="/feed" className="mb-4 inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft size={15} /> Back to feed
      </Link>
      <h1 className="mb-1 text-2xl font-extrabold tracking-tight">Pending Results</h1>
      <p className="mb-8 text-sm text-fg-muted">
        Everything you&apos;ve voted on, predicted, or helped continue — and what happened.
      </p>

      <div className="flex flex-col gap-8">
        {sections.map(({ key, title, icon: Icon, empty }) => {
          const items = groups[key];
          return (
            <section key={key}>
              <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
                <Icon size={13} className="text-accent" />
                {title}
                {items.length > 0 && <span className="font-normal normal-case text-fg-subtle">· {items.length}</span>}
              </h2>
              {items.length === 0 ? (
                <p className="text-sm text-fg-subtle">{empty}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {items.map((post) => (
                    <PendingResultCard key={post.id} post={post} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
