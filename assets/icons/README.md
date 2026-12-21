# Icons

**Viskoe:** the user-interface glyphs in [`ui/`](./ui/) are from [Phosphor Icons](https://phosphoricons.com) (regular and fill weights), licensed under the MIT license. See [`PHOSPHOR-LICENSE`](./PHOSPHOR-LICENSE). They replaced the Central icons that Bluesky licensed for its own use. To regenerate them: `python3 scripts/icons/phosphor_swap.py && pnpm icons:generate`.

The Phosphor notice above does not cover:

| Not covered here | Rights holder | See |
|---|---|---|
| `flags/` | @catamphetamine, MIT licensed | [`flags/README.md`](./flags/README.md) |
| `community/` | Third-party services | [`community/README.md`](./community/README.md) |
| `brands/` | Bluesky Social PBC, Apple Inc., and Google LLC | [`ASSETS.md`](../../ASSETS.md#3-bluesky-trademarks-and-brand-assets) and [`ASSETS.md`](../../ASSETS.md#5-third-party-trademarks) |
| Non-Central artwork in `custom/` | Its respective rights holder | [`ASSETS.md`](../../ASSETS.md) |

Adding an icon? Give the SVG its exact TypeScript export name, place it in the policy directory
that describes it, and run `pnpm icons:generate`. Names in `ui/` must include their style tokens,
for example `ArrowTop_Stroke2_Corner0_Rounded.svg`; codegen rejects bare or incomplete names. If
it came from Central, this notice already covers it. If it came from anywhere else, add it to
[`ASSETS.md`](../../ASSETS.md) so the notice does not go stale.
