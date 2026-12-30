import { motion } from "framer-motion";
import { RefreshCcw, FolderOpen } from "lucide-react";

const OX = "#5C1220";

// What gets in a brand's way and what Jess does about it, then the practical terms.
const approach = [
  {
    title: "People scroll straight past",
    desc: "I find the moment a viewer thinks “that’s me” and open the video there.",
  },
  {
    title: "They’re interested, but they don’t buy",
    desc: "I read your best and worst reviews to find what’s putting people off, then answer it in the video.",
  },
  {
    title: "You’re guessing which ad will work",
    desc: "You get different hooks and endings from one shoot, so you can test them and see.",
  },
  {
    title: "Creators don’t stick to the brief",
    desc: "I was a lawyer for eight years, so I read it properly, and we agree everything in writing before I film.",
  },
];

const terms = [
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
        <h2 className="font-heading text-3xl sm:text-4xl lg:text-5xl text-foreground mb-3">How I can help</h2>
        <p className="font-body text-base text-muted-foreground max-w-xl mx-auto">
          What usually gets in the way, and what I do about&nbsp;it.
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
