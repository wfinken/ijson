/**
 * One printer per language. Each takes the types from `infer` and returns lines of code, where a
 * line is a string or [string, field] when it was generated from a JSON key.
 *
 * A language is { id, name, accent, file, styles?, switches?, reserved, print(types, options) }.
 * `reserved` lists type names it can't use because the output or the language needs them.
 */
import { ascii, camel, claim, goPascal, pascal, snake } from './names.js';

const list = (text) => text.trim().split(/\s+/);
const json = (value) => JSON.stringify(value);
/** String literal for languages where $ starts an interpolation. */
const dollarSafe = (value) => json(value).replaceAll('$', '\\$');
const dartString = (value) => `'${dollarSafe(value).slice(1, -1).replaceAll('\\"', '"').replaceAll("'", "\\'")}'`;
/** String literal for languages that write \u{1f} rather than \u001f. */
const braced = (value) => json(value).replaceAll(/\\(?:u([\da-f]{4})|([bf]))/g, (all, hex, short, at, whole) => {
    // An odd run of backslashes before the match means this one is itself escaped.
    if (/(^|[^\\])(\\\\)*\\$/.test(whole.slice(0, at))) return all;
    return `\\u{${hex ?? (short === 'b' ? '8' : 'c')}}`;
});

/** Gives each field a legal, unique member name. `escape` handles names that are keywords. */
function members(type, style, keywords = [], escape = (name) => `${name}_`) {
    const taken = new Set();
    return type.fields.map((field) => {
        const name = style(field.key);
        return { ...field, field, name: claim(keywords.includes(name) ? escape(name) : name, taken) };
    });
}

const spaced = (blocks) => blocks.flatMap((block, i) => (i ? ['', ...block] : block));

/** Prints a reference using a table of names plus list, map and optional wrappers. */
function printer({ names, list: listOf, map: mapOf, union, optional = (text) => text }) {
    const print = (ref) => {
        const text = {
            type: () => ref.type.name,
            list: () => listOf(print(ref.of), ref.of),
            map: () => mapOf(print(ref.of), ref.of),
            union: () => union(ref.of.map(print)),
        }[ref.is]?.() ?? names[ref.is];
        return ref.nullable ? optional(text, ref) : text;
    };
    return print;
}

const uses = (types, test) => {
    const inside = (ref) => test(ref) || (ref.of ? [ref.of].flat().some(inside) : false);
    return types.some((type) => type.fields.some((field) => inside(field.ref)));
};

/* TypeScript -------------------------------------------------------------- */

const typescript = {
    id: 'typescript',
    name: 'TypeScript',
    accent: '#3178c6',
    file: (name) => `${name}.ts`,
    unions: true,
    styles: [['interface', 'Interface'], ['type', 'Type alias']],
    switches: [['exported', 'Export types', true], ['readonly', 'Read-only fields', false]],
    reserved: list('Array Boolean Date Error Function Map Number Object Promise Record RegExp Set String Symbol'),
    print(types, { style, exported, readonly }) {
        const optional = (text) => (text === 'unknown' ? text : `${text} | null`);
        const ref = printer({
            names: { string: 'string', boolean: 'boolean', int: 'number', long: 'number', big: 'number', float: 'number', any: 'unknown' },
            list: (of) => `${readonly ? 'readonly ' : ''}${of.includes(' ') ? `(${of})` : of}[]`,
            map: (of) => (readonly ? `Readonly<Record<string, ${of}>>` : `Record<string, ${of}>`),
            union: (all) => all.map((text) => (text.startsWith('readonly') ? `(${text})` : text)).join(' | '),
            optional,
        });
        const lead = exported ? 'export ' : '';
        return spaced(types.map((type) => [
            style === 'type' ? `${lead}type ${type.name} = {` : `${lead}interface ${type.name} {`,
            ...type.fields.map((field) => {
                const key = /^[\p{L}_$][\p{L}\p{Nd}_$]*$/u.test(field.key) ? field.key : json(field.key);
                return [`  ${readonly ? 'readonly ' : ''}${key}${field.optional ? '?' : ''}: ${ref(field.ref)};`, field];
            }),
            style === 'type' ? '};' : '}',
        ]));
    },
};

/* Python ------------------------------------------------------------------ */

const PYTHON_WORDS = list(`
    and as assert async await break class continue def del elif else except finally for from global if import in is
    lambda nonlocal not or pass raise return try while with yield str int float bool list dict
    copy schema json validate construct`);

