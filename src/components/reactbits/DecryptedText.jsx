import React, { useEffect, useState } from "react";

const CHARS = "ABCDEF0123456789abcdefxyz#@";

/**
 * React Bits `DecryptedText` — cryptographic hash / telemetry reveal effect.
 */
export function DecryptedText({
  text,
  speed = 24,
  maxIterations = 5,
  className = "",
}) {
  const [display, setDisplay] = useState(text);
  const [hoverTrigger, setHoverTrigger] = useState(0);

  useEffect(() => {
    setDisplay(text);
  }, [text]);

  useEffect(() => {
    if (!hoverTrigger) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setDisplay(text);
      return;
    }
    let iter = 0;
    const timer = setInterval(() => {
      iter += 1;
      const ratio = iter / maxIterations;
      const locked = Math.floor(text.length * ratio);
      const next = text
        .split("")
        .map((ch, idx) => {
          if (ch === " " || ch === ":" || ch === "-" || idx < locked) return ch;
          return CHARS[Math.floor(Math.random() * CHARS.length)];
        })
        .join("");
      setDisplay(next);
      if (iter >= maxIterations) {
        clearInterval(timer);
        setDisplay(text);
      }
    }, speed);
    return () => clearInterval(timer);
  }, [text, speed, maxIterations, hoverTrigger]);

  return (
    <span
      className={`rb-decrypted-text ${className}`}
      onMouseEnter={() => setHoverTrigger((c) => c + 1)}
    >
      {display}
    </span>
  );
}
