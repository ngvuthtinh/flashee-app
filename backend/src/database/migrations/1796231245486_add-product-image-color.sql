-- Up Migration
ALTER TABLE "product_images" ADD COLUMN "color" varchar;
ALTER TABLE "product_images" ALTER COLUMN "image_url" SET NOT NULL;
ALTER TABLE "product_images" ALTER COLUMN "is_thumbnail" SET DEFAULT false;
ALTER TABLE "product_images" ALTER COLUMN "is_thumbnail" SET NOT NULL;
ALTER TABLE "product_images" ADD CONSTRAINT product_images_product_url_key UNIQUE (product_id, image_url);
CREATE UNIQUE INDEX product_images_one_thumbnail ON "product_images" (product_id) WHERE is_thumbnail;

-- Down Migration
DROP INDEX product_images_one_thumbnail;
ALTER TABLE "product_images" DROP CONSTRAINT product_images_product_url_key;
ALTER TABLE "product_images" ALTER COLUMN "is_thumbnail" DROP NOT NULL;
ALTER TABLE "product_images" ALTER COLUMN "is_thumbnail" DROP DEFAULT;
ALTER TABLE "product_images" ALTER COLUMN "image_url" DROP NOT NULL;
ALTER TABLE "product_images" DROP COLUMN "color";