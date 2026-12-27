import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import JumpBar from "@/components/JumpBar";
import PortfolioSection from "@/components/PortfolioSection";
import ServicesSection from "@/components/ServicesSection";
import HowIWorkSection from "@/components/HowIWorkSection";
import AboutSection from "@/components/AboutSection";
import ContactSection from "@/components/ContactSection";
import FloatingCTA from "@/components/FloatingCTA";
import Footer from "@/components/Footer";
import BrandStamp from "@/components/BrandStamp";
import Opening from "@/components/Opening";
import { openingPlays, type OpeningStage } from "@/lib/morph";


const Index = () => {
  // Links from other pages (e.g. /new-to-ugc → /#portfolio) land on a section.
  const { hash } = useLocation();
  const [stage, setStage] = useState<OpeningStage>(() => (openingPlays(hash) ? "loading" : "done"));
  const opening = stage !== "done";
  useEffect(() => document.documentElement.classList.remove("dark-start"), []); // see index.html
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    const t = setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" }), 150);
    return () => clearTimeout(t);
  }, [hash]);

  return (
  <>
    {opening && <Opening onStage={setStage} />}
    <Navbar opening={stage} />
    <HeroSection opening={stage} />
    {/* The rest waits for the opening, so its pictures don't slow the opening
        down. The filler keeps the scrollbar, so nothing shifts afterwards. */}
    {opening ? <div className="h-screen bg-background" /> : (
    <>
    <JumpBar />
    <PortfolioSection />
    <HowIWorkSection />
    <ServicesSection />
    <AboutSection />
    {/* Wax-seal stamp straddling the About (cream) / Contact (oxblood) seam.
        Lives outside ContactSection because that section clips its overflow. */}
    <div className="relative">
      <BrandStamp />
      <ContactSection />
    </div>
    <Footer />
    <FloatingCTA />
    </>
    )}

  </>
  );
};

export default Index;
