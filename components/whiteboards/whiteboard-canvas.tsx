"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import {
  CornersInIcon,
  CornersOutIcon,
  CursorIcon,
  Circle,
  LineSegmentIcon,
  NoteIcon,
  PencilSimpleLineIcon,
  Square,
  TextTIcon,
  Trash2,
} from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

export type BoardObject = Database["public"]["Tables"]["whiteboard_objects"]["Row"];
type Kind = "sticky" | "rect" | "ellipse" | "text" | "connector" | "path";
type Tool = "select" | "sticky" | "rect" | "ellipse" | "text" | "connector" | "path";
type Color = "yellow" | "blue" | "green" | "pink" | "purple" | "grey";
type Person = { userId: string; name: string };
type Cursor = Person & { x: number; y: number; at: number };

const WIDTH = 2400;
const HEIGHT = 1600;
const MIN_SIZE = 40;

// Fill colours are a tint of a fixed palette colour over the panel, so the
// ink text on them keeps its contrast in both modes.
const COLORS: Record<Color, { label: string; value: string }> = {
  yellow: { label: "Yellow", value: "var(--prio-medium)" },
  blue: { label: "Blue", value: "var(--cursor-1)" },
  green: { label: "Green", value: "var(--cursor-3)" },
  pink: { label: "Pink", value: "var(--cursor-2)" },
  purple: { label: "Purple", value: "var(--cursor-4)" },
  grey: { label: "Grey", value: "var(--cursor-6)" },
};
const tint = (c: string) => `color-mix(in srgb, ${c} 22%, var(--panel))`;

const KIND_LABEL: Record<Kind, string> = {
  sticky: "Sticky note",
  rect: "Rectangle",
  ellipse: "Ellipse",
  text: "Text",
  connector: "Connector",
  path: "Drawing",
};

const TOOLS: { tool: Tool; label: string; key: string; icon: typeof CursorIcon }[] = [
  { tool: "select", label: "Select and move", key: "V", icon: CursorIcon },
  { tool: "sticky", label: "Sticky note", key: "N", icon: NoteIcon },
  { tool: "rect", label: "Rectangle", key: "R", icon: Square },
  { tool: "ellipse", label: "Ellipse", key: "O", icon: Circle },
  { tool: "text", label: "Text", key: "T", icon: TextTIcon },
  { tool: "connector", label: "Connector", key: "C", icon: LineSegmentIcon },
  { tool: "path", label: "Draw", key: "P", icon: PencilSimpleLineIcon },
];

const DEFAULT_SIZE: Partial<Record<Kind, [number, number]>> = {
  sticky: [180, 160],
  rect: [180, 110],
  ellipse: [160, 110],
  text: [220, 48],
};

