"use client";
import { usePathname } from "next/navigation";
import { Header, Footer } from "./brand";

export function PageChrome({ children }: { children: React.ReactNode }) {
  const home = usePathname() === "/";
  return <>{!home && <Header />}{children}{!home && <Footer />}</>;
}
