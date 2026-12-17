import { Rule, Schema, required, isString, maxLength, validate } from './validate';
import { AppError } from '../errors/AppError';

const isReceiptQuantity: Rule = (v) =>
    Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 10000
        ? null : 'must be an integer between 1 and 10000';

export const stockReceiptSchema: Schema = {
    quantity: [required, isReceiptQuantity],
    reference: [required, isString, maxLength(100)],
};

const optional = (rule: Rule): Rule => (v) => (v === undefined || v === null ? null : rule(v));

const isText = (max: number): Rule => (v) =>
    typeof v === 'string' && v.trim() !== '' && v.length <= max
        ? null : `must be a non-empty string of at most ${max} characters`;

const isPrice: Rule = (v) =>
    typeof v === 'number' && v >= 0 && v <= 9999999999.99 ? null : 'must be a number from 0';

const isInitialStock: Rule = (v) =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10000
        ? null : 'must be an integer between 0 and 10000';

const isBoolean: Rule = (v) => (typeof v === 'boolean' ? null : 'must be a boolean');

const variantSchema: Schema = {
    sku: [required, isText(64)],
    price: [required, isPrice],
    stock_quantity: [required, isInitialStock],
    color: [optional(isText(50))],
    size: [optional(isText(20))],
};

const isVariantList: Rule = (v) => {
    if (!Array.isArray(v) || v.length === 0 || v.length > 50) return 'must be an array of 1 to 50 variants';
    for (const [index, item] of v.entries()) {
        const result = validate(variantSchema, item);
        if (!result.ok) {
            const [field, message] = Object.entries(result.errors)[0]!;
            return `item ${index}: ${field} ${message}`;
        }
    }
    return null;
};

export const createProductSchema: Schema = {
    name: [required, isText(200)],
    description: [optional(isText(2000))],
    variants: [required, isVariantList],
};

export const updateProductSchema: Schema = {
    name: [required, isText(200)],
    description: [optional(isText(2000))],
    is_active: [optional(isBoolean)],
};

const ORDER_STATUSES = ['PENDING', 'PAID', 'CANCELLED'];
const FULFILLMENT_STATUSES = ['UNFULFILLED', 'SHIPPED', 'DELIVERED'];

export function parseOrderFilter(query: Record<string, unknown>): { status: string | null; fulfillmentStatus: string | null } {
    const errors: Record<string, string> = {};

    const pick = (field: string, allowed: string[]): string | null => {
        const value = query[field];
        if (value === undefined) return null;
        if (typeof value === 'string' && allowed.includes(value)) return value;
        errors[field] = `must be one of ${allowed.join(', ')}`;
        return null;
    };

    const status = pick('status', ORDER_STATUSES);
    const fulfillmentStatus = pick('fulfillment_status', FULFILLMENT_STATUSES);

    if (Object.keys(errors).length > 0) throw AppError.badRequest('Validation failed', errors);
    return { status, fulfillmentStatus };
}