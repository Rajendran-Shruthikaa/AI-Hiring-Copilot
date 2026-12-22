// Only for the live website: makes sure files needed to read and make PDFs are included.
// This function is never run.
export function runtimeAssetPaths(): string[] {
  return [
    require.resolve('pdfkit/js/data/Helvetica.afm'),
    require.resolve('pdfkit/js/data/Helvetica-Bold.afm'),
    require.resolve('pdfkit/js/data/Helvetica-Oblique.afm'),
    require.resolve('pdfkit/js/data/Helvetica-BoldOblique.afm'),
    require.resolve('pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf'),
    require.resolve('pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf'),
    require.resolve('pdfjs-dist/standard_fonts/LiberationSans-Italic.ttf'),
    require.resolve('pdfjs-dist/standard_fonts/LiberationSans-BoldItalic.ttf'),
    require.resolve('pdfjs-dist/standard_fonts/FoxitSerif.pfb'),
    require.resolve('pdfjs-dist/standard_fonts/FoxitSerifBold.pfb'),
    require.resolve('pdfjs-dist/standard_fonts/FoxitSerifItalic.pfb'),
    require.resolve('pdfjs-dist/standard_fonts/FoxitSerifBoldItalic.pfb'),
    require.resolve('pdfjs-dist/standard_fonts/FoxitFixed.pfb'),
    require.resolve('pdfjs-dist/standard_fonts/FoxitFixedBold.pfb'),
    require.resolve('pdfjs-dist/standard_fonts/FoxitFixedItalic.pfb'),
    require.resolve('pdfjs-dist/standard_fonts/FoxitFixedBoldItalic.pfb'),
    require.resolve('pdfjs-dist/standard_fonts/FoxitSymbol.pfb'),
    require.resolve('pdfjs-dist/standard_fonts/FoxitDingbats.pfb'),
    require.resolve('tesseract.js-core/tesseract-core.wasm'),
    require.resolve('tesseract.js-core/tesseract-core-lstm.wasm'),
    require.resolve('tesseract.js-core/tesseract-core-simd.wasm'),
    require.resolve('tesseract.js-core/tesseract-core-simd-lstm.wasm'),
    require.resolve('tesseract.js-core/tesseract-core-relaxedsimd.wasm'),
    require.resolve('tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm'),
  ];
}
