interface QuillLogoProps {
  className?: string;
}

export function QuillLogo({ className = "w-7 h-7" }: QuillLogoProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="#499557" />
      <path
        d="M25.8 9.2C21.5 9.6 16.9 12.1 13.7 16.3C11.4 19.3 10.6 22.8 10.3 25.5L8.6 27.2C8.3 27.5 8.3 28 8.6 28.3C8.9 28.6 9.4 28.6 9.7 28.3L12.1 25.9C14.7 25.6 18 24.5 20.8 22.1C24.5 18.9 26.4 14.3 26.8 10.1C26.9 9.5 26.4 9.1 25.8 9.2ZM15.5 22.2C14.4 22.7 13.3 23 12.3 23.1C13 20.5 14.2 17.8 16.3 15.6C18.3 13.4 20.9 12.1 23.3 11.6C22.4 15.3 19.9 20.1 15.5 22.2Z"
        fill="white"
      />
      <path
        d="M11.5 24.5L19.5 16.5"
        stroke="#499557"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
