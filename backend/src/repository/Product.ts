import pool from '../config/db';
import { Db } from '../database/transaction';
import { ProductListItem, PublicVariant, PublicImage, AdminVariant } from '../model/Product';

export const productRepository = {
    async findActivePage(limit: number, after: string | null, db: Db = pool): Promise<ProductListItem[]> {
        const query = `SELECT p.id, p.name, p.description,
                              MIN(v.price) AS price_from,
                              BOOL_OR(v.stock_quantity > 0) AS in_stock,
                              (SELECT i.image_url FROM product_images i WHERE i.product_id = p.id AND i.is_thumbnail) AS thumbnail_url
                       FROM products p
                       JOIN product_variants v ON v.product_id = p.id AND v.is_active
                       WHERE p.is_active AND ($2::uuid IS NULL OR p.id > $2)
                       GROUP BY p.id
                       ORDER BY p.id
                       LIMIT $1;`;
        const result = await db.query<ProductListItem>(query, [limit, after]);
        return result.rows;
    },

    async findActiveById(id: string, db: Db = pool): Promise<{ id: string; name: string; description: string | null } | null> {
        const query = `SELECT id, name, description FROM products WHERE id = $1 AND is_active;`;
        const result = await db.query(query, [id]);
        return result.rows[0] || null;
    },

    async findActiveVariants(productId: string, db: Db = pool): Promise<PublicVariant[]> {
        const query = `SELECT id, color, size, price, (stock_quantity > 0) AS in_stock
                       FROM product_variants
                       WHERE product_id = $1 AND is_active
                       ORDER BY id;`;
        const result = await db.query<PublicVariant>(query, [productId]);
        return result.rows;
    },

    async findImages(productId: string, db: Db = pool): Promise<PublicImage[]> {
        const query = `SELECT color, image_url, is_thumbnail
                   FROM product_images
                   WHERE product_id = $1
                   ORDER BY is_thumbnail DESC, id;`;
        const result = await db.query<PublicImage>(query, [productId]);
        return result.rows;
    },

    // Check and subtract in one statement: after waiting on the row lock, Postgres re-checks the
    // WHERE clause against the latest committed value, so concurrent buyers cannot oversell.
    async decrementStock(variantId: string, quantity: number, db: Db = pool): Promise<boolean> {
        const result = await db.query(
            `UPDATE product_variants
             SET stock_quantity = stock_quantity - $2
             WHERE id = $1 AND stock_quantity >= $2;`,
            [variantId, quantity],
        );
        return result.rowCount === 1;
    },

    async incrementStock(variantId: string, quantity: number, db: Db): Promise<void> {
        await db.query(`UPDATE product_variants SET stock_quantity = stock_quantity + $2 WHERE id = $1;`,
            [variantId, quantity]);
    },

    async findVariantStockPage(limit: number, after: string | null, db: Db = pool): Promise<AdminVariant[]> {
        const query = `SELECT v.id, v.sku, p.name AS product_name, v.color, v.size, v.stock_quantity,
                          (v.is_active AND p.is_active) AS is_active
                   FROM product_variants v
                   JOIN products p ON p.id = v.product_id
                   WHERE ($2::uuid IS NULL OR v.id > $2)
                   ORDER BY v.id
                   LIMIT $1;`;
        const result = await db.query<AdminVariant>(query, [limit, after]);
        return result.rows;
    },

    async findVariantStockById(id: string, db: Db = pool): Promise<AdminVariant | null> {
        const query = `SELECT v.id, v.sku, p.name AS product_name, v.color, v.size, v.stock_quantity,
                          (v.is_active AND p.is_active) AS is_active
                   FROM product_variants v
                   JOIN products p ON p.id = v.product_id
                   WHERE v.id = $1;`;
        const result = await db.query<AdminVariant>(query, [id]);
        return result.rows[0] || null;
    },
}