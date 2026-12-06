"use client";

import { useEffect, useState } from "react";
import styles from "./agent-loading.module.css";

// Local CSS implementation of beUI's Thinking Shimmer / Agent Progress patterns.
// https://beui.dev/components/agents/loading-states
export function ActivityGlyph({ paused = false }: { paused?: boolean }) {
  return <span className={styles.glyph} data-paused={paused} aria-hidden="true">
    {Array.from({ length: 9 }, (_, index) => <i key={index} style={{ animationDelay: `${index * 140}ms` }} />)}
  </span>;
}

export function AgentProgress({ label, startedAt, paused = false }: { label: string; startedAt?: string; paused?: boolean }) {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    setSeconds(null);
    if (!startedAt || paused) return;
    const start = Date.parse(startedAt);
    if (!Number.isFinite(start)) return;
    const tick = () => setSeconds(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startedAt, paused]);
  return <div className={styles.progress} data-paused={paused}>
    <ActivityGlyph paused={paused} />
    <span className={styles.shimmer} role="status">{paused ? "Waiting to reconnect…" : label}</span>
    {seconds !== null && !paused && <span className={styles.timer} aria-label="Time since request" title="Time since this request was saved">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>}
  </div>;
}
