import { describe, it, expect } from 'vitest';
import { navBarWidth, NAV_BAR_BASE_WIDTH, NAV_BAR_MAX_WIDTH } from '../user-message-nav';

describe('navBarWidth', () => {
  it('hovered bar reaches the max width', () => {
    expect(navBarWidth(0)).toBeCloseTo(NAV_BAR_MAX_WIDTH, 5);
  });

  it('decays monotonically toward the base width', () => {
    let prev = navBarWidth(0);
    for (let d = 1; d <= 4; d++) {
      const w = navBarWidth(d);
      expect(w).toBeLessThan(prev);
      expect(w).toBeGreaterThan(NAV_BAR_BASE_WIDTH);
      prev = w;
    }
  });

  it('converges to the base width for large distances', () => {
    const w = navBarWidth(100);
    expect(w).toBeGreaterThanOrEqual(NAV_BAR_BASE_WIDTH);
    expect(w).toBeLessThan(NAV_BAR_BASE_WIDTH + 0.01);
  });

  it('clamps negative distances to the hovered state', () => {
    expect(navBarWidth(-1)).toBe(navBarWidth(0));
    expect(navBarWidth(-3)).toBe(navBarWidth(0));
  });
});
