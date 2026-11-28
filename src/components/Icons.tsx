import React from 'react';

interface IconProps {
  className?: string;
}

export const BrandMarkIcon: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <rect
      x="3"
      y="3"
      width="26"
      height="26"
      rx="6"
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <path
      d="M9 10H19L23 14V22.5C23 23.0523 22.5523 23.5 22 23.5H10C9.44772 23.5 9 23.0523 9 22.5V10Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M19 10V14H23" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M12 16.5H19" stroke="#9B2C2C" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M12 20H16.5" stroke="#1B4332" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const DocumentIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M5 2.75H11.75L15.5 6.5V16.25C15.5 16.8023 15.0523 17.25 14.5 17.25H5.5C4.94772 17.25 4.5 16.8023 4.5 16.25V3.75C4.5 3.19772 4.94772 2.75 5.5 2.75Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path d="M11.5 2.75V6.75H15.5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M7.25 10.25H12.75M7.25 13.25H11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const UploadIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M10 13V4.5M10 4.5L6.75 7.75M10 4.5L13.25 7.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M3.75 13.25V15.25C3.75 16.0784 4.42157 16.75 5.25 16.75H14.75C15.5784 16.75 16.25 16.0784 16.25 15.25V13.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const PlusDocIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M10 4.5V15.5M4.5 10H15.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

export const SearchSendIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M3.5 10L16.5 3.75L13.25 16.25L9.75 11.25L3.5 10Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

export const SlidersIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M3.5 5.5H16.5M3.5 10H16.5M3.5 14.5H16.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="7" cy="5.5" r="1.8" fill="currentColor" />
    <circle cx="13" cy="10" r="1.8" fill="currentColor" />
    <circle cx="8.5" cy="14.5" r="1.8" fill="currentColor" />
  </svg>
);

export const ShieldCheckIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M10 2.5L16 5V9.75C16 13.65 13.45 16.95 10 18C6.55 16.95 4 13.65 4 9.75V5L10 2.5Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path d="M7.5 10.25L9.25 12L12.75 8.25" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const AlertTriangleIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M10 3.25L17.25 16H2.75L10 3.25Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path d="M10 8V11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="10" cy="13.8" r="0.85" fill="currentColor" />
  </svg>
);

export const BarChartIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M4 16.25H16.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <rect x="5" y="10" width="2.6" height="6.25" rx="0.6" stroke="currentColor" strokeWidth="1.4" />
    <rect x="9" y="6.5" width="2.6" height="9.75" rx="0.6" stroke="currentColor" strokeWidth="1.4" />
    <rect x="13" y="3.75" width="2.6" height="12.5" rx="0.6" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const BookOpenIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M10 5C8.5 3.9 6.2 3.5 3.25 4V15.5C6.2 15 8.5 15.4 10 16.5M10 5C11.5 3.9 13.8 3.5 16.75 4V15.5C13.8 15 11.5 15.4 10 16.5M10 5V16.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const CheckCircleIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.5" />
    <path d="M7 10.25L9 12.25L13.25 7.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const DownloadIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M10 3.75V12.25M10 12.25L6.75 9M10 12.25L13.25 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M3.75 13.5V15.5C3.75 16.0523 4.19772 16.5 4.75 16.5H15.25C15.8023 16.5 16.25 16.0523 16.25 15.5V13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const PrinterIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M6 6.75V3.5H14V6.75" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    <rect x="3.5" y="6.75" width="13" height="6.5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
    <path d="M6 11.25H14V16.5H6V11.25Z" fill="var(--bg-sheet)" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);

export const SunIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="3.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M10 2.5V4.2M10 15.8V17.5M2.5 10H4.2M15.8 10H17.5M4.7 4.7L5.9 5.9M14.1 14.1L15.3 15.3M15.3 4.7L14.1 5.9M5.9 14.1L4.7 15.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const MoonIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M15.75 11.85A6.25 6.25 0 0 1 8.15 4.25A6.5 6.5 0 1 0 15.75 11.85Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const TrashIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M4.5 5.5H15.5M8 5.5V4C8 3.45 8.45 3 9 3H11C11.55 3 12 3.45 12 4V5.5M6 5.5L6.75 16C6.75 16.55 7.2 17 7.75 17H12.25C12.8 17 13.25 16.55 13.25 16L14 5.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const PlayIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M6.25 4.5L15.25 10L6.25 15.5V4.5Z" fill="currentColor" />
  </svg>
);

export const LockIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="4.5" y="9" width="11" height="8" rx="1.6" stroke="currentColor" strokeWidth="1.5" />
    <path d="M7 9V6.5C7 4.84 8.34 3.5 10 3.5C11.66 3.5 13 4.84 13 6.5V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const CompareColumnsIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="4" width="6" height="12" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
    <rect x="11" y="4" width="6" height="12" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
    <path d="M5 7.5H7M5 10.5H7M13 7.5H15M13 10.5H15M13 13.5H15" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

