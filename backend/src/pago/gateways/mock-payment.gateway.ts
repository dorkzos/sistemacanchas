import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PagoEstado } from '../pago.enums';
import { PaymentGateway, ProcessPaymentInput, ProcessPaymentResult } from './payment-gateway.interface';

@Injectable()
export class MockPaymentGateway implements PaymentGateway {
  constructor(private readonly config: ConfigService) {}

  async processPayment(input: ProcessPaymentInput): Promise<ProcessPaymentResult> {
    const configured = this.config.get<string>('MOCK_PAYMENT_DEFAULT_RESULT');
    const status = input.simulateResult ?? (configured && configured !== 'AUTO'
      ? this.normalize(configured)
      : this.randomStatus());
    return { status, reference: `SIM-${randomUUID()}` };
  }

  private normalize(status: string): PagoEstado.APROBADO | PagoEstado.RECHAZADO | PagoEstado.ERROR {
    if (status === PagoEstado.APROBADO || status === PagoEstado.RECHAZADO || status === PagoEstado.ERROR) return status;
    return PagoEstado.ERROR;
  }

  private randomStatus(): PagoEstado.APROBADO | PagoEstado.RECHAZADO | PagoEstado.ERROR {
    const aprobacion = this.readRate('MOCK_PAYMENT_APPROVAL_RATE', 70);
    const rechazo = this.readRate('MOCK_PAYMENT_REJECTION_RATE', 20);
    const error = this.readRate('MOCK_PAYMENT_ERROR_RATE', 10);
    const total = aprobacion + rechazo + error;
    if (total <= 0) return PagoEstado.ERROR;
    const valor = Math.random() * total;
    if (valor < aprobacion) return PagoEstado.APROBADO;
    if (valor < aprobacion + rechazo) return PagoEstado.RECHAZADO;
    return PagoEstado.ERROR;
  }

  private readRate(key: string, fallback: number): number {
    const value = Number(this.config.get<string>(key) ?? fallback);
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  }
}
