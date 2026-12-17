export default function BrandMark({ className = '' }) {
  return (
    <svg
      aria-hidden="true"
      className={`brand-mark${className ? ` ${className}` : ''}`}
      fill="none"
      viewBox="0 0 40 40"
    >
      <rect x="1" y="1" width="38" height="38" rx="10" />
      <path d="M12 29V11h8.2a6.1 6.1 0 0 1 0 12.2H12" />
      <path d="m22 23 6 6" />
      <circle cx="28" cy="12" r="2" />
    </svg>
  );
}
