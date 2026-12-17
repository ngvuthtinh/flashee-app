import { v7 as uuidv7 } from 'uuid';
import pool from '../config/db';
import { Db } from '../database/transaction';
import { User, RegisterDTO } from '../model/User';

export const userRepository = {
    // Tìm user theo email (email đã được normalize ở service).
    async findByEmail(email: string, db: Db = pool): Promise<User | null> {
        const query = `SELECT * FROM users WHERE email_address = $1 LIMIT 1;`;
        const result = await db.query<User>(query, [email]);
        return result.rows[0] || null;
    },

    // Đăng ký bằng email + password. Role mặc định CUSTOMER.
    async create(data: RegisterDTO & { passwordHash: string }, db: Db = pool): Promise<User> {
        const userId = uuidv7();
        const defaultRole = 'CUSTOMER';

        const query = `INSERT INTO users (id,
                                            user_name,
                                            email_address,
                                            phone_number,
                                            password,
                                            role)
                                            VALUES ($1, $2, $3, $4, $5, $6) RETURNING *;`;

        const values = [userId, data.user_name, data.email_address, data.phone_number, data.passwordHash, defaultRole];
        const result = await db.query<User>(query, values);
        return result.rows[0]!;
    },

    // Tìm user theo id.
    async findById(userId: string, db: Db = pool): Promise<User | null> {
        const query = `SELECT * FROM users WHERE id = $1 LIMIT 1;`;
        const result = await db.query<User>(query, [userId]);
        return result.rows[0] || null;
    },

    // Tạo user từ Google: không có password và phone.
    async createOAuthUser(data: { userName: string, email: string }, db: Db = pool): Promise<User> {
        const query = `INSERT INTO users (id, user_name, email_address, role) VALUES ($1, $2, $3, 'CUSTOMER') RETURNING *;`;
        const values = [uuidv7(), data.userName, data.email];
        const result = await db.query<User>(query, values);
        return result.rows[0]!;
    },

    // Ghi thời điểm ban. Đã ban rồi thì giữ giờ cũ (gọi lại không đổi gì). Trả null nếu không có user.
    async ban(userId: string, db: Db = pool): Promise<{ id: string; banned_at: Date } | null> {
        const query = `UPDATE users SET banned_at = COALESCE(banned_at, now()) WHERE id = $1
                       RETURNING id, banned_at;`;
        const result = await db.query<{ id: string; banned_at: Date }>(query, [userId]);
        return result.rows[0] || null;
    },

    // Gỡ ban. Trả false nếu không có user.
    async unban(userId: string, db: Db = pool): Promise<boolean> {
        const query = `UPDATE users SET banned_at = NULL WHERE id = $1;`;
        const result = await db.query(query, [userId]);
        return result.rowCount === 1;
    },
}
