import { PagoEstado, PagoMetodo } from '../pago.enums';

export interface ProcessPaymentInput {
  paymentId: number;
  reservationId: number;
  amount: number;
  method: PagoMetodo;
  simulateResult?: PagoEstado.APROBADO | PagoEstado.RECHAZADO | PagoEstado.ERROR;
}

export interface ProcessPaymentResult {
  status: PagoEstado.APROBADO | PagoEstado.RECHAZADO | PagoEstado.ERROR;
  reference: string;
}

export interface PaymentGateway {
  processPayment(input: ProcessPaymentInput): Promise<ProcessPaymentResult>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
