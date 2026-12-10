import React, { useState } from "react";

/**
 * React Bits `Dock` — spring-magnified floating navigation dock.
 */
export function Dock({ items, activeId, onSelect }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  return (
    <nav className="rb-dock-outer" aria-label="Engineering Discipline Dock">
      <div className="rb-dock-panel" onMouseLeave={() => setHoveredIdx(null)}>
        {items.map((item, idx) => {
          const dist = hoveredIdx === null ? 99 : Math.abs(hoveredIdx - idx);
          const scale = dist === 0 ? 1.24 : dist === 1 ? 1.1 : 1.0;
          const isActive = item.id === activeId;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onClick={() => onSelect(item.id)}
              className={`rb-dock-item ${isActive ? "is-active" : ""}`}
              style={{ transform: `scale(${scale}) translateY(${dist === 0 ? -5 : 0}px)` }}
              aria-pressed={isActive}
              aria-label={item.label}
            >
              <Icon size={18} aria-hidden="true" />
              <span className="rb-dock-tooltip">{item.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
