import { Rule, Schema, required } from './validate';
import { isUuid } from './productSchemas';

const isVariantId: Rule = (v) => (typeof v === 'string' && isUuid(v) ? null : 'must be a valid id');
const isQuantity: Rule = (v) =>
    Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 99 ? null : 'must be an integer between 1 and 99';

export const addCartItemSchema: Schema = {
    product_variant_id: [required, isVariantId],
    quantity: [required, isQuantity],
};

export const updateCartItemSchema: Schema = {
    quantity: [required, isQuantity],
};