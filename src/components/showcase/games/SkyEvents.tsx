"use client";

import { useEffect, useRef } from "react";
import css from "./SkyEvents.module.css";

/** What can happen in the sky now and then: a shooting star, a star flaring, a satellite drifting over, a small impact on the moon. */
export type SkyEvent = "meteor" | "twinkle" | "satellite" | "impact";

/** Seconds between events (a random gap in this range), and before the first once the section is in view. */
const GAP: [number, number] = [6, 13];
const FIRST: [number, number] = [1.5, 3.5];
const between = ([a, b]: [number, number]) => (a + Math.random() * (b - a)) * 1000;

/** The right edge of an element's text (not its box: the title and its line are full-width blocks). */
function textRight(el: Element | null) {
  if (!el) return 0;
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().right;
}

/**
 * The open sky the events stay in, in the section's own px: right of the title and its line, above
 * the handheld. They're drawn over the content (see below), so they mustn't cross it.
 */
function openSky(section: HTMLElement, head: HTMLElement) {
  const s = section.getBoundingClientRect();
  const floor = head.nextElementSibling?.getBoundingClientRect().top ?? s.top + 300;
  const left = Math.max(s.width / 2 - 80, Math.max(textRight(head.querySelector("h2")), textRight(head.querySelector("p"))) - s.left + 40);
  const box = { left, right: s.width - 24, top: 28, bottom: floor - s.top - 24 };
  return box.right - box.left > 160 && box.bottom - box.top > 90 ? box : null;
}

/**
 * The Games background's motion: now and then one small pixel event in the open sky (which ones
 * depends on the scene), then nothing. It's drawn on a layer over the content, never under it: an
 * animation under the content makes the browser lift the content into GPU layers, and fast scrolls
 * show it half painted (CLAUDE.md, GPU layers). Between events the sprite is display: none, so
 * there's no layer at all. Only while the section is on screen and the tab is shown; none with
 * reduced motion.
 */
export default function SkyEvents({ events, head, className }: { events: SkyEvent[]; head: React.RefObject<HTMLElement | null>; className: string }) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const spriteRef = useRef<HTMLSpanElement | null>(null);
  const key = events.join(" ");

  useEffect(() => {
    const root = rootRef.current;
    const sprite = spriteRef.current;
    const section = root?.parentElement;
    const kinds = key ? (key.split(" ") as SkyEvent[]) : [];
    if (!root || !sprite || !section || !head.current || !kinds.length) return;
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
    const set = (vars: Record<string, number>) => {
      for (const [k, v] of Object.entries(vars)) el.style.setProperty(`--${k}`, `${Math.round(v / 4) * 4}px`);
    };

    function fire() {
      timer = 0;
      if (!visible || document.hidden || !head.current) return;
      const sky = openSky(box, head.current);
      if (!sky) return schedule(between(GAP));
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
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
        set({ x: sky.left + 12 + Math.random() * (w - 24), y: sky.top + 12 + Math.random() * (h - 24), dx: 0, dy: 0 });
      }
      running = true;
      el.dataset.event = kind;
    }

    const end = (e: AnimationEvent) => {
      if (e.target !== sprite || e.pseudoElement) return;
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
  }, [key, head]);

  return (
    <div ref={rootRef} className={`${css.sky} ${className}`} aria-hidden="true">
      <span ref={spriteRef} className={css.sprite} />
    </div>
  );
}