/** One of six cursor colours, the same for a person wherever they appear. */
function cursorColor(userId: string): string {
  let h = 0;
  for (const ch of userId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `var(--cursor-${(h % 6) + 1})`;
}

function hasText(kind: string) {
  return kind === "sticky" || kind === "rect" || kind === "ellipse" || kind === "text";
}

/** Where the line from a's centre towards b's centre leaves a's box, so connectors start and end at the edges. */
function edge(a: BoardObject, b: BoardObject): [number, number] {
  const cx = a.x + a.w / 2;
  const cy = a.y + a.h / 2;
  const dx = b.x + b.w / 2 - cx;
  const dy = b.y + b.h / 2 - cy;
  if (dx === 0 && dy === 0) return [cx, cy];
  const t = Math.min(dx === 0 ? Infinity : a.w / 2 / Math.abs(dx), dy === 0 ? Infinity : a.h / 2 / Math.abs(dy));
  return [cx + dx * t, cy + dy * t];
}

export function WhiteboardCanvas({
  boardId,
  orgId,
  me,
  initialObjects,
  canEdit,
}: {
  boardId: string;
  orgId: string;
  me: Person;
  initialObjects: BoardObject[];
  canEdit: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const svgRef = useRef<SVGSVGElement>(null);
  // Full screen (D129): the browser's own where it has one, else the board
  // fills the window. Escape leaves either way.
  const rootRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === rootRef.current && rootRef.current !== null);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  useEffect(() => {
    if (!full || document.fullscreenElement) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [full]);
  const toggleFull = () => {
    const root = rootRef.current;
    if (full) {
      if (document.fullscreenElement) void document.exitFullscreen();
      else setFull(false);
    } else if (root && document.fullscreenEnabled) {
      root.requestFullscreen().catch(() => setFull(true));
    } else {
      setFull(true);
    }
  };
  const liveRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [objects, setObjects] = useState<Map<string, BoardObject>>(() => new Map(initialObjects.map((o) => [o.id, o])));
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState<Color>("yellow");
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<[number, number][] | null>(null);
  const [people, setPeople] = useState<Person[]>([me]);
  const [cursors, setCursors] = useState<Map<string, Cursor>>(new Map());
  const [status, setStatus] = useState("");
  const drag = useRef<{ id: string; mode: "move" | "resize"; startX: number; startY: number; orig: BoardObject; moved: boolean } | null>(null);
  const lastCursor = useRef(0);

  // connectors sit under everything, then by layer and age
  const list = useMemo(
    () =>
      [...objects.values()].sort(
        (a, b) => Number(b.kind === "connector") - Number(a.kind === "connector") || a.z - b.z || a.created_at.localeCompare(b.created_at),
      ),
    [objects],
  );

  const put = useCallback((o: BoardObject) => setObjects((m) => new Map(m).set(o.id, o)), []);
  const drop = useCallback((id: string) => {
    setObjects((m) => {
      const next = new Map(m);
      next.delete(id);
      // connectors go with what they join, as the database does
      for (const [k, v] of next) if (v.from_id === id || v.to_id === id) next.delete(k);
      return next;
    });
  }, []);

  // Live: object changes from others, cursors and who is here ------------------------------------
  useEffect(() => {
    const changes = supabase.channel(`whiteboard:${boardId}:changes`, { config: { private: true } });
    changes.on("broadcast", { event: "*" }, (msg) => {
      const payload = (msg.payload ?? {}) as { object?: BoardObject; by?: string };
      if (!payload.object || payload.by === me.userId) return;
      if (msg.event === "delete") drop(payload.object.id);
      else put(payload.object);
    });
    const live = supabase.channel(`whiteboard:${boardId}:live`, { config: { private: true, presence: { key: me.userId } } });
    liveRef.current = live;
    live.on("broadcast", { event: "cursor" }, (msg) => {
      const c = msg.payload as Cursor;
      if (!c?.userId || c.userId === me.userId) return;
      setCursors((m) => new Map(m).set(c.userId, { ...c, at: Date.now() }));
    });
    live.on("presence", { event: "sync" }, () => {
      const state = live.presenceState<Person>();
      const here = new Map<string, Person>([[me.userId, me]]);
      for (const entries of Object.values(state)) for (const p of entries) if (p.userId) here.set(p.userId, { userId: p.userId, name: p.name });
      setPeople([...here.values()]);
      setCursors((m) => new Map([...m].filter(([id]) => here.has(id))));
    });
    let cancelled = false;
    void (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      changes.subscribe();
      live.subscribe((s) => {
        if (s === "SUBSCRIBED") void live.track({ userId: me.userId, name: me.name });
      });
    })();
    // cursors of people who have stopped moving fade out
    const sweep = window.setInterval(() => {
      setCursors((m) => {
        const now = Date.now();
        const next = new Map([...m].filter(([, c]) => now - c.at < 15000));
        return next.size === m.size ? m : next;
      });
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(sweep);
      liveRef.current = null;
      void supabase.removeChannel(changes);
      void supabase.removeChannel(live);
    };
  }, [supabase, boardId, me, put, drop]);

  // Saving ---------------------------------------------------------------------------------------
  const failed = useCallback(() => setStatus("That change didn't save. Check your connection and try again."), []);

  const insert = useCallback(
    async (o: BoardObject) => {
      put(o);
      const { error } = await supabase.from("whiteboard_objects").insert({
        id: o.id,
        organization_id: orgId,
        whiteboard_id: boardId,
        kind: o.kind,
        x: o.x,
        y: o.y,
        w: o.w,
        h: o.h,
        color: o.color,
        body: o.body,
        points: o.points,
        from_id: o.from_id,
        to_id: o.to_id,
        z: o.z,
      });
      if (error) {
        drop(o.id);
        failed();
      }
    },
    [supabase, orgId, boardId, put, drop, failed],
  );

  const update = useCallback(
    async (id: string, patch: Partial<Pick<BoardObject, "x" | "y" | "w" | "h" | "color" | "body" | "z">>, before?: BoardObject) => {
      const { error } = await supabase.from("whiteboard_objects").update(patch).eq("id", id);
      if (error) {
        if (before) put(before);
        failed();
      }
    },
    [supabase, put, failed],
  );

  const remove = useCallback(
    async (id: string) => {
      const before = objects.get(id);
      drop(id);
      setSelected(null);
      const { error } = await supabase.from("whiteboard_objects").delete().eq("id", id);
      if (error && before) {
        put(before);
        failed();
      } else if (before) {
        setStatus(`${KIND_LABEL[before.kind as Kind]} deleted.`);
      }
    },
    [supabase, objects, drop, put, failed],
  );

  const nextZ = () => list.reduce((z, o) => Math.max(z, o.z), 0) + 1;

  const blank = (kind: Kind, x: number, y: number): BoardObject => {
    const [w, h] = DEFAULT_SIZE[kind] ?? [0, 0];
    const now = new Date().toISOString();
    return {
      id: crypto.randomUUID(),
      organization_id: orgId,
      whiteboard_id: boardId,
      kind,
      x: Math.round(x - w / 2),
      y: Math.round(y - h / 2),
      w,
      h,
      color: kind === "text" ? "grey" : color,
      body: "",
      points: null,
      from_id: null,
      to_id: null,
      z: nextZ(),
      created_by: me.userId,
      updated_by: me.userId,
      created_at: now,
      updated_at: now,
    };
  };

  // A finger scrolls the board, except while it moves something. touch-action
  // on the things themselves isn't honoured inside an SVG, so the scroll is
  // refused as it starts; React's own touch listeners are passive and can't.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onTouchMove = (e: TouchEvent) => {
      if (drag.current && e.cancelable) e.preventDefault();
    };
    svg.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => svg.removeEventListener("touchmove", onTouchMove);
  }, []);

  // Pointer handling -----------------------------------------------------------------------------
  const toBoard = (e: { clientX: number; clientY: number }): [number, number] => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [Math.round(p.x), Math.round(p.y)];
  };

  // the pointer event's own timestamp throttles cursor updates to ~25 a second
  const sendCursor = (x: number, y: number, now: number) => {
    if (now - lastCursor.current < 40) return;
    lastCursor.current = now;
    void liveRef.current?.send({ type: "broadcast", event: "cursor", payload: { userId: me.userId, name: me.name, x, y } });
  };

  const onBoardPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.target !== e.currentTarget && !(e.target as Element).hasAttribute("data-backdrop")) return;
    setEditing(null);
    if (!canEdit || tool === "select" || tool === "connector") {
      setSelected(null);
      setConnectFrom(null);
      return;
    }
    const [x, y] = toBoard(e);
    if (tool === "path") {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrawing([[x, y]]);
      return;
    }
    // keep the browser from moving focus to the page after the editor opens
    e.preventDefault();
    const o = blank(tool, x, y);
    void insert(o);
    setSelected(o.id);
    if (hasText(o.kind)) setEditing(o.id);
    setTool("select");
  };

  const onObjectPointerDown = (e: ReactPointerEvent<SVGGElement>, o: BoardObject, mode: "move" | "resize" = "move") => {
    e.stopPropagation();
    if (!canEdit) {
      setSelected(o.id);
      return;
    }
    if (tool === "connector") {
      if (o.kind === "connector" || o.kind === "path") return;
      if (!connectFrom) {
        setConnectFrom(o.id);
        setStatus(`Now choose what to connect ${KIND_LABEL[o.kind as Kind].toLowerCase()} to.`);
      } else if (connectFrom !== o.id) {
        const c = blank("connector", 0, 0);
        void insert({ ...c, from_id: connectFrom, to_id: o.id, color: "grey", z: 0 });
        setConnectFrom(null);
        setStatus("Connected.");
      }
      return;
    }
    setSelected(o.id);
    if (o.kind === "connector") return;
    const [x, y] = toBoard(e);
    (e.currentTarget.ownerSVGElement ?? e.currentTarget).setPointerCapture(e.pointerId);
    drag.current = { id: o.id, mode, startX: x, startY: y, orig: o, moved: false };
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const [x, y] = toBoard(e);
    sendCursor(x, y, e.timeStamp);
    if (drawing) {
      setDrawing((pts) => (pts ? [...pts, [x, y]] : pts));
      return;
    }
    const d = drag.current;
    if (!d) return;
    const dx = x - d.startX;
    const dy = y - d.startY;
    if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
    if (d.mode === "move") put({ ...d.orig, x: d.orig.x + dx, y: d.orig.y + dy });
    else put({ ...d.orig, w: Math.max(MIN_SIZE, d.orig.w + dx), h: Math.max(MIN_SIZE, d.orig.h + dy) });
  };

  const onPointerUp = () => {
    if (drawing) {
      const pts = drawing;
      setDrawing(null);
      if (pts.length > 1) {
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        const o = blank("path", 0, 0);
        void insert({
          ...o,
          x: minX,
          y: minY,
          w: Math.max(...xs) - minX,
          h: Math.max(...ys) - minY,
          points: pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1).map(([px, py]) => [px - minX, py - minY]),
        });
      }
      return;
    }
    const d = drag.current;
    drag.current = null;
    if (!d || !d.moved) return;
    const now = objects.get(d.id);
    if (!now) return;
    void update(d.id, d.mode === "move" ? { x: now.x, y: now.y } : { w: now.w, h: now.h }, d.orig);
  };

  // Keyboard -------------------------------------------------------------------------------------
  const onObjectKeyDown = (e: KeyboardEvent<SVGGElement>, o: BoardObject) => {
    if (!canEdit || editing) return;
    if ((e.key === "Enter" || e.key === "F2") && hasText(o.kind)) {
      e.preventDefault();
      setEditing(o.id);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      void remove(o.id);
      return;
    }
    const step = e.shiftKey ? 50 : 10;
    const move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = move[e.key];
    if (m && o.kind !== "connector") {
      e.preventDefault();
      const next = { ...o, x: o.x + m[0], y: o.y + m[1] };
      put(next);
      void update(o.id, { x: next.x, y: next.y }, o);
    }
  };

  const onToolbarKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
    if (!keys.includes(e.key)) return;
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-tool]")];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const n = buttons[(i + (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1) + buttons.length) % buttons.length];
    n?.focus();
  };

  const saveText = (o: BoardObject, body: string) => {
    setEditing(null);
    if (body === o.body) return;
    put({ ...o, body });
    void update(o.id, { body: body.slice(0, 2000) }, o);
  };

  const setSelectedColor = (c: Color) => {
    setColor(c);
    const o = selected ? objects.get(selected) : null;
    if (o && canEdit && o.color !== c) {
      put({ ...o, color: c });
      void update(o.id, { color: c }, o);
    }
  };

  const sel = selected ? objects.get(selected) : undefined;

  const fullscreenButton = (
    <button
      type="button"
      aria-pressed={full}
      onClick={toggleFull}
      className="ml-auto inline-flex h-11 items-center gap-2 rounded-xl border border-rule px-4 font-heading font-bold hover:border-ink-muted"
    >
      {full ? <CornersInIcon aria-hidden className="size-5" /> : <CornersOutIcon aria-hidden className="size-5" />}
      {full ? "Exit full screen" : "Full screen"}
    </button>
  );

  return (
    <div
      ref={rootRef}
      className={`flex flex-col gap-3 ${full ? "fixed inset-0 z-50 h-dvh bg-canvas p-4 sm:p-6" : ""}`}
      // the browser's own full screen paints this element; the fixed overlay is for browsers without it
    >
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <div role="toolbar" aria-label="Tools" onKeyDown={onToolbarKey} className="flex flex-wrap gap-1 rounded-xl border border-rule bg-panel p-1">
            {TOOLS.map(({ tool: tl, label, icon: Icon }) => (
              <button
                key={tl}
                type="button"
                data-tool={tl}
                aria-pressed={tool === tl}
                aria-label={label}
                title={label}
                tabIndex={tool === tl ? 0 : -1}
                onClick={() => {
                  setTool(tl);
                  setConnectFrom(null);
                }}
                className={`inline-flex size-11 items-center justify-center rounded-lg border transition-colors ${
                  tool === tl ? "border-accent bg-accent-tint text-accent" : "border-transparent hover:border-rule"
                }`}
              >
                <Icon aria-hidden weight={tool === tl ? "fill" : "regular"} className="size-5" />
              </button>
            ))}
          </div>
          <fieldset className="flex items-center gap-1 rounded-xl border border-rule bg-panel p-1">
            <legend className="sr-only">Colour</legend>
            {(Object.keys(COLORS) as Color[]).map((c) => (
              <label key={c} title={COLORS[c].label} className="relative inline-flex size-11 cursor-pointer items-center justify-center rounded-lg">
                <input
                  type="radio"
                  name="wb-color"
                  value={c}
                  checked={(sel?.color ?? color) === c}
                  onChange={() => setSelectedColor(c)}
                  className="peer sr-only"
                />
                <span className="sr-only">{COLORS[c].label}</span>
                <span
                  aria-hidden
                  className="size-6 rounded-full border-2 peer-checked:ring-2 peer-checked:ring-ink peer-checked:ring-offset-2 peer-checked:ring-offset-panel peer-focus-visible:outline-2 peer-focus-visible:outline-accent"
                  style={{ background: tint(COLORS[c].value), borderColor: COLORS[c].value }}
                />
              </label>
            ))}
          </fieldset>
          {sel ? (
            <button
              type="button"
              onClick={() => void remove(sel.id)}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-rule px-4 font-heading font-bold text-bad-ink hover:border-bad"
            >
              <Trash2 aria-hidden className="size-4" />
              Delete {KIND_LABEL[sel.kind as Kind].toLowerCase()}
            </button>
          ) : null}
          {fullscreenButton}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-ink-muted">You can watch this board live. Only people who can edit can change it.</p>
          {fullscreenButton}
        </div>
      )}

      <p role="status" aria-live="polite" className="min-h-6 text-sm text-ink-muted">
        {status}
      </p>

      <div className={`flex flex-col gap-4 xl:flex-row ${full ? "min-h-0 flex-1" : ""}`}>
        <div className={`min-w-0 flex-1 overflow-auto rounded-xl border border-rule bg-panel ${full ? "min-h-0" : "max-h-[70vh]"}`}>
          <svg
            ref={svgRef}
            role="group"
            aria-label="Board"
            width={WIDTH}
            height={HEIGHT}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className={`block select-none ${canEdit && tool === "path" ? "touch-none" : ""} ${canEdit && tool !== "select" ? "cursor-crosshair" : ""}`}
            onPointerDown={onBoardPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <defs>
              <pattern id={`dots-${boardId}`} width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.2" fill="var(--rule)" />
              </pattern>
              <marker id={`arrow-${boardId}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill="var(--ink-muted)" />
              </marker>
            </defs>
            <rect data-backdrop width={WIDTH} height={HEIGHT} fill={`url(#dots-${boardId})`} />

            {list.map((o) => {
              const isSel = o.id === selected || o.id === connectFrom;
              const c = COLORS[(o.color as Color) ?? "yellow"]?.value ?? COLORS.yellow.value;
              const label = `${KIND_LABEL[o.kind as Kind]}${o.body ? `: ${o.body}` : hasText(o.kind) ? " (empty)" : ""}`;
              if (o.kind === "connector") {
                const a = o.from_id ? objects.get(o.from_id) : undefined;
                const b = o.to_id ? objects.get(o.to_id) : undefined;
                if (!a || !b) return null;
                const [x1, y1] = edge(a, b);
                const [x2, y2] = edge(b, a);
                return (
                  <g
                    key={o.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Connector from ${a.body || KIND_LABEL[a.kind as Kind]} to ${b.body || KIND_LABEL[b.kind as Kind]}`}
                    aria-pressed={isSel}
                    onPointerDown={(e) => onObjectPointerDown(e, o)}
                    onKeyDown={(e) => onObjectKeyDown(e, o)}
                    className="outline-none focus-visible:[&>line:last-child]:stroke-accent"
                  >
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={16} />
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={isSel ? "var(--accent)" : "var(--ink-muted)"}
                      strokeWidth={2}
                      markerEnd={`url(#arrow-${boardId})`}
                    />
                  </g>
                );
              }
              const pts = Array.isArray(o.points) ? (o.points as [number, number][]) : [];
              return (
                <g
                  key={o.id}
                  role="button"
                  tabIndex={0}
                  aria-label={label}
                  aria-pressed={isSel}
                  transform={`translate(${o.x} ${o.y})`}
                  onPointerDown={(e) => onObjectPointerDown(e, o)}
                  onDoubleClick={() => canEdit && hasText(o.kind) && setEditing(o.id)}
                  onKeyDown={(e) => onObjectKeyDown(e, o)}
                  className={`outline-none ${canEdit && tool === "select" ? "cursor-move" : ""} [&:focus-visible>.gw-focus]:stroke-accent`}
                >
                  {o.kind === "sticky" ? <rect width={o.w} height={o.h} rx={6} fill={tint(c)} stroke={c} strokeWidth={1.5} /> : null}
                  {o.kind === "rect" ? <rect width={o.w} height={o.h} rx={10} fill={tint(c)} stroke={c} strokeWidth={2} /> : null}
                  {o.kind === "ellipse" ? <ellipse cx={o.w / 2} cy={o.h / 2} rx={o.w / 2} ry={o.h / 2} fill={tint(c)} stroke={c} strokeWidth={2} /> : null}
                  {o.kind === "text" ? <rect width={o.w} height={o.h} fill="transparent" /> : null}
                  {o.kind === "path" ? (
                    <>
                      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="transparent" strokeWidth={14} />
                      <polyline
                        points={pts.map((p) => p.join(",")).join(" ")}
                        fill="none"
                        stroke={c}
                        strokeWidth={3}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </>
                  ) : null}
                  {hasText(o.kind) && editing !== o.id ? (
                    <foreignObject width={o.w} height={o.h} pointerEvents="none">
                      <div
                        className={`flex size-full overflow-hidden p-3 break-words whitespace-pre-wrap text-ink ${
                          o.kind === "text" ? "items-start font-heading text-xl font-bold" : "items-center justify-center text-center"
                        }`}
                      >
                        {o.body}
                      </div>
                    </foreignObject>
                  ) : null}
                  {editing === o.id ? (
                    <foreignObject width={Math.max(o.w, 160)} height={Math.max(o.h, 80)}>
                      <TextEditor initial={o.body} label={`${KIND_LABEL[o.kind as Kind]} text`} onDone={(body) => saveText(o, body)} onCancel={() => setEditing(null)} />
                    </foreignObject>
                  ) : null}
                  <rect
                    className="gw-focus"
                    x={-4}
                    y={-4}
                    width={o.w + 8}
                    height={o.h + 8}
                    rx={10}
                    fill="none"
                    stroke={isSel ? "var(--accent)" : "transparent"}
                    strokeWidth={2}
                    strokeDasharray={o.id === connectFrom ? "6 4" : undefined}
                    pointerEvents="none"
                  />
                  {isSel && canEdit && o.kind !== "path" && tool === "select" ? (
                    <rect
                      x={o.w - 6}
                      y={o.h - 6}
                      width={14}
                      height={14}
                      rx={3}
                      fill="var(--panel)"
                      stroke="var(--accent)"
                      strokeWidth={2}
                      className="cursor-nwse-resize"
                      onPointerDown={(e) => onObjectPointerDown(e, o, "resize")}
                    >
                      <title>Resize</title>
                    </rect>
                  ) : null}
                </g>
              );
            })}

            {drawing ? (
              <polyline points={drawing.map((p) => p.join(",")).join(" ")} fill="none" stroke={COLORS[color].value} strokeWidth={3} strokeLinecap="round" />
            ) : null}

            {[...cursors.values()].map((c) => (
              <g key={c.userId} transform={`translate(${c.x} ${c.y})`} pointerEvents="none" aria-hidden>
                <path d="M0 0 L0 18 L5 13 L9 22 L12 21 L8 12 L15 12 Z" fill={cursorColor(c.userId)} stroke="var(--panel)" strokeWidth={1.5} />
                <foreignObject x={14} y={16} width={180} height={30}>
                  <span
                    className="inline-block max-w-full truncate rounded-full px-2 py-0.5 font-heading text-xs font-bold text-canvas"
                    style={{ background: cursorColor(c.userId) }}
                  >
                    {c.name}
                  </span>
                </foreignObject>
              </g>
            ))}
          </svg>
        </div>

        <aside aria-labelledby="wb-here" className={`shrink-0 xl:w-64 ${full ? "max-xl:hidden xl:overflow-auto xl:pl-1" : ""}`}>
          <h2 id="wb-here" className="mb-2 font-heading text-lg font-bold">
            Here now <span className="font-normal text-ink-muted">({people.length})</span>
          </h2>
          <ul className="flex flex-col gap-2">
            {people.map((p) => (
              <li key={p.userId} className="flex items-center gap-2">
                <span aria-hidden className="size-3 shrink-0 rounded-full ring-2 ring-offset-2 ring-offset-canvas" style={{ background: cursorColor(p.userId), ["--tw-ring-color" as string]: cursorColor(p.userId) }} />
                <span className="truncate">
                  {p.name}
                  {p.userId === me.userId ? <span className="text-ink-muted"> (you)</span> : null}
                </span>
              </li>
            ))}
          </ul>
          {canEdit ? (
            <p className="mt-4 text-sm text-ink-muted">
              Pick a tool, then click the board. Double-click or press Enter on an item to write in it. Arrow keys move the selected item; Delete removes it.
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function TextEditor({ initial, label, onDone, onCancel }: { initial: string; label: string; onDone: (body: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // after the pointer event that opened it has finished
    const id = requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.select();
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <textarea
      ref={ref}
      aria-label={label}
      defaultValue={initial}
      maxLength={2000}
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={(e) => onDone(e.currentTarget.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onCancel();
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onDone(e.currentTarget.value);
      }}
      className="size-full resize-none rounded-md border-2 border-accent bg-panel p-2 text-ink outline-none"
    />
  );
}
