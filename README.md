# Pepe Sudoku

A sudoku game that runs entirely in the browser. It has no build step and no dependencies.

- `index.html` is the page.
- `css/style.css` holds the styles.
- `js/sudoku.js` is the engine: solver, solution counter, puzzle generator and rule checks.
- `js/app.js` is the UI: input, notes, undo, hints, timer and saving to `localStorage`.

## Run locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly also works.

## Deploy to GitHub Pages

1. Push this folder as the root of a GitHub repository.
2. In the repository, open Settings → Pages.
3. Under "Build and deployment", set Source to "Deploy from a branch".
4. Choose the `main` branch and the `/ (root)` folder, then save.

The site is served at `https://<user>.github.io/<repo>/`. All asset paths are relative, so the site works under that sub-path.
