import { Rule, Schema, required, isString, maxLength } from './validate';
import { isUuid } from './productSchemas';

const isItemIdList: Rule = (v) => {
    if (!Array.isArray(v) || v.length === 0 || v.length > 50) return 'must be an array of 1 to 50 ids';
    if (!v.every((id) => typeof id === 'string' && isUuid(id))) return 'must contain only valid ids';
    if (new Set(v).size !== v.length) return 'must not contain duplicates';
    return null;
};

export const createOrderSchema: Schema = {
    shipping_address: [required, isString, maxLength(500)],
    cart_item_ids: [required, isItemIdList],
};