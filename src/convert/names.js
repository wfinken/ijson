const INITIALISMS = new Set(['api', 'cpu', 'css', 'dns', 'html', 'http', 'https', 'id', 'ip', 'json', 'sku', 'sql', 'ssh', 'tls', 'ui', 'uid', 'uri', 'url', 'utf8', 'uuid', 'xml']);

export function words(text) {
    const found = text
        .replace(/['’]/g, '')
        .replace(/(\p{Ll}|\p{Nd})(\p{Lu})/gu, '$1 $2')
        .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
        .match(/[\p{L}\p{Nd}]+/gu) ?? [];
    // Identifiers can't start with a digit in any of the languages.
    return !found.length || /^\p{Nd}/u.test(found[0]) ? ['field', ...found] : found;
}

/** Dart allows only ASCII identifiers. */
export const ascii = (text) => text.normalize('NFKD').replace(/[^\x20-\x7e]/g, '');

const capital = (word) => word[0].toUpperCase() + word.slice(1).toLowerCase();

export const pascal = (text) => words(text).map(capital).join('');
export const snake = (text) => words(text).join('_').toLowerCase();
export const camel = (text) => words(text).map((word, i) => (i ? capital(word) : word.toLowerCase())).join('');
export const goPascal = (text) => words(text)
    .map((word) => (INITIALISMS.has(word.toLowerCase()) ? word.toUpperCase() : capital(word)))
    .join('');

/** Names one item of a list: categories to category, boxes to box. */
export function singular(name) {
    if (/(series|species|news|status|address|analysis|ss|us|is|data|media)$/i.test(name)) return name;
    if (/(status|virus|bonus|bus|alias)es$/i.test(name)) return name.slice(0, -2);
    if (/(movies|cookies|calories|zombies)$/i.test(name)) return name.slice(0, -1);
    if (/[^aeiou]ies$/i.test(name)) return name.slice(0, -3) + 'y';
    if (/(ss|sh|ch|x|zz)es$/i.test(name)) return name.slice(0, -2);
    if (/people$/i.test(name)) return name.replace(/eople$/i, 'erson');
    if (/children$/i.test(name)) return name.slice(0, -3);
    return name.length > 2 && /s$/i.test(name) ? name.slice(0, -1) : name;
}

/** Returns `name`, or the first numbered variant that isn't in `taken`, and claims it. */
export function claim(name, taken) {
    let free = name;
    for (let n = 2; taken.has(free); n++) free = name + n;
    taken.add(free);
    return free;
}
