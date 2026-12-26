interface BcbLogoBadgeProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 'h-9 w-9', top: 'text-[7px] -mb-0.5', main: 'text-[9px] tracking-[0.14em] pl-[0.14em]', sub: 'text-[4.5px] tracking-[0.16em] pl-[0.16em]', by: 'text-[3.5px] tracking-[0.1em] pl-[0.1em] mt-[1px]' },
  sm: { box: 'h-10 w-10', top: 'text-[8px] -mb-0.5', main: 'text-[10.5px] tracking-[0.14em] pl-[0.14em]', sub: 'text-[5px] tracking-[0.16em] pl-[0.16em]', by: 'text-[4px] tracking-[0.1em] pl-[0.1em] mt-[1px]' },
  md: { box: 'h-12 w-12', top: 'text-[9.5px] -mb-0.5', main: 'text-[12.5px] tracking-[0.15em] pl-[0.15em]', sub: 'text-[6px] tracking-[0.16em] pl-[0.16em]', by: 'text-[4.5px] tracking-[0.1em] pl-[0.1em] mt-[1.5px]' },
  lg: { box: 'h-16 w-16', top: 'text-[12px] -mb-0.5', main: 'text-[15.5px] tracking-[0.16em] pl-[0.16em]', sub: 'text-[8px] tracking-[0.18em] pl-[0.18em]', by: 'text-[5.5px] tracking-[0.12em] pl-[0.12em] mt-[2.5px]' },
  xl: { box: 'h-24 w-24', top: 'text-[18px] -mb-1', main: 'text-[21px] tracking-[0.16em] pl-[0.16em]', sub: 'text-[10.5px] tracking-[0.18em] pl-[0.18em]', by: 'text-[7.5px] tracking-[0.12em] pl-[0.12em] mt-[4px]' },
} as const;

/**
 * Circular Dark Olive (#373E02) & Gold (#D4AF37) brand badge with NO outer outline.
 * Mirrors the exact logo used on THE BCB SHOP digital receipt.
 */
export function BcbLogoBadge({ size = 'sm', className = '' }: BcbLogoBadgeProps) {
  const s = SIZE_MAP[size];
  return (
    <div
      dir="ltr"
      aria-label="The BCB SHOP BY MSS"
      className={`${s.box} flex shrink-0 select-none flex-col items-center justify-center rounded-full bg-[#373E02] text-center leading-[1.02] ${className}`}
    >
      <span
        className={`${s.top} italic text-[#D4AF37]`}
        style={{ fontFamily: '"Great Vibes", "Cormorant Garamond", Georgia, serif' }}
      >
        The
      </span>
      <span className={`${s.main} font-extrabold text-[#D4AF37]`}>BCB</span>
      <span className={`${s.sub} font-bold text-[#D4AF37]`}>SHOP</span>
      <span className={`${s.by} font-semibold text-[#D4AF37]/95`}>BY MSS</span>
    </div>
  );
}
