const JSON_TOKENS = /("(?:\\.|[^"\\\n])*")(\s*:)?|-?\d[\d.eE+-]*|\b(?:true|false|null)\b/g;

const KEYWORDS = `as break case class const data default enum export factory final for from func get if import init
    interface let new package private public pub readonly record required return self set static struct switch this
    throws try type use using val var void null None nullable`.split(/\s+/).join('|');
const PRIMITIVES = 'any bool boolean double dynamic f64 float float64 i64 int int64 dict list long map number str string unknown'.replaceAll(' ', '|');

const CODE_TOKENS = new RegExp([
    /(?<comment>\/\/.*|(?<=^|\s)# .*|#nullable.*)/,
    /(?<string>"(?:\\.|[^"\\])*"(?!\??:)|(?<!\w)'(?:\\.|[^'\\])*'|`json:.*`)/,
    /(?<note>@\w+|#\[\w+|\[(?=JsonPropertyName)|(?<=\[)JsonPropertyName)/,
    new RegExp(`(?<![\\w.])(?<keyword>${KEYWORDS})(?![\\w]|\\??:)`),
    new RegExp(`(?<![\\w.])(?<type>(?:${PRIMITIVES})(?![\\w]|\\??:)|(?<=class )\\p{Lu}[\\p{L}\\p{Nd}_]*|\\p{Lu}[\\p{L}\\p{Nd}_]*(?![\\p{L}\\p{Nd}_]|\\??:))`, 'u'),
].map((part) => part.source).join('|'), 'gu');

function paint(text, pattern, classify) {
    const out = [];
    let last = 0;
    for (const match of text.matchAll(pattern)) {
        const className = classify(match);
        if (!className) continue;
        if (match.index > last) out.push(text.slice(last, match.index));
        out.push(<span key={match.index} className={className}>{match[1] && match[2] ? match[1] : match[0]}</span>);
        last = match.index + (match[1] && match[2] ? match[1] : match[0]).length;
    }
    out.push(text.slice(last));
    return out;
}

/** Colors values, since those are what become types. Keys stay plain. */
export const paintJson = (text) => paint(text, JSON_TOKENS, (match) => (match[2] ? null : 'tok-type'));

export function paintCode(line, language) {
    return paint(line, CODE_TOKENS, ({ groups, index, 0: word }) => {
        const kind = Object.keys(groups).find((name) => groups[name] !== undefined);
        if (kind === 'type') {
            // Go and C# capitalize member names, which would otherwise look like types.
            if (language === 'go' && line[0] === '\t' && index === 1) return null;
            if (language === 'csharp' && line.startsWith(' { get', index + word.length)) return null;
        }
        return `tok-${kind}`;
    });
}
