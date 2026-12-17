export interface DailyRevenue {
    day: string;
    orders: number;
    revenue: string;
}

export interface ProductRevenue {
    product_id: string;
    name: string;
    units_sold: number;
    revenue: string;
}