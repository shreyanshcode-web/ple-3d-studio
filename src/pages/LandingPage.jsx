import React from "react";
import {
  Activity,
  ArrowRight,
  Box,
  Cpu,
  Database,
  Gauge,
  Lock,
  Moon,
  Network,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Sun,
  Waves,
  Wind,
} from "lucide-react";
import { DisciplineIsoSvg, PLE_DISCIPLINES } from "../components/DisciplineBlueprints.jsx";
import { DecryptedText } from "../components/reactbits/DecryptedText.jsx";
import { BlurText, CountUp, StarBorder } from "../components/reactbits/MotionPrimitives.jsx";
import { SpotlightCard } from "../components/reactbits/SpotlightCard.jsx";
import { Squares } from "../components/reactbits/Squares.jsx";

const ARCHITECTURE_PILLARS = [
  {
    icon: Network,
    title: "Bitemporal Graph Memory",
    metric: "InsightForge + Panorama",
    desc: "Adapted from Zep/GraphRAG: tracks valid_at/invalid_at across drawing addenda so agents never cite superseded parameters.",
  },
  {
    icon: Database,
    title: "Redis L1 + SQLite WAL L2",
    metric: "Sub-ms Hot Cache",
    desc: "Thread-safe dual-tier encrypted cache with TTL-LRU standalone fallback and durable WAL persistence.",
  },
  {
    icon: Lock,
    title: "AES-256-GCM + Merkle Audit",
    metric: "HKDF-SHA512 Keyed",
    desc: "AEAD encrypted graph & cache payloads paired with HMAC-SHA256 hash-chained audit logs and sandbox guards.",
  },
  {
    icon: Box,
    title: "Full Blender BMesh Kernel",
    metric: "Gears / I-Beams / Deform",
    desc: "Wide-flange I-beams, involute gears, helical springs, cooling towers, space trusses, Array/Radial/Mirror, Taper/Twist/Bevel.",
  },
  {
    icon: Activity,
    title: "Unreal Chaos + NVIDIA PhysX",
    metric: "TGS + XPBD + Break Joints",
    desc: "8-iteration Temporal Gauss-Seidel solver, breakable seismic isolators, particle FX, Lumen IBL + Soft Shadows & DLSS render scaling.",
  },
  {
    icon: Gauge,
    title: "AMD FidelityFX CAS + Sculta",
    metric: "Spatial Hash + RCAS + GLB",
    desc: "AMD Spatial Hash broadphase culling, GLSL RCAS contrast sharpening, CAE Stress Heatmap & strict Sculta .STEP/.GLB export.",
  },
];

