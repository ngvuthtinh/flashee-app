import pool from '../config/db';
import { Db } from '../database/transaction';
import { v7 as uuidv7 } from 'uuid';
import { ProductListItem, PublicVariant, PublicImage, AdminVariant, AdminProduct, NewVariant, CreatedVariant, ProductUpdate } from '../model/Product';

export const productRepository = {
    // Trang chủ: sản phẩm đang bán (cursor pagination) kèm giá thấp nhất, còn hàng hay không, ảnh thumbnail.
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

    // Một sản phẩm đang bán (is_active = false thì coi như không có).
    async findActiveById(id: string, db: Db = pool): Promise<{ id: string; name: string; description: string | null } | null> {
        const query = `SELECT id, name, description FROM products WHERE id = $1 AND is_active;`;
        const result = await db.query(query, [id]);
        return result.rows[0] || null;
    },

    // Các variant đang bán của sản phẩm; chỉ báo in_stock, không lộ số lượng thật.
    async findActiveVariants(productId: string, db: Db = pool): Promise<PublicVariant[]> {
        const query = `SELECT id, color, size, price, (stock_quantity > 0) AS in_stock
                       FROM product_variants
                       WHERE product_id = $1 AND is_active
                       ORDER BY id;`;
        const result = await db.query<PublicVariant>(query, [productId]);
        return result.rows;
    },

    // Ảnh của sản phẩm, thumbnail lên đầu.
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

    // Cộng kho (restock, nhập hàng). Không cần điều kiện vì cộng không bao giờ làm kho âm.
    async incrementStock(variantId: string, quantity: number, db: Db): Promise<void> {
        await db.query(`UPDATE product_variants SET stock_quantity = stock_quantity + $2 WHERE id = $1;`,
            [variantId, quantity]);
    },

    // Admin: tồn kho thật của mọi variant, kể cả đã ẩn (cursor pagination).
    async findVariantStockPage(limit: number, after: string | null, db: Db = pool): Promise<AdminVariant[]> {
        const query = `SELECT v.id, v.product_id, v.sku, p.name AS product_name, v.color, v.size, v.stock_quantity,
                          (v.is_active AND p.is_active) AS is_active
                   FROM product_variants v
                   JOIN products p ON p.id = v.product_id
                   WHERE ($2::uuid IS NULL OR v.id > $2)
                   ORDER BY v.id
                   LIMIT $1;`;
        const result = await db.query<AdminVariant>(query, [limit, after]);
        return result.rows;
    },

    // Admin: tồn kho thật của một variant.
    async findVariantStockById(id: string, db: Db = pool): Promise<AdminVariant | null> {
        const query = `SELECT v.id, v.product_id, v.sku, p.name AS product_name, v.color, v.size, v.stock_quantity,
                          (v.is_active AND p.is_active) AS is_active
                   FROM product_variants v
                   JOIN products p ON p.id = v.product_id
                   WHERE v.id = $1;`;
        const result = await db.query<AdminVariant>(query, [id]);
        return result.rows[0] || null;
    },

    // Tạo product. Gọi trong transaction cùng createVariant.
    async createProduct(name: string, description: string | null, db: Db): Promise<AdminProduct> {
        const query = `INSERT INTO products (id, name, description)
                   VALUES ($1, $2, $3)
                   RETURNING id, name, description, is_active;`;
        const result = await db.query<AdminProduct>(query, [uuidv7(), name, description]);
        return result.rows[0]!;
    },

    // Tạo một variant của product. Trùng sku hoặc color+size thì Postgres báo lỗi UNIQUE.
    async createVariant(productId: string, v: NewVariant, db: Db): Promise<CreatedVariant> {
        const query = `INSERT INTO product_variants (id, product_id, sku, price, stock_quantity, color, size)
                   VALUES ($1, $2, $3, $4, $5, $6, $7)
                   RETURNING id, sku, price, stock_quantity, color, size;`;
        const result = await db.query<CreatedVariant>(query,
            [uuidv7(), productId, v.sku, v.price, v.stock_quantity, v.color, v.size]);
        return result.rows[0]!;
    },

    // Sửa name/description. is_active = null thì giữ nguyên (COALESCE). Trả null nếu không có product.
    async updateProduct(id: string, data: ProductUpdate, db: Db = pool): Promise<AdminProduct | null> {
        const query = `UPDATE products
                   SET name = $2, description = $3, is_active = COALESCE($4, is_active)
                   WHERE id = $1
                   RETURNING id, name, description, is_active;`;
        const result = await db.query<AdminProduct>(query, [id, data.name, data.description, data.is_active]);
        return result.rows[0] || null;
    },

    // Soft delete: chỉ đặt is_active = false, giữ row vì order_items còn tham chiếu.
    async deactivateProduct(id: string, db: Db = pool): Promise<boolean> {
        const query = `UPDATE products SET is_active = false WHERE id = $1;`;
        const result = await db.query(query, [id]);
        return result.rowCount === 1;
    },

    // Admin: một product theo id kể cả khi đã ẩn (is_active = false), kèm description để form sửa hiện đúng giá trị cũ.
    async findByIdIncludingInactive(id: string, db: Db = pool): Promise<AdminProduct | null> {
        const query = `SELECT id, name, description, is_active FROM products WHERE id = $1;`;
        const result = await db.query<AdminProduct>(query, [id]);
        return result.rows[0] || null;
    },
}