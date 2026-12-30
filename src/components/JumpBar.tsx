import { ArrowDown } from "lucide-react";
import { trackClick } from "@/lib/analytics";

// Slim shortcut strip under the hero. No "My work" link: the portfolio starts
// right below it.
const LINKS = [
  { label: "How I help", href: "#how-i-work" },
  { label: "My services", href: "#services" },
  { label: "More about me", href: "#about" },
];

const JumpBar = () => (
  <nav aria-label="Jump to a section" className="bg-[#F4ECDC] border-b" style={{ borderColor: "rgba(92,18,32,0.12)" }}>
    <div className="mx-auto w-full max-w-[1240px] px-4 py-3.5 sm:py-4 flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-8 gap-y-1">
      <span className="w-full sm:w-auto text-center font-body text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-[#2E1419]/60">
        Jump to
      </span>
      {LINKS.map(({ label, href }) => (
        <a
          key={href}
          href={href}
          onClick={(e) => {
            e.preventDefault();
            trackClick(`Jump: ${label}`, "jump-bar");
            document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
          }}
          className="group inline-flex items-center gap-1.5 py-1.5 font-heading text-[0.95rem] sm:text-lg text-[#5C1220] underline-offset-[6px] decoration-[#5C1220]/40 hover:underline"
        >
          {label}
          <ArrowDown aria-hidden="true" className="w-3.5 h-3.5 opacity-60 transition-transform group-hover:translate-y-0.5" />
        </a>
      ))}
    </div>
  </nav>
);

export default JumpBar;
