/**
 * A strict JSON parser that remembers where things are.
 *
 * JSON.parse forgets positions and turns 1.0 into 1, and both matter here: positions link each
 * generated field to its source, and 1.0 has to become a float.
 *
 * Nodes are { kind, ... }:
 *   object { entries: [{ key, at, node }] }   `at` is the offset of the key
 *   array  { items: [node] }
 *   number { raw }, string { raw }, boolean { raw }, null { raw }
 */
export class JsonError extends Error {
    constructor(message, at, text) {
        super(message);
        this.at = at;
        this.line = text.slice(0, at).split('\n').length;
    }
}

const SPACE = /[ \t\n\r]*/y;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
// eslint-disable-next-line no-control-regex
const STRING = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"/y;
const WORD = /[\p{L}\p{N}_$.+-]+/uy;
const LITERALS = { true: 'boolean', false: 'boolean', null: 'null' };

const MAX_DEPTH = 200;

export function parse(text) {
    let at = 0;
    let depth = 0;

    const fail = (message, where = at) => {
        throw new JsonError(message, where, text);
    };
    const match = (pattern) => {
        pattern.lastIndex = at;
        const found = pattern.exec(text)?.[0];
        if (found) at += found.length;
        return found;
    };
    const skip = () => match(SPACE);

    function string() {
        const start = at;
        const raw = match(STRING);
        if (raw) return raw;
        const end = text.indexOf('\n', start);
        const rest = text.slice(start + 1, end < 0 ? undefined : end);
        fail(/(^|[^\\])(\\\\)*"/.test(rest) ? 'This string has an invalid character or escape' : 'This string is missing its closing quote', start);
    }

    function value() {
        const char = text[at];
        if (char === '{' || char === '[') {
            if (++depth > MAX_DEPTH) fail(`This JSON is nested more than ${MAX_DEPTH} levels deep`);
            const node = char === '{' ? object() : array();
            depth--;
            return node;
        }
        if (char === '"') return { kind: 'string', raw: string() };
        if (char === undefined) fail('The JSON ends too early');
        if (char === "'") fail('Strings need double quotes');
        if (char === '/') fail("JSON can't contain comments");

        const start = at;
        const word = match(WORD);
        if (!word) fail(char === ',' ? 'There is an extra comma' : `Expected a value but found ${char}`);
        if (Object.hasOwn(LITERALS, word)) return { kind: LITERALS[word], raw: word };
        at = start;
        const number = match(NUMBER);
        if (number === word) return { kind: 'number', raw: word };
        fail(`${word.length > 24 ? `${word.slice(0, 24)}…` : word} isn't a valid value`, start);
    }

    function object() {
        const entries = [];
        at++;
        skip();
        if (text[at] === '}') return at++, { kind: 'object', entries };
        for (;;) {
            if (text[at] !== '"') {
                if (at >= text.length) fail('This object is missing its closing }');
                fail(text[at] === '}' ? 'Remove the comma before }' : 'Keys need double quotes');
            }
            const start = at;
            const key = JSON.parse(string());
            skip();
            if (text[at] !== ':') fail(`Expected a colon after "${key}"`);
            at++;
            skip();
            entries.push({ key, at: start, node: value() });
            const end = at;
            skip();
            if (text[at] === '}') return at++, { kind: 'object', entries };
            if (text[at] !== ',') fail(at >= text.length ? 'This object is missing its closing }' : 'Expected a comma', end);
            at++;
            skip();
        }
    }

    function array() {
        const items = [];
        at++;
        skip();
        if (text[at] === ']') return at++, { kind: 'array', items };
        for (;;) {
            if (text[at] === ']') fail('Remove the comma before ]');
            items.push(value());
            const end = at;
            skip();
            if (text[at] === ']') return at++, { kind: 'array', items };
            if (text[at] !== ',') fail(at >= text.length ? 'This list is missing its closing ]' : 'Expected a comma', end);
            at++;
            skip();
        }
    }

    skip();
    const root = value();
    skip();
    if (at < text.length) fail('There is extra text after the JSON');
    return root;
}

/** Pretty-prints a parsed tree, keeping every number exactly as written. */
export function format(node, indent = '') {
    const deeper = `${indent}  `;
    if (node.kind === 'object') {
        if (!node.entries.length) return '{}';
        const lines = node.entries.map(({ key, node: child }) => `${deeper}${JSON.stringify(key)}: ${format(child, deeper)}`);
        return `{\n${lines.join(',\n')}\n${indent}}`;
    }
    if (node.kind === 'array') {
        if (!node.items.length) return '[]';
        return `[\n${node.items.map((child) => deeper + format(child, deeper)).join(',\n')}\n${indent}]`;
    }
    return node.raw;
}
