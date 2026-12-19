import React from 'react';

type Props = {
  className?: string;
  style?: React.CSSProperties;
  /** Kept for call-site compat; orange tile is used for all variants. */
  variant?: 'auto' | 'light' | 'dark';
  alt?: string;
  /** Cap shells use `./` base; web uses `/`. */
  relative?: boolean;
};

export function BrandMark({ className, style, alt = 'Dhandho' }: Props) {
  return (
    <svg
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt}
      className={className}
      style={style}
      viewBox="0 0 100 100"
    >
      <path fill="currentColor" d="M10 5H51a43 43 0 0 1 0 86H35V71h16a23 23 0 0 0 0-46H30v32H10Z" />
      <circle cx="16" cy="82" r="14" fill="#ff6200" />
    </svg>
  );
}
