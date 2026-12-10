import React, { useEffect, useRef } from "react";

/**
 * React Bits `Squares` animated background grid with subtle pointer hover fill
 * and automatic `prefers-reduced-motion` pause support.
 */
export function Squares({
  direction = "diagonal",
  speed = 0.35,
  borderColor = "rgba(148, 163, 184, 0.14)",
  squareSize = 44,
  hoverFillColor = "rgba(56, 189, 248, 0.12)",
  className = "",
}) {
  const canvasRef = useRef(null);
  const gridOffset = useRef({ x: 0, y: 0 });
  const hoveredSquare = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId;

    const resizeCanvas = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    };
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    const drawGrid = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const startX = Math.floor(gridOffset.current.x / squareSize) * squareSize;
      const startY = Math.floor(gridOffset.current.y / squareSize) * squareSize;

      for (let x = startX; x < canvas.width + squareSize; x += squareSize) {
        for (let y = startY; y < canvas.height + squareSize; y += squareSize) {
          const sx = x - (gridOffset.current.x % squareSize);
          const sy = y - (gridOffset.current.y % squareSize);
          if (
            hoveredSquare.current &&
            Math.floor((x - startX) / squareSize) === hoveredSquare.current.x &&
            Math.floor((y - startY) / squareSize) === hoveredSquare.current.y
          ) {
            ctx.fillStyle = hoverFillColor;
            ctx.fillRect(sx, sy, squareSize, squareSize);
          }
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = 1;
          ctx.strokeRect(sx, sy, squareSize, squareSize);
        }
      }
    };

    let lastTick = 0;
    const tick = (now = 0) => {
      if (!reducedMotion) {
        rafId = requestAnimationFrame(tick);
        if (now - lastTick < 48) return; // ~20fps smooth drift without saturating compositor
        lastTick = now;
        const s = Math.max(speed, 0.08);
        if (direction === "diagonal") {
          gridOffset.current.x = (gridOffset.current.x - s + squareSize) % squareSize;
          gridOffset.current.y = (gridOffset.current.y - s + squareSize) % squareSize;
        } else if (direction === "right") {
          gridOffset.current.x = (gridOffset.current.x - s + squareSize) % squareSize;
        }
      }
      drawGrid();
    };

    const onMouseMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const startX = Math.floor(gridOffset.current.x / squareSize) * squareSize;
      const startY = Math.floor(gridOffset.current.y / squareSize) * squareSize;
      hoveredSquare.current = {
        x: Math.floor((mx + (gridOffset.current.x % squareSize) - (startX % squareSize)) / squareSize),
        y: Math.floor((my + (gridOffset.current.y % squareSize) - (startY % squareSize)) / squareSize),
      };
      if (reducedMotion) drawGrid();
    };

    const onMouseLeave = () => {
      hoveredSquare.current = null;
      if (reducedMotion) drawGrid();
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseleave", onMouseLeave);
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resizeCanvas);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseleave", onMouseLeave);
    };
  }, [direction, speed, borderColor, squareSize, hoverFillColor]);

  return <canvas ref={canvasRef} className={`rb-squares-bg ${className}`} aria-hidden="true" />;
}
