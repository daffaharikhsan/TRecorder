import type { Metadata, Viewport } from "next";
import { Doto, Inter, Space_Mono } from "next/font/google";
import { SwRegister } from "@/components/sw-register";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Inter untuk bacaan panjang, Space Mono untuk label, Doto (dot-matrix) untuk angka & judul.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const spaceMono = Space_Mono({ variable: "--font-space-mono", subsets: ["latin"], weight: ["400", "700"] });
const doto = Doto({ variable: "--font-doto", subsets: ["latin"], weight: ["600", "800"] });

export const metadata: Metadata = {
  title: "TRecorder — Transkrip & Notulen Rapat",
  description: "Rekam atau unggah audio rapat, dapatkan transkrip dan notulen otomatis.",
  applicationName: "TRecorder",
  // Ditambahkan ke layar utama iPhone: layar penuh, bilah status hitam.
  appleWebApp: { capable: true, title: "TRecorder", statusBarStyle: "black" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
    { media: "(prefers-color-scheme: light)", color: "#f2f2f2" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${inter.variable} ${spaceMono.variable} ${doto.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Toaster richColors />
        <SwRegister />
      </body>
    </html>
  );
}
