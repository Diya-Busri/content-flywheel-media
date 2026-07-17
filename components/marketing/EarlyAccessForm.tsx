"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function EarlyAccessForm() {
  const [submitted, setSubmitted] = useState(false);

  if (submitted) {
    return (
      <div className="flex items-center justify-center gap-2 mt-8 text-sm text-accent font-medium">
        <Check size={16} /> You&apos;re on the list — this is a prototype, so nothing was sent.
      </div>
    );
  }

  return (
    <form
      className="flex flex-col sm:flex-row gap-3 mt-8 max-w-md mx-auto"
      onSubmit={(e) => {
        e.preventDefault();
        setSubmitted(true);
      }}
    >
      <label htmlFor="early-access-email" className="sr-only">
        Email address
      </label>
      <input
        id="early-access-email"
        type="email"
        required
        placeholder="you@example.com"
        className="flex-1 rounded-full border border-border bg-surface px-4 py-3 text-sm placeholder:text-fg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
      <Button type="submit">Join early access</Button>
    </form>
  );
}
