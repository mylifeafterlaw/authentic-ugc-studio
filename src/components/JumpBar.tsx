import { motion } from "framer-motion";
import { ArrowRight, Play } from "lucide-react";
import { trackClick } from "@/lib/analytics";
import { TOTAL_TILES } from "@/components/PortfolioSection";
import beautyThumb from "@/assets/thumbs/28-light.jpg";
import wellnessThumb from "@/assets/thumbs/07-light.jpg";
import travelThumb from "@/assets/thumbs/29-light.jpg";
import techThumb from "@/assets/thumbs/30-light.jpg";
import ttcStill from "@/assets/services/ttc.jpg";
import brollStill from "@/assets/services/broll.jpg";
import demoStill from "@/assets/services/demo.jpg";
import hookStill from "@/assets/services/hook.jpg";
import headshot from "@/assets/about-headshot.jpg";

const OX = "#5C1220";
const CREAM = "#F4ECDC";

const go = (label: string, href: string) => {
  trackClick(`Jump: ${label}`, "jump-bar");
  document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
};

type Variant = "photo" | "light" | "dark";

// Shared card shell: lifts and tilts slightly on hover, arrow slides in.
const Card = ({
  label,
  teaser,
  href,
  tilt,
  variant = "photo",
  bg,
  children,
}: {
  label: string;
  teaser: string;
  href: string;
  tilt: number;
  variant?: Variant;
  bg?: string;
  children: React.ReactNode;
}) => {
  const light = variant === "light";
  return (
    <motion.button
      type="button"
      onClick={() => go(label, href)}
      whileHover={{ y: -8, rotate: tilt }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 300, damping: 18 }}
      className="group relative aspect-[3/4] md:aspect-auto md:h-[22rem] lg:h-[24rem] w-full rounded-[1.4rem] overflow-hidden text-left shadow-[0_18px_36px_-18px_rgba(46,20,25,0.45)] ring-1 ring-[#2E1419]/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5C1220]"
      style={bg ? { background: bg } : undefined}
    >
      {children}
      {variant === "photo" && (
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#2a0810]/90 via-[#2a0810]/45 to-transparent pointer-events-none" />
      )}
      <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 lg:p-5 pointer-events-none">
        <p
          className="font-heading text-lg sm:text-xl lg:text-2xl leading-tight flex items-center gap-1.5"
          style={{ color: light ? OX : CREAM }}
        >
          {label}
          <ArrowRight className="w-4 h-4 opacity-0 -translate-x-2 transition-all duration-300 group-hover:opacity-100 group-hover:translate-x-0" />
        </p>
        <p
          className="font-body text-[0.7rem] sm:text-xs lg:text-sm mt-0.5"
          style={{ color: light ? "rgba(46,20,25,0.6)" : "rgba(244,236,220,0.75)" }}
        >
          {teaser}
        </p>
      </div>
    </motion.button>
  );
};

// Fan of four stills that spreads on hover. Last item sits on top.
const FAN_POS = [
  "-translate-x-[95%] -rotate-[8deg] group-hover:-translate-x-[135%] group-hover:-rotate-[14deg]",
  "-translate-x-[65%] -rotate-[3deg] group-hover:-translate-x-[80%] group-hover:-rotate-[5deg]",
  "-translate-x-[35%] rotate-[3deg] group-hover:-translate-x-[20%] group-hover:rotate-[5deg]",
  "-translate-x-[5%] rotate-[8deg] group-hover:translate-x-[35%] group-hover:rotate-[14deg]",
];

const steps = ["Your reviews first", "The problem moment", "The doubt in the way", "Versions to test"];
const formats = [
  { img: ttcStill, label: "Talking-to-camera" },
  { img: brollStill, label: "B-roll and voiceover" },
  { img: demoStill, label: "Demos and unboxings" },
  { img: hookStill, label: "Hook-led short-form" },
];

