// Amdavad Heritage Trails — app entry.
// Bundles fonts locally (no external font services) so offline rendering works.
import "@fontsource/fraunces";
import "@fontsource/fraunces/600.css";
import "@fontsource/fraunces/700.css";
import "@fontsource/inter";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/noto-sans-gujarati";
import "@fontsource/noto-sans-gujarati/500.css";
import "@fontsource/noto-sans-gujarati/700.css";

import { registerSW } from "virtual:pwa-register";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { LanguageProvider } from "./i18n";
import App from "./App";
import "./styles/theme.css";

// Register the service worker (auto-update) for the offline app shell.
registerSW({ immediate: true });

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LanguageProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </LanguageProvider>
  </React.StrictMode>,
);