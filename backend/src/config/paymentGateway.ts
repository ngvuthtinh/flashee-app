import { createHmac, timingSafeEqual } from 'node:crypto';

const secret = process.env['PAYMENT_WEBHOOK_SECRET'];
if (!secret) throw new Error('PAYMENT_WEBHOOK_SECRET is not defined');

export const sign = (body: Buffer | string): string => createHmac('sha256', secret).update(body).digest('hex');

export function isValidSignature(body: Buffer, signature: string): boolean {
    const expected = Buffer.from(sign(body));
    const received = Buffer.from(signature);
    return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function refundAtGateway(paymentId: string, amount: string) {
    return { code: `RF-${paymentId}`, paymentId, amount, status: 'REFUNDED' };
}