import { LANGUAGES, optionsFor } from '../convert/index.js';
import { Section, Segmented, Switch } from './controls.jsx';

const TABS = [['language', 'Language'], ['types', 'Types'], ['export', 'Export']];

export default function Inspector({ settings, language, defaultName, result, onSettings, onType, tab, onTab, onCopy, onSave }) {
    const { types, wrapper, file } = result;
    const options = optionsFor(language, settings.options[language.id]);
    const setOption = (patch) => onSettings({
        options: { ...settings.options, [language.id]: { ...options, ...patch } },
    });

    return (
        <aside className="inspector" aria-label="Settings">
            <nav className="tabs" aria-label="Settings sections">
                {TABS.map(([id, label]) => (
                    <button key={id} aria-pressed={tab === id} onClick={() => onTab(id)}>{label}</button>
                ))}
            </nav>

            <div className="sections">
                <Section id="language" title="Language" active={tab === 'language'}>
                    <div className="languages">
                        {LANGUAGES.map(({ id, name, accent }) => (
                            <button key={id} aria-pressed={id === language.id} style={{ '--swatch': accent }} onClick={() => onSettings({ language: id })}>
                                {name}
                            </button>
                        ))}
                    </div>
                    {language.styles && (
                        <Segmented label="Style" value={options.style} options={language.styles} onChange={(style) => setOption({ style })} />
                    )}
                    {language.switches?.map(([id, label]) => (
                        <Switch key={id} label={label} checked={options[id]} onChange={(on) => setOption({ [id]: on })} />
                    ))}
                </Section>

                <Section id="types" title="Types" active={tab === 'types'}>
                    <label className="text">
                        <span>Main type name</span>
                        <input
                            type="text"
                            value={settings.name}
                            placeholder={defaultName}
                            maxLength={80}
                            spellCheck={false}
                            autoComplete="off"
                            onChange={(event) => onSettings({ name: event.target.value })}
                        />
                    </label>
                    {types.length > 0 && (
                        <ul className="types">
                            {types.map(({ name, fields, line }) => (
                                <li key={name}>
                                    <button onClick={() => onType(line)}>
                                        <code>{name}</code>
                                        <span>{fields} {fields === 1 ? 'field' : 'fields'}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {wrapper && types.length > 0 && (
                        <p className="hint">
                            Your JSON is a {wrapper === 'list' ? 'list' : 'lookup by key'}, so {types[0].name} describes one item in it.
                        </p>
                    )}
                </Section>
            </div>

            <div className="export" data-active={tab === 'export'}>
                <button className="primary" disabled={!file} onClick={onCopy}>Copy code</button>
                <button disabled={!file} onClick={onSave}>{file ? `Save ${file}` : 'Save file'}</button>
                <p className="hint">Your JSON never leaves this browser.</p>
            </div>
        </aside>
    );
}
