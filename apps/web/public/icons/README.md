# PWA icons

`apps/web/src/app/manifest.ts` references three PNG files:

| File                        | Size      | Purpose  |
| --------------------------- | --------- | -------- |
| `icon-192x192.png`          | 192 × 192 | General  |
| `icon-512x512.png`          | 512 × 512 | General  |
| `icon-512x512-maskable.png` | 512 × 512 | Maskable |

AMSpace uses the light logo (`../logo-light.png`) on a solid dark background
(`#171122`) in every launcher icon. The installed icon uses this design
regardless of the current in-app theme.

Extend the solid background to the edges of the maskable icon. Keep
important artwork inside a central circle with a diameter of 80% of the
icon's side length so launcher cropping preserves it.
Follow the [downstream rebrand checklist](../../../../docs/frontend/brand-theme-and-tokens.md#downstream-rebrand-checklist)
for validation, copying and manifest colors.
