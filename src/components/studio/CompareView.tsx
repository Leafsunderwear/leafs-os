"use client";
import { useState } from "react";

export function CompareSlider({ before, after }: { before: string; after: string }) {
  const [x, setX] = useState(50);
  return (
    <div className="compare">
      { }
      <img src={before} alt="Original" />
      { }
      <img src={after} alt="Edited" className="after" style={{ clipPath: `inset(0 0 0 ${x}%)` }} />
      <div className="handle" style={{ left: `${x}%` }} />
      <span className="compare-tag" style={{ left: 10 }}>Before</span>
      <span className="compare-tag" style={{ right: 10 }}>After</span>
      <input type="range" min={0} max={100} value={x} onChange={(e) => setX(Number(e.target.value))} aria-label="Before/after slider" />
    </div>
  );
}

export function SideBySide({ before, after }: { before: string; after: string }) {
  return (
    <div className="side">
      <figure>
        { }
        <img src={before} alt="Original" />
        <figcaption className="muted small">Before</figcaption>
      </figure>
      <figure>
        { }
        <img src={after} alt="Edited" />
        <figcaption className="muted small">After</figcaption>
      </figure>
    </div>
  );
}
