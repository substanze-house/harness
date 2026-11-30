# Contributing to Substance

Thanks for considering shipping a house. The bar is **low on rules, high on taste** — share something you'd actually use.

## Two ways to contribute

### 1. Submit a `house.json`

Easiest. Edit one in the `houses/` folder or create your own.

```bash
cp houses/midnight-house.json houses/your-house.json
# edit it
# open a PR
```

The PR template will ask:

- House name + one-line description
- 1 screenshot (light, dark, anything that shows the vibe)
- Where you made it / what it's for (optional, just nice to know)

### 2. Submit code

If you want to add a feature, fix a bug, or improve the engine itself — open an issue first. Engine changes are riskier than house changes because every house breaks differently. We'll work it out before you write code.

## House style guide (soft)

- **Name**: 1-3 words, lowercase, evocative. "midnight house", "paper house", "your house".
- **Icon**: 1 character, single emoji or unicode glyph. Renders in the brand square (32px).
- **Tagline**: < 80 chars. Reads in 1 second.
- **Brand**: 1 primary, 1 mint, 1 deep bg. Don't go pastel — the engine assumes a dark UI.
- **Fonts**: Use Google Fonts. The system loads them on startup. Self-hosting is on the roadmap.
- **Welcome headline**: `<headline> + <highlight>`. The highlight gets the gradient.
- **Agent**: keep it short, opinionated, in voice. Wren is the default; replace if you have a strong reason.

## What we don't accept

- Houses that promote misinformation, hate, or harm
- Houses that scrape / phish / impersonate real brands
- Houses with cryptominer Easter eggs

(Yes, the second one is obvious. Yes, someone has tried.)

## License

This version is available for recruitment and professional evaluation under the root LICENSE. Other uses require written permission from Antonio Jose De Padua Perez. Third-party components and earlier valid license grants retain their terms. Please contact substanze@substanze.ai before proposing contributions; no transfer of your rights is implied.
