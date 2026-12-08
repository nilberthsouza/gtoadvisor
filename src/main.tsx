import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { getDatabaseStatus } from "./database/client";
import "./styles/base.css";

const loadStatus = () => getDatabaseStatus();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App loadStatus={loadStatus} />
  </StrictMode>,
);
