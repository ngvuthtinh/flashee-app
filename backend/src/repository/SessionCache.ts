import redis from '../config/redis';

const SESSION_CACHE_TTL_SECONDS = 300;
const key = (sessionId: string) => `session:${sessionId}`;

export const sessionCacheRepository = {
    // Cache-aside cho session trong Redis (session:<sid> -> userId, TTL 300s). Postgres vẫn là nguồn sự thật.
    async get(sessionId: string): Promise<string | null> {
        return redis.get(key(sessionId));
    },

    // Ghi cache sau khi đọc session từ Postgres.
    async set(sessionId: string, userId: string): Promise<void>{
        await redis.set(key(sessionId), userId, { EX: SESSION_CACHE_TTL_SECONDS });
    },

    // Xoá cache khi session bị thu hồi, để access token bị chặn ngay.
    async delete(sessionIds: string[]): Promise<void> {
        if (sessionIds.length === 0) return ;
        await redis.del(sessionIds.map(key));
    }
}