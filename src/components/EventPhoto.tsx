"use client";

import { useState } from "react";

// The only image host the page's security policy allows (next.config.ts).
const HOST = "https://cdn.paris.fr/";

export function EventPhoto({ src }: { src?: string | null }) {
  const [failed, setFailed] = useState<string>();
  if (src?.startsWith(HOST) && failed !== src) {
    // Decorative: the event title is always written next to it.
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="pic" src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(src)} />;
  }
  return (
    <svg className="pic" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="360" height="200" fill="#10294A" />
      <path d="M130 130l35-40 25 26 15-14 28 28z" fill="#24466F" />
      <path d="M110 50 250 150" stroke="#3F689A" strokeWidth="3" />
    </svg>
  );
}
