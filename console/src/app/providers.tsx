"use client";
import { Provider } from "jotai";
import { Toaster } from "react-hot-toast";
import { GlobalDrawer, GlobalModal } from "@/layouts/views";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Provider>
      {children}
      <GlobalDrawer />
      <GlobalModal />
      <Toaster position="top-center" toastOptions={{ duration: 3000, className: "text-sm" }} />
    </Provider>
  );
}
