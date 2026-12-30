import { memo } from 'react';
import { paintCode } from '../lib/highlight.jsx';
import Pane from './Pane.jsx';

const Code = memo(function Code({ lines, language }) {
    return (
        <pre className="code">
            <code>{lines.map((line, i) => <span key={i}>{paintCode(line.text, language)}{'\n'}</span>)}</code>
        </pre>
    );
});

export default function CodePane({ lines, language, stale, empty, ...rest }) {
    return (
        <Pane {...rest} className="output" count={lines.length} data-stale={stale} aria-label="Generated code" tabIndex={0}>
            {lines.length ? <Code lines={lines} language={language} /> : <p className="empty">{empty}</p>}
        </Pane>
    );
}
