import React from "react";

/**
 * React Bits `BlurText` — word-by-word blur-to-focus headline animation.
 */
export function BlurText({ text, delay = 12, className = "" }) {
  const words = String(text).split(" ");
  return (
    <span className={`rb-blur-text ${className}`}>
      {words.map((w, i) => (
        <span
          key={`${w}-${i}`}
          className="rb-blur-word"
          style={{ animationDelay: `${Math.min(i * delay, 120)}ms` }}
        >
          {w}
          {i < words.length - 1 ? "\u00A0" : ""}
        </span>
      ))}
    </span>
  );
}

/**
 * React Bits `CountUp` — accessible benchmark metric badge (always accurate on first frame).
 */
export function CountUp({ to, decimals = 0, suffix = "" }) {
  return (
    <span className="rb-blur-word">
      {Number(to).toFixed(decimals)}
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
