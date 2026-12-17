import { AppError } from '../errors/AppError';
import { reportRepository } from '../repository/Report';

interface ReportRange {
    from: string;
    to: string;
    timeZone: string;
}

async function assertKnownTimeZone(timeZone: string): Promise<void> {
    if (!(await reportRepository.timeZoneExists(timeZone))) {
        throw AppError.badRequest('Validation failed', { tz: 'unknown time zone, use a name like Asia/Ho_Chi_Minh or UTC' });
    }
}

export const reportService = {
    async dailyRevenue(range: ReportRange) {
        await assertKnownTimeZone(range.timeZone);
        const days = await reportRepository.revenueByDay(range.from, range.to, range.timeZone);
        return { from: range.from, to: range.to, time_zone: range.timeZone, days };
    },

    async productRevenue(range: ReportRange, limit: number) {
        await assertKnownTimeZone(range.timeZone);
        const products = await reportRepository.revenueByProduct(range.from, range.to, range.timeZone, limit);
        return { from: range.from, to: range.to, time_zone: range.timeZone, products };
    },
};