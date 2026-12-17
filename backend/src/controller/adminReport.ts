import { Request, Response, NextFunction } from 'express';
import { reportService } from '../service/report';
import { parseReportRange, parseTopLimit } from '../validation/reportSchemas';

export const adminReportController = {
    async dailyRevenue(req: Request, res: Response, next: NextFunction) {
        try {
            const data = await reportService.dailyRevenue(parseReportRange(req.query));
            res.status(200).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    },

    async productRevenue(req: Request, res: Response, next: NextFunction) {
        try {
            const range = parseReportRange(req.query);
            const data = await reportService.productRevenue(range, parseTopLimit(req.query));
            res.status(200).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    },
};