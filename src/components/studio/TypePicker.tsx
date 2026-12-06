"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AVAILABILITY_LABEL, CATEGORIES, CREATIVE_TYPES, getCreativeType, type CategoryId, type ProductionMode } from "@/lib/studio/shared/catalog";

export function TypePicker({
  value,
  mode,
  onChange,
  category,
}: {
  value: string;
  mode: ProductionMode;
  onChange: (id: string) => void;
  category?: CategoryId;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const groups = useMemo(() => {
    const s = q.trim().toLowerCase();
    return CATEGORIES.filter((c) => !category || c.id === category || (category === "photo" && c.id === "generation"))
      .map((c) => ({
        c,
        items: CREATIVE_TYPES.filter((t) => t.category === c.id && t.modes.includes(mode) && (!s || t.label.toLowerCase().includes(s) || c.label.toLowerCase().includes(s))),
      }))
      .filter((g) => g.items.length);
  }, [q, mode, category]);
  const cur = getCreativeType(value);
  return (
    <div className="picker" ref={ref}>
      <button type="button" className="picker-btn" onClick={() => setOpen((o) => !o)}>
        <span>{cur ? cur.label : <span className="muted">Select what you want to do…</span>}</span>
        <span className="muted">▾</span>
      </button>
      {open && (
        <div className="picker-pop">
          <input autoFocus className="input" placeholder="Search tasks… e.g. background, hero, resize" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="picker-list">
            {groups.length === 0 && <div className="muted small" style={{ padding: 12 }}>No task matches “{q}” in this mode.</div>}
            {groups.map(({ c, items }) => (
              <div key={c.id}>
                <div className="picker-group">{c.label}</div>
                {items.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`picker-item ${t.id === value ? "on" : ""}`}
                    disabled={t.availability !== "available"}
                    onClick={() => {
                      onChange(t.id);
                      setOpen(false);
                      setQ("");
                    }}
                  >
                    <span>{t.label}</span>
                    {t.availability !== "available" && <span className="badge">{AVAILABILITY_LABEL[t.availability]}</span>}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
