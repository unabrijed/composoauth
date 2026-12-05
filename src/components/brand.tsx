import Link from "next/link";
import { BookOpen, Github, Hash, Layers3, Mail, Globe2 } from "lucide-react";

export function ProviderIcon({ provider, large = false, icon }: { provider: string; large?: boolean; icon?: string | null }) {
  if (icon?.startsWith("data:image/png;base64,")) return <span className={`provider-icon site-icon ${large ? "large" : ""}`}><img src={icon} alt="" width={large ? 40 : 32} height={large ? 40 : 32} /></span>;
  const name = provider.toLowerCase();
  const type = name.includes("github") ? "github" : name.includes("slack") ? "slack" : name.includes("gmail") ? "gmail" : "generic";
  const Icon = type === "github" ? Github : type === "slack" ? Hash : type === "gmail" ? Mail : Globe2;
  return <span className={`provider-icon ${type} ${large ? "large" : ""}`}><Icon size={large ? 29 : 23} aria-hidden="true" /></span>;
}

export function Header() {
  return <header className="site-header"><div className="header-inner">
    <Link className="wordmark" href="/" aria-label="OAuth Launchpad home"><span className="brand-symbol"><Layers3 size={21} /></span><span>OAuth<span className="wordmark-light"> Launchpad</span></span></Link>
    <nav aria-label="Main navigation"><Link href="/guides">Guide library</Link><Link href="/method"><BookOpen size={16} /> Our method</Link></nav>
  </div></header>;
}

export function Footer() {
  return <footer className="site-footer"><div><span>Built for the work before “Connect”.</span><span>Independent take-home project · Not affiliated with the providers.</span></div><Link href="/method">Evidence & limitations</Link></footer>;
}
