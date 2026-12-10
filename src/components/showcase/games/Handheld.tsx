"use client";

import { type CSSProperties, type ReactNode, type RefObject } from "react";
import GameInfo from "./GameInfo";
import GameScreen from "./GameScreen";
import { screenAspect, type Game } from "./games";
import css from "./Handheld.module.css";
import PixelArt from "./PixelArt";
import { useSwap } from "./useSwap";

/** How the cartridges lie, spilled out loose: each one's tilt (deg), drop (in --p) and place in the pile. */
const SPRAWL = [
  { tilt: -7, drop: 4, z: 2 },
  { tilt: 5, drop: 0, z: 1 },
  { tilt: -2, drop: 6, z: 3 },
  { tilt: 8, drop: 1, z: 1 },
  { tilt: -5, drop: 5, z: 2 },
];

interface HandheldProps {
  /** The section's heading, set at the top of the left column, over the cartridges. */
  head: ReactNode;
  /** The left column (the sky events find the open sky round the heading and over the cartridges in it). */
  lead: RefObject<HTMLDivElement | null>;
  games: Game[];
  selected: number;
  onSelect: (i: number) => void;
  playing: boolean;
  onPlay: () => void;
  onStop: () => void;
}

/**
 * The handheld. One big handheld (an original design) holds the
 * game: its cartridge sits in the slot on top, and the others fan out above
 * it, to the left. It's pixel art, like the whole section: stepped corners,
 * flat colours in hard bands, a pixel outline, pixel-font labels, the covers
 * in pixels; only the game itself is drawn smooth. Its shell is the same charcoal for every game, and its screen takes
 * the game's own shape at a fixed height. Everything drawn is on the
 * section's one pixel grid (--p). Its controls work: L and R, the
 * d-pad's left and right, and SELECT switch games; A and START play; B stops.
 * A switch pops the cartridge out and drops the next one in, and the screen
 * boots with the game's title. Over it, the section's heading and the
 * cartridges, spilled out loose, are on the left and the game's words (its
 * manual) on the right.
 */
export default function Handheld({ head, lead, games, selected, onSelect, playing, onPlay, onStop }: HandheldProps) {
  const { shown, phase } = useSwap(selected, 420, 1000);
  const game = games[shown];

  const prompt = (
    <button type="button" className={css.prompt} onClick={onPlay}>
      <span className={css.promptChip}>
        Press <span className={css.promptKey}>A</span> to {game.build ? "play" : "watch"}
      </span>
    </button>
  );

  return (
    <div className={css.layout} style={{ "--accent": game.accent } as CSSProperties}>
      <div className={css.top}>
        <div ref={lead} className={css.lead}>
          {head}
          <div className={css.sky} aria-hidden="true" />
          <div className={css.carts} role="group" aria-label="Games">
          {games.map((g, i) => (
            <button
              key={g.slug}
              type="button"
              className={css.cart}
              aria-pressed={i === selected}
              aria-label={g.work.title}
              onClick={() => onSelect(i)}
              style={{ "--accent": g.accent, "--tilt": `${SPRAWL[i % SPRAWL.length].tilt}deg`, "--drop": SPRAWL[i % SPRAWL.length].drop, "--z": SPRAWL[i % SPRAWL.length].z } as CSSProperties}
            >
              <Cartridge src={g.work.media.image} title={g.work.title} />
            </button>
          ))}
          </div>
        </div>
        {/* Every game's words in one cell, the shown one visible: the row is always the tallest's height. */}
        <div className={css.manual}>
          {games.map((g, i) => (
            <div key={g.slug} className={css.page} data-on={i === shown} aria-hidden={i !== shown} inert={i !== shown}>
              <GameInfo game={g} paragraphs={2} />
            </div>
          ))}
        </div>
      </div>

      <div className={css.device} data-phase={phase} data-playing={playing}>
        <div className={css.slotCart} aria-hidden="true">
          <Cartridge src={game.work.media.image} title={game.work.title} />
        </div>
        <button type="button" className={css.shoulder} data-side="l" onClick={() => onSelect(selected - 1)} aria-label="L: previous game">
          L
        </button>
        <button type="button" className={css.shoulder} data-side="r" onClick={() => onSelect(selected + 1)} aria-label="R: next game">
          R
        </button>

        <div className={css.case}>
        {/* A pixel outline and a hard drop shadow, as layers of their own: the game's screen is never under a filter. */}
        <span className={css.caseDrop} aria-hidden="true" />
        <span className={css.caseEdge} aria-hidden="true" />
        <div className={css.body}>
          <div className={css.left}>
            <div className={css.dpad}>
              <span className={css.arm} data-dir="v" aria-hidden="true" />
              <span className={css.arm} data-dir="h" aria-hidden="true" />
              <span className={css.notch} data-dir="up" aria-hidden="true" />
              <span className={css.notch} data-dir="down" aria-hidden="true" />
              <button type="button" className={css.dir} data-dir="left" onClick={() => onSelect(selected - 1)} aria-label="Previous game" />
              <button type="button" className={css.dir} data-dir="right" onClick={() => onSelect(selected + 1)} aria-label="Next game" />
            </div>
            <span className={css.grille} aria-hidden="true" />
          </div>

          {/* The bezel hugs the game's own shape at a fixed height: no bars, and the handheld never changes height. */}
          <div className={css.bezel} style={{ "--aspect": screenAspect(game) } as CSSProperties}>
            <div className={css.glass}>
              <GameScreen game={game} playing={playing} onPlay={onPlay} prompt={prompt} className={css.screen} />
              <div className={css.boot} aria-hidden="true">
                <span className={css.bootTitle}>{game.work.title}</span>
              </div>
              <span className={css.shine} aria-hidden="true" />
            </div>
            <div className={css.strip} aria-hidden="true">
              <span className={css.power}>
                <span className={css.led} />
                Power
              </span>
              <span className={css.brand}>
                <b>AS</b> Pocket
              </span>
            </div>
          </div>

          <div className={css.right}>
            <div className={css.faceButtons}>
              <button type="button" className={css.round} data-key="b" onClick={onStop} disabled={!playing} aria-label="B: stop">
                B
              </button>
              <button type="button" className={css.round} data-key="a" onClick={onPlay} disabled={playing} aria-label={game.build ? "A: play" : "A: watch"}>
                A
              </button>
            </div>
            <div className={css.pills}>
              <button type="button" className={css.pill} onClick={() => onSelect(selected + 1)}>
                <span className={css.pillCap} aria-hidden="true" />
                Select
              </button>
              <button type="button" className={css.pill} onClick={playing ? onStop : onPlay}>
                <span className={css.pillCap} aria-hidden="true" />
                {playing ? "Stop" : "Start"}
              </button>
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

/** A cartridge: a notched shell, the cover art on its label in pixels (one to a --p), grip ridges at the foot. */
function Cartridge({ src, title }: { src: string; title: string }) {
  return (
    <span className={css.shell}>
      <span className={css.label}>
        <PixelArt src={src} cols={24} rows={18} className={css.labelArt} />
        <span className={css.labelTitle}>{title}</span>
      </span>
      <span className={css.ridges} aria-hidden="true" />
    </span>
  );
}
