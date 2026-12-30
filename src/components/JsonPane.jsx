import { memo, useDeferredValue, useMemo } from 'react';
import { paintJson } from '../lib/highlight.jsx';
import Pane from './Pane.jsx';

const PAINT_LIMIT = 60_000; // beyond this, coloring would slow down typing

const Painted = memo(function Painted({ text }) {
    return <>{text.length > PAINT_LIMIT ? text : paintJson(text)}</>;
});

export default function JsonPane({ ref, input, text, onChange, onPaste, invalid, ...rest }) {
    // Colors may lag behind while typing, but the text itself never does.
    const settled = useDeferredValue(text);
    const count = useMemo(() => text.split('\n').length, [text]);
    return (
        <Pane {...rest} ref={ref} className="json" count={count} aria-label="JSON input">
            <div className="editor">
                <pre aria-hidden="true">{settled === text ? <Painted text={text} /> : text}{'\n'}</pre>
                <textarea
                    ref={input}
                    aria-label="JSON"
                    aria-invalid={invalid}
                    aria-describedby="status"
                    placeholder="Paste JSON here"
                    value={text}
                    onChange={(event) => onChange(event.target.value)}
                    onPaste={onPaste}
                    wrap="off"
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    autoComplete="off"
                />
            </div>
        </Pane>
    );
}
