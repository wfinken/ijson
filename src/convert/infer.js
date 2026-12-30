/**
 * Works out types from a parsed document.
 *
 * Every value seen in one place is poured into a "bag" that records what turned up there, so a
 * list of objects becomes one shape in which some fields are optional. `resolve` then names the
 * shapes and turns the bags into type references for a language to print:
 *
 *   { is: 'string' | 'boolean' | 'int' | 'long' | 'big' | 'float' | 'any' }
 *   { is: 'list' | 'map', of }  { is: 'type', type }  { is: 'union', of: [] }
 *
 * plus `nullable` on any of them. A type is { name, fields: [{ key, ref, optional, sources }] }.
 */
import { claim, pascal, singular } from './names.js';

const NUMBERS = ['int', 'long', 'big', 'float'];
const ID_KEY = /^(\d+|[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}|\d{4}-\d\d(-\d\d.*)?)$/i;

const bag = () => ({ nothing: false, boolean: false, string: false, number: -1, list: null, object: null });

function numberSize(raw) {
    if (/[.eE]/.test(raw)) return 3;
    const n = BigInt(raw);
    if (n === BigInt.asIntN(32, n)) return 0;
    return n === BigInt.asIntN(64, n) ? 1 : 2;
}

function pour(node, into) {
    switch (node.kind) {
        case 'null': into.nothing = true; break;
        case 'number': into.number = Math.max(into.number, numberSize(node.raw)); break;
        case 'array':
            into.list ??= bag();
            for (const item of node.items) pour(item, into.list);
            break;
        case 'object': {
            into.object ??= { seen: 0, fields: new Map() };
            into.object.seen++;
            // A repeated key counts once and the last one wins, as in every JSON parser.
            const entries = new Map(node.entries.map((entry) => [entry.key, entry]));
            for (const [key, entry] of entries) {
                let field = into.object.fields.get(key);
                if (!field) into.object.fields.set(key, (field = { seen: 0, sources: [], bag: bag() }));
                field.seen++;
                field.sources.push(entry.at);
                pour(entry.node, field.bag);
            }
            break;
        }
        default: into[node.kind] = true;
    }
    return into;
}

function merge(a, b) {
    a.nothing ||= b.nothing;
    a.boolean ||= b.boolean;
    a.string ||= b.string;
    a.number = Math.max(a.number, b.number);
    if (b.list) merge((a.list ??= bag()), b.list);
    if (b.object) {
        a.object ??= { seen: 0, fields: new Map() };
        a.object.seen += b.object.seen;
        for (const [key, field] of b.object.fields) {
            let into = a.object.fields.get(key);
            if (!into) a.object.fields.set(key, (into = { seen: 0, sources: [], bag: bag() }));
            into.seen += field.seen;
            for (const source of field.sources) into.sources.push(source);
            merge(into.bag, field.bag);
        }
    }
    return a;
}

/** Objects keyed by ids or dates are lookups, not shapes. So are empty ones. */
const isMap = ({ fields }) => [...fields.keys()].every((key) => ID_KEY.test(key));
const mapValues = ({ fields }) => [...fields.values()].reduce((all, field) => merge(all, field.bag), bag());

const signature = (b) => JSON.stringify([
    b.nothing, b.boolean, b.string, b.number,
    b.list && signature(b.list),
    b.object && [...b.object.fields].map(([key, f]) => [key, f.seen < b.object.seen, signature(f.bag)]).sort((x, y) => (x[0] < y[0] ? -1 : 1)),
]);

/** Links the fields of an already-named type to a second place where the same shape appears. */
function addSources(to, from) {
    if (to.list) addSources(to.list, from.list);
    if (!to.object) return;
    for (const [key, field] of to.object.fields) {
        const twin = from.object.fields.get(key);
        for (const source of twin.sources) field.sources.push(source);
        addSources(field.bag, twin.bag);
    }
}

/**
 * @returns {{ types, wrapper }} types in reading order, root first, and how the document wraps
 * the root: null, 'list' or 'map'. No types means there is no object to describe.
 */
export function infer(node, rootName, { reserved = [], unions = false, clean = String } = {}) {
    let root = pour(node, bag());
    let wrapper = null;
    for (;;) {
        if (root.list && !root.object) {
            wrapper ??= 'list';
            root = root.list;
            continue;
        }
        if (!root.object?.fields.size) return { types: [], wrapper };
        const values = isMap(root.object) && mapValues(root.object);
        if (!values?.object?.fields.size) break;
        wrapper ??= 'map';
        root = values;
    }

    const taken = new Set(reserved);
    const byKey = new Map(); // key + signature to type, so the same field reuses its type
    const types = [];

    function define(source, name) {
        const type = { name: claim(name, taken), fields: [], source };
        types.push(type);
        for (const [key, field] of source.object.fields) {
            type.fields.push({
                key,
                optional: field.seen < source.object.seen,
                ref: resolve(field.bag, key, type.name),
                sources: field.sources,
            });
        }
        return type;
    }

    function shape(source, key, parent) {
        const wanted = pascal(clean(key));
        const id = `${wanted} ${signature(source)}`;
        const known = byKey.get(id);
        if (known) {
            addSources(known.source, source);
            return known;
        }
        const type = define(source, taken.has(wanted) ? parent + wanted : wanted);
        byKey.set(id, type);
        return type;
    }

    function resolve(b, key, parent) {
        const options = [];
        if (b.string) options.push(() => ({ is: 'string' }));
        if (b.number >= 0) options.push(() => ({ is: NUMBERS[b.number] }));
        if (b.boolean) options.push(() => ({ is: 'boolean' }));
        if (b.object) {
            options.push(() => (isMap(b.object)
                ? { is: 'map', of: resolve(mapValues(b.object), singular(key), parent) }
                : { is: 'type', type: shape({ ...bag(), object: b.object }, key, parent) }));
        }
        if (b.list) options.push(() => ({ is: 'list', of: resolve(b.list, singular(key), parent) }));

        const nullable = b.nothing;
        if (options.length === 1) return { ...options[0](), nullable };
        if (options.length && unions) return { is: 'union', of: options.map((make) => make()), nullable };
        return { is: 'any', nullable };
    }

    const name = pascal(clean(rootName).trim() || 'Data');
    define(root, taken.has(name) ? `${name}Model` : name);
    return { types, wrapper };
}
