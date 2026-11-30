import { createWorker, PSM } from 'tesseract.js';
import { templates } from './template-fa.mjs';

export async function readDocument(
  file: File,
  regions: Record<string, number[]>,
  progress: (message: string) => void,
  prepared?: HTMLCanvasElement,
) {
  const canvas = prepared || (await documentCanvas(file));

  const worker = await createWorker('ind+eng', 1, {
    logger: (message) => {
      if (message.status === 'recognizing text') {
        progress('Membaca teks ' + Math.round(message.progress * 100) + '%');
      }
    },
  });

  const parts: Record<string, string> = {};

  try {
    for (const [name, box] of Object.entries(regions)) {
      progress('Membaca ' + name);

      const [x, y, width, height] = box;
      const crop = document.createElement('canvas');
      const boost = Math.max(1, 1600 / (canvas.width * width));

      crop.width = Math.round(canvas.width * width * boost);
      crop.height = Math.round(canvas.height * height * boost);

      crop.getContext('2d')!.drawImage(
        canvas,
        canvas.width * x,
        canvas.height * y,
        canvas.width * width,
        canvas.height * height,
        0,
        0,
        crop.width,
        crop.height,
      );

      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        preserve_interword_spaces: '1',
      });

      parts[name] = (await worker.recognize(crop)).data.text;

      crop.width = 0;
      crop.height = 0;
    }
  } finally {
    await worker.terminate();
    canvas.width = 0;
    canvas.height = 0;
  }

  return { parts, data: templates['fa-palekat-v1'].parse(parts) };
}

export async function documentCanvas(file: File) {
  const canvas = document.createElement('canvas');

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;

    try {
      if (pdf.numPages !== 1) {
        throw Error(
          'Gunakan satu halaman resep per dokumen. Pisahkan PDF multi-halaman terlebih dahulu.',
        );
      }

      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 3 });

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      await page.render({
        canvas,
        canvasContext: canvas.getContext('2d')!,
        viewport,
      }).promise;
    } finally {
      await pdf.destroy();
    }
  } else {
    const bitmap = await createImageBitmap(file);

    if (bitmap.width * bitmap.height > 30000000) {
      bitmap.close();
      throw Error('Gambar terlalu besar. Gunakan maksimal 30 megapiksel.');
    }

    const scale = Math.min(1, 3200 / bitmap.width);

    canvas.width = bitmap.width * scale;
    canvas.height = bitmap.height * scale;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
  }

  return canvas;
}
