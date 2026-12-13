# Foundry.cpp (Stage 1)

Pixel-art factory automation game. Stage 1: terrain, worker, building, conveyors, mine -> smelt -> sell.

## Run locally
ES modules need a web server (opening index.html by double-click will not work):

    python3 -m http.server 8000
    # open http://localhost:8000

## Deploy on GitHub Pages
1. Push all files to a GitHub repo (index.html at the repo root).
2. Repo -> Settings -> Pages.
3. Source: "Deploy from a branch". Branch: main, folder: / (root). Save.
4. After a minute the game is live at https://<user>.github.io/<repo>/
All paths are relative, so the repo subpath works.

## Controls
WASD/arrows move, Space hand-mines ore, E sells carried items at a Seller,
1-5 select tool, click/drag builds, right-click removes (50% refund), R rotates.
