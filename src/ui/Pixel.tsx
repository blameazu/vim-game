/**
 * Hand-drawn pixel art: one string per row, one letter per pixel, '.' for
 * empty. Letters map to colors through a palette of CSS values, so themes and
 * rewards stay in CSS. Drawn as SVG rects with crisp edges.
 */
export type Palette = Readonly<Record<string, string>>;

export interface PixelArtProps {
  rows: readonly string[];
  palette: Palette;
  /** Screen pixels per art pixel. */
  scale: number;
  /** Accessible name. Without one the art is decoration (hidden from screen readers). */
  label?: string;
  className?: string;
  testId?: string;
  data?: Readonly<Record<string, string>>;
}

export function PixelArt({ rows, palette, scale, label, className, testId, data }: PixelArtProps) {
  const width = rows[0]?.length ?? 0;
  const height = rows.length;
  const rects: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    // Merge runs of the same color into one rect: fewer elements, no seams.
    let x = 0;
    while (x < row.length) {
      const c = row[x]!;
      let end = x + 1;
      while (end < row.length && row[end] === c) end++;
      const fill = palette[c];
      if (fill) rects.push(<rect key={`${y}-${x}`} x={x} y={y} width={end - x} height={1} style={{ fill }} />);
      x = end;
    }
  });
  const dataAttrs = Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]));
  return (
    <svg
      className={className}
      data-testid={testId}
      {...dataAttrs}
      viewBox={`0 0 ${width} ${height}`}
      width={width * scale}
      height={height * scale}
      shapeRendering="crispEdges"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {rects}
    </svg>
  );
}
