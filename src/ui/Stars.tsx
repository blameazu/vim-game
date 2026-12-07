export function Stars({ count, label, large }: { count: number; label: string; large?: boolean }) {
  return (
    <span className={large ? 'stars stars-large' : 'stars'} role="img" aria-label={label} data-stars={count}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < count ? 'star star-on' : 'star star-off'} aria-hidden="true">
          {i < count ? '★' : '☆'}
        </span>
      ))}
    </span>
  );
}
