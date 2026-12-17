import { AppError } from '../errors/AppError';
import { BUSINESS_TIME_ZONE } from '../config/timezone';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

// 'YYYY-MM-DD' và là ngày có thật (không có 2026-02-30).
function isRealDate(value: string): boolean {
    if (!DATE_RE.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseReportRange(query: Record<string, unknown>): { from: string; to: string; timeZone: string } {
    const errors: Record<string, string> = {};
    const from = query['from'];
    const to = query['to'];
    const tz = query['tz'] ?? BUSINESS_TIME_ZONE;

    if (typeof from !== 'string' || !isRealDate(from)) errors['from'] = 'must be a date like 2026-12-31';
    if (typeof to !== 'string' || !isRealDate(to)) errors['to'] = 'must be a date like 2026-12-31';
    if (typeof tz !== 'string' || tz.length === 0 || tz.length > 64) errors['tz'] = 'must be a time zone name like Asia/Ho_Chi_Minh';

    if (Object.keys(errors).length === 0) {
        const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;
        if (days < 0) errors['to'] = 'must not be before from';
        else if (days + 1 > MAX_RANGE_DAYS) errors['to'] = `range must be at most ${MAX_RANGE_DAYS} days`;
    }

    if (Object.keys(errors).length > 0) throw AppError.badRequest('Validation failed', errors);
    return { from: from as string, to: to as string, timeZone: tz as string };
}

export function parseTopLimit(query: Record<string, unknown>): number {
    const raw = query['limit'];
    if (raw === undefined) return 10;
    if (typeof raw === 'string' && /^\d+$/.test(raw) && Number(raw) >= 1 && Number(raw) <= 50) return Number(raw);
    throw AppError.badRequest('Validation failed', { limit: 'must be an integer between 1 and 50' });
}