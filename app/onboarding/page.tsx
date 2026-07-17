"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Video, Image as ImageIcon, Layers, Type, PartyPopper } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Avatar } from "@/components/ui/Avatar";
import { Slider } from "@/components/ui/Slider";
import { interests, usersById, suggestedAccountIds } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { useFeedStudio } from "@/lib/feed-studio-context";

const steps = ["Welcome", "Interests", "Formats", "Feed balance", "Accounts", "Done"] as const;

const formats = [
  { id: "video", label: "Short videos", icon: Video },
  { id: "photo", label: "Photos", icon: ImageIcon },
  { id: "carousel", label: "Carousels", icon: Layers },
  { id: "text", label: "Text posts", icon: Type },
];

export default function OnboardingPage() {
  const router = useRouter();
  const { updateDraft, save } = useFeedStudio();
  const [step, setStep] = useState(0);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(["i-tech", "i-food", "i-art"]);
  const [selectedFormats, setSelectedFormats] = useState<string[]>(["video", "photo"]);
  const [discoveryBalance, setDiscoveryBalance] = useState(50);
  const [followedIds, setFollowedIds] = useState<string[]>([]);

  const isLast = step === steps.length - 1;

  function toggle(list: string[], setList: (v: string[]) => void, id: string) {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  function finish() {
    updateDraft({ friendsVsDiscovery: discoveryBalance, followingVsNew: discoveryBalance });
    save();
    setStep(steps.length - 1);
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="flex items-center justify-between px-4 md:px-6 py-4 border-b border-border">
        <Logo className="text-base" />
        {!isLast && (
          <Link href="/feed" className="text-sm text-fg-subtle hover:text-fg">
            Skip
          </Link>
        )}
      </header>

      {!isLast && (
        <div className="flex gap-1.5 px-4 md:px-6 pt-5">
          {steps.slice(0, -1).map((s, idx) => (
            <div
              key={s}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors",
                idx <= step ? "bg-accent" : "bg-surface-2",
              )}
            />
          ))}
        </div>
      )}

      <main className="flex-1 flex flex-col max-w-xl w-full mx-auto px-4 md:px-6 py-10">
        {step === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center text-center animate-fade-up">
            <div className="h-16 w-16 rounded-full bg-accent/10 text-accent flex items-center justify-center mb-6">
              <span className="text-2xl font-extrabold">F</span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight mb-3">Welcome to Feed Forward</h1>
            <p className="text-fg-muted max-w-sm leading-relaxed">
              A few quick questions to set up your feed. You can change any of this later in Feed
              Studio.
            </p>
          </div>
        )}

        {step === 1 && (
          <div className="animate-fade-up">
            <h1 className="text-2xl font-extrabold tracking-tight mb-2">What are you into?</h1>
            <p className="text-fg-muted mb-6">Pick a few — this shapes your starting feed.</p>
            <div className="flex flex-wrap gap-2.5">
              {interests.map((interest) => (
                <Chip
                  key={interest.id}
                  active={selectedInterests.includes(interest.id)}
                  onClick={() => toggle(selectedInterests, setSelectedInterests, interest.id)}
                >
                  <span aria-hidden>{interest.emoji}</span> {interest.label}
                </Chip>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="animate-fade-up">
            <h1 className="text-2xl font-extrabold tracking-tight mb-2">
              What do you like watching or reading?
            </h1>
            <p className="text-fg-muted mb-6">Select the formats you want to see more of.</p>
            <div className="grid grid-cols-2 gap-3">
              {formats.map(({ id, label, icon: Icon }) => {
                const active = selectedFormats.includes(id);
                return (
                  <button
                    key={id}
                    onClick={() => toggle(selectedFormats, setSelectedFormats, id)}
                    aria-pressed={active}
                    className={cn(
                      "flex flex-col items-start gap-3 rounded-lg border p-5 text-left transition-colors",
                      active ? "border-accent bg-accent/10" : "border-border bg-surface hover:border-border-strong",
                    )}
                  >
                    <Icon size={22} className={active ? "text-accent" : "text-fg-muted"} />
                    <span className="font-semibold text-sm">{label}</span>
                    {active && <Check size={14} className="text-accent" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="animate-fade-up">
            <h1 className="text-2xl font-extrabold tracking-tight mb-2">Set your starting balance</h1>
            <p className="text-fg-muted mb-8">
              This is the first control in Feed Studio — you can fine-tune everything else later.
            </p>
            <Slider
              label="Friends and following vs. discovery"
              hint="Start closer to people you know, or open things up to new creators right away."
              value={discoveryBalance}
              onChange={setDiscoveryBalance}
              leftLabel="Friends first"
              rightLabel="Discover more"
            />
          </div>
        )}

        {step === 4 && (
          <div className="animate-fade-up">
            <h1 className="text-2xl font-extrabold tracking-tight mb-2">A few accounts to start</h1>
            <p className="text-fg-muted mb-6">Follow anyone who catches your eye. You can skip this too.</p>
            <div className="flex flex-col gap-3">
              {suggestedAccountIds.map((id) => {
                const user = usersById[id];
                const isFollowed = followedIds.includes(id);
                return (
                  <div
                    key={id}
                    className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3"
                  >
                    <Avatar user={user} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm truncate">{user.displayName}</p>
                      <p className="text-xs text-fg-subtle truncate">{user.bio}</p>
                    </div>
                    <Button
                      size="sm"
                      variant={isFollowed ? "secondary" : "primary"}
                      onClick={() => toggle(followedIds, setFollowedIds, id)}
                    >
                      {isFollowed ? "Following" : "Follow"}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {isLast && (
          <div className="flex-1 flex flex-col items-center justify-center text-center animate-fade-up">
            <div className="h-16 w-16 rounded-full bg-accent/10 text-accent flex items-center justify-center mb-6">
              <PartyPopper size={28} />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight mb-3">You&apos;re all set</h1>
            <p className="text-fg-muted max-w-sm leading-relaxed mb-8">
              Your feed is ready, and your Feed Studio settings are saved. You can adjust anything,
              anytime.
            </p>
            <div className="flex gap-3">
              <Button onClick={() => router.push("/feed")}>
                Go to your feed <ArrowRight size={16} />
              </Button>
              <Button variant="secondary" onClick={() => router.push("/feed-studio")}>
                Open Feed Studio
              </Button>
            </div>
          </div>
        )}

        {!isLast && (
          <div className="flex items-center justify-between mt-10 pt-6 border-t border-border">
            <Button
              variant="ghost"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
            >
              <ArrowLeft size={16} /> Back
            </Button>
            <Button onClick={() => (step === steps.length - 2 ? finish() : setStep((s) => s + 1))}>
              {step === steps.length - 2 ? "Finish" : "Continue"} <ArrowRight size={16} />
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
