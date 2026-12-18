import DailyLeaderboard from "../src/components/DailyLeaderboard";
import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";
import SpecialFeatures from "@/components/landing/SpecialFeatures";
import PaymentFacilities from "../src/components/PaymentFacilities";
import Features from "@/components/landing/Features";
import Workflow from "@/components/landing/Workflow";
import Technology from "@/components/landing/Technology";
import Reward from "@/components/landing/reward";
import Security from "@/components/landing/Security";
import CTA from "@/components/landing/CTA";
import Footer from "@/components/landing/Footer";

export default function Home() {
  return (
    <main className="bg-[#07111F] overflow-x-hidden">

      <Navbar />

      <section id="home">
        <Hero />
      </section>

      {/* SPECIAL FEATURES */}
      <section id="special-features">
        <SpecialFeatures />
      </section>

      <section id="features">
        <Features />
      </section>

      <section id="workflow"> <Workflow /></section>
       <DailyLeaderboard />

      <section id="technology">
        <Technology />
      </section>


      <section id="reward">
        <Reward />
      </section>

      <section id="security">
        <Security />
      </section>
      <PaymentFacilities />
      <section id="cta">
        <CTA />
      </section>
      
      <Footer />
     

    </main>
  );
}
