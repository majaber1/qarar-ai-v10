"use client";
import { useEffect, useRef, useState } from "react";
import { useGame } from "./GameClient";
import { useI18n } from "@/ui/i18n";
import type { BoardLink, BoardNode } from "@/engine/types";

export function Board() {
  const { view, act } = useGame();
  const { t, l } = useI18n();
  const [nodes, setNodes] = useState<BoardNode[]>(view.board.nodes);
  const [links, setLinks] = useState<BoardLink[]>(view.board.links);
  const [selected, setSelected] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; moved: boolean } | null>(null);

  // Debounced autosave.
  useEffect(() => {
    if (!dirty) return;
    const h = setTimeout(() => { void act({ type: "board", nodes, links }); setDirty(false); }, 700);
    return () => clearTimeout(h);
  }, [dirty, nodes, links, act]);

  const items: { kind: BoardNode["kind"]; ref: string; label: string; sub?: string }[] = [
    ...view.characters.map((c) => ({ kind: "character" as const, ref: c.id, label: l(c.name), sub: l(c.occupation) })),
    ...view.evidence.map((e) => ({ kind: "evidence" as const, ref: e.id, label: l(e.name), sub: e.time })),
    ...view.claims.map((c) => ({ kind: "claim" as const, ref: c.id, label: `“${l(c.text)}”`, sub: l(view.characters.find((x) => x.id === c.by)?.name) })),
    ...view.notes.map((n) => ({ kind: "note" as const, ref: n.id, label: n.text })),
  ];
  const labelOf = (n: BoardNode) => items.find((i) => i.kind === n.kind && i.ref === n.ref);

  function pin(kind: BoardNode["kind"], ref: string) {
    if (nodes.some((n) => n.kind === kind && n.ref === ref)) return;
    const i = nodes.length;
    setNodes([...nodes, { id: `${kind}-${ref}`.slice(0, 40), kind, ref, x: 12 + ((i * 17) % 76), y: 14 + ((i * 23) % 70) }]);
    setDirty(true);
  }

  function onPointerDown(e: React.PointerEvent, id: string) {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id, moved: false };
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!drag.current || !boardRef.current) return;
    const r = boardRef.current.getBoundingClientRect();
    const x = Math.max(4, Math.min(96, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.max(5, Math.min(95, ((e.clientY - r.top) / r.height) * 100));
    drag.current.moved = true;
    setNodes((ns) => ns.map((n) => (n.id === drag.current!.id ? { ...n, x, y } : n)));
  }
  function onPointerUp(id: string) {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) { setDirty(true); return; }
    // click → select / link
    if (selected && selected !== id) {
      const exists = links.some((k) => (k.from === selected && k.to === id) || (k.from === id && k.to === selected));
      setLinks(exists ? links.filter((k) => !((k.from === selected && k.to === id) || (k.from === id && k.to === selected))) : [...links, { id: `${selected}~${id}`.slice(0, 40), from: selected, to: id }]);
      setSelected(null);
      setDirty(true);
    } else setSelected(selected === id ? null : id);
  }

  const pos = (id: string) => nodes.find((n) => n.id === id);

  return (
    <section>
      <div className="panel-title">
        <h2>{t("nav_board")}</h2>
        <span className="muted">{t("boardHelp")}</span>
        {!dirty && nodes.length > 0 && <span className="tag tag--green">{t("saved")}</span>}
      </div>
      <div className="board-layout">
        <div className="board" ref={boardRef} onPointerMove={onPointerMove} data-testid="board">
          <svg className="strings" viewBox="0 0 100 100" preserveAspectRatio="none">
            {links.map((k) => {
              const a = pos(k.from), b = pos(k.to);
              if (!a || !b) return null;
              return <line key={k.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#b3261e" strokeWidth="0.5" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 2.5 }} />;
            })}
          </svg>
          {nodes.map((n) => {
            const it = labelOf(n);
            if (!it) return null;
            return (
              <div key={n.id} className={`pin pin--${n.kind}${selected === n.id ? " pin--selected" : ""}`} style={{ left: `${n.x}%`, top: `${n.y}%` }}
                onPointerDown={(e) => onPointerDown(e, n.id)} onPointerUp={() => onPointerUp(n.id)} data-testid="pin" role="button" tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter") onPointerUp(n.id); if (e.key === "Delete") { setNodes(nodes.filter((x) => x.id !== n.id)); setLinks(links.filter((k) => k.from !== n.id && k.to !== n.id)); setDirty(true); } }}>
                <strong>{it.label.length > 70 ? it.label.slice(0, 70) + "…" : it.label}</strong>
                {it.sub && <small>{it.sub}</small>}
              </div>
            );
          })}
        </div>
        <aside className="board-tray">
          <button className="btn btn--small btn--danger" onClick={() => { setNodes([]); setLinks([]); setDirty(true); }}>{t("clearBoard")}</button>
          {items.map((i) => {
            const pinned = nodes.some((n) => n.kind === i.kind && n.ref === i.ref);
            return (
              <button key={`${i.kind}-${i.ref}`} className="chip" style={{ borderRadius: 4, whiteSpace: "normal" }} disabled={pinned} onClick={() => pin(i.kind, i.ref)} data-testid={`tray-${i.ref}`}>
                {pinned ? "📌 " : "+ "}{i.label.length > 60 ? i.label.slice(0, 60) + "…" : i.label}
              </button>
            );
          })}
        </aside>
      </div>
    </section>
  );
}
