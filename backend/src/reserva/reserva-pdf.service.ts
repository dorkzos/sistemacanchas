import { Injectable } from '@nestjs/common';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  formatearFechaLarga,
  formatearMoneda,
  nombreDiaSemana,
} from '../reserva/reserva.utils';

export type ConstanciaPdf = {
  codigo: string;
  clienteNombre: string;
  clienteCorreo: string;
  canchaNombre: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  duracionMinutos: number;
  horas: number;
  precioHora: number;
  total: number;
  generadoEn: string | null;
};

@Injectable()
export class ReservaPdfService {
  async generarDetalle(constancia: ConstanciaPdf): Promise<{
    buffer: Buffer;
    nombreArchivo: string;
  }> {
    const documento = await PDFDocument.create();
    documento.setTitle(`Detalle de reserva ${constancia.codigo}`);
    documento.setAuthor('Sistema de Reservas');
    documento.setSubject('Detalle de reserva con pago aprobado');
    documento.setCreator('Sistema integrado de gestión de canchas');
    const pagina = documento.addPage([595.28, 841.89]); // A4
    const ancho = pagina.getWidth();
    const margen = 48;
    const fuente = await documento.embedFont(StandardFonts.Helvetica);
    const fuenteNegrita = await documento.embedFont(StandardFonts.HelveticaBold);

    const verde = rgb(0.09, 0.33, 0.22);
    const verdeClaro = rgb(0.91, 0.97, 0.93);
    const gris = rgb(0.35, 0.4, 0.45);
    const negro = rgb(0.08, 0.12, 0.1);

    pagina.drawRectangle({
      x: 0,
      y: 725,
      width: ancho,
      height: 116.89,
      color: verde,
    });
    pagina.drawText('Comprobante de reserva', {
      x: margen,
      y: 795,
      size: 25,
      font: fuenteNegrita,
      color: rgb(1, 1, 1),
    });
    pagina.drawText('DETALLE DE RESERVA APROBADA', {
      x: margen,
      y: 773,
      size: 10.5,
      font: fuente,
      color: rgb(0.86, 0.95, 0.9),
    });
    pagina.drawText(`Código: ${constancia.codigo}`, {
      x: margen,
      y: 747,
      size: 12,
      font: fuenteNegrita,
      color: rgb(1, 1, 1),
    });
    pagina.drawRectangle({
      x: ancho - margen - 116,
      y: 744,
      width: 116,
      height: 22,
      color: rgb(1, 1, 1),
      opacity: 0.16,
      borderColor: rgb(1, 1, 1),
      borderWidth: 1,
    });
    pagina.drawText('PAGO APROBADO', {
      x: ancho - margen - 104,
      y: 751,
      size: 9,
      font: fuenteNegrita,
      color: rgb(1, 1, 1),
    });

    let y = 690;
    pagina.drawText('DETALLE DE LA RESERVA', {
      x: margen,
      y,
      size: 14,
      font: fuenteNegrita,
      color: verde,
    });
    y -= 10;
    pagina.drawLine({
      start: { x: margen, y },
      end: { x: ancho - margen, y },
      thickness: 1,
      color: verdeClaro,
    });
    y -= 24;

    const etiquetaValor = (etiqueta: string, valor: string) => {
      pagina.drawText(etiqueta, {
        x: margen,
        y,
        size: 9.5,
        font: fuente,
        color: gris,
      });
      y -= 15;
      const lineas = this.dividirTexto(valor || '—', fuente, 11, 470);
      for (const linea of lineas) {
        pagina.drawText(linea, {
          x: margen,
          y,
          size: 11,
          font: fuenteNegrita,
          color: negro,
        });
        y -= 16;
      }
      y -= 6;
    };

    etiquetaValor('CANCHA', constancia.canchaNombre);
    etiquetaValor(
      'FECHA',
      `${formatearFechaLarga(constancia.fecha)} (${nombreDiaSemana(constancia.fecha)})`,
    );
    etiquetaValor('HORARIO', `${constancia.horaInicio} – ${constancia.horaFin}`);
    etiquetaValor(
      'DURACIÓN',
      `${constancia.horas} ${constancia.horas === 1 ? 'hora' : 'horas'} (${constancia.duracionMinutos} minutos)`,
    );
    etiquetaValor('PRECIO POR HORA', formatearMoneda(constancia.precioHora));

    y -= 4;
    pagina.drawRectangle({
      x: margen,
      y: y - 66,
      width: ancho - margen * 2,
      height: 66,
      color: verdeClaro,
      borderColor: rgb(0.73, 0.89, 0.78),
      borderWidth: 1,
    });
    pagina.drawText('TOTAL DE LA RESERVA', {
      x: margen + 18,
      y: y - 25,
      size: 10,
      font: fuente,
      color: verde,
    });
    pagina.drawText(formatearMoneda(constancia.total), {
      x: margen + 18,
      y: y - 50,
      size: 23,
      font: fuenteNegrita,
      color: verde,
    });
    pagina.drawText('Pago verificado por el equipo', {
      x: ancho - margen - 205,
      y: y - 27,
      size: 9,
      font: fuente,
      color: verde,
    });
    y -= 94;

    pagina.drawText('INFORMACIÓN DEL CLIENTE', {
      x: margen,
      y,
      size: 14,
      font: fuenteNegrita,
      color: verde,
    });
    y -= 10;
    pagina.drawLine({
      start: { x: margen, y },
      end: { x: ancho - margen, y },
      thickness: 1,
      color: verdeClaro,
    });
    y -= 24;
    etiquetaValor('NOMBRE', constancia.clienteNombre);
    etiquetaValor('CORREO', constancia.clienteCorreo);

    const generado = constancia.generadoEn
      ? new Intl.DateTimeFormat('es-BO', {
          dateStyle: 'long',
          timeStyle: 'short',
          timeZone: process.env.BUSINESS_TIMEZONE || 'America/La_Paz',
        }).format(new Date(constancia.generadoEn))
      : '—';
    pagina.drawText(
      'Este documento acredita que la reserva fue aceptada y su pago verificado.',
      {
        x: margen,
        y: 96,
        size: 9,
        font: fuente,
        color: gris,
      },
    );
    pagina.drawText(
      'Preséntalo junto con tu documento de identidad si el establecimiento lo solicita.',
      {
        x: margen,
        y: 81,
        size: 9,
        font: fuente,
        color: gris,
      },
    );
    pagina.drawText(`Generado: ${generado}`, {
      x: margen,
      y: 60,
      size: 8.5,
      font: fuente,
      color: gris,
    });
    pagina.drawText('Documento generado automáticamente.', {
      x: margen,
      y: 45,
      size: 8.5,
      font: fuente,
      color: gris,
    });

    const bytes = await documento.save();
    return {
      buffer: Buffer.from(bytes),
      nombreArchivo: `detalle-reserva-${constancia.codigo}.pdf`,
    };
  }

  private dividirTexto(
    texto: string,
    fuente: { widthOfTextAtSize: (texto: string, tamano: number) => number },
    tamano: number,
    anchoMaximo: number,
  ): string[] {
    const palabras = texto.split(/\s+/).filter(Boolean);
    const lineas: string[] = [];
    let linea = '';
    for (const palabra of palabras) {
      const candidata = linea ? `${linea} ${palabra}` : palabra;
      if (fuente.widthOfTextAtSize(candidata, tamano) <= anchoMaximo) {
        linea = candidata;
      } else {
        if (linea) lineas.push(linea);
        linea = palabra;
      }
    }
    if (linea) lineas.push(linea);
    return lineas.length ? lineas : ['—'];
  }
}
