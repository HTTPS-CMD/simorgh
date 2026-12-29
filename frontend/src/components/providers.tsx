"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { Direction } from "radix-ui";
import { useState } from "react";
import { Toaster } from "sonner";
import { ApiError } from "@/lib/api/client";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 15_000, refetchOnWindowFocus: true, retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2 },
        },
      }),
  );
  return (
    <Direction.Provider dir="rtl">
      {/* "user": with reduced motion on, movement is dropped everywhere and only fades remain. */}
      <MotionConfig reducedMotion="user"><QueryClientProvider client={client}>{children}</QueryClientProvider></MotionConfig>
      <Toaster position="top-center" dir="rtl" richColors closeButton toastOptions={{ style: { fontFamily: "var(--font-sans)" } }} />
    </Direction.Provider>
  );
}
