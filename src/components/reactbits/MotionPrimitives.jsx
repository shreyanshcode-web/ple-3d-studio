import React, { useEffect, useState } from "react";

/**
 * React Bits `BlurText` — word-by-word blur-to-focus headline animation.
 */
export function BlurText({ text, delay = 65, className = "" }) {
  const words = String(text).split(" ");
  return (
    <span className={`rb-blur-text ${className}`}>
      {words.map((w, i) => (
        <span
          key={`${w}-${i}`}
          className="rb-blur-word"
          style={{ animationDelay: `${i * delay}ms` }}
        >
          {w}
          {i < words.length - 1 ? "\u00A0" : ""}
        </span>
      ))}
    </span>
  );
}

/**
 * React Bits `CountUp` — smooth animated numerical counter.
 */
export function CountUp({ to, duration = 650, decimals = 0, suffix = "" }) {
  const [val, setVal] = useState(to);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setVal(to);
      return;
    }
    const start = performance.now();
    const from = 0;
    let raf;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(from + (to - from) * eased);
      if (t < 1) raf = requestAnimationFrame(step);
      else setVal(to);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, duration]);

  return (
    <span>
      {Number(val).toFixed(decimals)}
      {suffix}
    </span>
  );
}

/**
 * React Bits `StarBorder` — animated luminous border CTA wrapper.
 */
export function StarBorder({
  as: Component = "button",
  className = "",
  color = "#38bdf8",
  speed = "5s",
  children,
  ...rest
}) {
  return (
    <Component
      className={`rb-star-border ${className}`}
      style={{ "--star-color": color, "--star-speed": speed }}
      {...rest}
    >
      <span className="rb-star-gradient-bottom" aria-hidden="true" />
      <span className="rb-star-gradient-top" aria-hidden="true" />
      <span className="rb-star-inner">{children}</span>
    </Component>
  );
}
