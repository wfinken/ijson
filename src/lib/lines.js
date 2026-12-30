/** Offsets at which each line of `text` starts. */
export function lineStarts(text) {
    const starts = [0];
    for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
    return starts;
}

export function lineAt(starts, offset) {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (starts[middle] <= offset) low = middle;
        else high = middle - 1;
    }
    return low;
}

/** Links lines of JSON to the lines of code they produced, in both directions. */
export function linkLines(text, codeLines) {
    const starts = lineStarts(text);
    const toCode = new Map();
    const toJson = codeLines.map(({ sources }, code) => {
        const lines = [...new Set(sources.map((at) => lineAt(starts, at)))];
        for (const line of lines) {
            if (!toCode.has(line)) toCode.set(line, []);
            toCode.get(line).push(code);
        }
        return lines;
    });
    return { toJson, toCode };
}
