# locally-chat

A fork of [Excalidraw](https://github.com/excalidraw/excalidraw) that turns the single-canvas whiteboard into **many named note sessions**, each with its own drawing _and_ its own typed notes, stored on Cloudflare.

## What's different from upstream

Upstream Excalidraw persists exactly one scene, under the fixed `localStorage` keys `excalidraw` (elements) and `excalidraw-state` (appState). Reloading always brings back that one canvas, and there is no way to keep a second one.

### Note sessions

- **Any number of boards.** Create, rename, duplicate and delete them from the floating button next to the hamburger menu (also in the hamburger menu itself). The board you have open is restored on reload.
- **Renaming is the canvas name.** A session's name and the editor's canvas name (`appState.name`) are the same thing, so renaming in either place is reflected in the other.
- **Existing scenes are migrated.** On first load the old single-canvas `localStorage` keys are imported as your first note session and then cleared, so nothing is lost.

Which session is open is global rather than per-tab, preserving upstream's behaviour of every tab mirroring the same scene. Opening, renaming or deleting a session in one tab is picked up by the others.

### Per-session notes

The second floating button opens a notes panel over the left 60% of the window, with the editor dimmed to 0.6 opacity behind it. The text belongs to the session that is open — a board called `hero` has `hero`'s notes, not everyone's — and is saved as you type.

Notes are **markdown**, with a Write/Preview toggle in the panel header. GitHub-flavoured markdown is supported (tables, task lists, strikethrough). What is stored is the text you typed, not a rendered version of it, so nothing is lost if the renderer changes. Raw HTML in a note is shown as text rather than rendered — notes can travel between devices through a shared workspace key, so they are never trusted as markup.

### Stored on Cloudflare

The browser copy (indexedDB) is still the working copy, so the app keeps working offline and with no backend at all. On top of that, a Cloudflare Worker holds the durable copy:

- Each session's scene and notes are uploaded a moment after you stop editing, and pulled back on load.
- The two copies are merged per session by `updatedAt`, last write wins. Deletions are tombstoned server-side so they propagate instead of coming back.
- Storage is a **Durable Object with a SQLite store, one per workspace**. `wrangler deploy` creates the namespace itself, so there is no database to create by hand and no id to paste into `wrangler.jsonc`.
- A **workspace key** (shown at the bottom of the note sessions panel) is a random string this browser mints for itself. Paste it into another browser to open the same note sessions there. It is the only thing guarding a workspace — treat it like a password; there is no account system.

**Not synced:** images. Binary files stay in this browser's indexedDB, as upstream. A session pulled onto another device shows its shapes and notes but not its images.

**Size limit:** a Durable Object row caps out around 2MB, so the Worker rejects a scene over ~1.5MB. Such a session stays saved in the browser and the panel reports the failure.

### Upstream links removed

Every Excalidraw+ touchpoint is gone: the hamburger link and sign-up item, the top-right promo banner, the comments and presentation promo sidebar tabs, the "export to Excalidraw+" dialog action and command, the `/excalidraw-plus-export` iframe route, the end-to-end-encryption footer link, the AI and chat rate-limit upsells, and the `index.html` auto-redirect to `app.excalidraw.com`.

The upstream social links are gone too — GitHub, Follow us and Discord in the hamburger menu, and the same four (plus YouTube) in the command palette.

### Other changes

- **New installs open in dark mode.** The theme is app-wide rather than per-session, so switching boards no longer flips a dark editor back to light. Your choice is remembered in `localStorage`.
- **Styles panel on double-click.** A single click on a shape tool selects it; a double-click toggles its styles panel.

### Where the code lives

| Path | Purpose |
| --- | --- |
| `worker/index.ts` | The Cloudflare Worker: `/api/sessions` and the Durable Object store |
| `wrangler.jsonc` | Worker + static assets + Durable Object migration |
| `excalidraw-app/data/noteSessions.ts` | The session store: index, scenes, notes, cloud merge, migration |
| `excalidraw-app/data/cloudSync.ts` | Transport for the Worker API; the workspace key |
| `excalidraw-app/data/useNoteSessionNotes.ts` | Loads and debounce-saves the open session's notes |
| `excalidraw-app/data/LocalData.ts` | Saves the open session's scene; cross-session file cleanup |
| `excalidraw-app/data/localStorage.ts` | Loads a session's scene; storage sizing for the stats panel |
| `excalidraw-app/components/NoteSessionsPanel.tsx` | The sessions list and sync status |
| `excalidraw-app/components/NotesPanel.tsx` | The notes panel and its markdown preview |
| `excalidraw-app/components/NoteSessionsLauncher.tsx` | The floating buttons beside the hamburger |
| `excalidraw-app/App.tsx` | Session state, switching, cross-tab sync, boot-time cloud merge |
| `excalidraw-app/tests/noteSessions.test.ts` | Tests for the local storage layer |
| `excalidraw-app/tests/noteSessionsCloud.test.ts` | Tests for notes and cloud sync |
| `excalidraw-app/tests/NotesPanel.test.tsx` | Tests for the notes panel's markdown rendering |

## Running it

```bash
yarn            # install
yarn start      # dev server on http://localhost:3000 (no Worker: browser-only)
yarn build:app  # production build into excalidraw-app/build
```

To exercise cloud sync locally, build first, then run the Worker — it serves the built app _and_ the API on one port:

```bash
yarn build:app
npx wrangler dev --local --port 8787   # http://127.0.0.1:8787
```

`yarn start` proxies `/api` to `127.0.0.1:8787`, so you can also run `wrangler dev` alongside the vite dev server.

### Deploying

From the repo root (yarn workspaces only install correctly from there):

```bash
yarn build:app
npx wrangler deploy
```

In the Cloudflare dashboard the equivalent settings are build command `yarn build:app`, deploy command `npx wrangler deploy`, root directory `/`.

Checks, all of which pass on this branch:

```bash
yarn test:typecheck
npx tsc -p worker/tsconfig.json   # the Worker has its own tsconfig
yarn test:code
yarn test:app --watch=false
```

---

Upstream project readme follows.

---

<a href="https://excalidraw.com/" target="_blank" rel="noopener">
  <picture>
    <source media="(prefers-color-scheme: dark)" alt="Excalidraw" srcset="https://excalidraw.nyc3.cdn.digitaloceanspaces.com/github/excalidraw_github_cover_2_dark.png" />
    <img alt="Excalidraw" src="https://excalidraw.nyc3.cdn.digitaloceanspaces.com/github/excalidraw_github_cover_2.png" />
  </picture>
</a>

<h4 align="center">
  <a href="https://excalidraw.com">Excalidraw Editor</a> |
  <a href="https://plus.excalidraw.com/blog">Blog</a> |
  <a href="https://docs.excalidraw.com">Documentation</a> |
  <a href="https://plus.excalidraw.com">Excalidraw+</a>
</h4>

<div align="center">
  <h2>
    An open source virtual hand-drawn style whiteboard. </br>
    Collaborative and end-to-end encrypted. </br>
  <br />
  </h2>
</div>

<br />
<p align="center">
  <a href="https://github.com/excalidraw/excalidraw/blob/master/LICENSE">
    <img alt="Excalidraw is released under the MIT license." src="https://img.shields.io/badge/license-MIT-blue.svg"  /></a>
  <a href="https://www.npmjs.com/package/@excalidraw/excalidraw">
    <img alt="npm downloads/month" src="https://img.shields.io/npm/dm/@excalidraw/excalidraw"  /></a>
  <a href="https://docs.excalidraw.com/docs/introduction/contributing">
    <img alt="PRs welcome!" src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat"  /></a>
  <a href="https://discord.gg/UexuTaE">
    <img alt="Chat on Discord" src="https://img.shields.io/discord/723672430744174682?color=738ad6&label=Chat%20on%20Discord&logo=discord&logoColor=ffffff&widget=false"/></a>
  <a href="https://deepwiki.com/excalidraw/excalidraw">
    <img alt="Ask DeepWiki" src="https://deepwiki.com/badge.svg" /></a>
  <a href="https://twitter.com/excalidraw">
    <img alt="Follow Excalidraw on Twitter" src="https://img.shields.io/twitter/follow/excalidraw.svg?label=follow+@excalidraw&style=social&logo=twitter"/></a>
</p>

<div align="center">
  <figure>
    <a href="https://excalidraw.com" target="_blank" rel="noopener">
      <img src="https://excalidraw.nyc3.cdn.digitaloceanspaces.com/github%2Fproduct_showcase.png" alt="Product showcase" />
    </a>
    <figcaption>
      <p align="center">
        Create beautiful hand-drawn like diagrams, wireframes, or whatever you like.
      </p>
    </figcaption>
  </figure>
</div>

## Features

The Excalidraw editor (npm package) supports:

- 💯&nbsp;Free & open-source.
- 🎨&nbsp;Infinite, canvas-based whiteboard.
- ✍️&nbsp;Hand-drawn like style.
- 🌓&nbsp;Dark mode.
- 🏗️&nbsp;Customizable.
- 📷&nbsp;Image support.
- 😀&nbsp;Shape libraries support.
- 🌐&nbsp;Localization (i18n) support.
- 🖼️&nbsp;Export to PNG, SVG & clipboard.
- 💾&nbsp;Open format - export drawings as an `.excalidraw` json file.
- ⚒️&nbsp;Wide range of tools - rectangle, circle, diamond, arrow, line, free-draw, eraser...
- ➡️&nbsp;Arrow-binding & labeled arrows.
- 🔙&nbsp;Undo / Redo.
- 🔍&nbsp;Zoom and panning support.

## Excalidraw.com

The app hosted at [excalidraw.com](https://excalidraw.com) is a minimal showcase of what you can build with Excalidraw. Its [source code](https://github.com/excalidraw/excalidraw/tree/master/excalidraw-app) is part of this repository as well, and the app features:

- 📡&nbsp;PWA support (works offline).
- 🤼&nbsp;Real-time collaboration.
- 🔒&nbsp;End-to-end encryption.
- 💾&nbsp;Local-first support (autosaves to the browser).
- 🔗&nbsp;Shareable links (export to a readonly link you can share with others).

We'll be adding these features as drop-in plugins for the npm package in the future.

## Quick start

**Note:** following instructions are for installing the Excalidraw [npm package](https://www.npmjs.com/package/@excalidraw/excalidraw) when integrating Excalidraw into your own app. To run the repository locally for development, please refer to our [Development Guide](https://docs.excalidraw.com/docs/introduction/development).

Use `npm` or `yarn` to install the package.

```bash
npm install react react-dom @excalidraw/excalidraw
# or
yarn add react react-dom @excalidraw/excalidraw
```

Check out our [documentation](https://docs.excalidraw.com/docs/@excalidraw/excalidraw/installation) for more details!

## Contributing

- Missing something or found a bug? [Report here](https://github.com/excalidraw/excalidraw/issues).
- Want to contribute? Check out our [contribution guide](https://docs.excalidraw.com/docs/introduction/contributing) or let us know on [Discord](https://discord.gg/UexuTaE).
- Want to help with translations? See the [translation guide](https://docs.excalidraw.com/docs/introduction/contributing#translating).

## Integrations

- [VScode extension](https://marketplace.visualstudio.com/items?itemName=pomdtr.excalidraw-editor)
- [npm package](https://www.npmjs.com/package/@excalidraw/excalidraw)

## Who's integrating Excalidraw

[Google Cloud](https://googlecloudcheatsheet.withgoogle.com/architecture) • [Meta](https://meta.com/) • [CodeSandbox](https://codesandbox.io/) • [Obsidian Excalidraw](https://github.com/zsviczian/obsidian-excalidraw-plugin) • [Replit](https://replit.com/) • [Slite](https://slite.com/) • [Notion](https://notion.so/) • [HackerRank](https://www.hackerrank.com/) • and many others

## Sponsors & support

If you like the project, you can become a sponsor at [Open Collective](https://opencollective.com/excalidraw) or use [Excalidraw+](https://plus.excalidraw.com/).

## Thank you for supporting Excalidraw

[<img src="https://opencollective.com/excalidraw/tiers/sponsors/0/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/0/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/1/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/1/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/2/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/2/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/3/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/3/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/4/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/4/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/5/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/5/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/6/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/6/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/7/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/7/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/8/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/8/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/9/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/9/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/10/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/10/website)

<a href="https://opencollective.com/excalidraw#category-CONTRIBUTE" target="_blank"><img src="https://opencollective.com/excalidraw/tiers/backers.svg?avatarHeight=32"/></a>

Last but not least, we're thankful to these companies for offering their services for free:

[![Vercel](./.github/assets/vercel.svg)](https://vercel.com) [![Sentry](./.github/assets/sentry.svg)](https://sentry.io) [![Crowdin](./.github/assets/crowdin.svg)](https://crowdin.com)