const python = {
    id: 'python',
    name: 'Python',
    accent: '#ffcf3f',
    file: (name) => `${snake(name)}.py`,
    unions: true,
    styles: [['dataclass', 'Dataclass'], ['pydantic', 'Pydantic'], ['typeddict', 'TypedDict']],
    reserved: list('Any BaseModel ConfigDict Field NotRequired TypedDict None True False'),
    print(types, { style }) {
        const ref = printer({
            names: { string: 'str', boolean: 'bool', int: 'int', long: 'int', big: 'int', float: 'float', any: 'Any' },
            list: (of) => `list[${of}]`,
            map: (of) => `dict[str, ${of}]`,
            union: (all) => all.join(' | '),
            optional: (text) => (text === 'Any' ? text : `${text} | None`),
        });
        const orNone = (field) => ref({ ...field.ref, nullable: true });
        const typing = uses(types, (r) => r.is === 'any') ? ['Any'] : [];
        const blocks = [];
        // Each class has to exist before another one mentions it.
        const ordered = dependenciesFirst(types);

        if (style === 'typeddict') {
            for (const type of ordered) {
                const text = (field) => (field.optional ? `NotRequired[${ref(field.ref)}]` : ref(field.ref));
                const plain = type.fields.every(({ key }) => /^[\p{L}_][\p{L}\p{Nd}_]*$/u.test(key) && !key.startsWith('__')
                    && !(PYTHON_WORDS.slice(0, PYTHON_WORDS.indexOf('str')).includes(key) || /^(None|True|False)$/.test(key)));
                blocks.push(plain
                    ? [`class ${type.name}(TypedDict):`, ...type.fields.map((field) => [`    ${field.key}: ${text(field)}`, field])]
                    : [`${type.name} = TypedDict("${type.name}", {`, ...type.fields.map((field) => [`    ${json(field.key)}: ${text(field)},`, field]), '})']);
                if (type.fields.some((field) => field.optional) && !typing.includes('NotRequired')) typing.push('NotRequired');
            }
            return pythonFile([`from typing import ${[...typing, 'TypedDict'].join(', ')}`], blocks);
        }

        const pydantic = style === 'pydantic';
        const escape = (name) => `${name}_`;
        const style_ = (key) => {
            const name = snake(key);
            return pydantic && name.startsWith('model_') ? `field_${name}` : name;
        };
        let aliased = false;
        for (const type of ordered) {
            const fields = members(type, style_, PYTHON_WORDS, escape);
            const renamed = fields.some((field) => field.name !== field.key);
            if (pydantic) {
                aliased ||= renamed;
                blocks.push([
                    `class ${type.name}(BaseModel):`,
                    ...(renamed ? ['    model_config = ConfigDict(populate_by_name=True)', ''] : []),
                    ...fields.map(({ name, key, optional, ...field }) => {
                        const alias = name !== key && `alias=${json(key)}`;
                        const value = alias
                            ? ` = Field(${optional ? 'default=None, ' : ''}${alias})`
                            : optional ? ' = None' : '';
                        return [`    ${name}: ${optional ? orNone(field) : ref(field.ref)}${value}`, field.field];
                    }),
                ]);
            } else {
                // Fields with defaults have to come last.
                fields.sort((a, b) => a.optional - b.optional);
                blocks.push([
                    '@dataclass',
                    `class ${type.name}:`,
                    ...fields.map(({ name, key, optional, ...field }) => [
                        `    ${name}: ${optional ? `${orNone(field)} = None` : ref(field.ref)}${name !== key ? `  # ${json(key)}` : ''}`,
                        field.field,
                    ]),
                ]);
            }
        }
        const imports = pydantic ? [] : ['from dataclasses import dataclass'];
        if (typing.length) imports.push('from typing import Any');
        if (pydantic) imports.push(...(typing.length ? [''] : []), `from pydantic import BaseModel${aliased ? ', ConfigDict, Field' : ''}`);
        return pythonFile(imports, blocks);
    },
};

function pythonFile(imports, blocks) {
    return [...imports, ...blocks.flatMap((block) => ['', '', ...block])];
}

function dependenciesFirst(types) {
    const done = new Set();
    const visit = (ref) => {
        if (ref.is === 'type') add(ref.type);
        else if (ref.of) [ref.of].flat().forEach(visit);
    };
    const add = (type) => {
        if (done.has(type)) return;
        type.fields.forEach((field) => visit(field.ref));
        done.add(type);
    };
    types.forEach(add);
    return [...done];
}

