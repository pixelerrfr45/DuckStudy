export async function imageCanvas(file: File, edge: number) {
  if (!/^image\/(jpeg|png|webp|heic|heif|avif|gif)$/i.test(file.type) || file.size > 20 * 1024 * 1024) throw Error('Choose a photo smaller than 20 MB.');
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    const scale = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } catch { throw Error('Couldn’t open this image. Try a JPEG or PNG.'); }
  finally { URL.revokeObjectURL(url); }
}

export async function compressPhoto(file: File) {
  const canvas = await imageCanvas(file, 1600);
  for (const quality of [.86, .72, .55, .38]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length < 1_900_000 && url.startsWith('data:image/jpeg')) return url;
  }
  throw Error('Photo is too large. Try a smaller one.');
}

export async function extractNotes(file: File) {
  if (file.type === 'text/plain' || /\.(md|txt)$/i.test(file.name)) {
    if (file.size > 32_000) throw Error('Choose a smaller notes file.');
    return (await file.text()).trim();
  }
  const canvas = await imageCanvas(file, 1900);
  const { createWorker } = await import('tesseract.js');
  const root = location.origin + '/ocr';
  const worker = await createWorker('eng', 1, {
    workerPath: root + '/worker.min.js', corePath: root, langPath: root,
    workerBlobURL: false, cacheMethod: 'none', errorHandler: () => {}
  });
  try { return (await worker.recognize(canvas)).data.text.trim(); }
  finally { await worker.terminate(); }
}
