export type OrderStatus = 'PENDING' | 'PAID' | 'CANCELLED';
export type PaymentStatus = 'UNPAID' | 'PAID' | 'REFUNDED';
export type PaymentState = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
export type FulfillmentStatus = 'UNFULFILLED' | 'SHIPPED' | 'DELIVERED';

export interface Order {
    id: string;
    user_id: string;
    order_code?: string;
    status: string;
    payment_status: string;
    subtotal_amount: string;
    shipping_fee: string;
    discount_amount: string;
    total_amount: string;
    shipping_address: string;
    fulfillment_status: string;
    paid_at: Date | null;
    created_at?: Date;
    updated_at?: Date;
}

export interface OrderItem {
    id: string;
    order_id: string;
    product_variant_id: string;
    quantity: number;
    unit_price: string;
    subtotal: string;
}

export interface Payment {
    id: string;
    order_id: string;
    payment_method: string;
    amount: string;
    status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
    transaction_id?: string;
    created_at: Date;
}

export interface Review {
    id: string;
    comment?: string;
    rating: number;
    order_item_id: string;
    product_id: string;
    user_id: string;
    created_at: Date;
    updated_at?: Date;
}

export interface CheckoutLine {
    id: string;
    product_variant_id: string;
    quantity: number;
    unit_price: string;
    stock_quantity: number;
    available: boolean;
}


export type OrderSummary = Pick<Order,
    'id' | 'order_code' | 'status' | 'payment_status' | 'total_amount' | 'shipping_address' | 'created_at' | 'fulfillment_status'>;
export type AdminOrderSummary = OrderSummary & { user_id: string; customer_email: string; customer_banned_at: Date | null };
export type OrderLine = Pick<OrderItem, 'product_variant_id' | 'quantity'>;

export interface NewOrder {
    userId: string;
    orderCode: string;
    address: string;
    idempotencyKey: string | null;
    requestHash: string | null;
}

export interface NewOrderItem {
    orderId: string;
    variantId: string;
    quantity: number;
    unitPrice: string;
}

export interface GatewayEvent {
    paymentId: string;
    code: string;
    amount: string;
    status: 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
    raw: string;
}

export interface OrderItemDetail {
    product_name: string;
    image_url: string | null;
    color: string | null;
    size: string | null;
    quantity: number;
    unit_price: string;
    subtotal: string;
}