export function LandingPage({
  snapshot,
  paused,
  onTogglePaused,
  theme,
  onToggleTheme,
  onEnterStudio,
}) {
  const st = snapshot?.state || {};
  const gs = snapshot?.graph?.stats || { total_nodes: 7, active_edges: 6, superseded_edges: 1 };
  const auditStats = st.audit_status || { valid: true, verified_count: 12 };

  return (
    <div className={`landing-root theme-${theme}`}>
      {!paused && (
        <Squares
          direction="diagonal"
          speed={0.25}
          squareSize={48}
          borderColor={theme === "light" ? "rgba(15, 23, 42, 0.05)" : "rgba(148, 163, 184, 0.08)"}
          hoverFillColor={theme === "light" ? "rgba(37, 99, 235, 0.06)" : "rgba(56, 189, 248, 0.09)"}
        />
      )}

      <div className="landing-shell">
        <header className="topbar">
          <div className="brand">
            <span className="brand-badge" aria-hidden="true">PLE</span>
            <div>
              <h1 style={{ fontSize: "15px", margin: 0 }}>PLE 3D Studio &amp; Harness Platform</h1>
              <p className="subtitle">Google Physical-Engineering&apos;s Last Exam · Blender BMesh + Unreal Chaos + NVIDIA/AMD Engine</p>
            </div>
          </div>

          <div className="header-controls">
            <span className={`pill ${snapshot?.live ? "pill-ok" : ""}`}>
              <Cpu size={13} aria-hidden="true" />
              <DecryptedText text={snapshot?.live ? "Harness Connected" : "Standalone Simulation Ready"} />
            </span>

            <button
              type="button"
              className="tab-btn"
              onClick={onTogglePaused}
              aria-label={paused ? "Resume background motion" : "Pause background motion"}
            >
              {paused ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
              <span>{paused ? "Play Motion" : "Pause Motion"}</span>
            </button>

            <button
              type="button"
              className="tab-btn"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            >
              {theme === "light" ? <Moon size={13} aria-hidden="true" /> : <Sun size={13} aria-hidden="true" />}
              <span>{theme === "light" ? "Dark" : "Light"}</span>
            </button>

            <StarBorder as="button" type="button" onClick={() => onEnterStudio("mechanical")}>
              <span>Launch 3D Plane</span>
              <ArrowRight size={14} aria-hidden="true" />
            </StarBorder>
          </div>
        </header>

        {/* Hero Section */}
        <section className="hero-card">
          <div className="hero-copy">
            <span className="eyebrow">85 Long-Horizon Engineering Tasks · Stage 2 Container Ready</span>
            <h2 className="hero-title">
              <BlurText text="Design, Simulate Physics & Stamp Real-World Infrastructure." delay={45} />
            </h2>
            <p className="hero-lead">
              Pair autonomous frontier models with bitemporal Graph Memory, encrypted Redis/SQLite caching,
              clean-room Blender BMesh procedural modeling, Unreal Chaos + NVIDIA PhysX/DLSS + AMD FidelityFX RCAS
              physics simulation across Earth, ASCE 7 Seismic Shake Tables, Flood Basins, and Wind Tunnels.
            </p>
            <div className="hero-cta-row">
              <StarBorder as="button" type="button" onClick={() => onEnterStudio("mechanical")}>
                <Box size={15} aria-hidden="true" />
                <span>Enter 3D Model &amp; Physics Plane</span>
                <ArrowRight size={15} aria-hidden="true" />
              </StarBorder>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onEnterStudio("mechanical", "testbench")}
              >
                <Waves size={15} aria-hidden="true" />
                <span>Chaos &amp; Flood Bench</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onEnterStudio("mechanical", "pendulum")}
              >
                <Activity size={15} aria-hidden="true" />
                <span>Pendulum 6-DOF Demo</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onEnterStudio("graph")}
              >
                <Network size={15} aria-hidden="true" />
                <span>3D Graph Memory</span>
              </button>
            </div>
          </div>

          <div className="hero-metrics">
            <div className="hero-metric-tile">
              <span className="metric-num"><CountUp to={85} /></span>
              <span className="metric-lbl">PLE Benchmark Tasks (29 Dev / 56 Test)</span>
            </div>
            <div className="hero-metric-tile">
              <span className="metric-num"><CountUp to={11} /></span>
              <span className="metric-lbl">Google Sponsored Models + Universal CLI</span>
            </div>
            <div className="hero-metric-tile">
              <span className="metric-num">6-DOF</span>
              <span className="metric-lbl">cannon-es + Unreal Chaos + NVIDIA PhysX + AMD</span>
            </div>
            <div className="hero-metric-tile">
              <span className="metric-num">
                <ShieldCheck size={20} style={{ verticalAlign: "middle", marginRight: 6 }} />
                {auditStats.valid ? "Merkle OK" : "Warn"}
              </span>
              <span className="metric-lbl">
                {gs.total_nodes} Graph Nodes · {auditStats.verified_count || 0} Signed Audit Entries
              </span>
            </div>
          </div>
        </section>

        {/* 4 PLE Engineering Disciplines Bento Grid */}
        <section aria-labelledby="disciplines-heading">
          <div className="section-head">
            <h2 id="disciplines-heading">Select a PLE Discipline to Open Directly in the 3D Plane</h2>
            <p className="subtitle">Click any discipline blueprint to initialize its Blender BMesh bay, clash checker, and Chaos physics testbench.</p>
          </div>

          <div className="bento-grid">
            {PLE_DISCIPLINES.map((item) => (
              <SpotlightCard
                key={item.id}
                spotlightColor={item.spotlight}
                className="bento-card"
                onClick={() => onEnterStudio(item.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onEnterStudio(item.id);
                  }
                }}
                aria-label={`Open ${item.badge} in 3D Simulation Plane`}
              >
                <div className="bento-iso">
                  <DisciplineIsoSvg discipline={item.id} />
                </div>
                <div className="bento-copy">
                  <span className="discipline-pill">{item.badge}</span>
                  <h3 className="bento-title">{item.title}</h3>
                  <div className="bento-spec-box">
                    <strong>{item.subtitle}</strong>
                    <p>
                      {item.fileCount} input files · {item.summary}
                    </p>
                  </div>
                </div>
              </SpotlightCard>
            ))}
          </div>
        </section>

        {/* Clean-room Architecture Highlights */}
        <section aria-labelledby="arch-heading">
          <div className="section-head">
            <h2 id="arch-heading">Separated Agent Harness &amp; Simulation Architecture</h2>
            <p className="subtitle">Blender (.blend/.fbx/.dae/.py) &amp; Unreal Engine (.t3d/.udatasmith/.usd/.uasset) I/O, Unreal Chaos + NVIDIA PhysX/DLSS &amp; AMD RCAS physics.</p>
          </div>
          <div className="pillars-grid">
            {ARCHITECTURE_PILLARS.map((p) => {
              const Icon = p.icon;
              return (
                <article key={p.title} className="pillar-card">
                  <div className="pillar-head">
                    <span className="pillar-icon"><Icon size={17} aria-hidden="true" /></span>
                    <span className="pillar-metric">{p.metric}</span>
                  </div>
                  <h3>{p.title}</h3>
                  <p>{p.desc}</p>
                </article>
              );
            })}
          </div>
        </section>

        <footer className="landing-footer">
          <div className="env-badges">
            <span className="pill"><Wind size={13} aria-hidden="true" /> 22 m/s Wind Tunnel + Streamlines</span>
            <span className="pill"><Waves size={13} aria-hidden="true" /> Flood Buoyancy + Splash Particles</span>
            <span className="pill"><Activity size={13} aria-hidden="true" /> ASCE 7 Seismic + Spring Isolators</span>
          </div>
          <button type="button" className="btn-primary" onClick={() => onEnterStudio("mechanical")}>
            Launch 3D Simulation Plane →
          </button>
        </footer>
      </div>
    </div>
  );
}
