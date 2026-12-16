import { Rule, Schema, required, isString, maxLength } from './validate';

const isReceiptQuantity: Rule = (v) =>
    Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 10000
        ? null : 'must be an integer between 1 and 10000';

export const stockReceiptSchema: Schema = {
    quantity: [required, isReceiptQuantity],
    reference: [required, isString, maxLength(100)],
};