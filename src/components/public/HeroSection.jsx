import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, PlayCircle } from 'lucide-react';
import HeroProductDemo from './HeroProductDemo';

const EASE = [0.22, 1, 0.36, 1];

export default function HeroSection() {
  return (
    <section className="relative overflow-hidden pt-8 pb-16 sm:pt-12 sm:pb-24">
      {/* Subtle restrained atmospheric backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(ellipse_80%_55%_at_50%_-10%,rgba(0,152,152,0.09),transparent)]"
      />

      <div className="relative max-w-[1220px] mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
          {/* Left Copy Column */}
          <div className="lg:col-span-5 text-left">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F6F3EA] border border-[#D1C9B6] shadow-xs text-[12px] font-semibold text-[#007A7A] mb-5"
            >
              <span className="w-2 h-2 rounded-full bg-[#009898]" />
              Inventory, Stock &amp; Invoicing Workspace
            </motion.div>

            {/* Line-by-line headline */}
            <h1 className="font-heading text-[36px] sm:text-[46px] xl:text-[52px] font-bold tracking-[-0.025em] text-[#002848] leading-[1.08]">
              <motion.span
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.05, ease: EASE }}
                className="block"
              >
                You run the business.
              </motion.span>
              <motion.span
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.12, ease: EASE }}
                className="block text-[#009898]"
              >
                We keep it in order.
              </motion.span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.18, ease: EASE }}
              className="mt-5 text-[17px] sm:text-[18px] font-semibold text-[#002848] leading-snug"
            >
              Your stock. Your sales. Your business — all in one place.
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.24, ease: EASE }}
              className="mt-3 text-[15px] sm:text-[16px] text-[#475569] leading-relaxed max-w-[490px]"
            >
              Manage inventory, track stock movements, organize customers and create
              professional invoices from one simple workspace.
            </motion.p>

            {/* Staggered CTAs */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.28, ease: EASE }}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
              >
                <Link
                  to="/signup"
                  className="inline-flex items-center justify-center gap-2 h-[48px] px-6 rounded-[13px] bg-[#002848] hover:bg-[#002040] text-white text-[15px] font-semibold shadow-[0_8px_20px_rgba(0,40,72,0.18)] transition-colors"
                >
                  Get Started
                  <ArrowRight size={17} />
                </Link>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.34, ease: EASE }}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
              >
                <Link
                  to="/demo"
                  className="inline-flex items-center justify-center gap-2 h-[48px] px-5 rounded-[13px] bg-[#F6F3EA] hover:bg-[#DFD9C8] border border-[#C4B9A2] text-[#002848] text-[15px] font-semibold shadow-xs transition-colors"
                >
                  <PlayCircle size={17} className="text-[#009898]" />
                  Explore Demo
                </Link>
              </motion.div>
            </div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35, delay: 0.4 }}
              className="mt-4 text-[12px] font-medium text-[#64748B]"
            >
              Explore the interactive Greenfield Supplies sample workspace without signing up.
            </motion.p>
          </div>

          {/* Right Scripted Interactive Product Demo */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.15, ease: EASE }}
            className="lg:col-span-7 relative"
          >
            <HeroProductDemo />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
