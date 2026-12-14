interface BrandLogoProps {
  compact?: boolean;
}

export function BrandEmblemSvg({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Glass cloche outer dome */}
      <path
        d="M11 31V18.5C11 13.2533 15.0294 9 20 9C24.9706 9 29 13.2533 29 18.5V31"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Cloche finial */}
      <circle cx="20" cy="6.5" r="1.8" stroke="currentColor" strokeWidth="1.3" />
      {/* Pedestal base lines */}
      <path
        d="M8.5 31.5H31.5M10 34.5H30"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Botanical stem & balanced leaves */}
      <path
        d="M20 30.5V14.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M20 26.5C16.8 26.2 14.8 24.2 14.5 21.6C17.2 21.8 19.3 23.8 20 26.5Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M20 23.5C23.2 23.2 25.2 21.2 25.5 18.6C22.8 18.8 20.7 20.8 20 23.5Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M20 18.5C18 17.5 17 15.6 17.6 13.6C19.5 14.4 20.3 16.4 20 18.5Z"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span className="text-[#6A4B12] dark:text-[#E8CC86]">
        <BrandEmblemSvg className={compact ? 'w-6 h-6' : 'w-7 h-7'} />
      </span>
      <span className="font-serif text-lg sm:text-xl font-semibold tracking-tight text-[#101D14] dark:text-[#F5F2EA]">
        O Jardim de Khemi
      </span>
    </span>
  );
}
