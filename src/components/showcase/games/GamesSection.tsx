"use client";

import { useRef, useState } from "react";
import scenes from "./backgrounds.generated.json";
import { GAMES } from "./games";
import PixelTitle from "./PixelTitle";
import css from "./GamesSection.module.css";
import Handheld from "./Handheld";
import SkyEvents, { type SkyEvent } from "./SkyEvents";

type Scene = keyof typeof scenes;

/** The background: `nebula` (dust clouds in deep space), or one kept to switch to: the other space scenes, `canopy` (a night forest from above) or `pines` (rows of pines at night). */
const BACKGROUND: Scene = "nebula";

/**
 * What goes with each background: the title's colour (its block shadow, taken from the scene) and
 * what happens in its sky now and then (SkyEvents).
 */
const SCENE: Record<Scene, { glow: string; sky: SkyEvent[] }> = {
  canopy: { glow: "#59b47d", sky: [] },
  pines: { glow: "#6a98b9", sky: [] },
  nebula: { glow: "#7257a4", sky: ["twinkle"] },
  ringed: { glow: "#c09e6f", sky: ["satellite"] },
  asteroids: { glow: "#819bb7", sky: ["meteor"] },
  milkyway: { glow: "#7890d0", sky: ["meteor", "twinkle"] },
  craters: { glow: "#9da5b0", sky: ["impact"] },
};

/**
 * Games: the game-jam games, each playable in place (its itch.io build) or,
 * for one that only downloads, watched, in a big handheld with the
 * cartridges fanned out above it. All of it is pixel art: the title
 * (PixelTitle), the handheld and cartridges, and the nebula behind
 * (a plain background image, rendered at build time by scripts/showcase/games-backgrounds.mjs),
 * with now and then a small event in its sky, drawn over the content (SkyEvents).
 */
export default function GamesSection() {
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(false);
  const map = scenes[BACKGROUND];
  const headRef = useRef<HTMLDivElement | null>(null);

  return (
    <section id="games" className={css.section} aria-labelledby="games-title" style={{ "--accent": GAMES[selected].accent, "--title-glow": SCENE[BACKGROUND].glow } as React.CSSProperties}>
      <div className={css.map} style={{ "--map": `url(${map.src})`, "--map-w": `${map.width * map.pixel}px`, "--map-h": `${map.height * map.pixel}px` } as React.CSSProperties} aria-hidden="true" />
      <div ref={headRef} className={css.head}>
        <PixelTitle id="games-title" className={css.title} text="Games" />
        <p className={css.pitch}>
          Games I made for game jams, playable right here
        </p>
      </div>
      <Handheld
        games={GAMES}
        selected={selected}
        onSelect={(i) => {
          const next = ((i % GAMES.length) + GAMES.length) % GAMES.length;
          if (next === selected) return;
          setPlaying(false);
          setSelected(next);
        }}
        playing={playing}
        onPlay={() => setPlaying(true)}
        onStop={() => setPlaying(false)}
      />
      <SkyEvents className={css.sky} events={SCENE[BACKGROUND].sky} head={headRef} />
    </section>
  );
}
