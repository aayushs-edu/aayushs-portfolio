"use client";

import { useEffect, useRef } from "react";
import css from "./SkyEvents.module.css";

/** What can happen in the sky now and then: a shooting star, a star flaring, a satellite drifting over, a small impact on the moon. */
export type SkyEvent = "meteor" | "twinkle" | "satellite" | "impact";

/** Seconds between events (a random gap in this range), and before the first once the section is in view. */
const GAP: [number, number] = [4, 8];
const FIRST: [number, number] = [1, 2.5];
const between = ([a, b]: [number, number]) => (a + Math.random() * (b - a)) * 1000;

/** The background's pixel (CSS px): events are drawn on its grid. */
const PIXEL = 4;

/** How much open sky each event needs (px): a flare or an impact is small; a shooting star or a satellite travels. */
const ROOM: Record<SkyEvent, [number, number]> = { twinkle: [40, 40], impact: [40, 40], meteor: [160, 60], satellite: [160, 40] };

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The open sky, in the section's own px: places the content leaves empty. Beside the title (there at
 * every width), between the title's line and the cartridges (when the manual leaves a gap), and the
 * margins beside the frame on a wide window. The events are drawn over the content (see below), so
 * they keep to these.
 */
function openSky(section: HTMLElement, lead: HTMLElement): Box[] {
  const s = section.getBoundingClientRect();
  const l = lead.getBoundingClientRect();
  const at = (left: number, top: number, right: number, bottom: number): Box => ({ left: left - s.left, top: top - s.top, right: right - s.left, bottom: bottom - s.top });
  const boxes: Box[] = [];
  const title = lead.querySelector("h2");
  if (title) {
    // The letters, not the heading's box (a block as wide as the column); clear of their block shadow.
    const range = document.createRange();
    range.selectNodeContents(title);
    const t = range.getBoundingClientRect();
    boxes.push(at(t.right + 40, t.top - 8, l.right - 8, t.bottom + 8));
  }
  const line = lead.querySelector("p");
  const carts = lead.querySelector('[role="group"]');
  if (line && carts) boxes.push(at(l.left, line.getBoundingClientRect().bottom + 12, l.right, carts.getBoundingClientRect().top));
  const margin = l.left - s.left;
  if (margin > 96) {
    boxes.push({ left: 24, top: 80, right: margin - 32, bottom: s.height - 200 });
    boxes.push({ left: s.width - margin + 32, top: 80, right: s.width - 24, bottom: s.height - 200 });
  }
  return boxes;
}

/** One of the boxes with room for the event, the bigger ones more often; or none. */
function pick(boxes: Box[], [w, h]: [number, number]) {
  const fit = boxes.filter((b) => b.right - b.left >= w && b.bottom - b.top >= h);
  const area = (b: Box) => (b.right - b.left) * (b.bottom - b.top);
  let r = Math.random() * fit.reduce((a, b) => a + area(b), 0);
  return fit.find((b) => (r -= area(b)) <= 0) ?? null;
}

/**
 * The Games background's motion: every few seconds one pixel event in the open sky (which ones
 * depends on the scene; the nebula's is a star flaring), drawn on the background's own pixel grid
 * and in its colours. It's drawn on a layer over the content, never under it: an animation under the
 * content makes the browser lift the content into GPU layers, and fast scrolls show it half painted
 * (CLAUDE.md, GPU layers). Between events the sprite is display: none, so there's no layer at all.
 * Only while the section is on screen and the tab is shown; none with reduced motion.
 */
export default function SkyEvents({ events, lead, className }: { events: SkyEvent[]; lead: React.RefObject<HTMLElement | null>; className: string }) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const spriteRef = useRef<HTMLSpanElement | null>(null);
  const key = events.join(" ");

  useEffect(() => {
    const root = rootRef.current;
    const sprite = spriteRef.current;
    const section = root?.parentElement;
    const kinds = key ? (key.split(" ") as SkyEvent[]) : [];
    if (!root || !sprite || !section || !lead.current || !kinds.length) return;
    const el = sprite;
    const box = section;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let visible = false;
    let timer = 0;
    let running = false;
    const schedule = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(fire, ms);
    };
    // On the background's grid: it's centred in the section, so its pixels start half the section's width from a whole pixel.
    const set = (vars: Record<string, number>) => {
      const offset = (box.clientWidth / 2) % PIXEL;
      for (const [k, v] of Object.entries(vars)) {
        const snapped = k === "x" ? Math.round((v - offset) / PIXEL) * PIXEL + offset : Math.round(v / PIXEL) * PIXEL;
        el.style.setProperty(`--${k}`, `${snapped}px`);
      }
    };

    function fire() {
      timer = 0;
      if (!visible || document.hidden || !lead.current) return;
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const sky = pick(openSky(box, lead.current), ROOM[kind]);
      if (!sky) return schedule(between(GAP));
      const w = sky.right - sky.left;
      const h = sky.bottom - sky.top;
      if (kind === "meteor") {
        // Down and to the left, two pixels across for one down; it starts in the upper right.
        const drop = Math.min(h * 0.6, 60 + Math.random() * 40);
        set({ x: sky.left + w * (0.45 + Math.random() * 0.5), y: sky.top + Math.random() * (h - drop - 8), dx: -drop * 2, dy: drop });
      } else if (kind === "satellite") {
        // Across the sky, slowly, a little off level.
        const y = sky.top + h * (0.2 + Math.random() * 0.6);
        const rightward = Math.random() < 0.5;
        set({ x: rightward ? sky.left : sky.right, y, dx: rightward ? w : -w, dy: (Math.random() - 0.5) * h * 0.3 });
      } else {
        // Its middle pixel somewhere in the box, the whole flare inside it.
        set({ x: sky.left + 16 + Math.random() * (w - 32), y: sky.top + 16 + Math.random() * (h - 32), dx: 0, dy: 0 });
      }
      running = true;
      el.dataset.event = kind;
    }

    // An event can run two animations (a flare's frames and its fade): the first to end closes it.
    const end = (e: AnimationEvent) => {
      if (e.target !== sprite || e.pseudoElement || !running) return;
      delete sprite.dataset.event;
      running = false;
      if (visible) schedule(between(GAP));
    };
    sprite.addEventListener("animationend", end);

    const seen = new IntersectionObserver((es) => {
      visible = es[es.length - 1].isIntersecting;
      if (visible && !timer && !running) schedule(between(FIRST));
    });
    seen.observe(section);

    return () => {
      seen.disconnect();
      window.clearTimeout(timer);
      sprite.removeEventListener("animationend", end);
      delete sprite.dataset.event;
    };
  }, [key, lead]);

  return (
    <div ref={rootRef} className={`${css.sky} ${className}`} aria-hidden="true">
      <span ref={spriteRef} className={css.sprite} />
    </div>
  );
}
