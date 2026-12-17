import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import LandingNavbar from '@/components/common/LandingNavbar';
import HeroSection from '@/components/landing/HeroSection';
import DashboardMockupSection from '@/components/landing/DashboardMockupSection';
import StatisticsSection from '@/components/landing/StatisticsSection';
import MarqueeLogos from '@/components/landing/MarqueeLogos';
import FeatureGrid from '@/components/landing/FeatureGrid';
import ExperienceTypesSection from '@/components/landing/ExperienceTypesSection';
import FeaturedEventsSection from '@/components/landing/FeaturedEventsSection';
import WorkflowSection from '@/components/landing/WorkflowSection';
import TestimonialsSection from '@/components/landing/TestimonialsSection';
import LandingFooter from '@/components/common/LandingFooter';
// import StickyDemoButton from '@/components/common/StickyDemoButton';
import heroDashboard from '@/assets/hero-dashboard-new.png';

const HERO_FONT_SAMPLE = 'Tương lai tổ chức sự kiện chuyên nghiệp';
let isLandingAssetsReady = false;

const areLandingFontsLoaded = () => {
  if (typeof document === 'undefined' || !document.fonts?.check) return true;
  return (
    document.fonts.check('700 10px "Plus Jakarta Sans"', HERO_FONT_SAMPLE) &&
    document.fonts.check('800 48px "Plus Jakarta Sans"', HERO_FONT_SAMPLE) &&
    document.fonts.check('400 16px "Inter"', HERO_FONT_SAMPLE)
  );
};

const preloadHeroImage = () =>
  new Promise((resolve) => {
    const img = new Image();
    img.src = heroDashboard;
    if (img.complete && img.naturalWidth > 0) {
      resolve();
      return;
    }
    const done = () => resolve();
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(done, done);
      } else {
        done();
      }
    };
    img.onerror = done;
  });

const LandingPage = () => {
  const location = useLocation();
  const [isPageReady, setIsPageReady] = useState(
    () => isLandingAssetsReady && areLandingFontsLoaded()
  );

  useEffect(() => {
    const targetId = location.state?.scrollTo;
    if (!targetId) {
      window.scrollTo(0, 0);
      return;
    }
    const timerId = setTimeout(() => {
      const element = document.getElementById(targetId);
      if (element) {
        const navHeight = document.getElementById('landing-navbar')?.offsetHeight || 80;
        const paddingTop = parseFloat(window.getComputedStyle(element).paddingTop) || 0;
        const contentGap = 12;
        const elementTop = element.getBoundingClientRect().top + window.scrollY;
        const offsetPosition = Math.max(0, elementTop + Math.max(0, paddingTop - contentGap) - navHeight);
        window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
      }
    }, 80);
    return () => clearTimeout(timerId);
  }, [location.state]);

  useEffect(() => {
    if (isPageReady) return;
    let cancelled = false;

    const finish = () => {
      isLandingAssetsReady = true;
      if (!cancelled) {
        setIsPageReady(true);
      }
    };

    const timeoutId = setTimeout(finish, 500);

    const fontPromise = document.fonts
      ? Promise.all([
          document.fonts.load('700 10px "Plus Jakarta Sans"', HERO_FONT_SAMPLE),
          document.fonts.load('800 48px "Plus Jakarta Sans"', HERO_FONT_SAMPLE),
          document.fonts.load('400 16px "Inter"', HERO_FONT_SAMPLE),
          document.fonts.ready,
        ])
      : Promise.resolve();

    Promise.all([fontPromise, preloadHeroImage()])
      .catch(() => {})
      .finally(() => {
        clearTimeout(timeoutId);
        finish();
      });

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [isPageReady]);

  return (
    <div className={`landing-page bg-white selection:bg-[#e4322a]/30 ${isPageReady ? '' : 'opacity-0'}`}>
      <LandingNavbar />
      {/* <StickyDemoButton /> */}
      <main>
        {/* Dark Hero Area */}
        <div id="hero">
          <HeroSection />
        </div>

        {/* Light Dashboard Showcase */}
        <DashboardMockupSection />

        {/* Partners Row */}
        <MarqueeLogos />

        {/* Experience Cards - Blue/Orange/Purple */}
        <ExperienceTypesSection />

        {/* Core Features - Clean Grid UI */}
        <FeatureGrid />

        {/* Statistics Bar - Peach background */}
        <StatisticsSection />

        {/* Featured Events - High Impact */}
        <FeaturedEventsSection />

        {/* Professional Workflow - Sequential Steps */}
        <WorkflowSection />

        {/* Global Testimonials - Social Proof */}
        <TestimonialsSection />
      </main>
      <LandingFooter />
    </div>
  );
};

export default LandingPage;
