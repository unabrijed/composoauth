import Link from "next/link";
export default function NotFound() {
  return <main id="main" className="empty-page"><span className="eyebrow">GUIDE NOT FOUND</span><h1>This path hasn’t been mapped.</h1><p>Check the link, explore a reviewed guide, or research an app of your own.</p><Link href="/" className="button primary">Explore composioauth</Link></main>;
}
