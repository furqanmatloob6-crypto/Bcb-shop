import type { MeatCategory } from '../types';

interface MeatIconProps {
  category: MeatCategory | string;
  active?: boolean;
  className?: string;
}

/**
 * Lightweight 24x24px custom SVG icons for all 9 BCB Chicken specialty items.
 * Styled in Dark Olive (#373E02) with subtle Gold (#D4AF37) accents.
 */
export function MeatIcon({ category, active = false, className = 'h-6 w-6' }: MeatIconProps) {
  const primary = active ? '#D4AF37' : '#373E02';
  const accent = active ? '#FAF5E0' : '#D4AF37';
  const softFill = active ? 'rgba(212, 175, 55, 0.18)' : 'rgba(55, 62, 2, 0.08)';

  switch (category) {
    case 'chicken':
      // Whole dressed chicken
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M6.5 14.5c0-3.4 2.7-6 6.2-6 2.8 0 5.3 1.8 5.3 4.5 0 2.9-2.2 5.2-5.6 5.5-2.7.2-5.9-1.2-5.9-4Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M15.6 10.2c1.2-1.4 2.7-2 3.6-1.2.8.8.2 2.2-1.1 3"
            stroke={primary}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M7.5 12.2c-1.4-1.3-2.9-1.3-3.5-.3-.5.9.2 2.2 1.6 2.7"
            stroke={primary}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M10.5 11.8c1.5-.8 3.2-.5 4.2.5"
            stroke={accent}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M9 17.8l-1.5 1.8M14 18l1.2 1.7"
            stroke={accent}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'boneless':
      // Sliced boneless meat fillet
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.2 15.2c-.6-2.4 1.2-5.3 4.6-6.8 3.5-1.5 8.1-1.9 10.2-.4 1.9 1.4.8 4.4-2.1 6.7-3.2 2.5-7.6 3.5-10.3 2.5-1.2-.4-2-1.1-2.4-2Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M8.3 13.8c1.8-.9 3.6-1.6 5.5-1.9"
            stroke={accent}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M11 10.6c1.9-.6 3.7-.7 5.2-.3"
            stroke={accent}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M6.8 15.9c1.2-.5 2.4-.8 3.6-.9"
            stroke={primary}
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.6"
          />
        </svg>
      );

    case 'chest':
      // Chicken breast (Seena) butterfly cut
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 6.8c-1.8-2-5.8-1.9-7.4.8-1.5 2.6-.7 6.8 2.4 9.2 1.8 1.4 3.8 1.8 5 1.8s3.2-.4 5-1.8c3.1-2.4 3.9-6.6 2.4-9.2-1.6-2.7-5.6-2.8-7.4-.8Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M12 7.2v10.8"
            stroke={accent}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="2 2"
          />
          <path
            d="M7.6 10.5c.8 1.4 1.4 2.7 1.6 4.2M16.4 10.5c-.8 1.4-1.4 2.7-1.6 4.2"
            stroke={primary}
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.7"
          />
        </svg>
      );

    case 'leg':
      // Chicken drumstick / leg piece
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M13.5 5.4c2.8-1 5.6.8 5.9 3.6.3 2.7-1.9 5.3-4.9 6.1-1.9.5-3.4.5-4.3 1.4l-.8.8-2.3-2.3.8-.8c.9-.9.9-2.4 1.4-4.3.7-2.2 2.1-3.8 4.2-4.5Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M7.8 15.2l-2.3 2.3"
            stroke={accent}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="4.8" cy="17.2" r="1.3" fill={accent} />
          <circle cx="6.2" cy="18.6" r="1.3" fill={accent} />
          <path
            d="M13.6 8.3c1.2-.2 2.3.5 2.7 1.6"
            stroke={accent}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'wings':
      // Chicken wing (folded flat + drumette)
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 14.5c.4-3.6 3.1-6.5 6.8-7.2 3.1-.6 6.4.4 8 2.4.8 1 .1 2.5-1.2 2.6-2.4.2-4.5.9-6.2 2.6-1.5 1.5-3.5 2.4-5.4 2.1-1.3-.2-2.2-1.1-2-2.5Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 13.8c1.6-2.1 4-3.3 6.8-3.4"
            stroke={accent}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M7 10.6c1-.8 2.1-1.3 3.4-1.5"
            stroke={primary}
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.7"
          />
        </svg>
      );

    case 'qeema':
      // Minced meat / qeema bowl
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 12.2h15c-.2 4.3-3.4 7.3-7.5 7.3s-7.3-3-7.5-7.3Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M5.6 12c.7-2.6 3.3-4.6 6.4-4.6s5.7 2 6.4 4.6"
            stroke={primary}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="9.2" cy="10.2" r="1" fill={accent} />
          <circle cx="12" cy="9.2" r="1" fill={accent} />
          <circle cx="14.8" cy="10.3" r="1" fill={accent} />
          <circle cx="11" cy="11.2" r="0.85" fill={primary} opacity="0.65" />
          <circle cx="13.5" cy="11.2" r="0.85" fill={primary} opacity="0.65" />
          <path d="M8.8 19.5h6.4" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'kaleji_pota':
      // Giblets / liver & gizzard pairing
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.2 12.4c-.3-2.9 2.2-5.4 5.4-5.2 2 .1 3.2 1.2 3.4 2.7.2 1.7-1.1 3.1-2.5 4.2-1.8 1.4-4.4 2.2-5.6.8-.5-.6-.6-1.5-.7-2.5Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M12.3 15.2c.2-2.2 2.2-3.8 4.4-3.6 2.1.2 3.6 1.8 3.3 3.8-.3 2.1-2.3 3.3-4.6 3.1-2-.2-3.3-1.5-3.1-3.3Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M6.8 10.6c1-.9 2.2-1.2 3.3-.9" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M15.1 14.3c.9-.5 1.8-.5 2.6-.1" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'live_chicken':
      // Standing live hen / rooster silhouette
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M14.8 7.2c.6-1.5 2-2.2 3-1.5.5.4.7 1 .6 1.7l1.6.9-1.5.9c-.2 2.4-1.2 4.6-2.9 6.2-1.6 1.5-4.1 2.2-6.6 1.6-2.3-.5-3.9-2.2-4-4.4-.1-1.9 1-3.4 2.6-3.7 1.3-.2 2.5.4 3.4 1.2 1.2-.2 2.8-1 3.8-2.9Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path
            d="M15.6 5.5c.2-.8.9-1.3 1.7-1.1.4.1.7.4.9.8"
            stroke={accent}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M10.2 17.2v2.6M13.6 17.2v2.6M8.8 19.8h2.6M12.3 19.8h2.6"
            stroke={primary}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="16.8" cy="7.9" r="0.8" fill={accent} />
        </svg>
      );

    case 'desi_murgi':
      // Traditional Desi rooster with sweeping tail feathers
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M9.6 10.6c-1.8-3.4-4.8-4.7-6.2-3.4-.7.7-.4 2 .7 2.8"
            stroke={accent}
            strokeWidth="1.65"
            strokeLinecap="round"
          />
          <path
            d="M8.6 12.6c-2-2.2-4.6-2.7-5.6-1.4-.6.8-.2 2 1 2.6"
            stroke={primary}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M14.7 6.8c.7-1.4 1.9-1.9 2.9-1.2.4.3.7.8.7 1.4l1.7.8-1.6.9c-.1 2.7-1.3 5.1-3.1 6.7-1.7 1.5-4.3 2-6.5 1.1-1.9-.8-3-2.5-2.6-4.3.3-1.6 1.8-2.6 3.5-2.5 1.6.1 3.5-.7 5-2.9Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path
            d="M15.4 5.1c.2-.9.9-1.5 1.9-1.3.5.1.9.5 1.1 1"
            stroke={accent}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M10.4 17.2v2.7M13.8 17v2.9M9 19.9h2.6M12.5 19.9h2.6"
            stroke={primary}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="16.9" cy="7.5" r="0.8" fill={accent} />
        </svg>
      );

    default:
      // Custom chicken item / legacy record icon
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 12.2 12 4.7h6.2a1.1 1.1 0 0 1 1.1 1.1V12l-7.5 7.5a1.5 1.5 0 0 1-2.1 0l-5.2-5.2a1.5 1.5 0 0 1 0-2.1Z"
            fill={softFill}
            stroke={primary}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="15.7" cy="8.3" r="1.4" fill={accent} />
          <path d="M8.8 12.5 11.5 15.2" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}
