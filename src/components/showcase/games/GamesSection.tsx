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

/** What happens in each background's sky now and then (SkyEvents). */
const SKY: Record<Scene, SkyEvent[]> = {
  canopy: [],
  pines: [],
  // The user had the nebula's star flares removed (2026-12-10): it stands still.
  nebula: [],
  ringed: ["satellite"],
  asteroids: ["meteor"],
  milkyway: ["meteor", "twinkle"],
  craters: ["impact"],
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
  const leadRef = useRef<HTMLDivElement | null>(null);

  return (
    <section id="games" className={css.section} aria-labelledby="games-title" style={{ "--accent": GAMES[selected].accent } as React.CSSProperties}>
      <div className={css.map} style={{ "--map": `url(${map.src})`, "--map-w": `${map.width * map.pixel}px`, "--map-h": `${map.height * map.pixel}px` } as React.CSSProperties} aria-hidden="true" />
      <Handheld
        head={
          <div>
            <PixelTitle id="games-title" className={css.title} text="Games" />
            <p className={css.pitch}>Games I made for game jams, playable right here</p>
          </div>
        }
        lead={leadRef}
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
      <SkyEvents className={css.sky} events={SKY[BACKGROUND]} lead={leadRef} />
    </section>
  );
}
