// Keep ticket parsing in the browser. Only the rendered page and readable text
// are sent to the trip assistant; the original PDF stays in local story storage.
export async function readPdfEvidence(blob) {
  const pdfjs = await import('/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.mjs';
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  const pdf = await task.promise;
  try {
    const pages = [];
    const text = [];
    for (let number = 1; number <= Math.min(pdf.numPages, 3); number++) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      text.push(content.items.map(item => `${item.str || ''}${item.hasEOL ? '\n' : ' '}`).join(''));
      if (number <= 2) pages.push(page);
    }

    const documentText = text.join('\n\n').slice(0, 7500);
    let image;
    try {
      const viewports = pages.map(page => {
        const original = page.getViewport({ scale: 1 });
        return page.getViewport({ scale: Math.min(1.5, 1100 / original.width, 1400 / original.height) });
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(Math.max(...viewports.map(viewport => viewport.width)));
      canvas.height = Math.ceil(viewports.reduce((height, viewport) => height + viewport.height + 12, 0));
      const output = canvas.getContext('2d');
      output.fillStyle = '#ffffff';
      output.fillRect(0, 0, canvas.width, canvas.height);
      let top = 0;
      for (let index = 0; index < pages.length; index++) {
        const viewport = viewports[index];
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = Math.ceil(viewport.width);
        pageCanvas.height = Math.ceil(viewport.height);
        await pages[index].render({ canvas: pageCanvas, canvasContext: pageCanvas.getContext('2d'), viewport }).promise;
        output.drawImage(pageCanvas, 0, top);
        top += pageCanvas.height + 12;
      }
      image = canvas.toDataURL('image/jpeg', 0.72);
      if (image.length > 3900000) image = canvas.toDataURL('image/jpeg', 0.48);
      if (image.length > 3900000) image = undefined;
    } catch (error) {
      if (!documentText.trim()) throw error;
    }
    if (!image && !documentText.trim()) throw new Error('We could not read this PDF. Try a clearer file or enter the trip details.');
    return { image, documentText };
  } finally {
    await pdf.destroy();
  }
}
