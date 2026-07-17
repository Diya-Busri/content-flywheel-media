import Link from "next/link";
import {
  ArrowRight,
  SlidersHorizontal,
  Video,
  Image as ImageIcon,
  Layers,
  Type,
  Users,
  Sparkles,
  ShoppingBag,
  Newspaper,
  Check,
  X,
} from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/Button";
import { PhoneMockup } from "@/components/marketing/PhoneMockup";
import { FeedMockScreen, FeedStudioMockScreen, ProfileMockScreen } from "@/components/marketing/MockScreens";
import { EarlyAccessForm } from "@/components/marketing/EarlyAccessForm";

const contentFormats = [
  { icon: Video, label: "Short videos", desc: "Vertical clips with sound, captions and duets-free simplicity." },
  { icon: ImageIcon, label: "Photos", desc: "Single-image posts for everyday moments." },
  { icon: Layers, label: "Carousels", desc: "Multi-slide posts for stories, tutorials and process shots." },
  { icon: Type, label: "Text posts", desc: "Thoughts, takes and updates without needing a photo." },
];

const controls = [
  "Friends vs. discovery",
  "Following vs. new creators",
  "Chronological vs. recommended",
  "Topic preferences",
  "Smaller creator discovery",
  "Repetitive content reduction",
  "Local content",
  "Political content",
  "AI-generated content",
  "Shopping content",
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-4 md:px-6 py-4">
          <Logo />
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-fg-muted">
            <Link href="/feed-studio" className="hover:text-fg">
              Feed Studio
            </Link>
            <Link href="/discover" className="hover:text-fg">
              Discover
            </Link>
            <Link href="/onboarding" className="hover:text-fg">
              Onboarding
            </Link>
          </nav>
          <Link href="/feed">
            <Button size="sm">Explore the prototype</Button>
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 md:px-6 pt-14 pb-20 md:pt-20 md:pb-28 grid md:grid-cols-2 gap-12 items-center">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 text-accent text-xs font-semibold px-3 py-1.5 mb-6">
              <Sparkles size={13} /> Product prototype
            </span>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-[1.05]">
              Social media that works for you.
            </h1>
            <p className="text-lg text-fg-muted mt-6 max-w-lg leading-relaxed">
              Post what you love, discover new people and decide what deserves your attention.
            </p>
            <div className="flex flex-wrap gap-3 mt-8">
              <Link href="/feed">
                <Button size="lg">
                  Explore the prototype <ArrowRight size={17} />
                </Button>
              </Link>
              <Link href="/feed-studio">
                <Button size="lg" variant="secondary">
                  <SlidersHorizontal size={17} /> See Feed Studio
                </Button>
              </Link>
            </div>
            <p className="text-xs text-fg-subtle mt-6">
              A working prototype — every interaction here runs on local mock data.
            </p>
          </div>
          <div className="flex justify-center gap-6">
            <PhoneMockup className="hidden sm:flex -rotate-3 translate-y-6">
              <FeedStudioMockScreen />
            </PhoneMockup>
            <PhoneMockup className="rotate-2">
              <FeedMockScreen />
            </PhoneMockup>
          </div>
        </section>

        <section className="border-t border-border py-20 px-4 md:px-6">
          <div className="max-w-6xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight max-w-xl">
              One place for everything you&apos;d normally post
            </h2>
            <p className="text-fg-muted mt-3 max-w-lg leading-relaxed">
              Feed Forward isn&apos;t built around one format. Post whatever fits what you&apos;re
              sharing — creators, casual updates, and everything between are equally at home.
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
              {contentFormats.map(({ icon: Icon, label, desc }) => (
                <div key={label} className="rounded-lg border border-border bg-surface p-5">
                  <div className="h-10 w-10 rounded-full bg-accent/10 text-accent flex items-center justify-center mb-4">
                    <Icon size={18} />
                  </div>
                  <p className="font-semibold text-fg mb-1">{label}</p>
                  <p className="text-sm text-fg-muted leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-border py-20 px-4 md:px-6 bg-bg-elevated">
          <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 text-accent text-xs font-semibold uppercase tracking-wide mb-4">
                <SlidersHorizontal size={14} /> Signature feature
              </span>
              <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">
                Meet Feed Studio
              </h2>
              <p className="text-fg-muted mt-3 leading-relaxed max-w-md">
                Most platforms bury feed controls three menus deep, if they offer them at all.
                Feed Studio puts them front and center — a control centre for exactly what shows
                up and why.
              </p>
              <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2.5 mt-8">
                {controls.map((c) => (
                  <div key={c} className="flex items-center gap-2 text-sm text-fg-muted">
                    <Check size={14} className="text-accent shrink-0" />
                    {c}
                  </div>
                ))}
              </div>
              <Link href="/feed-studio" className="inline-block mt-8">
                <Button>
                  Open Feed Studio <ArrowRight size={16} />
                </Button>
              </Link>
            </div>
            <PhoneMockup className="mx-auto">
              <FeedStudioMockScreen />
            </PhoneMockup>
          </div>
        </section>

        <section className="border-t border-border py-20 px-4 md:px-6">
          <div className="max-w-6xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight max-w-xl">
              Hidden algorithm vs. user-directed feed
            </h2>
            <p className="text-fg-muted mt-3 max-w-lg leading-relaxed">
              Most feeds make the choices for you, quietly. Feed Forward puts the same choices in
              your hands.
            </p>
            <div className="grid md:grid-cols-2 gap-4 mt-10">
              <div className="rounded-lg border border-border bg-surface p-6">
                <p className="font-semibold text-fg-muted mb-4">Typical hidden algorithm</p>
                <ul className="flex flex-col gap-3">
                  {[
                    "Ranking signals are invisible",
                    "Controls, if they exist, are buried in settings",
                    "Optimized for time spent, not your stated preferences",
                    "One black-box feed for everyone",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-fg-muted">
                      <X size={15} className="text-danger shrink-0 mt-0.5" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-accent/30 bg-accent/5 p-6">
                <p className="font-semibold text-accent mb-4">Feed Forward</p>
                <ul className="flex flex-col gap-3">
                  {[
                    "Every major ranking lever is visible in Feed Studio",
                    "Controls live on their own dedicated page",
                    "Plain-English explanations of what each change does",
                    "Presets and fine-grained sliders, your choice",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-fg">
                      <Check size={15} className="text-accent shrink-0 mt-0.5" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-border py-20 px-4 md:px-6 bg-bg-elevated">
          <div className="max-w-6xl mx-auto text-center">
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Built mobile-first, from the ground up
            </h2>
            <p className="text-fg-muted mt-3 max-w-lg mx-auto leading-relaxed">
              A quick look at the core screens — feed, Feed Studio and profile.
            </p>
            <div className="flex flex-wrap justify-center gap-8 mt-12">
              <PhoneMockup label="Feed">
                <FeedMockScreen />
              </PhoneMockup>
              <PhoneMockup label="Feed Studio">
                <FeedStudioMockScreen />
              </PhoneMockup>
              <PhoneMockup label="Profile">
                <ProfileMockScreen />
              </PhoneMockup>
            </div>
          </div>
        </section>

        <section className="border-t border-border py-16 px-4 md:px-6">
          <div className="max-w-6xl mx-auto grid sm:grid-cols-3 gap-4">
            <div className="rounded-lg border border-border bg-surface p-6 flex items-start gap-4">
              <Users size={20} className="text-accent shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-fg mb-1">Room for every creator size</p>
                <p className="text-sm text-fg-muted leading-relaxed">
                  Smaller creator boost gives new voices real visibility, not just top accounts.
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface p-6 flex items-start gap-4">
              <Newspaper size={20} className="text-accent shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-fg mb-1">Your call on sensitive topics</p>
                <p className="text-sm text-fg-muted leading-relaxed">
                  Dial political content up, down, or off — same for AI-generated posts.
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface p-6 flex items-start gap-4">
              <ShoppingBag size={20} className="text-accent shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-fg mb-1">Shopping content, on your terms</p>
                <p className="text-sm text-fg-muted leading-relaxed">
                  Keep product posts in the mix or push them out entirely.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-border py-20 px-4 md:px-6">
          <div className="max-w-2xl mx-auto text-center">
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Try the prototype
            </h2>
            <p className="text-fg-muted mt-3 leading-relaxed">
              This build runs entirely on local mock data — explore the feed, tune Feed Studio,
              and click through every screen.
            </p>
            <EarlyAccessForm />
            <p className="text-xs text-fg-subtle mt-4">
              Prototype only — this form doesn&apos;t send data anywhere.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-10 px-4 md:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <Logo />
          <p className="text-xs text-fg-subtle text-center sm:text-right">
            Feed Forward is an original concept prototype built for demonstration purposes.
          </p>
        </div>
      </footer>
    </div>
  );
}
