import { v7 as uuidv7 } from 'uuid';
import { OAuthAccount } from "../model/OAuthAccount";
import pool from '../config/db';
import { Db } from '../database/transaction';

export const oauthAccountRepository = {
    // Tìm liên kết theo tài khoản bên Google (provider + id bên đó), dùng lúc đăng nhập.
    async findByProviderUser(provider: string, providerUserId: string, db: Db = pool): Promise<OAuthAccount | null> {
        const query = `SELECT * FROM oauth_accounts WHERE provider = $1 AND provider_user_id = $2 LIMIT 1;`;
        const result = await db.query<OAuthAccount>(query, [provider, providerUserId]);
        return result.rows[0] || null;
    },

    // Liên kết user với một tài khoản Google.
    async create(data: { userId: string, provider: string, providerUserId: string }, db: Db = pool): Promise<OAuthAccount> {
        const query = `INSERT INTO oauth_accounts (id, user_id, provider, provider_user_id) VALUES ($1, $2, $3, $4) RETURNING *;`;
        const values = [uuidv7(), data.userId, data.provider, data.providerUserId];
        const result = await db.query<OAuthAccount>(query, values);
        return result.rows[0]!;
    },

    // Kiểm tra user đã liên kết provider này chưa.
    async findByUserAndProvider(userId: string, provider: string, db: Db = pool): Promise<OAuthAccount | null> {
        const query = `SELECT * FROM oauth_accounts WHERE user_id = $1 AND provider = $2 LIMIT 1;`;
        const result = await db.query<OAuthAccount>(query, [userId, provider]);
        return result.rows[0] || null;
    }
}