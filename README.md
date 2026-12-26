# SpanMark

Label translation errors in your browser. Select the wrong words, pick a category and a severity, export the report.

**Try it:** https://luigev-ctrl.github.io/spanmark/ (click **Load sample**)

- Opens TSV and CSV (source, target), XLIFF 1.2 and 2.x (including `.sdlxliff` and `.mqxliff`) and saved projects
- Labels any span in the source or the target, overlaps included, with a comment or correction
- Keyboard first: `1`–`6` category, `Q` `W` `E` severity
- Live score and CSV export for Excel
- No server, no install, no dependencies. Files are never uploaded.

## Categories and score

| Category | Severity | Points |
|---|---|---|
| Accuracy, Terminology, Fluency, Style, Locale, Formatting | Minor | 1 |
| | Major | 5 |
| | Critical | 10 |

The categories follow the style of [MQM](https://themqm.org/). The score is `100 - (points per 1000 source words) / 10`, with a floor of 0. It is a simple indicator, not a certified MQM scorecard, and on very short texts it drops quickly.

To change categories or weights, edit the top of `core.js`.

## Run locally

Open `index.html`. Tests need Node.js 18 or later:

```
node --test
```

## Privacy

Your work is autosaved in this browser's local storage. On a shared computer, clear the site data when you finish, and check your client agreement before opening confidential files.

## Limits

- XLIFF inline tags are removed from the displayed text, and the tool does not write XLIFF back.
- Word counting is approximate for languages written without spaces.

## License

MIT
