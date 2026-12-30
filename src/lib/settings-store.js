import { LANGUAGES } from '../convert/index.js';

const KEY = 'ijson:settings';
export const DEFAULTS = { language: 'typescript', name: '', options: {} };

/** Settings persist; the JSON itself never does, since it may hold private data. */
export function loadSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem(KEY));
        return {
            language: LANGUAGES.some(({ id }) => id === saved?.language) ? saved.language : DEFAULTS.language,
            name: '',
            options: saved?.options && typeof saved.options === 'object' ? saved.options : {},
        };
    } catch {
        return DEFAULTS;
    }
}

export function saveSettings({ language, options }) {
    try {
        localStorage.setItem(KEY, JSON.stringify({ language, options }));
    } catch {
        // Private windows can refuse storage; the app works without it.
    }
}
