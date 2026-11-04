import Link from "next/link";

const links = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/disclaimer", label: "Disclaimer" },
  { href: "/community-guidelines", label: "Community guidelines" },
];

export default function Footer() {
  return (
    <footer className="relative mt-auto w-full border-t border-[#35420d] bg-[#455411] text-white">
      <nav aria-label="Legal and site information" className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 py-5 text-xs sm:text-sm">
        {links.map(link => (
          <Link key={link.href} href={link.href} className="rounded-md px-1 py-1 text-white/90 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-white">{link.label}</Link>
        ))}
      </nav>
    </footer>
  );
}
