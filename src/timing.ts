export const safeSpeed = (speed: number): number =>
  Number.isFinite(speed) && speed > 0 ? speed : 1;

export const delayMs = (ms: number, speed: number): number => {
  if (!Number.isFinite(ms)) return 0;
  return Math.max(0, ms / safeSpeed(speed));
};

export const pauseDelay = (ms: number, speed: number, reduced: boolean, reducedMs = 0): number =>
  reduced ? Math.max(0, reducedMs) : delayMs(ms, speed);

export const cameraDelay = (ms: number, speed: number, reduced: boolean): number =>
  reduced ? 0 : Math.max(1, delayMs(ms, speed));

export const pause = (ms: number, speed: number, reduced: boolean, reducedMs = 0): Promise<void> =>
  new Promise<void>(resolve => setTimeout(resolve, pauseDelay(ms, speed, reduced, reducedMs)));