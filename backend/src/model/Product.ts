export interface Product {
    id: string;
    name: string;
    description?: string;
    created_at?: Date;
    updated_at?: Date;
    is_active: boolean;
}

export interface ProductImage {
    id: string;
    product_id: string;
    image_url?: string;
    is_thumbnail?: boolean;
}

export interface Category {
    id: string;
    name?: string;
    description?: string;
}

export interface ProductCategory {
    id: string;
    product_id: string;
    category_id: string;
}

export interface ProductVariant {
    id: string;
    product_id: string;
    sku: string;
    price: number;
    stock_quantity: number;
    color?: string;
    size?: string;
    is_active: boolean;
}

export interface ProductListItem {
    id: string;
    name: string;
    description: string | null;
    price_from: string;
    in_stock: boolean;
    thumbnail_url: string | null;
}

export interface PublicVariant {
    id: string;
    color: string | null;
    size: string | null;
    price: string;
    in_stock: boolean;
}

export interface PublicImage {
    color: string | null;
    image_url: string;
    is_thumbnail: boolean;
}

export interface ProductDetail {
    id: string;
    name: string;
    description: string | null;
    variants: PublicVariant[];
    images: PublicImage[];
}

export interface AdminVariant {
    id: string;
    product_id: string;
    sku: string;
    product_name: string;
    color: string | null;
    size: string | null;
    stock_quantity: number;
    is_active: boolean;
}

export interface NewStockReceipt {
    variantId: string;
    quantity: number;
    reference: string;
    adminId: string;
}

export interface NewVariant {
    sku: string;
    price: number;
    stock_quantity: number;
    color: string | null;
    size: string | null;
}

export interface NewProduct {
    name: string;
    description: string | null;
    variants: NewVariant[];
}

export interface ProductUpdate {
    name: string;
    description: string | null;
    is_active: boolean | null;
}

export interface AdminProduct {
    id: string;
    name: string;
    description: string | null;
    is_active: boolean;
}

export interface CreatedVariant {
    id: string;
    sku: string;
    price: string;
    stock_quantity: number;
    color: string | null;
    size: string | null;
}