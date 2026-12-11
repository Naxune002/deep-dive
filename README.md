# Deep Dive

Play: [https://naxune002.github.io/](https://cdn.jsdelivr.net/gh/Naxune002/deep-dive@4649ef6/deepdive.svg)
From any site's console: `import('https://naxune002.github.io/d.js')`

## Files
- `index.html` – the game page
- `d.js` – the game code (no prompts or answers inside)
- `data/prompts.json` – the list of prompts
- `data/answers.json` – the accepted answers for each prompt

## Adding a prompt
1. In `data/prompts.json`, add `{ "id": "your-id", "q": "Name a ..." }` to the `prompts` list.
2. In `data/answers.json`, add a matching entry:

```json
"your-id": {
  "1": ["most common answers"],
  "2": ["..."],
  "3": ["..."],
  "4": ["..."],
  "5": ["rarest answers (100 points)"]
}
```

- Tier 1 = 15 pts, 2 = 35, 3 = 60, 4 = 80, 5 = 100.
- Put other names for the same answer in one string, split by `/`: `"kiwi/kiwifruit"`.
- Capitals, accents, punctuation, plurals and small typos are handled automatically.
- If an answer appears in two tiers, the more common tier wins.
- A prompt with no matching answers entry is skipped (you'll see a warning in the console).
- Ids must match exactly between the two files.
