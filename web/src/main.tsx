import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "./api/createClient";
import type { ApiClient } from "./types";
import { Shell } from "./ui/Shell";
import { App } from "./ui/App";
import "./ui/styles.css";
import "./ui/press.css";

function Root() {
  const [client, setClient] = useState<ApiClient | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void createClient().then(setClient).catch(() => setFailed(true));
  }, []);
  if (failed) return <Shell page="home"><p role="alert">The desk could not start. Refresh the page.</p></Shell>;
  return <App client={client} />;
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<StrictMode><Root /></StrictMode>);
