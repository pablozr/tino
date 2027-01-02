import "./app/zod-jitless.ts";
import "@fontsource-variable/inter";
import "./ui/tokens.css";
import "./ui/global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.tsx";
import { ErrorBoundary } from "./app/ErrorBoundary.tsx";
import { startTheme } from "./appearance/theme.ts";
import { LanguageProvider } from "./language/LanguageProvider.tsx";

// A API do Tino é local. A falta de internet não deve pausar a leitura nem a gravação dos estudos.
const queryClient = new QueryClient({
  defaultOptions: {
    // Quem já esperou o limite da leitura não espera de novo: o erro aparece e a pessoa decide tentar.
    queries: { staleTime: Infinity, retry: (failures, error) => failures < 1 && error.name !== "TimeoutError", networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});

startTheme();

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
