export interface Cart {
    id: string;
    user_id: string;
    updated_at?: Date;
}

export interface CartItem {
    id: string;
    product_variant_id: string;
    cart_id: string;
    quantity: number;
    created_at?: Date;
}

export interface CartItemView {
    id: string;               
    product_variant_id: string;
    product_id: string;
    product_name: string;
    color: string | null;
    size: string | null;
    unit_price: string;         
    quantity: number;
    line_total: string;
    available: boolean;
    in_stock: boolean;
    image_url: string | null;
}

export interface CartView {
    items: CartItemView[];
    subtotal: string;
}