export const KeyBoltIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="7.2" cy="10" r="3.2" stroke="currentColor" strokeWidth="1.5" />
    <path d="M10.4 10H17M14.2 10V12.6M16.5 10V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const ChevronDownIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M5.5 7.75L10 12.25L14.5 7.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const NetworkGraphIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M6.2 6.5L13.5 5.5M5.8 7.5L9.2 13.5M14 6.5L10.8 13.5M11.2 14.2L15.2 13.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    <circle cx="5" cy="6.5" r="2.1" fill="var(--bg-sheet)" stroke="currentColor" strokeWidth="1.45" />
    <circle cx="14.6" cy="5.4" r="2.1" fill="var(--bg-sheet)" stroke="currentColor" strokeWidth="1.45" />
    <circle cx="10" cy="14.5" r="2.2" fill="var(--bg-sheet)" stroke="currentColor" strokeWidth="1.45" />
    <circle cx="16.2" cy="12.8" r="1.5" fill="currentColor" />
  </svg>
);

export const ChunkLabIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="4" width="9.5" height="3.2" rx="0.9" stroke="currentColor" strokeWidth="1.4" />
    <rect x="8" y="8.4" width="9.5" height="3.2" rx="0.9" stroke="currentColor" strokeWidth="1.4" />
    <rect x="3.5" y="12.8" width="11" height="3.2" rx="0.9" stroke="currentColor" strokeWidth="1.4" />
    <path d="M8.5 4.4V11.2" stroke="#9B2C2C" strokeWidth="1.3" strokeDasharray="1.5 1.5" />
  </svg>
);

export const SparkAuditIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M10 2.75L12.1 7.6L17.25 8.15L13.3 11.6L14.45 16.75L10 14.05L5.55 16.75L6.7 11.6L2.75 8.15L7.9 7.6L10 2.75Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);

export const RedTeamShieldIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M10 2.5L16 5V9.75C16 13.65 13.45 16.95 10 18C6.55 16.95 4 13.65 4 9.75V5L10 2.5Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <circle cx="10" cy="10" r="2.6" stroke="#9B2C2C" strokeWidth="1.4" />
    <path d="M10 6V7.4M10 12.6V14M6 10H7.4M12.6 10H14" stroke="#9B2C2C" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

export const WaterfallChartIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M3 3.5V16.5H17" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="4.5" y="5" width="3.5" height="2.2" rx="0.6" fill="currentColor" />
    <rect x="7.5" y="8.4" width="4.2" height="2.2" rx="0.6" fill="#1B4332" />
    <rect x="11" y="11.8" width="5.2" height="2.2" rx="0.6" fill="#9B2C2C" />
  </svg>
);

export const GitMergeGateIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="6" cy="5" r="2" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="6" cy="15" r="2" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="14.5" cy="10" r="2" stroke="currentColor" strokeWidth="1.5" />
    <path d="M6 7V13M7.8 6.2C9.4 7.8 10.8 10 12.5 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const CopyClipboardIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="7" y="6.5" width="9" height="10.5" rx="1.4" stroke="currentColor" strokeWidth="1.4" />
    <path d="M13 6.5V4.4C13 3.63 12.37 3 11.6 3H5.4C4.63 3 4 3.63 4 4.4V12.6C4 13.37 4.63 14 5.4 14H7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const Nebula3DIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M10 2.5L16.5 6.2V13.8L10 17.5L3.5 13.8V6.2L10 2.5Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
    <path d="M10 10L16.5 6.2M10 10L3.5 6.2M10 10V17.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.65" />
    <circle cx="10" cy="10" r="2.1" fill="#22D3EE" />
    <circle cx="16.5" cy="6.2" r="1.4" fill="#FBBF24" />
    <circle cx="3.5" cy="13.8" r="1.4" fill="#34D399" />
  </svg>
);

export const QuarantineCageIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M10 2.2L17.2 10L10 17.8L2.8 10L10 2.2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M2.8 10H17.2M10 2.2V17.8" stroke="currentColor" strokeWidth="1.15" strokeOpacity="0.55" />
    <circle cx="10" cy="10" r="2.5" fill="currentColor" />
  </svg>
);

export const HnswLayersIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M10 3.2L17 6.8L10 10.4L3 6.8L10 3.2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M3 10.6L10 14.2L17 10.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M3 13.8L10 17.2L17 13.8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.65" />
  </svg>
);

export const ResetCameraIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M4.5 10A5.5 5.5 0 1 1 6.4 14.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M4.2 6.8V10.4H7.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CrosshairFocusIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="5.5" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="10" cy="10" r="1.6" fill="currentColor" />
    <path d="M10 2.5V5M10 15V17.5M2.5 10H5M15 10H17.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);
