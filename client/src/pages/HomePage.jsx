import SiteHeader from "@/components/layout/SiteHeader";
import HeroSection from "@/components/sections/HeroSection";
import BottomSection from "@/components/sections/BottomSection";
import FeaturesSection from "@/components/sections/FeaturesSection";
import CtaSection from "@/components/sections/CtaSection";

const HomePage = () => {
  return (
    <div className="min-h-screen bg-[#f8f7f4] text-stone-900">
      <SiteHeader />
      <main>
        <HeroSection />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-20 pb-24">
          <BottomSection />
          <FeaturesSection />
          <CtaSection />
        </div>
      </main>
    </div>
  );
};

export default HomePage;
