import { FRAME_COUNT, framesAt, RESTING_HOUR } from "@/lib/landing/sun";
import type { Theme } from "@/lib/use-theme";

/** A new set of pictures goes into a new folder: these are cached for a year. */
const PICTURES = "/relief/v1";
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
  private hour = RESTING_HOUR;
  private stopped = false;

  constructor(canvas: HTMLCanvasElement, theme: Theme, onDrawn: () => void) {
    this.canvas = canvas;
    this.theme = theme;
    this.onDrawn = onDrawn;
  }

  /** Fetches the pictures once; true when every one of them arrived. */
  load(): Promise<boolean> {
    return (this.loading ??= this.fetchAll());
  }

  private async fetchAll(): Promise<boolean> {
    const small = window.matchMedia(SMALL).matches;
    this.canvas.width = small ? 1200 : 1800;
    this.canvas.height = small ? 667 : 1000;
    const results = await Promise.allSettled(
      Array.from({ length: FRAME_COUNT }, async (_, i) => {
        const image = new Image();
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

  /** Nothing before the first picture is there; the nearest one until all are. */
  draw(): void {
    const context = this.canvas.getContext("2d");
    const { from, to, blend } = framesAt(this.hour);
    const base = this.images[from] ?? this.nearest(from);
    if (this.stopped || !context || !base) return;
    const { width, height } = this.canvas;
    context.globalAlpha = 1;
    context.drawImage(base, 0, 0, width, height);
    const next = this.images[to];
    if (blend > 0 && next && this.images[from]) {
      context.globalAlpha = blend;
      context.drawImage(next, 0, 0, width, height);
    }
    this.onDrawn();
  }

  private nearest(index: number): HTMLImageElement | undefined {
    for (let away = 1; away < FRAME_COUNT; away++) {
      const image = this.images[index - away] ?? this.images[index + away];
      if (image) return image;
    }
  }

  stop(): void {
    this.stopped = true;
  }
}
