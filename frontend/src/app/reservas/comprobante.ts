// Deja margen para las cabeceras del formulario multipart y evita que Vercel
// rechace la petición antes de que llegue al backend.
export const TAMANO_MAX_COMPROBANTE_MB = 0.75;
export const TAMANO_MAX_COMPROBANTE =
  TAMANO_MAX_COMPROBANTE_MB * 1024 * 1024;

const DIMENSION_MAXIMA = 1800;
const TIPOS_IMAGEN = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * Las imágenes grandes se reducen en el navegador para que el formulario
 * multipart pueda atravesar el proxy de Vercel y llegar al servidor.
 */
export async function prepararComprobante(archivo: File): Promise<File> {
  if (archivo.size <= TAMANO_MAX_COMPROBANTE) return archivo;

  if (!TIPOS_IMAGEN.has(archivo.type)) {
    throw new Error(
      `El comprobante supera el máximo de ${TAMANO_MAX_COMPROBANTE_MB} MB. Comprime el PDF antes de subirlo.`,
    );
  }

  const imagen = await cargarImagen(archivo);
  try {
    const escala = Math.min(
      1,
      DIMENSION_MAXIMA / Math.max(imagen.width, imagen.height),
    );
    const ancho = Math.max(1, Math.round(imagen.width * escala));
    const alto = Math.max(1, Math.round(imagen.height * escala));
    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const contexto = canvas.getContext("2d");
    if (!contexto) {
      throw new Error("No se pudo optimizar la imagen del comprobante.");
    }
    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, ancho, alto);
    contexto.drawImage(imagen, 0, 0, ancho, alto);

    let comprobante: Blob | null = null;
    for (let calidad = 0.85; calidad >= 0.45; calidad -= 0.1) {
      comprobante = await convertirAJpeg(canvas, calidad);
      if (comprobante && comprobante.size <= TAMANO_MAX_COMPROBANTE) break;
    }

    if (!comprobante || comprobante.size > TAMANO_MAX_COMPROBANTE) {
      throw new Error(
        `La imagen sigue superando el máximo de ${TAMANO_MAX_COMPROBANTE_MB} MB. Recórtala o elige otra.`,
      );
    }

    const nombreBase =
      archivo.name.replace(/\.[^.]+$/, "").trim() || "comprobante";
    return new File([comprobante], `${nombreBase}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(imagen.src);
  }
}

function cargarImagen(archivo: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const imagen = new Image();
    imagen.onload = () => resolve(imagen);
    imagen.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new Error("No se pudo leer la imagen del comprobante. Elige otra."),
      );
    };
    imagen.src = url;
  });
}

function convertirAJpeg(
  canvas: HTMLCanvasElement,
  calidad: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", calidad);
  });
}
