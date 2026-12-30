import { useId } from 'react';

export function Section({ id, title, active, children }) {
    return (
        <section id={`section-${id}`} className="section" data-active={active} aria-labelledby={`title-${id}`}>
            <h2 id={`title-${id}`}>{title}</h2>
            {children}
        </section>
    );
}

/** Radio group drawn as a segmented control. `options` is [value, label][]. */
export function Segmented({ label, value, options, onChange, hideLabel = false }) {
    const name = useId();
    return (
        <fieldset className="field">
            <legend className={hideLabel ? 'visually-hidden' : undefined}>{label}</legend>
            <div className="segmented">
                {options.map(([option, text]) => (
                    <label key={option}>
                        <input
                            type="radio"
                            name={name}
                            checked={value === option}
                            onChange={() => onChange(option)}
                        />
                        <span>{text}</span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}

export function Switch({ label, checked, onChange }) {
    return (
        <label className="switch">
            <span>{label}</span>
            <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
        </label>
    );
}
