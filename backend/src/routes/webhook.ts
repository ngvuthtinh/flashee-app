import express, { Router } from 'express';
import { webhookController } from "../controller/webhook";

const router = Router();

router.post('/payment', express.raw({ type: 'application/json' }), webhookController.payment);

export default router;