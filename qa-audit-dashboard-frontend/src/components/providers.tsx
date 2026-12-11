"use client";

import React, { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/auth-context";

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
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        {children}
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              background: "#F4F0E6",
              color: "#182230",
              border: "1px solid #CFC6B4",
              borderRadius: "6px",
              boxShadow: "none",
              fontFamily: "var(--font-plus-jakarta-sans), sans-serif",
              fontSize: "13px",
            },
            classNames: {
              success: "!border-[#3E6250] !bg-[#DCE8E0] !text-[#182230]",
              error: "!border-[#A63232] !bg-[#F0DADA] !text-[#182230]",
              warning: "!border-[#9A5B13] !bg-[#F3E6CC] !text-[#182230]",
            },
          }}
        />
      </AuthProvider>
    </QueryClientProvider>
  );
}
