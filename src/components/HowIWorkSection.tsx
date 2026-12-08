import { motion } from "framer-motion";
import { FileCheck2, RefreshCcw, FolderOpen } from "lucide-react";

const OX = "#5C1220";

// How Jess approaches a brief (from her LinkedIn About), then the practical terms.
const approach = [
  {
    title: "Your reviews first",
    desc: "I read the five-star and the one-star to hear how buyers describe the problem in their own words.",
  },
  {
    title: "The problem moment",
    desc: "I find the second a viewer thinks “that’s me”, and open the video there.",
  },
  {
    title: "The doubt in the way",
    desc: "I answer the doubt that nearly stopped people buying, before they scroll on.",
  },
  {
    title: "Versions to test",
    desc: "Different hooks and CTAs from one shoot, so your results show which message lands.",
  },
];

const terms = [
  { icon: FileCheck2, text: "Scope and usage agreed in writing before I film" },
  { icon: RefreshCcw, text: "Two rounds of revisions included" },
  { icon: FolderOpen, text: "Files delivered through a shared Google Drive folder" },
];

const HowIWorkSection = () => (
  <section id="how-i-work" className="py-20 lg:py-28 scroll-mt-20" style={{ background: "#EDE1D1" }}>
    <div className="mx-auto w-full max-w-5xl px-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="text-center mb-10 md:mb-12"
      >
        <h2 className="font-heading text-3xl sm:text-4xl lg:text-5xl text-foreground mb-3">How I work</h2>
        <p className="font-body text-base text-muted-foreground max-w-xl mx-auto">
          The thinking behind every video, before I press&nbsp;record.
        </p>
      </motion.div>

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-6">
        {approach.map((a, i) => (
          <motion.li
            key={a.title}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08 }}
            className="pt-4 border-t-2"
            style={{ borderColor: OX }}
          >
            <span className="font-heading text-3xl leading-none" style={{ color: OX }}>
              {String(i + 1).padStart(2, "0")}
            </span>
            <p className="mt-3 font-body text-base font-semibold text-foreground">{a.title}</p>
            <p className="mt-1 font-body text-sm leading-relaxed text-muted-foreground">{a.desc}</p>
          </motion.li>
        ))}
      </ol>

      {/* Scripts vs creative freedom: both welcome */}
      <motion.p
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="mt-10 text-center font-heading text-xl sm:text-2xl leading-snug max-w-2xl mx-auto"
        style={{ color: OX }}
      >
        Got a script? I&rsquo;ll film it as written. Want ideas? I&rsquo;ll bring&nbsp;them.
      </motion.p>

      <motion.ul
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="mt-8 flex flex-col md:flex-row md:justify-center gap-3 md:gap-8"
      >
        {terms.map((t) => (
          <li key={t.text} className="flex items-center gap-2.5 justify-center">
            <t.icon className="w-4 h-4 shrink-0" style={{ color: OX }} strokeWidth={1.8} />
            <span className="font-body text-sm text-foreground/80 lg:whitespace-nowrap">{t.text}</span>
          </li>
        ))}
      </motion.ul>
    </div>
  </section>
);

export default HowIWorkSection;
