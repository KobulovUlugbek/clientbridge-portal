import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title:"ClientBridge – Projekt- und Kundenportal",
  description:"Interaktives B2B-Referenzprojekt für Projektübersichten, Kundenanfragen und Freigabeprozesse. Fiktive Demodaten.",
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="de"><body>{children}</body></html>;
}
