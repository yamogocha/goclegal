"use client";

import { useEffect, useRef } from "react";
import posthog from "posthog-js";
import { SessionProvider, useSession } from "next-auth/react";

// Ties the PostHog person to the signed-in admin: identify once when the session is known, reset on sign-out.
function PostHogIdentity() {
  const { data: session, status } = useSession();
  const identifiedId = useRef<string | null>(null);
  const userId = session?.user?.id;
  const email = session?.user?.email;
  const name = session?.user?.name;

  useEffect(() => {
    if (!posthog.__loaded) return;

    if (status === "authenticated" && userId) {
      if (identifiedId.current === userId) return;
      if (identifiedId.current) posthog.reset();
      posthog.identify(userId, {
        ...(email ? { email } : {}),
        ...(name ? { name } : {}),
      });
      identifiedId.current = userId;
    } else if (status === "unauthenticated" && identifiedId.current) {
      posthog.reset();
      identifiedId.current = null;
    }
  }, [status, userId, email, name]);

  return null;
}

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <PostHogIdentity />
      {children}
    </SessionProvider>
  );
}
