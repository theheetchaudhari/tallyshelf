import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Menu, PlayCircle, X } from 'lucide-react';
import BrandLogo from './BrandLogo';

const NAV_LINKS = [
  { label: 'Home', to: '/', sectionId: null },
  { label: 'Features', to: '/#features', sectionId: 'features' },
  { label: 'How It Works', to: '/#how-it-works', sectionId: 'how-it-works' },
  { label: 'Demo', to: '/demo', sectionId: null },
];

export default function PublicNavbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const handleNavClick = (event, item) => {
    setMobileOpen(false);
    if (item.sectionId) {
      event.preventDefault();
      if (location.pathname === '/') {
        const el = document.getElementById(item.sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          window.history.replaceState(null, '', `/#${item.sectionId}`);
        }
      } else {
        navigate(`/#${item.sectionId}`);
      }
    } else if (item.to === '/' && location.pathname === '/') {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      window.history.replaceState(null, '', '/');
    }
  };

  const isLinkActive = (item) => {
    if (item.to === '/demo') {
      return location.pathname.startsWith('/demo');
    }
    if (item.sectionId) {
      return location.pathname === '/' && location.hash === `#${item.sectionId}`;
    }
    return location.pathname === '/' && !location.hash;
  };

  return (
    <>
      <motion.header
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="sticky top-3 z-40 px-4 sm:px-6 pointer-events-none"
      >
        <div
          className={`pointer-events-auto max-w-[1220px] mx-auto rounded-[18px] border transition-all duration-300 ${
            scrolled
              ? 'bg-[#F6F3EA]/95 backdrop-blur-md border-[#D1C9B6] shadow-[0_12px_36px_rgba(0,40,72,0.09)]'
              : 'bg-[#F6F3EA]/90 backdrop-blur-md border-[#D1C9B6]/85 shadow-[0_6px_24px_rgba(0,40,72,0.06)]'
          }`}
        >
          <div className="h-[64px] px-4 sm:px-5 flex items-center justify-between gap-4">
            {/* Brand Logo */}
            <Link
              to="/"
              onClick={(e) => handleNavClick(e, { to: '/', sectionId: null })}
              className="rounded-[12px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#009898]"
              aria-label="TallyShelf Home"
            >
              <BrandLogo size="md" />
            </Link>

            {/* Desktop Links */}
            <nav
              className="hidden lg:flex items-center gap-1"
              aria-label="Primary website navigation"
            >
              {NAV_LINKS.map((item) => {
                const active = isLinkActive(item);
                return (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={(e) => handleNavClick(e, item)}
                    className={`px-3.5 py-2 rounded-[11px] text-[14px] font-semibold transition-colors duration-200 ${
                      active
                        ? 'bg-[#E6F7F7] text-[#007A7A]'
                        : 'text-[#475569] hover:text-[#002848] hover:bg-[#E8E3D4]/80'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Desktop Right CTAs */}
            <div className="hidden lg:flex items-center gap-2.5 shrink-0">
              <Link
                to="/login"
                className="px-4 py-2 rounded-[11px] text-[14px] font-semibold text-[#002848] hover:bg-[#E8E3D4] transition-colors"
              >
                Login
              </Link>
              <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }}>
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-1.5 px-4.5 py-2.5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[14px] font-semibold shadow-sm transition-colors"
                >
                  Get Started
                  <ArrowRight size={15} />
                </Link>
              </motion.div>
            </div>

            {/* Mobile Controls */}
            <div className="flex lg:hidden items-center gap-2">
              <Link
                to="/demo"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#E6F7F7] text-[#007A7A] text-[13px] font-semibold"
              >
                <PlayCircle size={14} />
                Demo
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                aria-controls="public-mobile-drawer"
                className="p-2 rounded-[11px] border border-[#D1C9B6] bg-[#EDE9DC] text-[#002848] hover:bg-[#E2DCCB] transition-colors"
              >
                <Menu size={20} />
              </button>
            </div>
          </div>
        </div>
      </motion.header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-[#002848]/55 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <motion.aside
              id="public-mobile-drawer"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              className="relative w-full max-w-[330px] h-full bg-[#F6F3EA] shadow-2xl border-l border-[#D1C9B6] flex flex-col z-10"
              aria-label="Mobile navigation drawer"
            >
              <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                <BrandLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848] transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto px-4 py-5 space-y-1.5">
                <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-widest text-[#64748B]">
                  Product
                </p>
                {NAV_LINKS.map((item) => {
                  const active = isLinkActive(item);
                  return (
                    <Link
                      key={item.label}
                      to={item.to}
                      onClick={(e) => handleNavClick(e, item)}
                      className={`flex items-center justify-between px-3.5 py-3 rounded-[12px] text-[15px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#E6F7F7] text-[#007A7A]'
                          : 'text-[#002848] hover:bg-[#E8E3D4]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {item.to === '/demo' && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FFF4E5] text-[#C26700]">
                          Live Sample
                        </span>
                      )}
                    </Link>
                  );
                })}

                <div className="pt-4 mt-4 border-t border-[#E5E7EB]">
                  <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-widest text-[#64748B]">
                    Company
                  </p>
                  <Link
                    to="/about"
                    className="block px-3.5 py-2.5 rounded-[12px] text-[14px] font-semibold text-[#475569] hover:bg-[#E8E3D4] hover:text-[#002848]"
                  >
                    About
                  </Link>
                  <Link
                    to="/contact"
                    className="block px-3.5 py-2.5 rounded-[12px] text-[14px] font-semibold text-[#475569] hover:bg-[#E8E3D4] hover:text-[#002848]"
                  >
                    Contact
                  </Link>
                </div>
              </nav>

              <div className="p-4 border-t border-[#D1C9B6] bg-[#E8E3D4] space-y-2.5">
                <Link
                  to="/login"
                  className="flex items-center justify-center w-full h-[44px] rounded-[12px] border border-[#CBD5E1] bg-white text-[#002848] text-[14px] font-semibold hover:bg-[#F1F5F9] transition-colors"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  className="flex items-center justify-center gap-2 w-full h-[44px] rounded-[12px] bg-[#002848] text-white text-[14px] font-semibold hover:bg-[#002040] transition-colors shadow-sm"
                >
                  Get Started
                  <ArrowRight size={15} />
                </Link>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
