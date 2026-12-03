"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { buttonStyles } from "@/components/button-styles";

// Re-runs the current route's server components, so a failed load fetches again.
export function RetryButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      onClick={() => startTransition(() => router.refresh())}
      disabled={pending}
      className={buttonStyles.secondary}
    >
      {pending ? "Trying again…" : "Try again"}
    </button>
  );
}
