import {
  FIRST_HOUR,
  FRAME_COUNT,
  FRAMES_PER_HOUR,
  framesAt,
  RESTING_HOUR,
} from "@/lib/landing/sun";
import type { Theme } from "@/lib/use-theme";

/** A new set of pictures goes into a new folder: these are cached for a year. */
const PICTURES = "/relief/v1";
/** The picture the page rests in: it has to be among the first ones. */
const RESTING_FRAME = (RESTING_HOUR - FIRST_HOUR) * FRAMES_PER_HOUR;
/** Phones get the pictures in 1200 x 667, like the first one in the CSS. */
const SMALL = "(max-width: 640px)";

/**
 * Draws the relief at any hour: one rendered picture per half hour, blended in
 * between. Outside React on purpose; it draws up to 60 times a second.
 */
export class ReliefPlayer {
  private readonly canvas: HTMLCanvasElement;
  private readonly theme: Theme;
  private readonly onDrawn: () => void;
  private readonly images = new Array<HTMLImageElement | undefined>(FRAME_COUNT);
  private loading: Promise<boolean> | null = null;
  private refining: Promise<void> | null = null;
  private hour = RESTING_HOUR;
  private stopped = false;

  constructor(canvas: HTMLCanvasElement, theme: Theme, onDrawn: () => void) {
    this.canvas = canvas;
    this.theme = theme;
    this.onDrawn = onDrawn;
  }

  /**
   * Fetches a picture for every full hour of light, once: enough for the sun
   * to cross the map, at half the weight. True when all of them arrived.
   */
  load(): Promise<boolean> {
    return (this.loading ??= this.fetchFrames((i) => i % 2 === RESTING_FRAME % 2, "low"));
  }

  /** The half hours in between, for someone who moves the light by hand. */
  refine(): Promise<void> {
    return (this.refining ??= this.load()
      .then(() => this.fetchFrames((i) => !this.images[i], "auto"))
      .then(() => this.draw()));
  }

  private async fetchFrames(
    wanted: (frame: number) => boolean,
    fetchPriority: "low" | "auto"
  ): Promise<boolean> {
    if (this.stopped) return false;
    const small = window.matchMedia(SMALL).matches;
    const width = small ? 1200 : 1800;
    // Setting the size empties the canvas, so only once.
    if (this.canvas.width !== width) {
      this.canvas.width = width;
      this.canvas.height = small ? 667 : 1000;
    }
    const frames = Array.from({ length: FRAME_COUNT }, (_, i) => i).filter(wanted);
    const results = await Promise.allSettled(
      frames.map(async (i) => {
        const image = new Image();
        // Behind the photographers' photos, which are what people came for.
        image.fetchPriority = fetchPriority;
        image.src = `${PICTURES}/${this.theme}-${small ? "s" : "l"}/${String(i).padStart(2, "0")}.webp`;
        await image.decode();
        this.images[i] = image;
      })
    );
    return !this.stopped && results.every((r) => r.status === "fulfilled");
  }

  show(hour: number): void {
    this.hour = hour;
    this.draw();
  }

  /** Nothing before the first picture is there. */
  draw(): void {
    const context = this.canvas.getContext("2d");
    const frames = framesAt(this.hour, (i) => !!this.images[i]);
    const base = frames && this.images[frames.from];
    if (this.stopped || !context || !base) return;
    const { to, blend } = frames;
    const { width, height } = this.canvas;
    context.globalAlpha = 1;
    context.drawImage(base, 0, 0, width, height);
    const next = this.images[to];
    if (blend > 0 && next) {
      context.globalAlpha = blend;
      context.drawImage(next, 0, 0, width, height);
    }
    this.onDrawn();
  }

  stop(): void {
    this.stopped = true;
  }
}
