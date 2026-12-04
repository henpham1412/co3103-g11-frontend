import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";

import AppProviders from "./app/providers";
import { router } from "./app/router";

import "antd/dist/reset.css";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-mono";
import "./styles/global.css";
import "./styles/polish.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
);
