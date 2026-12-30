import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { format, generate, languageById, parse } from './convert/index.js';
import { EXAMPLE, EXAMPLE_NAME } from './lib/example.js';
import { linkLines } from './lib/lines.js';
import { loadSettings, saveSettings } from './lib/settings-store.js';
import CodePane from './components/CodePane.jsx';
import Dock from './components/Dock.jsx';
import Inspector from './components/Inspector.jsx';
import JsonPane from './components/JsonPane.jsx';

const MAX_FILE = 20_000_000;

function read(text) {
    if (!text.trim()) return { text, node: null };
    try {
        return { text, node: parse(text) };
    } catch (error) {
        return { text, error };
    }
}

/** Black or white, whichever reads better on `hex`. */
function inkOn(hex) {
    const [r, g, b] = [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#000' : '#fff';
}

export default function App() {
    const [settings, setSettings] = useState(loadSettings);
    const [text, setText] = useState(EXAMPLE);
    const [good, setGood] = useState(() => read(EXAMPLE)); // the latest JSON that could be read
    const [example, setExample] = useState(true);
    const [hover, setHover] = useState(null); // { side, line }
    const [view, setView] = useState('json'); // narrow screens show one pane at a time
    const [tab, setTab] = useState('language');
    const [message, setMessage] = useState(null);
    const [dragging, setDragging] = useState(false);
    const input = useRef(null);
    const file = useRef(null);
    const jsonPane = useRef(null);
    const codePane = useRef(null);

    const settled = useDeferredValue(text);
    const current = useMemo(() => read(settled), [settled]);
    if (!current.error && current.text !== good.text) setGood(current);

    const language = languageById(settings.language);
    const defaultName = example ? EXAMPLE_NAME : 'Data';
    const result = useMemo(() => {
        const options = { language: settings.language, name: settings.name.trim() || defaultName, options: settings.options[settings.language] };
        return good.node ? generate(good.node, options) : { code: '', lines: [], types: [], wrapper: null, file: null };
    }, [good, settings, defaultName]);
    const links = useMemo(() => linkLines(good.text, result.lines), [good, result]);

    useEffect(() => saveSettings(settings), [settings]);

    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => setMessage(null), 4000);
        return () => clearTimeout(timer);
    }, [message]);

    const linked = !current.error && settled === text;
    const jsonLines = (line) => (linked && links.toJson[line]) || [];
    const codeLines = (line) => (linked && links.toCode.get(line)) || [];
    let marks = { json: [], code: [] };
    if (hover?.side === 'code' && jsonLines(hover.line).length) marks = { json: jsonLines(hover.line), code: [hover.line] };
    if (hover?.side === 'json' && codeLines(hover.line).length) marks = { json: [hover.line], code: codeLines(hover.line) };

    const point = (side) => (line) => setHover((now) => {
        if (line === null) return null;
        return now?.side === side && now.line === line ? now : { side, line };
    });

    /** Replaces the JSON through the text field where possible, so the browser can undo it. */
    const replace = (next) => {
        const field = input.current;
        if (next.length < 200_000 && field.offsetParent) {
            field.focus({ preventScroll: true });
            field.select();
            if (document.execCommand('insertText', false, next)) {
                field.setSelectionRange(0, 0);
                jsonPane.current.top();
                return;
            }
        }
        setText(next);
        jsonPane.current.top();
    };

    /** Takes in a whole new document, spreading it over lines if it arrived as one. */
    const take = (next) => {
        const { node } = read(next);
        setExample(next === EXAMPLE);
        replace(node && !next.trim().includes('\n') ? `${format(node)}\n` : next);
        codePane.current.top();
    };

    const onPaste = (event) => {
        const pasted = event.clipboardData.getData('text/plain');
        const { selectionStart, selectionEnd, value } = event.target;
        const replacesAll = !(value.slice(0, selectionStart) + value.slice(selectionEnd)).trim();
        if (!pasted || !replacesAll) return;
        event.preventDefault();
        take(pasted);
    };

    const openFile = async (chosen) => {
        if (!chosen) return;
        if (chosen.size > MAX_FILE) return setMessage('That file is over 20 MB. Try a smaller sample.');
        take(await chosen.text());
    };

    const paste = async () => {
        try {
            const pasted = await navigator.clipboard.readText();
            if (pasted.trim()) take(pasted);
            else setMessage('The clipboard has no text.');
        } catch {
            input.current.focus();
            setMessage("The browser didn't allow that. Paste with the keyboard instead.");
        }
    };

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(result.code);
            setMessage(`${language.name} copied.`);
        } catch {
            setMessage("The clipboard isn't available here. Save the file instead.");
        }
    };

    const save = () => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([result.code], { type: 'text/plain' }));
        link.download = result.file;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };

    const { error } = current;
    const problem = error && `Line ${error.line}: ${error.message}`;

    return (
        <div
            className="app"
            style={{ '--accent': language.accent, '--on-accent': inkOn(language.accent) }}
            onDragOver={(event) => {
                if (!event.dataTransfer.types.includes('Files')) return;
                event.preventDefault();
                setDragging(true);
            }}
            onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget) && setDragging(false)}
            onDrop={(event) => {
                if (!event.dataTransfer.types.includes('Files')) return;
                event.preventDefault();
                setDragging(false);
                openFile(event.dataTransfer.files[0]);
            }}
        >
            <main className="workspace" data-view={view}>
                <JsonPane
                    ref={jsonPane}
                    input={input}
                    text={text}
                    onChange={(next) => {
                        setText(next);
                        if (!next.trim()) setExample(false);
                    }}
                    onPaste={onPaste}
                    invalid={!!error}
                    marks={marks.json}
                    error={error ? error.line - 1 : null}
                    onLine={point('json')}
                    onPick={(line) => codeLines(line).length && codePane.current.reveal(codeLines(line)[0])}
                />
                <CodePane
                    ref={codePane}
                    lines={result.lines}
                    language={language.id}
                    stale={!!error}
                    empty={good.node ? 'There is no object in this JSON, so there are no types to write.' : 'Types appear here.'}
                    marks={marks.code}
                    onLine={point('code')}
                    onPick={(line) => jsonLines(line).length && jsonPane.current.reveal(jsonLines(line)[0])}
                />
                <h1 className="wordmark">
                    <svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">
                        <rect width="28" height="28" rx="7" fill="var(--accent)" />
                        <g fill="none" stroke="var(--on-accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M11 7C8.5 7 8.6 8.6 8.6 10.6S8.4 14 6.6 14c1.8 0 2 1.4 2 3.4S8.5 21 11 21M17 7c2.5 0 2.4 1.6 2.4 3.6S19.6 14 21.4 14c-1.8 0-2 1.4-2 3.4S19.5 21 17 21" />
                        </g>
                        <circle cx="14" cy="11.3" r="1.5" fill="var(--on-accent)" />
                        <circle cx="14" cy="16.7" r="1.5" fill="var(--on-accent)" />
                    </svg>
                    iJSON
                </h1>
                <Dock
                    view={view}
                    onView={setView}
                    onPaste={paste}
                    onOpen={() => file.current.click()}
                    onFormat={() => replace(`${format(current.node)}\n`)}
                    onExample={() => take(EXAMPLE)}
                    canFormat={!!current.node}
                />
                <input
                    ref={file}
                    type="file"
                    accept=".json,.geojson,.txt,application/json"
                    hidden
                    onChange={(event) => {
                        openFile(event.target.files[0]);
                        event.target.value = '';
                    }}
                />
                <p className="toast" id="status" role="status" data-visible={!!(message ?? problem)}>{message ?? problem}</p>
                {dragging && <div className="drop">Drop a JSON file</div>}
            </main>

            <Inspector
                settings={settings}
                language={language}
                defaultName={defaultName}
                result={result}
                onSettings={(patch) => setSettings((now) => ({ ...now, ...patch }))}
                onType={(line) => {
                    setView('code');
                    requestAnimationFrame(() => codePane.current.reveal(line));
                }}
                tab={tab}
                onTab={setTab}
                onCopy={copy}
                onSave={save}
            />
        </div>
    );
}
