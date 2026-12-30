export default function Dock({ view, onView, onPaste, onOpen, onFormat, onExample, canFormat }) {
    return (
        <div className="dock" role="toolbar" aria-label="JSON tools">
            <button className="text view" aria-pressed={view === 'json'} onClick={() => onView('json')}>JSON</button>
            <button className="text view" aria-pressed={view === 'code'} onClick={() => onView('code')}>Code</button>
            <hr className="view" />
            <button className="text" onClick={onPaste}>Paste</button>
            <button className="text" onClick={onOpen}>Open</button>
            <button className="text" onClick={onFormat} disabled={!canFormat}>Format</button>
            <hr />
            <button className="text" onClick={onExample}>Example</button>
        </div>
    );
}
