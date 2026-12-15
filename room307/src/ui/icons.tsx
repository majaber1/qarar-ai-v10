/** Minimal line icons (stroke = currentColor). */
const P: Record<string, string> = {
  hq: "M4 5h16v14H4z M4 9h16 M8 13h5 M8 16h8",
  scenes: "M3 20l6-12 4 7 3-4 5 9z M16 6a2 2 0 1 0 0.01 0",
  talk: "M4 5h16v10H9l-5 4z M8 9h8 M8 12h5",
  evidence: "M4 8l8-4 8 4v10l-8 4-8-4z M4 8l8 4 8-4 M12 12v10",
  board: "M3 4h18v14H3z M7 8l5 5 5-3 M7 8a1 1 0 1 0 .01 0 M12 13a1 1 0 1 0 .01 0 M17 10a1 1 0 1 0 .01 0 M8 22l4-4 4 4",
  timeline: "M12 3v18 M12 6h6 M12 12H6 M12 18h5",
  notebook: "M6 3h12v18H6z M9 3v18 M12 8h4 M12 12h4",
  accuse: "M12 3l9 4-9 4-9-4z M5 9v6c0 3 7 5 7 5s7-2 7-5V9",
  photo: "M3 6h18v13H3z M8 6l2-2h4l2 2 M12 9a3.5 3.5 0 1 0 .01 0",
  doc: "M6 3h9l4 4v14H6z M15 3v4h4 M9 12h7 M9 15h7 M9 18h4",
  phone: "M7 2h10v20H7z M11 18h2",
  key: "M8 15a4 4 0 1 1 3-6.7L21 8v3h-2v2h-2v2h-3.3A4 4 0 0 1 8 15z",
  blood: "M12 3c3 5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6 6-11z",
  pill: "M4 14l6-6a4 4 0 0 1 6 6l-6 6a4 4 0 0 1-6-6z M7 11l6 6",
  cup: "M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M16 10h2a2 2 0 0 1 0 4h-2",
  cufflink: "M8 12a4 4 0 1 0 .01 0 M12 12h6 M18 9v6",
  fibre: "M3 18c4-10 6 4 9-6s5 4 9-6 M3 12c4-6 6 2 9-2",
  cctv: "M3 7l12-3 2 6-12 3z M9 12l1 5h6 M3 7l2 6",
  log: "M5 4h14v16H5z M8 8h8 M8 11h8 M8 14h8 M8 17h5",
  note: "M5 4h14v12l-4 4H5z M15 20v-4h4",
  file: "M3 6h7l2 2h9v12H3z",
  weapon: "M7 4h10v5H7z M9 9h6v11H9z",
  lock: "M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4 M12 15v2",
  car: "M3 15l2-6h14l2 6v4H3z M7 19v2 M17 19v2 M6 15h2 M16 15h2",
  statement: "M5 3h14v18H5z M8 7h8 M8 10h8 M8 13h5 M9 18c2-2 3 0 5-1",
  body: "M12 4a2 2 0 1 0 .01 0 M3 14h18 M6 14l3-5h6l3 5 M8 18h8",
  sound: "M4 9h4l5-4v14l-5-4H4z M16 9a4 4 0 0 1 0 6",
  mute: "M4 9h4l5-4v14l-5-4H4z M16 9l5 6 M21 9l-5 6",
  hint: "M9 18h6 M10 21h4 M12 3a6 6 0 0 0-4 10.5c1 1 1 2 1 3h6c0-1 0-2 1-3A6 6 0 0 0 12 3z",
  globe: "M12 3a9 9 0 1 0 .01 0 M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18",
  home: "M3 11l9-7 9 7 M5 10v10h14V10",
  clock: "M12 3a9 9 0 1 0 .01 0 M12 7v5l3 3",
};

export function Icon({ name, className }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={P[name] ?? P.doc} />
    </svg>
  );
}
