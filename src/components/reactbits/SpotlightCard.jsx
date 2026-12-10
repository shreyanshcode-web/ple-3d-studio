import React, { useRef } from "react";

/**
 * React Bits `SpotlightCard` — interactive cursor-tracked spotlight card.
 */
export function SpotlightCard({
  children,
  className = "",
  spotlightColor = "rgba(56, 189, 248, 0.22)",
  onClick,
  selected = false,
  ...rest
}) {
  const divRef = useRef(null);

  const handleMouseMove = (e) => {
    const el = divRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
    el.style.setProperty("--spotlight-color", spotlightColor);
  };

  return (
    <div
      ref={divRef}
      onMouseMove={handleMouseMove}
      onClick={onClick}
      className={`rb-spotlight-card ${selected ? "is-selected" : ""} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
