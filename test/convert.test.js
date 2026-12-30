import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { convert, format, generate, LANGUAGES, parse } from '../src/convert/index.js';
import { linkLines } from '../src/lib/lines.js';
import { SAMPLES } from './samples.js';

const ts = (text, name = 'Data') => convert(text, { name, language: 'typescript', options: { exported: false } });
const body = (code) => code.split('\n').slice(1, -2).map((line) => line.trim());

test('parses what JSON.parse does and keeps numbers as written', () => {
    for (const text of Object.values(SAMPLES)) {
        assert.deepEqual(JSON.parse(format(parse(text))), JSON.parse(text));
    }
    assert.equal(format(parse('[1.0,1e5,123456789012345678901]')), '[\n  1.0,\n  1e5,\n  123456789012345678901\n]');
});

test('rejects what JSON.parse rejects, naming the line', () => {
    const bad = ['', '{', '[1,]', '{"a":1,}', "{'a':1}", '{a:1}', '{"a" 1}', '{"a":1 "b":2}', '[01]', '[1.]', '"\\x"', '"a', '[tru]', '1 2', '// x', '[,]', '[-]', '[1', '"\t"'];
    for (const text of bad) {
        assert.throws(() => JSON.parse(text), undefined, text);
        assert.throws(() => parse(text), { name: 'Error' }, text);
    }
    assert.throws(() => parse('{\n  "a": 1\n  "b": 2\n}'), { line: 2, message: 'Expected a comma' });
    assert.throws(() => parse('{\n  "a": 1,\n}'), { line: 3, message: 'Remove the comma before }' });
});

test('stops at extreme nesting instead of overflowing', () => {
    assert.throws(() => parse('['.repeat(1e5)), /nested more than/);
    assert.match(ts(`{"a":${'['.repeat(150)}1${']'.repeat(150)}}`), /a: number(\[\]){150};/);
});

test('merges list items into one type with optional and nullable fields', () => {
    assert.deepEqual(body(ts('[{"a":1,"b":null},{"a":2.5,"b":"x","c":true}]')), ['a: number;', 'b: string | null;', 'c?: boolean;']);
});

test('tells whole numbers, long numbers and decimals apart', () => {
    const code = convert('{"a":1,"b":3000000000,"c":1.0,"d":[1,2.5]}', { name: 'N', language: 'java' });
    assert.match(code, /int a,\n.*long b,\n.*double c,\n.*List<Double> d\n/);
});

test('reads objects keyed by ids or dates as lookups', () => {
    assert.deepEqual(body(ts('{"byId":{"1":{"n":1},"2":{"n":2}},"none":{}}')).slice(0, 2), ['byId: Record<string, ById>;', 'none: Record<string, unknown>;']);
});

test('reuses a type for the same field and separates different ones', () => {
    const names = generate(parse(SAMPLES.shared), { name: 'Order', language: 'typescript' }).types.map((type) => type.name);
    assert.deepEqual(names, ['Order', 'Billing', 'Address', 'Shipping', 'Other', 'OtherAddress', 'Category', 'Box']);
});

test('has nothing to write without an object', () => {
    for (const text of ['1', '[]', '{}', '[1,"a"]', 'null']) assert.equal(ts(text), '');
});

test('finds each type and links every field to its key', () => {
    for (const { id, styles = [[]] } of LANGUAGES) {
        for (const [style] of styles) {
            for (const text of Object.values(SAMPLES)) {
                const result = generate(parse(text), { name: 'Names', language: id, options: { style } });
                for (const type of result.types) {
                    assert.ok(result.lines[type.line]?.text.includes(type.name), `${id} ${style} ${type.name}`);
                }
                const { toCode } = linkLines(text, result.lines);
                assert.ok(toCode.size > 0);
                for (const { sources } of result.lines) for (const at of sources) assert.equal(text[at], '"');
            }
        }
    }
});

test('writes TypeScript that compiles and accepts the original JSON', () => {
    const folder = mkdtempSync(join(tmpdir(), 'ijson-'));
    try {
        const files = [];
        for (const [sample, text] of Object.entries(SAMPLES)) {
            for (const style of ['interface', 'type']) {
                for (const readonly of [true, false]) {
                    const code = convert(text, { name: 'Names', language: 'typescript', options: { style, readonly } });
                    const file = join(folder, `${sample}-${style}-${readonly}.ts`);
                    writeFileSync(file, `${code}\nexport const value: Names${sample === 'shared' ? '[]' : ''} = ${text};\n`);
                    files.push(file);
                }
            }
        }
        execFileSync(process.execPath, ['node_modules/typescript/lib/tsc.js', '--strict', '--noEmit', '--target', 'es2022', '--ignoreConfig', ...files], { encoding: 'utf8' });
    } catch (error) {
        assert.fail(error.stdout || error.message);
    } finally {
        rmSync(folder, { recursive: true });
    }
});
