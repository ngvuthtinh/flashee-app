import { v7 as uuidv7 } from 'uuid';
import pool from '../config/db';
import { Db } from '../database/transaction';
import { Session } from '../model/Session';

export const sessionRepository = {
    // Tạo session lúc đăng nhập/đăng ký. token_hash là hash của refresh token, không lưu token thật.
    async create(data: { userId: string; userAgent: string | null; tokenHash: string; expiresAt: Date }, db: Db = pool): Promise<Session> {
        const query = `INSERT INTO sessions (id, user_id, user_agent, token_hash, token_issued_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *;`;
        const values = [uuidv7(), data.userId, data.userAgent, data.tokenHash, new Date(), data.expiresAt];
        const result = await db.query<Session>(query, values);
        return result.rows[0]!;
    },

    // Tìm session theo hash của refresh token hiện tại.
    async findByTokenHash(tokenHash: string, db: Db = pool): Promise<Session | null> {
        const result = await db.query<Session>(`SELECT * FROM sessions WHERE token_hash = $1 LIMIT 1;`, [tokenHash]);
        return result.rows[0] || null;
    },

    // Tìm session theo refresh token cũ. Thấy nghĩa là token cũ bị dùng lại (có thể đã bị lộ).
    async findByPreviousTokenHash(tokenHash: string, db: Db = pool): Promise<Session | null> {
        const result = await db.query<Session>(`SELECT * FROM sessions WHERE previous_token_hash = $1 LIMIT 1;`, [tokenHash]);
        return result.rows[0] || null;
    },

    // Đổi refresh token: token_hash cũ thành previous_token_hash. Chỉ chạy nếu oldHash còn khớp và session chưa bị thu hồi.
    async rotate(id: string, oldHash: string, newHash: string, expiresAt: Date, db: Db = pool): Promise<boolean> {
        const query = `UPDATE sessions
                   SET previous_token_hash = token_hash, token_hash = $3, token_issued_at = $4, expires_at = $5
                   WHERE id = $1 AND token_hash = $2 AND revoked_at IS NULL;`;
        const result = await db.query(query, [id, oldHash, newHash, new Date(), expiresAt]);
        return result.rowCount === 1;
    },

    // Session còn hiệu lực: chưa bị thu hồi và user của nó chưa bị ban.
    async findActiveById(id: string, db: Db = pool): Promise<Session | null> {
        const query = `SELECT s.* FROM sessions s
                       JOIN users u ON u.id = s.user_id
                       WHERE s.id = $1 AND s.revoked_at IS NULL AND u.banned_at IS NULL
                       LIMIT 1;`;
        const result = await db.query<Session>(query, [id]);
        return result.rows[0] || null;
    },
    // Thu hồi một session (logout).
    async revoke(id: string, db: Db = pool): Promise<void> {
        const query = `UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL;`;
        await db.query(query, [id]);
    },

    // Thu hồi mọi session của user, trả về id để xoá cache Redis.
    async revokeAllByUserId(userId: string, db: Db = pool): Promise<string[]> {
        const query = `UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL RETURNING id;`;
        const result = await db.query<{ id: string }>(query, [userId]);
        return result.rows.map((row) => row.id);
    },

    // Xoá session hết hạn hoặc đã thu hồi quá revokedRetentionDays ngày (job cleanup).
    async deleteDead(now: Date, revokedRetentionDays: number, db: Db = pool): Promise<number> {
        const query = `DELETE FROM sessions WHERE expires_at < $1 OR revoked_at < NOW() - make_interval(days => $2);`;
        const result = await db.query(query, [now, revokedRetentionDays])
        return result.rowCount ?? 0;
    }
}