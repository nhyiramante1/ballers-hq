async function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read an image asset'));
    reader.readAsDataURL(blob);
  });
}

export async function captureRevealCard(element: unknown): Promise<Blob> {
  if (!(element instanceof HTMLElement)) throw new Error('The card is not ready yet');
  await document.fonts.ready;
  const fontRules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule instanceof CSSFontFaceRule) fontRules.push(rule.cssText);
      }
    } catch {}
  }
  const fonts = await Promise.all(fontRules.map(async rule => {
    for (const match of Array.from(rule.matchAll(/url\(["']?([^"')]+)["']?\)/g))) {
      const response = await fetch(match[1]);
      if (!response.ok) throw new Error('Could not load the shirt font');
      rule = rule.replace(match[0], `url("${await dataUrl(await response.blob())}")`);
    }
    return rule;
  }));
  const clone = element.cloneNode(true) as HTMLElement;
  const originals = [element, ...element.querySelectorAll<HTMLElement>('*')];
  const copies = [clone, ...clone.querySelectorAll<HTMLElement>('*')];
  await Promise.all(originals.map(async (original, index) => {
    const copy = copies[index];
    const computed = getComputedStyle(original);
    for (const property of Array.from(computed)) copy.style.setProperty(property, computed.getPropertyValue(property));
    if (original instanceof HTMLImageElement && copy instanceof HTMLImageElement) {
      const response = await fetch(original.currentSrc || original.src);
      if (!response.ok) throw new Error('Could not load the shirt artwork');
      copy.src = await dataUrl(await response.blob());
      copy.removeAttribute('srcset');
    }
  }));
  const width = Math.ceil(element.getBoundingClientRect().width);
  const height = Math.ceil(element.getBoundingClientRect().height);
  clone.style.margin = '0';
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;
  clone.style.transform = 'none';
  const fontStyle = document.createElement('style');
  fontStyle.textContent = fonts.join('\n');
  clone.prepend(fontStyle);
  const markup = new XMLSerializer().serializeToString(clone);
  const image = new window.Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${markup}</foreignObject></svg>`)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = Math.round(height * 1080 / width);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image export is not available in this browser');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not export the card')), 'image/png'));
}
