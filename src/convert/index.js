import { infer } from './infer.js';
import { languageById } from './languages.js';
import { parse } from './parse.js';

export { format, JsonError, parse } from './parse.js';
export { LANGUAGES, languageById } from './languages.js';

const definition = /^(?:[\w ]*\b(?:interface|type|class|struct|record) )?([\p{L}\p{Nd}_]+)(?: =| \{| struct \{|\(|:|$)/u;

/** Fills in a language's own defaults for options that aren't set. */
export function optionsFor(language, chosen = {}) {
    const options = {};
    if (language.styles) {
        options.style = language.styles.some(([id]) => id === chosen.style) ? chosen.style : language.styles[0][0];
    }
    for (const [id, , initial] of language.switches ?? []) options[id] = chosen[id] ?? initial;
    return options;
}

/**
 * @param node a tree from `parse`
 * @returns {{ code, lines, types, wrapper, file }} where lines are { text, sources } and
 * `sources` are the offsets of the JSON keys that produced the line.
 */
export function generate(node, { name = '', language: id, options }) {
    const language = languageById(id);
    const { types, wrapper } = infer(node, name, language);
    if (!types.length) return { code: '', lines: [], types: [], wrapper, file: null };
    const lines = language.print(types, optionsFor(language, options)).map((line) => (typeof line === 'string'
        ? { text: line, sources: [] }
        : { text: line[0], sources: line[1].sources }));
    return {
        code: `${lines.map((line) => line.text).join('\n')}\n`,
        lines,
        types: types.map(({ name: typeName, fields }) => ({
            name: typeName,
            fields: fields.length,
            line: lines.findIndex(({ text }) => definition.exec(text)?.[1] === typeName),
        })),
        wrapper,
        file: language.file(types[0].name),
    };
}

export const convert = (text, settings) => generate(parse(text), settings).code;
