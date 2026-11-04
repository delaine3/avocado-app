import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";
import Header from "../components/Header";
import Footer from "../components/Footer";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "AvoLog",
  description: "Track your plants.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="min-h-full antialiased">
      <body className={`${nunito.className} flex min-h-dvh flex-col overflow-x-hidden bg-[#bed582] text-[#341705]`}>
        <Header />
        <div className="flex w-full flex-1 flex-col">{children}</div>
        <Footer />
      </body>
    </html>
  );
}
