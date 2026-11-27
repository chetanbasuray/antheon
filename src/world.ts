/** World geometry shared by the simulation and the scene (kept Phaser-free so tests can import it). */
export const W = 1280;
export const H = 720;
export const SKY_H = Math.round(H * 0.3);
export const SURFACE_Y = SKY_H + 40;

/** Six surface spots for monuments, alternating sides, clear of the nest mound in the middle. */
const SLOTS = [0.13, 0.87, 0.28, 0.72, 0.4, 0.6];
/** x for the n-th monument; repeats after six shift sideways so they don't stack exactly. */
export function monumentSlotX(n: number): number {
  return Math.round(W * SLOTS[n % 6] + (Math.floor(n / 6) % 2 ? 45 : 0) * (SLOTS[n % 6] < 0.5 ? -1 : 1));
}
