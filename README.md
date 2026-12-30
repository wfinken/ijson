# iJSON

Paste JSON and get types for nine languages. Runs entirely in the browser; your JSON never leaves your machine.

**[ijson.williamfinken.com](https://ijson.williamfinken.com)**

![JSON on the left, the types made from it on the right](public/og.jpg)

## What it does

- **Languages**: TypeScript, Python, Go, Rust, Swift, C#, Java, Kotlin and Dart, each in its own naming style. Keys that have to be renamed stay mapped to the original.
- **Styles**: interfaces or type aliases, dataclasses, Pydantic or TypedDict, records or classes, and so on.
- **Reads every item in a list**, so a key missing from some is optional and one that is sometimes `null` is nullable.
- **Tells apart** whole numbers, 64-bit numbers and decimals (`1.0` counts as a decimal), and objects used as lookups by id or date.
- **Linked lines**: point at a line of code to see the JSON it came from, and the other way around.
- **Editor**: format, undo, drop or open a file, and plain-language errors on the line that has the problem.

## Development

Needs Node.js 22 or newer.

```bash
npm install
npm run dev      # http://localhost:5173
npm run lint
npm test
npm run build
npm run deploy   # Cloudflare Workers; builds first
```

Pushing to `main` deploys through Cloudflare Workers Builds.

## How it fits together

`src/convert` turns text into code and knows nothing about React or the page.

| Path | Role |
| --- | --- |
| `src/convert/parse.js` | JSON parser that keeps positions and numbers as written |
| `src/convert/infer.js` | Works out types from every value seen in one place, and names them |
| `src/convert/languages.js` | One printer per language |
| `src/convert/names.js` | Naming styles and singular forms |
| `src/lib` | Example, highlighting, line links, saved settings |
| `src/components` | The React interface |

To add a language, add a printer to `languages.js` and list it in `LANGUAGES`. The page picks up its name, color, styles and switches from there.

The page's security policy (`public/_headers`) blocks all outgoing requests from scripts, so nothing you paste can be sent anywhere. Settings are saved in the browser; the JSON isn't.

Built with React, Vite and [Fontsource](https://fontsource.org).
