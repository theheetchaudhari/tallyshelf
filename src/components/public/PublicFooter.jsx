import { Link, useLocation, useNavigate } from 'react-router-dom';
import BrandLogo from './BrandLogo';

export default function PublicFooter() {
  const location = useLocation();
  const navigate = useNavigate();

  const handleSectionLink = (e, sectionId) => {
    e.preventDefault();
    if (location.pathname === '/') {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.history.replaceState(null, '', `/#${sectionId}`);
      }
    } else {
      navigate(`/#${sectionId}`);
    }
  };

  return (
    <footer className="bg-[#002848] text-white border-t border-[#0A385E]">
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6 py-14 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          {/* Brand Summary */}
          <div className="md:col-span-5 space-y-4">
            <Link to="/" className="inline-flex rounded-[12px]">
              <BrandLogo size="md" dark subtitle="Inventory & Invoicing Suite" />
            </Link>
            <p className="text-[14px] text-[#CBD5E1] leading-relaxed max-w-[400px]">
              Talley Shelf brings inventory, stock tracking, customer management and
              professional invoicing together, so you can spend less time managing
              records and more time running your business.
            </p>
            <p className="text-[12px] font-medium text-[#94A3B8]">
              You run the business. We keep it in order.
            </p>
          </div>

          {/* Product Navigation */}
          <div className="md:col-span-2 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#94A3B8]">
              Product
            </p>
            <ul className="space-y-2.5 text-[14px]">
              <li>
                <Link to="/" className="text-[#E2E8F0] hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link
                  to="/#features"
                  onClick={(e) => handleSectionLink(e, 'features')}
                  className="text-[#E2E8F0] hover:text-white transition-colors"
                >
                  Features
                </Link>
              </li>
              <li>
                <Link
                  to="/#how-it-works"
                  onClick={(e) => handleSectionLink(e, 'how-it-works')}
                  className="text-[#E2E8F0] hover:text-white transition-colors"
                >
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/demo" className="text-[#00D4D4] hover:text-white font-semibold transition-colors">
                  Interactive Demo
                </Link>
              </li>
            </ul>
          </div>

          {/* Company Navigation */}
          <div className="md:col-span-2 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#94A3B8]">
              Company
            </p>
            <ul className="space-y-2.5 text-[14px]">
              <li>
                <Link to="/about" className="text-[#E2E8F0] hover:text-white transition-colors">
                  About
                </Link>
              </li>
              <li>
                <Link to="/contact" className="text-[#E2E8F0] hover:text-white transition-colors">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal & Account */}
          <div className="md:col-span-3 space-y-6">
            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#94A3B8]">
                Legal
              </p>
              <ul className="space-y-2.5 text-[14px]">
                <li>
                  <Link to="/privacy" className="text-[#E2E8F0] hover:text-white transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="text-[#E2E8F0] hover:text-white transition-colors">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                to="/login"
                className="px-3.5 py-2 rounded-[10px] border border-white/20 bg-white/5 hover:bg-white/10 text-[13px] font-semibold text-white transition-colors"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="px-4 py-2 rounded-[10px] bg-[#F88800] hover:bg-[#DC7600] text-[13px] font-semibold text-white transition-colors shadow-sm"
              >
                Get Started
              </Link>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-[12px] text-[#94A3B8]">
          <p>© {new Date().getFullYear()} Talley Shelf. All rights reserved.</p>
          <p>Your stock. Your sales. Your business — all in one place.</p>
        </div>
      </div>
    </footer>
  );
}
