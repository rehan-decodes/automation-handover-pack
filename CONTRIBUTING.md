# Contributing

The most useful report is a sentence that was wrong. Send the step's type, its version and the action it's set to, and say what it really does. Please rebuild the case with invented names. Never paste a client's workflow here, because issues are public.

To run the tests you need Node 24:

```bash
npm ci
npm test
npx playwright install chromium
npm run test:e2e
```

To add a case:

1. Write the sentence you expect in `tests/sentences.test.ts` and watch it fail.
2. Add the wording to `src/words.ts`. If you aren't sure it's always true, leave it out. "Uses Slack" is better than a wrong sentence.
3. If a key got through, add a made-up one of the same shape to `tests/safety.test.ts`, put together from parts so scanners don't take it for a leak.

Only `src/pick.ts` may read values from a step. Everything after it sees names and a few known settings, and that's what keeps your client's data off the page.

`npm run artifact` puts a smaller version into one file, `dist-artifact/index.html`, for a Claude artifact. Its source is in `artifact/`, and the browser tests run on that file too.

For a new n8n version, run `npm run defaults -- 3.7.8 2.50.22 1.123.113` with the new number first, then the tests.

A change that adds a score, an upload or AI text won't be merged.
