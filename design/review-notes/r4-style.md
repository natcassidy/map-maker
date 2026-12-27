# Round 4: style

**Across my bar? No, narrowly.** Judged from stills, not motion.

**1. The story opens unnamed.** Mumbai is absent at 0.8s and cropped at 2.6s.
Fix: draw a line's first stop from 1.1s before the line starts (0.5s here), fading over 0.2s. Multiply every stop name's alpha by `clamp((W - 24*u - nameRight) / (60*u))`.

**2. Highlights look like plastic.** The fill covers paper and folds, and Lake Nasser is a white scar.
Fix, inside the highlight clip after `shade`:
- Repeat the grain block at `K.paper * fill`, then call `paperFolds` at alpha `fill`.
- After the outline: stroke lakes in `col`, `5*u/k`, clipped to the country; then fill lakes `K.water`, unclipped.
- Field notes country name: `#2B2114`, no halo.

**3. The arrow looks broken.**
Fix: replace all three `pen` calls with one 6u round-cap stroke in `K.pen`. Quadratic curve from the spot: tail (+120u, -84u), control (+20u, -90u), tip (+10u, -10u). Two 24u barbs, 30° either side of the shaft, drawn over `dr` 0.9 to 1. Jitter the control 2u at 12fps.
