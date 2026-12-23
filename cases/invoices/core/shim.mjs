// pdf.js ищет в Node графические классы. Для чтения текста они не нужны
for (const k of ['DOMMatrix', 'ImageData', 'Path2D']) globalThis[k] ??= class {};
