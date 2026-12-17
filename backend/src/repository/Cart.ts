import { v7 as uuidv7 } from 'uuid';
import pool from '../config/db';
import { Db } from '../database/transaction';
import { CartItemView } from '../model/Cart';
import { CheckoutLine } from '../model/Order';

export const cartRepository = {
    // Mỗi user một cart: INSERT ... DO NOTHING rồi SELECT, nên hai request cùng lúc cũng không tạo trùng.
    async getOrCreateCartId(userId: string, db: Db = pool): Promise<string> {
        await db.query(
            `INSERT INTO carts (id, user_id) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING;`,
            [uuidv7(), userId],
        );
        const result = await db.query<{ id: string }>(`SELECT id FROM carts WHERE user_id = $1;`, [userId]);
        return result.rows[0]!.id;
    },

    // Thêm vào cart; đã có variant đó thì cộng dồn quantity. Variant/product ngừng bán thì không thêm (trả null).
    async upsertItem(cartId: string, variantId: string, quantity: number, db: Db = pool) {
        const query = `INSERT INTO cart_items (id, cart_id, product_variant_id, quantity)
                       SELECT $1::uuid, $2::uuid, v.id, $4::int
                       FROM product_variants v JOIN products p ON p.id = v.product_id
                       WHERE v.id = $3 AND v.is_active AND p.is_active
                       ON CONFLICT (cart_id, product_variant_id)
                       DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity
                       RETURNING id, product_variant_id, quantity;`;
        const result = await db.query(query, [uuidv7(), cartId, variantId, quantity]);
        return result.rows[0] || null;
    },

    // Cart của user kèm tên, ảnh, giá hiện tại. available = còn bán, in_stock = còn hàng; subtotal chỉ tính món còn bán.
    async findItemsByUserId(userId: string, db: Db = pool): Promise<(CartItemView & { subtotal: string })[]> {
        const query = `SELECT ci.id,
                          ci.product_variant_id,
                          p.id AS product_id,
                          p.name AS product_name,
                          v.color, v.size,
                          (SELECT i.image_url FROM product_images i
                            WHERE i.product_id = p.id
                            ORDER BY (i.color IS NOT DISTINCT FROM v.color) DESC, i.is_thumbnail DESC, i.id
                            LIMIT 1) AS image_url,
                          v.price AS unit_price,
                          ci.quantity,
                          v.price * ci.quantity AS line_total,
                          (v.is_active AND p.is_active) AS available,
                          (v.stock_quantity > 0) AS in_stock,
                          COALESCE(SUM(v.price * ci.quantity) FILTER (WHERE v.is_active AND p.is_active) OVER (), 0) AS subtotal
                   FROM carts c
                   JOIN cart_items ci ON ci.cart_id = c.id
                   JOIN product_variants v ON v.id = ci.product_variant_id
                   JOIN products p ON p.id = v.product_id
                   WHERE c.user_id = $1
                   ORDER BY ci.id;`;
        const result = await db.query<CartItemView & { subtotal: string }>(query, [userId]);
        return result.rows;
    },

    // Xoá một item. Có điều kiện cart_id của userId nên không xoá được item của người khác (chống IDOR).
    async deleteItem(userId: string, itemId: string, db: Db = pool): Promise<boolean> {
        const query = `DELETE FROM cart_items
                   WHERE id = $1 AND cart_id = (SELECT id FROM carts WHERE user_id = $2);`;
        const result = await db.query(query, [itemId, userId]);
        return (result.rowCount ?? 0) > 0;
    },

    // Đặt quantity mới (không cộng dồn), cũng kiểm tra chủ cart.
    async updateItemQuantity(userId: string, itemId: string, quantity: number, db: Db = pool) {
        const query = `UPDATE cart_items
                   SET quantity = $3
                   WHERE id = $1 AND cart_id = (SELECT id FROM carts WHERE user_id = $2)
                   RETURNING id, product_variant_id, quantity;`;
        const result = await db.query(query, [itemId, userId, quantity]);
        return result.rows[0] || null;
    },

    // FOR UPDATE OF ci: the cart lines stay locked until commit, so another tab cannot change a line
    // between reading it here and deleting it after the order is created.
    async findForCheckout(userId: string, itemIds: string[], db: Db = pool) {
        const query = `SELECT ci.id, ci.product_variant_id, ci.quantity,
                          v.price AS unit_price, v.stock_quantity,
                          (v.is_active AND p.is_active) AS available
                   FROM carts c
                   JOIN cart_items ci ON ci.cart_id = c.id
                   JOIN product_variants v ON v.id = ci.product_variant_id
                   JOIN products p ON p.id = v.product_id
                   WHERE c.user_id = $1 AND ci.id = ANY($2::uuid[])
                   ORDER BY ci.product_variant_id
                   FOR UPDATE OF ci;`;
        const result = await db.query<CheckoutLine>(query, [userId, itemIds]);
        return result.rows;
    },

    // Xoá nhiều item sau khi tạo đơn; trả về số dòng đã xoá để service kiểm tra.
    async deleteItems(userId: string, itemIds: string[], db: Db = pool): Promise<number> {
         const result = await db.query(
            `DELETE FROM cart_items WHERE id = ANY($1::uuid[]) 
            AND cart_id = (SELECT id FROM carts WHERE user_id = $2);`, [itemIds, userId]);
        return result.rowCount ?? 0;
    },
};