const JumpBar = () => (
  <div className="bg-[#F4ECDC] border-b" style={{ borderColor: "rgba(92,18,32,0.12)" }}>
    <div className="mx-auto w-full max-w-[1240px] px-6 py-12 md:py-14">
      <motion.h2
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="font-heading text-2xl sm:text-3xl lg:text-4xl text-center mb-7 lg:mb-9"
        style={{ color: OX }}
      >
        What do you want to see first?
      </motion.h2>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5 lg:gap-7">
        {/* My work: a fan of real video covers from different niches */}
        <Card label="My work" teaser={`${TOTAL_TILES} videos across 5 niches`} href="#portfolio" tilt={-1.5} bg="#E6D6C3">
          {[wellnessThumb, travelThumb, techThumb, beautyThumb].map((src, i) => (
            <div
              key={i}
              className={`absolute top-[10%] left-1/2 w-[42%] aspect-[9/16] rounded-lg overflow-hidden ring-2 ring-[#F4ECDC] shadow-md transition-transform duration-500 ease-out ${FAN_POS[i]}`}
            >
              <img src={src} alt="" loading="lazy" className="w-full h-full object-cover" />
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="w-7 h-7 rounded-full bg-[#F4ECDC]/85 flex items-center justify-center shadow">
                  <Play className="w-3 h-3 ml-0.5" style={{ color: OX }} fill={OX} />
                </span>
              </span>
            </div>
          ))}
        </Card>

        {/* How I work: the four steps, lighting up in turn on hover */}
        <Card label="How I work" teaser="The thinking before I film" href="#how-i-work" tilt={1.5} variant="light" bg="#EDE1D1">
          <ol className="absolute inset-x-0 top-0 md:bottom-[5.5rem] p-4 sm:p-5 lg:p-6 flex flex-col md:justify-center gap-2 sm:gap-2.5 lg:gap-4">
            {steps.map((s, i) => (
              <li
                key={s}
                className="flex items-baseline gap-2 pb-2 border-b transition-all duration-300 group-hover:translate-x-1"
                style={{ borderColor: "rgba(92,18,32,0.14)", transitionDelay: `${i * 90}ms` }}
              >
                <span
                  className="font-heading text-base sm:text-lg lg:text-xl leading-none text-[#5C1220]/40 transition-colors duration-300 group-hover:text-[#5C1220]"
                  style={{ transitionDelay: `${i * 90}ms` }}
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="font-body text-[0.7rem] sm:text-[0.8rem] lg:text-[0.9rem] font-semibold leading-snug text-[#2E1419]/80">
                  {s}
                </span>
              </li>
            ))}
          </ol>
        </Card>

        {/* My services: the formats, each with a real still */}
        <Card
          label="My services"
          teaser="Formats, bundles and add-ons"
          href="#services"
          tilt={-1.5}
          variant="dark"
          bg={`linear-gradient(160deg, #6e1828 0%, ${OX} 60%, #470c17 100%)`}
        >
          <ul className="absolute inset-x-0 top-0 md:bottom-[5.5rem] p-4 sm:p-5 lg:p-6 flex flex-col md:justify-center gap-2 sm:gap-2.5">
            {formats.map((f, i) => (
              <li
                key={f.label}
                className="flex items-center gap-2.5 transition-transform duration-300 group-hover:translate-x-1"
                style={{ transitionDelay: `${i * 90}ms` }}
              >
                <img
                  src={f.img}
                  alt=""
                  loading="lazy"
                  className="w-6 h-8 sm:w-7 sm:h-9 rounded object-cover shrink-0 ring-1 ring-[#F4ECDC]/25"
                />
                <span className="font-body text-[0.7rem] sm:text-[0.8rem] lg:text-[0.9rem] font-semibold leading-snug" style={{ color: CREAM }}>
                  {f.label}
                </span>
              </li>
            ))}
            {/* Teaser for the ad-testing bundle */}
            <li className="mt-1 lg:mt-2">
              <span
                className="inline-flex items-center font-body text-[0.6rem] sm:text-[0.65rem] lg:text-xs font-bold uppercase tracking-[0.2em] rounded-full px-3 py-1.5 transition-colors duration-300 border border-[#F2B8B5]/70 text-[#F2B8B5] group-hover:bg-[#F2B8B5] group-hover:text-[#5C1220]"
              >
                + Ad bundle
              </span>
            </li>
          </ul>
        </Card>

        {/* More about me: headshot, a script hello on hover */}
        <Card label="More about me" teaser="The person behind the camera" href="#about" tilt={1.5}>
          <img
            src={headshot}
            alt=""
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover object-[45%_center] transition-transform duration-500 group-hover:scale-105"
          />
          <span
            className="absolute top-4 right-4 font-script text-3xl leading-none rotate-[-8deg] opacity-0 scale-75 transition-all duration-300 group-hover:opacity-100 group-hover:scale-100"
            style={{ color: CREAM, textShadow: "0 2px 10px rgba(0,0,0,0.45)" }}
          >
            Hi!
          </span>
        </Card>
      </div>
    </div>
  </div>
);

export default JumpBar;
