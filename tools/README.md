# Tools

Not needed to run the game. Run everything from the project folder.

**models/** makes the art. `python kit.py public/models/kit.glb` builds the props in Blender (`pip install bpy`). `tex.py public/textures` and `leaf.py` draw the surfaces. `atlas.py ghost <folder with the original models>` packs a fighter into one mesh and one texture. `view.py` renders props for a look.

**tests/** needs Playwright and the server on port 3200.
- `cheat.js` sends bad and dishonest messages to the server.
- `online.js 1v1 speedball` plays two browsers against each other. Also `2v2 castle` and `2v2 rooftop search_destroy`.
- `bomb.js` plants, explodes and defuses online.
- `sweep.js castle,rooftop` plays the bots through the other modes without drawing.
- `shot.js`, `thumb.js` and `cut.js` make pictures.
