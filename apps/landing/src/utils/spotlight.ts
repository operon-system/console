/**
 * Update `--spot-x` and `--spot-y` CSS custom properties relative to the
 * hovered element so `.landing-spotlight-card` tracks the pointer smoothly.
 */
export function handleSpotlightMove(event: MouseEvent): void {
  const target = event.currentTarget;
  if (!(target instanceof HTMLElement)) {
    return;
  }
  const rect = target.getBoundingClientRect();
  target.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
  target.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
}
