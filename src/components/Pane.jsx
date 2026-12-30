import { useImperativeHandle, useRef } from 'react';

const LINE = 22; // matches --line-height in index.css

/**
 * A scrolling block of code with line numbers and highlighted lines. Children draw the text;
 * `ref` gets { reveal(line), top() }.
 */
export default function Pane({ ref, className, count, marks, error, onLine, onPick, children, ...rest }) {
    const scroller = useRef(null);
    const body = useRef(null);

    useImperativeHandle(ref, () => ({
        top: () => scroller.current.scrollTo({ top: 0, left: 0 }),
        reveal(line) {
            const box = scroller.current;
            const y = body.current.offsetTop + line * LINE;
            const hidden = y < box.scrollTop + 70 || y > box.scrollTop + box.clientHeight - 100;
            if (!hidden) return;
            const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
            box.scrollTo({ top: y - box.clientHeight / 3, behavior: calm ? 'auto' : 'smooth' });
        },
    }), []);

    const lineOf = (event) => {
        const line = Math.floor((event.clientY - body.current.getBoundingClientRect().top) / LINE);
        return line >= 0 && line < count ? line : null;
    };

    return (
        <section
            {...rest}
            ref={scroller}
            className={`pane ${className}`}
            onPointerMove={(event) => onLine(lineOf(event))}
            onPointerLeave={() => onLine(null)}
            onClick={(event) => onPick(lineOf(event))}
        >
            <div className="pane-body" ref={body}>
                {marks?.map((line) => <i key={line} className="mark" style={{ top: line * LINE }} />)}
                {error != null && <i className="mark bad" style={{ top: error * LINE }} />}
                <pre className="gutter" aria-hidden="true">{Array.from({ length: count }, (_, i) => i + 1).join('\n')}</pre>
                {children}
            </div>
        </section>
    );
}
