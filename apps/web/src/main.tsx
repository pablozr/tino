import "@fontsource-variable/inter";
import "@fontsource-variable/literata/opsz.css";
import "@fontsource-variable/literata/opsz-italic.css";
import "./ui/tokens.css";
import "./ui/global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.tsx";
import { ErrorBoundary } from "./app/ErrorBoundary.tsx";
import { startBackdrop } from "./appearance/backdrop.ts";
import { startTheme } from "./appearance/theme.ts";
import { LanguageProvider } from "./language/LanguageProvider.tsx";

// A API do Tino é local. A falta de internet não deve pausar a leitura nem a gravação dos estudos.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: Infinity, retry: 1, networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});

startTheme();
startBackdrop();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </LanguageProvider>
    </QueryClientProvider>
  </StrictMode>,
);
