let active: { cancel: (complete: boolean) => void } | undefined;

export function cancelThemeTransition() {
  active?.cancel(false);
}

/** Only explicit theme changes animate; storage and hydration remain immediate. */
export function transitionTheme(apply: () => void) {
  if (active) {
    cancelThemeTransition();
    apply();
    return;
  }

  if (
    !document.startViewTransition ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    apply();
    return;
  }

  let applied = false;
  let cancelled = false;
  let transition: ViewTransition | undefined;
  const commit = () => {
    if (applied || cancelled) return;
    applied = true;
    apply();
  };
  const cleanup = () => {
    if (active !== current) return;
    document.documentElement.removeAttribute("data-theme-transition");
    window.removeEventListener("resize", finish);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    active = undefined;
  };
  const current = {
    cancel(complete: boolean) {
      if (complete) commit();
      cancelled = true;
      transition?.skipTransition();
      cleanup();
    },
  };
  const finish = () => current.cancel(true);
  const onVisibilityChange = () => {
    if (document.hidden) finish();
  };

  active = current;
  document.documentElement.setAttribute("data-theme-transition", "");
  window.addEventListener("resize", finish);
  document.addEventListener("visibilitychange", onVisibilityChange);

  try {
    transition = document.startViewTransition(commit);
    void transition.ready.catch(finish);
    void transition.finished.then(() => {
      commit();
      cleanup();
    }, finish);
  } catch {
    finish();
  }
}
