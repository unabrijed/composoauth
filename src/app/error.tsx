"use client";
import Link from "next/link";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main id="main" className="empty-page"><h1>This page is temporarily unavailable.</h1><p>We couldn’t load the saved research. Retrying this page won’t start a new paid research run.</p><button className="button primary" onClick={reset}>Try loading again</button><Link href="/" className="button secondary">Guide library</Link></main>;
}
