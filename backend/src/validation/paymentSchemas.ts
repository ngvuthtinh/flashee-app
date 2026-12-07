import { Rule, Schema, required, isString, maxLength } from './validate';
import { isUuid } from './productSchemas';

const isPaymentId: Rule = (v) => (typeof v === 'string' && isUuid(v) ? null : 'must be a valid id');

const isAmount: Rule = (v) =>
    typeof v === 'string' && /^\d+(\.\d{1,2})?$/.test(v) ? null : 'must be a decimal string like "2800000.00"';

const isResult: Rule = (v) => (v === 'SUCCEEDED' || v === 'FAILED' ? null : 'must be SUCCEEDED or FAILED');

export const paymentWebhookSchema: Schema = {
    payment_id: [required, isPaymentId],
    transaction_code: [required, isString, maxLength(100)],
    amount: [required, isAmount],
    status: [required, isResult],
};