# Showchasr preview images

The five Shop stands, five featured custom stands and hero compositions are mockups, not product photography. Shop uses three original Showchasr sample cards and the existing Pikachu and Gengar card references listed below. Replace them with the seller’s own approved photos before commercial launch. The featured card art, names, logos and likenesses do not indicate endorsement or licensing.

## Reference material in the mockups

- [Kobe Bryant photograph, Sgt. Joseph A. Lee](https://commons.wikimedia.org/wiki/File:Kobe_Bryant_8.jpg) and [Michael Jordan 1985 dunk contest photograph](https://commons.wikimedia.org/wiki/File:Michael_Jordan_dunk_contest_February_1985.jpg) via Wikimedia Commons. Sports card layouts and foil treatments are illustrative designs, not authentic cards.
- [Los Angeles Lakers](https://cdn.nba.com/logos/nba/1610612747/primary/L/logo.svg) and [Chicago Bulls](https://cdn.nba.com/logos/nba/1610612741/primary/L/logo.svg) team marks via NBA.
- Pokémon card images: [Gengar](https://images.pokemontcg.io/swsh8/271_hires.png), [Pikachu](https://images.pokemontcg.io/swsh11tg/TG16_hires.png), [Charizard](https://images.pokemontcg.io/swsh9/154_hires.png) via Pokémon TCG API. Character illustrations via [PokéAPI](https://github.com/PokeAPI/sprites/tree/master/sprites/pokemon/other/official-artwork), numbers 94, 25, and 6.
- Background texture sources: [Dark Rock](https://polyhaven.com/a/dark_rock) and [Asphalt 02](https://polyhaven.com/a/asphalt_02), Poly Haven (CC0).

For replacements, the three main image files use a 1650 × 1111 landscape canvas. Cutout stand thumbnails use transparent 850 × 1013 WebP canvases.

The Classic Stand uses the seller’s `EXPORT DESIGNS HERE.stl` geometry with simulated black and gold filament, softbox reflections and a textured tabletop. `classic.webp` (1200 × 1200) shows the SHOWCHASR sample card in a clear holder seated in the front rails, with the solid backing intact and the longer part of the base behind it. The catalog and product dialog share this front view. The model stays private.

The Minimalist Stand uses the seller’s `TopLoaderStand.stl` geometry with a simulated frost-white filament finish. Both square studio renders include the tabletop and contact shadows. `minimal.webp` (850 × 850) shows the stand with an illustrative clear top loader and sample card; `minimal-detail.webp` (1100 × 1100) shows the stand alone. Keep the printable STL outside the public site.

The PSA Slab Stand uses the seller’s `EXPORT DESIGNS HERE (1).stl` geometry: a matte black cradle on a navy base, with a red rail above a white rail across the front of the base — both tapering away to nothing at the ends, so they read as a pair of chevrons — and an embossed `PSA` badge in the middle of them. The backrest leans back and its pocket is 82.5 × 136.47 mm — exactly a PSA slab in the stand’s own plane — so `psa.webp` (transparent 850 × 1013) shows a slab seated in that pocket: a dark card holder inside a polished acrylic rim, with the printed label across the top. The model stays private.

## Rebuilding the PSA render

The slab artwork is generated, not photographed:

- `assets/art/collector-series.png` is the graded card, rectified out of the earlier hand-drawn mockup. `scripts/extract_card_art.py` produced it; that mockup is the only source, so the committed file is now the master.
- `scripts/slab_art.py` draws the slab around it — the polished acrylic rim, the dark holder, the printed label, the glass sheen — at 10 px/mm.
- `scripts/render_psa.py` rasterises the STL and maps the slab onto the pocket. The trim on the base front is coloured from the two boundary lines in the seller’s own mesh, so the red and white rails follow the real geometry rather than being painted on.

```
python3 scripts/render_psa.py --stl /data/showchasr-stl/psa-slab-stand.stl \
    --out public/stands/psa.webp --az -108 --el 10 --fit 0.84
```

The label is set in Anton and the card face in the Showchasr wordmark; both fonts live in `assets/fonts/` so the render is reproducible without a network fetch.
