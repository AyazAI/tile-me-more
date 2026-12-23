# Tile Me More

Draw anything. It bends your doodle just enough to fill the page with no gaps.

![A cat doodle turning into a wall of interlocking cats](demo.gif)

**Try it:** https://ayazai.github.io/tile-me-more/

- Draw one closed shape, then give it a face. The face bends along with the shape.
- Get up to eight ways to fit it together, best first.
- Slide between your doodle and the finished tile to watch the gaps close.
- Push the edge: drag any part of the outline and the matching part moves too, so the gaps stay closed.
- Save a wallpaper, an SVG or a page to colour in, or copy a link that holds the drawing.

It is one HTML file. Nothing is uploaded, and there is no API key.

## Is it AI?

No. It is geometry and a search.

## How it works

1. **Read the drawing.** The pen strokes become one outline, plus the lines inside it.
2. **Try every way to cut the outline.** A shape tiles the plane if its edge can be cut into five or six pieces that match up by a slide, a turn, a half turn or a flip. There are nine general families of these rules. For each one, the page tries every cut of a 30 or 36 point version of your outline. The best tile for a cut is a small least squares problem, and running sums make each one quick.
3. **Bend the drawing onto the best cuts.** Links along the outline and across its inside try to keep their length while each part is free to turn, so a leg stays a leg. Parts near the lines you drew inside, such as a face, are kept stiffer. The cuts then slide along the outline while that helps.
4. **Rank them** by how much bending was needed and how much of the doodle the tile still covers.
5. **Colour them.** It looks for the fewest colours, up to four, where neighbours differ and the pattern keeps its symmetry.

The search takes a few seconds on a laptop. The sample doodles are worked out ahead of time.

## What it does badly

Chunky shapes with a few bumps work best. Stick figures and anything with long thin limbs get bent a lot, and may stop looking like themselves. If you draw several separate shapes, only the biggest is used. It has been tested in Chrome only.

## Run it, change it

Open `index.html`. To rebuild it after editing `src/`:

    node build.mjs

    node tools/pick.mjs           # redo the sample fits after changing the solver or the doodles
    node test/tiling.mjs cat      # checks every spot is covered exactly once, in every family
    node test/browser.cjs /tmp    # drives the page in Chrome, needs playwright

`src/solver.js` has no dependencies and can be used by itself.

## Thanks

Finding the closest tile to a given shape is known as Escherization. Craig S. Kaplan and David H. Salesin set the problem in 2000. Hiroshi Koizumi and Kokichi Sugihara turned it into a neat matrix problem in 2011, and Yuichi Nagata and Shinji Imahori showed how to search every cut. The nine families come from Heinrich Heesch and Otto Kienzle, with the numbering of Branko Grünbaum and G. C. Shephard. This is a new implementation of those ideas, not their code. No artwork by M. C. Escher is used here.

Other tools worth a look: [Escherllate](https://escherllate.app/), a sketchbook that repeats your strokes across a tiling, and [escherize](https://github.com/larserikdyrud/escherize), Escherization for .NET.

Fonts: Londrina Solid and Karla, both under the SIL Open Font License (see `font/`). Code: MIT.
