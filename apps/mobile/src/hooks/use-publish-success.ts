import { useCallback, useState } from 'react';

// F3 (Year 1.5 frontend audit) — brief enough to read, short enough not
// to feel like a blocking step between "I published" and "I'm back on
// Home." Not user-configurable; a single shared constant so every
// composer's success moment feels the same length.
const SUCCESS_DISPLAY_MS = 700;

/**
 * F3 (Year 1.5 frontend audit) — the one thing every composer's publish
 * flow was missing: explicit confirmation that publishing actually
 * succeeded, before silently clearing the form and navigating back to
 * Home. Deliberately lives entirely inside the composer's own screen
 * (paired with <PublishSuccessNotice>) rather than as anything on Home
 * itself — Home feed changes are out of scope for this phase.
 *
 * `showSuccess()` is awaited by the caller before it does its own
 * refresh()/router.replace() — see any composer's handlePost for the
 * exact sequencing. Centralised here so the ~700ms timing constant and
 * the state-then-delay pattern exist once, not once per composer.
 */
export function usePublishSuccess() {
  const [isShowingSuccess, setIsShowingSuccess] = useState(false);

  const showSuccess = useCallback(async () => {
    setIsShowingSuccess(true);
    await new Promise((resolve) => setTimeout(resolve, SUCCESS_DISPLAY_MS));
  }, []);

  return { isShowingSuccess, showSuccess };
}
