# Foundry.cpp

Pixel-art factory automation game.

## Files (all required)
    index.html
    style.css
    src/util.js  src/world.js  src/player.js  src/sprites.js  src/terrain.js  src/code.js
    src/compiler.worker.js  src/runner.worker.js  src/main.js

## Run locally
ES modules need a web server (double-clicking index.html will not work):

    python3 -m http.server 8000     # then open http://localhost:8000

## Deploy on GitHub Pages
Push everything to the repo root, then Settings -> Pages -> Deploy from a branch -> main / (root).
If the game shows a red error box, a file is missing: compare your repo to the list above.

## Controls
WASD/arrows move, Space hand-mines, E sells carried items next to a Seller,
1-8 select tool, T opens the C++ terminal, click/drag builds, right-click removes, R rotates.

## C++ terminal (Stage 3)
Press T. Your program is real C++ compiled in the browser by Clang running as WebAssembly, inside a sandboxed worker.
The compiler (~100 MB) is downloaded from a CDN the first time you press RUN, then cached by the browser.
Optional self-hosting: run `npm pack @yowasp/clang@22.0.0-git20695-13`, unpack it, and copy the folder to `vendor/yowasp-clang/`
(needs a normal `git push`; GitHub's web uploader refuses files over 25 MB).
