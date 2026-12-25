declare module 'subset-font' {
  interface Options {
    targetFormat?: 'woff2' | 'woff' | 'truetype' | 'sfnt';
    keepFeatures?: string[];
    preserveNameIds?: number[];
    variationAxes?: Record<string, number>;
  }
  export default function subsetFont(font: Buffer, text: string, options?: Options): Promise<Buffer>;
}

// Its own types cannot be imported.
declare module 'fontverter' {
  const fontverter: { convert(font: Buffer, to: 'woff2' | 'woff' | 'truetype' | 'sfnt'): Promise<Buffer> };
  export default fontverter;
}