/* Go ---------------------------------------------------------------------- */

const go = {
    id: 'go',
    name: 'Go',
    accent: '#00add8',
    file: (name) => `${snake(name)}.go`,
    reserved: [],
    print(types) {
        const base = printer({
            names: { string: 'string', boolean: 'bool', int: 'int', long: 'int64', big: 'float64', float: 'float64', any: 'any' },
            list: (of) => `[]${of}`,
            map: (of) => `map[string]${of}`,
            // Slices, maps and any can already be nil.
            optional: (text, { is }) => (['list', 'map', 'any'].includes(is) ? text : `*${text}`),
        });
        // Go exports only names that start with a capital letter.
        const exported = (key) => goPascal(key).replace(/^(?!\p{Lu})/u, 'X');
        return spaced(types.map((type) => {
            const rows = members(type, exported).map(({ name, key, optional, ref, field }) => {
                const taggable = /^[\p{L}\p{Nd}!#$%&()*+\-./:;<=>?@[\]^_{|}~ ]+$/u.test(key);
                const tag = taggable ? `\`json:"${key === '-' ? '-,' : key}${optional ? ',omitempty' : ''}"\`` : `\`json:"-"\` // ${json(key)} can't be a Go tag`;
                return [name, base(optional ? { ...ref, nullable: true } : ref), tag, field];
            });
            const wide = (column) => Math.max(...rows.map((row) => [...row[column]].length)) + 1;
            const [a, b] = [wide(0), wide(1)];
            return [
                `type ${type.name} struct {`,
                ...rows.map(([name, text, tag, field]) => [`\t${pad(name, a)}${pad(text, b)}${tag}`, field]),
                '}',
            ];
        }));
    },
};

const pad = (text, width) => text + ' '.repeat(width - [...text].length);

/* Rust -------------------------------------------------------------------- */

const RUST_WORDS = list(`
    as async await break const continue dyn else enum extern false fn for if impl in let loop match mod move mut pub
    ref return static struct trait true type unsafe use where while abstract become box do final gen macro override
    priv try typeof unsized virtual yield crate self super`);

const rust = {
    id: 'rust',
    name: 'Rust',
    accent: '#d9683c',
    file: (name) => `${snake(name)}.rs`,
    reserved: list('Box Clone Copy Debug Default Deserialize Err HashMap None Ok Option Result Self Serialize Some String Value Vec'),
    print(types) {
        const ref = printer({
            names: { string: 'String', boolean: 'bool', int: 'i64', long: 'i64', big: 'f64', float: 'f64', any: 'Value' },
            list: (of) => `Vec<${of}>`,
            map: (of) => `HashMap<String, ${of}>`,
            optional: (text) => `Option<${text}>`,
        });
        const escape = (name) => (['crate', 'self', 'super'].includes(name) ? `${name}_` : `r#${name}`);
        const imports = [
            uses(types, (r) => r.is === 'map') && 'use std::collections::HashMap;\n',
            'use serde::{Deserialize, Serialize};',
            uses(types, (r) => r.is === 'any') && 'use serde_json::Value;',
        ].filter(Boolean).join('\n').split('\n');
        return [...imports, '', ...spaced(types.map((type) => [
            '#[derive(Debug, Clone, Serialize, Deserialize)]',
            `pub struct ${type.name} {`,
            ...members(type, snake, RUST_WORDS, escape).flatMap(({ name, key, optional, ref: of, field }) => {
                const serde = [
                    name.replace(/^r#/, '') !== key && `rename = ${braced(key)}`,
                    optional && 'skip_serializing_if = "Option::is_none"',
                ].filter(Boolean);
                return [
                    ...(serde.length ? [[`    #[serde(${serde.join(', ')})]`, field]] : []),
                    [`    pub ${name}: ${ref(optional ? { ...of, nullable: true } : of)},`, field],
                ];
            }),
            '}',
        ]))];
    },
};

/* Swift ------------------------------------------------------------------- */

const SWIFT_WORDS = list(`
    actor any as associatedtype break case catch class continue default defer deinit do else enum extension fallthrough
    false fileprivate for func guard if import in init inout internal is let nil operator private protocol public
    repeat rethrows return self static struct subscript super switch throw throws true try typealias var where while`);

const SWIFT_VALUE = `
/// Any JSON value, for fields whose type varies or isn't known.
enum JSONValue: Codable {
    case null
    case bool(Bool)
    case number(Double)
    case string(String)
    case array([JSONValue])
    case object([String: JSONValue])

    init(from decoder: Decoder) throws {
        let value = try decoder.singleValueContainer()
        if value.decodeNil() {
            self = .null
        } else if let bool = try? value.decode(Bool.self) {
            self = .bool(bool)
        } else if let number = try? value.decode(Double.self) {
            self = .number(number)
        } else if let string = try? value.decode(String.self) {
            self = .string(string)
        } else if let array = try? value.decode([JSONValue].self) {
            self = .array(array)
        } else {
            self = .object(try value.decode([String: JSONValue].self))
        }
    }

    func encode(to encoder: Encoder) throws {
        var value = encoder.singleValueContainer()
        switch self {
        case .null: try value.encodeNil()
        case .bool(let bool): try value.encode(bool)
        case .number(let number): try value.encode(number)
        case .string(let string): try value.encode(string)
        case .array(let array): try value.encode(array)
        case .object(let object): try value.encode(object)
        }
    }
}`.split('\n');

const swift = {
    id: 'swift',
    name: 'Swift',
    accent: '#f05138',
    file: (name) => `${name}.swift`,
    styles: [['struct', 'Struct'], ['class', 'Class']],
    reserved: list('Any Array Bool Character Codable CodingKey CodingKeys Decodable Decoder Dictionary Double Encodable Encoder Error Int JSONValue Never Optional Protocol Result Self Set String Type Void'),
    print(types, { style }) {
        const ref = printer({
            names: { string: 'String', boolean: 'Bool', int: 'Int', long: 'Int', big: 'Double', float: 'Double', any: 'JSONValue' },
            list: (of) => `[${of}]`,
            map: (of) => `[String: ${of}]`,
            optional: (text) => `${text}?`,
        });
        const blocks = types.map((type) => {
            const fields = members(type, camel, SWIFT_WORDS, (name) => `\`${name}\``);
            const renamed = fields.some(({ name, key }) => name.replaceAll('`', '') !== key);
            return [
                style === 'class' ? `final class ${type.name}: Codable {` : `struct ${type.name}: Codable {`,
                // A let with an optional type still decodes as nil when the key is missing.
                ...fields.map(({ name, optional, ref: of, field }) => [`    let ${name}: ${ref(optional ? { ...of, nullable: true } : of)}`, field]),
                ...(renamed ? [
                    '',
                    '    enum CodingKeys: String, CodingKey {',
                    ...fields.map(({ name, key, field }) => [`        case ${name}${name.replaceAll('`', '') === key ? '' : ` = ${braced(key)}`}`, field]),
                    '    }',
                ] : []),
                '}',
            ];
        });
        return [...spaced(blocks), ...(uses(types, (r) => r.is === 'any') ? SWIFT_VALUE : [])];
    },
};

/* C# ---------------------------------------------------------------------- */

const csharp = {
    id: 'csharp',
    name: 'C#',
    accent: '#8f62d9',
    file: (name) => `${name}.cs`,
    styles: [['record', 'Record'], ['class', 'Class']],
    reserved: list('Dictionary JsonElement JsonPropertyName List Object String'),
    print(types, { style }) {
        const ref = printer({
            names: { string: 'string', boolean: 'bool', int: 'int', long: 'long', big: 'double', float: 'double', any: 'JsonElement' },
            list: (of) => `List<${of}>`,
            map: (of) => `Dictionary<string, ${of}>`,
            optional: (text) => `${text}?`,
        });
        const imports = [
            uses(types, (r) => r.is === 'list' || r.is === 'map') && 'using System.Collections.Generic;',
            uses(types, (r) => r.is === 'any') && 'using System.Text.Json;',
            'using System.Text.Json.Serialization;',
        ].filter(Boolean);
        const inherited = list('Clone Equals EqualityContract Finalize GetHashCode GetType MemberwiseClone PrintMembers ReferenceEquals ToString');
        return [...imports, '', '#nullable enable', '', ...spaced(types.map((type) => [
            `public ${style === 'class' ? 'class' : 'record'} ${type.name}`,
            '{',
            // A member can't share its type's name.
            ...spaced(members(type, pascal, [type.name, ...inherited], (name) => `${name}Value`).map(({ name, key, optional, ref: of, field }) => [
                [`    [JsonPropertyName(${json(key)})]`, field],
                [`    public ${optional ? '' : 'required '}${ref(optional ? { ...of, nullable: true } : of)} ${name} { get; ${style === 'class' ? 'set' : 'init'}; }`, field],
            ])),
            '}',
        ]))];
    },
};

/* Java -------------------------------------------------------------------- */

const JAVA_WORDS = list(`
    abstract assert boolean break byte case catch char class const continue default do double else enum extends false
    final finally float for goto if implements import instanceof int interface long native new null package private
    protected public return short static strictfp super switch synchronized this throw throws transient true try void
    volatile while`);
const JAVA_METHODS = list('clone finalize getClass hashCode notify notifyAll toString wait');

const java = {
    id: 'java',
    name: 'Java',
    accent: '#e8892b',
    file: (name) => `${name}.java`,
    styles: [['record', 'Record'], ['class', 'Class']],
    reserved: list('Boolean Double Integer JsonProperty List Long Map Object Override Record String'),
    print(types, { style }) {
        const boxed = printer({
            names: { string: 'String', boolean: 'Boolean', int: 'Integer', long: 'Long', big: 'Double', float: 'Double', any: 'Object' },
            list: (of) => `List<${of}>`,
            map: (of) => `Map<String, ${of}>`,
        });
        const plain = { boolean: 'boolean', int: 'int', long: 'long', big: 'double', float: 'double' };
        const text = ({ ref, optional }) => (!optional && !ref.nullable && plain[ref.is]) || boxed(ref);
        const all = types.map((type) => members(type, camel, [...JAVA_WORDS, ...JAVA_METHODS]));
        const imports = [
            all.flat().some(({ name, key }) => name !== key) && 'import com.fasterxml.jackson.annotation.JsonProperty;',
            uses(types, (r) => r.is === 'list') && 'import java.util.List;',
            uses(types, (r) => r.is === 'map') && 'import java.util.Map;',
        ].filter(Boolean);
        const blocks = types.map((type, i) => {
            const fields = all[i];
            const lead = i ? '' : 'public '; // one public type per file
            const note = ({ name, key }) => (name === key ? '' : `@JsonProperty(${json(key)}) `);
            if (style !== 'class') {
                return [
                    `${lead}record ${type.name}(`,
                    ...fields.map((field, n) => [`    ${note(field)}${text(field)} ${field.name}${n < fields.length - 1 ? ',' : ''}`, field.field]),
                    ') {}',
                ];
            }
            return [
                `${lead}class ${type.name} {`,
                ...fields.map((field) => [`    ${note(field)}private ${text(field)} ${field.name};`, field.field]),
                ...fields.flatMap((field) => {
                    const suffix = field.name[0].toUpperCase() + field.name.slice(1);
                    return [
                        '',
                        [`    public ${text(field)} get${suffix}() { return ${field.name}; }`, field.field],
                        [`    public void set${suffix}(${text(field)} ${field.name}) { this.${field.name} = ${field.name}; }`, field.field],
                    ];
                }),
                '}',
            ];
        });
        return [...imports, ...(imports.length ? [''] : []), ...spaced(blocks)];
    },
};

/* Kotlin ------------------------------------------------------------------ */

const KOTLIN_WORDS = list(`
    as break class continue do else false for fun if in interface is null object package return super this throw true
    try typealias typeof val var when while`);

const kotlin = {
    id: 'kotlin',
    name: 'Kotlin',
    accent: '#a97bff',
    file: (name) => `${name}.kt`,
    styles: [['serialization', 'Serializable'], ['plain', 'Plain']],
    reserved: list('Any Boolean Double Int JsonElement List Long Map Nothing SerialName Serializable String Unit'),
    print(types, { style }) {
        const plain = style === 'plain';
        const ref = printer({
            names: { string: 'String', boolean: 'Boolean', int: 'Int', long: 'Long', big: 'Double', float: 'Double', any: plain ? 'Any' : 'JsonElement' },
            list: (of) => `List<${of}>`,
            map: (of) => `Map<String, ${of}>`,
            optional: (text) => `${text}?`,
        });
        const all = types.map((type) => members(type, camel, KOTLIN_WORDS, (name) => `\`${name}\``));
        const renamed = ({ name, key }) => name.replaceAll('`', '') !== key;
        const imports = plain ? [] : [
            all.flat().some(renamed) && 'import kotlinx.serialization.SerialName',
            'import kotlinx.serialization.Serializable',
            uses(types, (r) => r.is === 'any') && 'import kotlinx.serialization.json.JsonElement',
        ].filter(Boolean);
        return [...imports, ...(plain ? [] : ['']), ...spaced(types.map((type, i) => [
            ...(plain ? [] : ['@Serializable']),
            `data class ${type.name}(`,
            ...all[i].map((member) => {
                const { name, key, optional, ref: of, field } = member;
                const note = !plain && renamed(member) ? `@SerialName(${dollarSafe(key)}) ` : '';
                const comment = plain && renamed(member) ? ` // ${json(key)}` : '';
                return [`    ${note}val ${name}: ${optional ? `${ref({ ...of, nullable: true })} = null` : ref(of)},${comment}`, field];
            }),
            ')',
        ]))];
    },
};

/* Dart -------------------------------------------------------------------- */

const DART_WORDS = list(`
    assert await break case catch class const continue default do else enum extends false final finally for if in is
    new null rethrow return super switch this throw true try var void while with yield
    hashCode noSuchMethod runtimeType toJson toString fromJson bool double int`);

const dart = {
    id: 'dart',
    name: 'Dart',
    accent: '#12a594',
    file: (name) => `${snake(name)}.dart`,
    clean: ascii,
    switches: [['methods', 'fromJson and toJson', true]],
    reserved: list('DateTime Function Future Iterable List Map MapEntry Never Null Object Record Set String Symbol Type'),
    print(types, { methods }) {
        const ref = printer({
            names: { string: 'String', boolean: 'bool', int: 'int', long: 'int', big: 'double', float: 'double', any: 'dynamic' },
            list: (of) => `List<${of}>`,
            map: (of) => `Map<String, ${of}>`,
            optional: (text) => (text === 'dynamic' ? text : `${text}?`),
        });
        const read = (r, from) => {
            const mark = r.nullable ? '?' : '';
            switch (r.is) {
                case 'any': return from;
                case 'big':
                case 'float': return `(${from} as num${mark})${mark}.toDouble()`;
                case 'list': return r.of.is === 'any' ? `${from} as List<dynamic>${mark}` : `(${from} as List<dynamic>${mark})${mark}.map((e) => ${read(r.of, 'e')}).toList()`;
                case 'map': return r.of.is === 'any' ? `${from} as Map<String, dynamic>${mark}` : `(${from} as Map<String, dynamic>${mark})${mark}.map((k, e) => MapEntry(k, ${read(r.of, 'e')}))`;
                case 'type': {
                    const made = `${r.type.name}.fromJson(${from} as Map<String, dynamic>)`;
                    return r.nullable ? `${from} == null ? null : ${made}` : made;
                }
                default: return `${from} as ${ref(r)}`;
            }
        };
        const holdsType = (r) => r.is === 'type' || (r.of && holdsType(r.of));
        const write = (r, from) => {
            if (!holdsType(r)) return from;
            const mark = r.nullable ? '?' : '';
            if (r.is === 'type') return `${from}${mark}.toJson()`;
            if (r.is === 'list') return `${from}${mark}.map((e) => ${write(r.of, 'e')}).toList()`;
            return `${from}${mark}.map((k, e) => MapEntry(k, ${write(r.of, 'e')}))`;
        };
        return spaced(types.map((type) => {
            const fields = members(type, (key) => camel(ascii(key)), DART_WORDS)
                .map((field) => ({ ...field, ref: field.optional ? { ...field.ref, nullable: true } : field.ref }));
            return [
                `class ${type.name} {`,
                ...fields.map(({ name, key, ref: of, field }) => [`  final ${ref(of)} ${name};${!methods && name !== key ? ` // ${json(key)}` : ''}`, field]),
                '',
                `  const ${type.name}({`,
                ...fields.map(({ name, optional, field }) => [`    ${optional ? '' : 'required '}this.${name},`, field]),
                '  });',
                ...(methods ? [
                    '',
                    `  factory ${type.name}.fromJson(Map<String, dynamic> json) => ${type.name}(`,
                    ...fields.map(({ name, key, ref: of, field }) => [`        ${name}: ${read(of, `json[${dartString(key)}]`)},`, field]),
                    '      );',
                    '',
                    '  Map<String, dynamic> toJson() => {',
                    ...fields.map(({ name, key, optional, ref: of, field }) => [
                        `        ${optional ? `if (${name} != null) ` : ''}${dartString(key)}: ${write(of, name)},`,
                        field,
                    ]),
                    '      };',
                ] : []),
                '}',
            ];
        }));
    },
};

export const LANGUAGES = [typescript, python, go, rust, swift, csharp, java, kotlin, dart];
export const languageById = (id) => LANGUAGES.find((language) => language.id === id);
