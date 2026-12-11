"use client";

import React, { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/auth-context";
import { ThemeProvider, useTheme } from "@/context/theme-context";

function ThemedToaster() {
  const { theme } = useTheme();
  return (
    <Toaster
      position="bottom-right"
      theme={theme}
      toastOptions={{
        style: {
          background: "var(--glass-elevated)",
          color: "var(--ink-primary)",
          border: "1px solid var(--border-glass-strong)",
          borderRadius: "12px",
          backdropFilter: "blur(18px) saturate(140%)",
          boxShadow: "var(--shadow-elevated)",
          fontFamily: "var(--font-plus-jakarta-sans), sans-serif",
          fontSize: "13px",
        },
        classNames: {
          success:
            "!border-[var(--status-ok)] !bg-[var(--glass-elevated)] !text-[var(--ink-primary)]",
          error:
            "!border-[var(--status-danger)] !bg-[var(--glass-elevated)] !text-[var(--ink-primary)]",
          warning:
            "!border-[var(--status-warn)] !bg-[var(--glass-elevated)] !text-[var(--ink-primary)]",
        },
      }}
    />
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          {children}
          <ThemedToaster />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
