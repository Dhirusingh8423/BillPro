export function sanitizeNoSqlPayload(input) {
    if (Array.isArray(input)) {
        return input.map((item) => sanitizeNoSqlPayload(item));
    }
    if (input !== null && typeof input === 'object' && !(input instanceof Date)) {
        const clean = {};
        for (const [key, value] of Object.entries(input)) {
            if (key.startsWith('$') || key.includes('.')) {
                continue;
            }
            clean[key] = sanitizeNoSqlPayload(value);
        }
        return clean;
    }
    return input;
}
