/** SAGE mark: a sage leaf inside a calm rounded square. */
export function BrandMark({ className, size = 36 }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 36 36" aria-hidden>
      <rect width="36" height="36" rx="10" fill="#16363f" />
      <path d="M10 24c6 0 11-5 11-13 3.5 2.4 5.5 5.8 5.5 9.2 0 4.6-3.6 8.3-8.2 8.3-3.4 0-6.3-1.5-8.3-4.5z" fill="#F2C46D" />
      <path d="M11.5 25.5C15 21 18 17.5 22.5 14" stroke="#16363f" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}
