import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, PlayCircle } from 'lucide-react';

export default function ClosingCtaSection() {
  return (
    <section className="py-16 sm:py-24 bg-[#E8E3D4]">
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="relative rounded-[26px] bg-[#002848] text-white px-6 py-12 sm:px-12 sm:py-16 overflow-hidden shadow-[0_24px_60px_rgba(0,40,72,0.16)]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#009898]/20"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -left-20 w-72 h-72 rounded-full bg-[#F88800]/10"
          />

          <div className="relative max-w-[680px]">
            <p className="text-[12px] font-semibold uppercase tracking-widest text-[#00D4D4]">
              Ready When You Are
            </p>
            <h2 className="mt-3 font-heading text-[28px] sm:text-[40px] font-bold leading-[1.12]">
              You run the business. We keep it in order.
            </h2>
            <p className="mt-4 text-[15px] sm:text-[17px] text-[#CBD5E1] leading-relaxed">
              Your stock. Your sales. Your business — all in one place. Start your workspace or explore the Greenfield Supplies demo first.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }}>
                <Link
                  to="/signup"
                  className="inline-flex items-center justify-center gap-2 h-[48px] px-6 rounded-[13px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[15px] font-semibold shadow-md transition-colors"
                >
                  Get Started
                  <ArrowRight size={17} />
                </Link>
              </motion.div>

              <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }}>
                <Link
                  to="/demo"
                  className="inline-flex items-center justify-center gap-2 h-[48px] px-5 rounded-[13px] bg-white/10 hover:bg-white/15 border border-white/20 text-white text-[15px] font-semibold transition-colors"
                >
                  <PlayCircle size={17} className="text-[#00D4D4]" />
                  Explore Demo
                </Link>
              </motion.div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
