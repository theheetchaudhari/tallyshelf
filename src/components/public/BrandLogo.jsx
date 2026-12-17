/**
 * Official Talley Shelf brand mark rendering the repository's existing logo asset
 * from `public/logo.svg` without modification or substitution.
 */
export default function BrandLogo({
  size = 'md',
  showWordmark = true,
  subtitle = '',
  dark = false,
  className = '',
}) {
  const iconSizes = {
    sm: 'w-8 h-8 rounded-[9px]',
    md: 'w-9 h-9 rounded-[10px]',
    lg: 'w-11 h-11 rounded-[12px]',
  };

  const titleSizes = {
    sm: 'text-[15px]',
    md: 'text-[16px]',
    lg: 'text-[18px]',
  };

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <span
        className={`${iconSizes[size] || iconSizes.md} bg-white border ${
          dark ? 'border-white/20 shadow-sm' : 'border-[#E2E8F0] shadow-xs'
        } overflow-hidden flex items-center justify-center shrink-0`}
      >
        <img
          src="/logo.svg"
          alt="Talley Shelf logo"
          className="w-full h-full object-contain scale-125"
        />
      </span>
      {showWordmark && (
        <span className="min-w-0 text-left">
          <span
            className={`block font-heading font-bold tracking-tight leading-tight ${
              titleSizes[size] || titleSizes.md
            } ${dark ? 'text-white' : 'text-[#002848]'}`}
          >
            Talley Shelf
          </span>
          {subtitle && (
            <span
              className={`block text-[11px] leading-tight truncate ${
                dark ? 'text-[#94A3B8]' : 'text-[#64748B]'
              }`}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
