/** Placeholder hero character. Swap for a transparent 3D render when one is available. */
export function Farmer() {
  return (
    <svg aria-hidden viewBox="0 0 440 600" className="size-full overflow-visible" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <radialGradient id="skin" cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#c98350" />
          <stop offset="1" stopColor="#96552b" />
        </radialGradient>
        <linearGradient id="turban" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff8a2b" />
          <stop offset="1" stopColor="#d6450a" />
        </linearGradient>
        <linearGradient id="kurta" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b8d6f6" />
          <stop offset="1" stopColor="#7ba6dc" />
        </linearGradient>
        <linearGradient id="vest" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6b23a" />
          <stop offset="1" stopColor="#cf7d12" />
        </linearGradient>
        <linearGradient id="dhoti" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#dccdb2" />
        </linearGradient>
      </defs>

      {/* Legs */}
      <g fill="url(#dhoti)">
        <path d="M168 398c-22 34-44 62-34 88 8 20 40 22 62 10l34-86z" />
        <path d="M222 398l4 92c2 26 14 44 30 50 14 4 26-2 28-16l-2-126z" />
        <path d="M178 420c-14 26-28 44-26 64M250 420c2 38 4 74 12 104" fill="none" stroke="#c8b795" strokeWidth="4" />
      </g>
      <path d="M150 490c-22 8-40 20-52 32" fill="none" stroke="#96552b" strokeWidth="24" />
      <path d="M104 508c-14-2-30 8-34 24-2 14 8 22 18 16 14-8 26-14 32-22z" fill="#7b2d10" />
      <path d="M268 530v24" stroke="#96552b" strokeWidth="24" />
      <path d="M252 554c-2 20 2 28 14 30h38c10-2 8-14-2-18-12-4-16-8-20-14z" fill="#7b2d10" />

      {/* Arms */}
      <g fill="none">
        <path d="M152 290C112 272 84 240 70 188" stroke="url(#kurta)" strokeWidth="50" />
        <path d="M288 290c40-18 68-50 82-102" stroke="url(#kurta)" strokeWidth="50" />
        <path d="M66 176l-8-30M374 176l8-30" stroke="#a9683a" strokeWidth="27" />
        <g stroke="#b06c3c" strokeWidth="12">
          <path d="M44 128L26 104M54 122l-8-34M64 122l4-34M74 130l16-24M42 140l-22-4" />
          <path d="M396 128l18-24M386 122l8-34M376 122l-4-34M366 130l-16-24M398 140l22-4" />
        </g>
      </g>
      <circle cx="58" cy="134" r="20" fill="url(#skin)" />
      <circle cx="382" cy="134" r="20" fill="url(#skin)" />

      {/* Body */}
      <path d="M150 268c22-14 118-14 140 0 14 40 14 100 10 156-46 16-114 16-160 0-4-56-4-116 10-156z" fill="url(#kurta)" />
      <path d="M150 266c18-10 34-12 46-12 4 50 0 104-8 142-18 0-34-2-46-6-4-44-4-88 8-124z" fill="url(#vest)" />
      <path d="M290 266c-18-10-34-12-46-12-4 50 0 104 8 142 18 0 34-2 46-6 4-44 4-88-8-124z" fill="url(#vest)" />
      <path d="M220 270v66" stroke="#5d87bd" strokeWidth="3" />
      <g fill="#fffaf0">
        <circle cx="220" cy="286" r="3.5" />
        <circle cx="220" cy="306" r="3.5" />
        <circle cx="220" cy="326" r="3.5" />
      </g>
      <path d="M160 340h22M258 340h22" stroke="#9c5a08" strokeWidth="4" />

      {/* Head */}
      <path d="M198 236h44v28c-10 12-34 12-44 0z" fill="#8a4c25" />
      <circle cx="148" cy="172" r="15" fill="#a9683a" />
      <circle cx="292" cy="172" r="15" fill="#a9683a" />
      <path d="M150 150c0-50 140-50 140 0 2 62-24 104-70 104s-72-42-70-104z" fill="url(#skin)" />
      <circle cx="172" cy="196" r="14" fill="#d9774a" opacity="0.45" />
      <circle cx="268" cy="196" r="14" fill="#d9774a" opacity="0.45" />
      <g fill="none" stroke="#2b170b">
        <path d="M172 170q14-17 28 0M240 170q14-17 28 0" strokeWidth="6" />
        <path d="M168 148q16-13 32-5M240 143q16-8 32 5" strokeWidth="7" />
      </g>
      <path d="M182 206c22 8 54 8 76 0-2 28-18 42-38 42s-36-14-38-42z" fill="#5c1a12" />
      <path d="M187 209c20 6 46 6 66 0-1 6-3 9-5 12-18 4-38 4-56 0-2-3-4-6-5-12z" fill="#fffaf0" />
      <path d="M204 241c8-8 24-8 32 0-10 8-22 8-32 0z" fill="#e8715a" />
      <path d="M220 194c-14-6-34 0-52 16 20 4 40 4 52-4 12 8 32 8 52 4-18-16-38-22-52-16z" fill="#2b170b" />
      <ellipse cx="220" cy="186" rx="14" ry="11" fill="#c07a48" />

      {/* Turban */}
      <path d="M288 116c24 6 34 32 26 66-14-4-24-20-32-42z" fill="#c23c08" />
      <path d="M140 146c-18-52 20-98 80-98s98 46 80 98c-40-26-120-26-160 0z" fill="url(#turban)" />
      <g fill="none" stroke="#b83a0a" strokeWidth="4" opacity="0.7">
        <path d="M142 126c40-34 96-52 138-42" />
        <path d="M150 98c30-26 66-40 100-40" />
        <path d="M296 128c-34-34-76-50-122-52" />
      </g>
      <path d="M152 116c18-18 44-32 70-40" fill="none" stroke="#ffc48a" strokeWidth="5" opacity="0.7" />
    </svg>
  )
}
