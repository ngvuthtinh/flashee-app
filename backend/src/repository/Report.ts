import pool from '../config/db';
import { Db } from '../database/transaction';
import { DailyRevenue, ProductRevenue } from '../model/Report';

export const reportRepository = {
    // Doanh thu theo ngày: chỉ đơn đang PAID. from/to là 'YYYY-MM-DD' (tính cả ngày `to`) theo múi giờ timeZone.
    async revenueByDay(from: string, to: string, timeZone: string, db: Db = pool): Promise<DailyRevenue[]> {
        const query = `SELECT to_char(o.paid_at AT TIME ZONE $3::text, 'YYYY-MM-DD') AS day,
                          count(*)::int AS orders,
                          sum(o.total_amount) AS revenue
                   FROM orders o
                   WHERE o.status = 'PAID'
                     AND o.paid_at >= $1::date::timestamp AT TIME ZONE $3::text
                     AND o.paid_at <  ($2::date + 1)::timestamp AT TIME ZONE $3::text
                   GROUP BY 1
                   ORDER BY 1;`;
        const result = await db.query<DailyRevenue>(query, [from, to, timeZone]);
        return result.rows;
    },

    // Sản phẩm bán chạy nhất theo doanh thu trong khoảng ngày (cùng quy tắc với revenueByDay).
    async revenueByProduct(from: string, to: string, timeZone: string, limit: number, db: Db = pool): Promise<ProductRevenue[]> {
        const query = `SELECT p.id AS product_id, p.name,
                          sum(oi.quantity)::int AS units_sold,
                          sum(oi.subtotal) AS revenue
                   FROM orders o
                   JOIN order_items oi ON oi.order_id = o.id
                   JOIN product_variants v ON v.id = oi.product_variant_id
                   JOIN products p ON p.id = v.product_id
                   WHERE o.status = 'PAID'
                     AND o.paid_at >= $1::date::timestamp AT TIME ZONE $3::text
                     AND o.paid_at <  ($2::date + 1)::timestamp AT TIME ZONE $3::text
                   GROUP BY p.id, p.name
                   ORDER BY revenue DESC, p.id
                   LIMIT $4;`;
        const result = await db.query<ProductRevenue>(query, [from, to, timeZone, limit]);
        return result.rows;
    },

    // Postgres là bên hiểu tên múi giờ, nên hỏi luôn Postgres xem tên có hợp lệ không.
    async timeZoneExists(name: string, db: Db = pool): Promise<boolean> {
        const result = await db.query(`SELECT 1 FROM pg_timezone_names WHERE name = $1 LIMIT 1;`, [name]);
        return result.rowCount === 1;
    },
};