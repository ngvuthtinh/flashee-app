INSERT INTO product_images (id, product_id, color, image_url, is_thumbnail)
SELECT uuidv7(), x.product_id, x.color,
       '/images/products/' || lower(replace(p.name, ' ', '-')) || COALESCE('-' || lower(x.color), '') || '.svg',
       x.rn = 1
FROM (
    SELECT d.product_id, d.color,
           row_number() OVER (PARTITION BY d.product_id ORDER BY d.color) AS rn
    FROM (SELECT DISTINCT product_id, color FROM product_variants) d
) x
JOIN products p ON p.id = x.product_id
ON CONFLICT DO NOTHING;