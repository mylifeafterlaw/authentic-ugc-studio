import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X } from "lucide-react";
import { trackClick } from "@/lib/analytics";
import jcMark from "@/assets/jc-mark.png";
import NameMark from "@/components/NameMark";
import { Link } from "react-router-dom";
import type { OpeningStage } from "@/lib/morph";

const navLinks = [
  { label: "Portfolio", href: "#portfolio" },
  { label: "How I work", href: "#how-i-work" },
  { label: "Services", href: "#services" },
  { label: "About", href: "#about" },
  { label: "Contact", href: "#contact" },
];

const Navbar = ({ opening = "done" }: { opening?: OpeningStage }) => {
  // Eases in with the rest of the hero once the opening has landed.
  const waiting = ["loading", "playing", "flying"].includes(opening);
  const [scrolled, setScrolled] = useState(false);
  // The script name in the hero "moves up" into the bar once it scrolls
  // underneath it.
  const [showName, setShowName] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
      const name = document.getElementById("hero-name");
      setShowName(name ? name.getBoundingClientRect().bottom < 70 : window.scrollY > 200);
    };
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleClick = (href: string) => {
    setMobileOpen(false);
    document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all ${opening === "done" ? "duration-300" : "duration-700"} ${waiting ? "-translate-y-2 opacity-[0.001]" : ""} ${
        scrolled
          ? "bg-background/90 backdrop-blur-md shadow-soft py-3"
          : "bg-transparent py-5"
      }`}
    >
      <div className="container xl:max-w-[clamp(1200px,85.2vw,1640px)] relative flex items-center justify-between">
        <button
          onClick={() => handleClick("#hero")}
          aria-label="Back to top"
          className="flex items-center gap-3"
        >
          <img
            src={jcMark}
            alt="JC monogram, Jess Cousin"
            width={36}
            height={36}
            className="w-9 h-9"
          />
          <span className="relative h-9 overflow-hidden flex items-center">
            <AnimatePresence>
              {showName && (
                <motion.span
                  key="name"
                  initial={{ y: 24, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 24, opacity: 0 }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                  className="block"
                  style={{ color: "#5C1220" }}
                >
                  <NameMark className="w-[112px] sm:w-[124px]" />
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        </button>

        {/* Desktop — centre links */}
        <div className="hidden md:flex items-center gap-6 lg:gap-9 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          {navLinks.map((link) => (
            <button
              key={link.href}
              onClick={() => handleClick(link.href)}
              className={`font-body text-sm font-medium transition-colors ${scrolled ? "text-muted-foreground hover:text-foreground" : "text-[#F4ECDC]/85 hover:text-[#F4ECDC]"}`}
            >
              {link.label}
            </button>
          ))}
        </div>

        {/* Desktop — right: guide link + CTA */}
        <div className="hidden md:flex items-center gap-5">
          <Link
            to="/new-to-ugc"
            onClick={() => trackClick("New to UGC", "navbar")}
            className={`hidden xl:inline font-body text-sm font-medium underline underline-offset-4 decoration-1 transition-colors ${scrolled ? "text-muted-foreground hover:text-foreground" : "text-[#F4ECDC]/85 hover:text-[#F4ECDC]"}`}
          >
            New to UGC?
          </Link>
          <button
            onClick={() => {
              trackClick("Work With Me", "navbar");
              handleClick("#contact");
            }}
            className={`font-body text-sm font-semibold px-5 py-2.5 rounded-full transition-colors ${
              scrolled
                ? "bg-[#5C1220] text-[#F4ECDC] hover:bg-[#470c17]"
                : "bg-[#F4ECDC] text-[#5C1220] hover:bg-white"
            }`}
          >
            Work With Me
          </button>
        </div>

        {/* Mobile toggle */}
        <button
          className={`md:hidden transition-colors ${scrolled ? "text-foreground" : "text-[#F4ECDC]"}`}
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          {mobileOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="md:hidden bg-background/95 backdrop-blur-md border-b border-border px-6 pb-6 pt-2"
          >
            {navLinks.map((link) => (
              <button
                key={link.href}
                onClick={() => handleClick(link.href)}
                className="block w-full text-left py-3 font-body text-foreground hover:text-[#5C1220] transition-colors"
              >
                {link.label}
              </button>
            ))}
            <Link
              to="/new-to-ugc"
              onClick={() => {
                setMobileOpen(false);
                trackClick("New to UGC", "navbar-mobile");
              }}
              className="block w-full text-left py-3 font-body text-foreground hover:text-[#5C1220] transition-colors"
            >
              New to UGC? How it works
            </Link>
            <button
              onClick={() => {
                trackClick("Work With Me", "navbar-mobile");
                handleClick("#contact");
              }}
              className="mt-2 w-full bg-[#5C1220] text-[#F4ECDC] font-body font-semibold py-3 rounded-full hover:bg-[#470c17] transition-colors"
            >
              Work With Me
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

export default Navbar;
