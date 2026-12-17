import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import PublicLayout from '../components/public/PublicLayout';
import HeroSection from '../components/public/HeroSection';
import ProductShowcase from '../components/public/ProductShowcase';
import FeatureSections from '../components/public/FeatureSections';
import HowItWorksSection from '../components/public/HowItWorksSection';
import ClosingCtaSection from '../components/public/ClosingCtaSection';

export default function HomePage() {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.replace('#', '');
      const el = document.getElementById(targetId);
      if (el) {
        const timer = setTimeout(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
        return () => clearTimeout(timer);
      }
    }
    return undefined;
  }, [location.hash]);

  return (
    <PublicLayout>
      <HeroSection />
      <ProductShowcase />
      <FeatureSections />
      <HowItWorksSection />
      <ClosingCtaSection />
    </PublicLayout>
  );
}
