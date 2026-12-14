import React, { useCallback, useEffect, useState } from "react";
import { TelemetryClient } from "./api/telemetryClient.js";
import { LandingPage } from "./pages/LandingPage.jsx";
import { SimulationPlane } from "./pages/SimulationPlane.jsx";

const client = new TelemetryClient();

function parseRoute() {
  const h = window.location.hash || "";
  if (h.startsWith("#/studio")) {
    const [, query] = h.split("?");
    const params = new URLSearchParams(query || "");
    return {
      page: "studio",
      discipline: params.get("discipline") || "mechanical",
      preset: params.get("preset") || "",
    };
  }
  const sp = new URLSearchParams(window.location.search || "");
  if (sp.get("page") === "studio") {
    return {
      page: "studio",
      discipline: sp.get("discipline") || "mechanical",
      preset: sp.get("preset") || "",
    };
  }
  return { page: "landing", discipline: "mechanical", preset: "" };
}

export default function App() {
  const [route, setRoute] = useState(parseRoute);
  const [snapshot, setSnapshot] = useState(null);
  const [paused, setPaused] = useState(false);
  const [theme, setTheme] = useState("dark");

  const syncTelemetry = useCallback(async () => {
    const snap = await client.fetchSnapshot();
    setSnapshot(snap);
  }, []);

  useEffect(() => {
    syncTelemetry();
  }, [syncTelemetry]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const onHashChange = () => setRoute(parseRoute());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const enterStudio = (discipline = "mechanical", preset = "") => {
    const qs = new URLSearchParams();
    if (discipline) qs.set("discipline", discipline);
    if (preset) qs.set("preset", preset);
    window.location.hash = `#/studio?${qs.toString()}`;
  };

  const backToLanding = () => {
    window.location.hash = "";
  };

  if (route.page === "studio") {
    return (
      <SimulationPlane
        key={`${route.discipline}:${route.preset}`}
        client={client}
        snapshot={snapshot}
        initialDiscipline={route.discipline}
        initialPreset={route.preset}
        paused={paused}
        onTogglePaused={() => setPaused((p) => !p)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        onBackToLanding={backToLanding}
        onSyncTelemetry={syncTelemetry}
      />
    );
  }

  return (
    <LandingPage
      snapshot={snapshot}
      paused={paused}
      onTogglePaused={() => setPaused((p) => !p)}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
      onEnterStudio={enterStudio}
    />
  );
}
