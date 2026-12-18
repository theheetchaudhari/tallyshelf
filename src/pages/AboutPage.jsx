import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Layers,
  PlayCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import PublicLayout from '../components/public/PublicLayout';

const VALUES = [
  {
    title: 'Control',
    description:
      'Know what is on your shelves, what moved recently, and which invoices still have open balances.',
    icon: ShieldCheck,
  },
  {
    title: 'Simplicity',
    description:
      'Focused screens designed for daily business operations rather than cluttered spreadsheets.',
    icon: Sparkles,
  },
  {
    title: 'Organization',
    description:
      'Keep products, stock history, customers, and invoices connected inside one structured workspace.',
    icon: Layers,
  },
  {
    title: 'Professionalism',
    description:
      'Prepare clean, branded A4 invoices and track every customer payment accurately.',
    icon: CheckCircle2,
  },
];

export default function AboutPage() {
  return (
    <PublicLayout>
      <section className="py-14 sm:py-20">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 space-y-12">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="space-y-4"
          >
            <p className="text-[12px] font-semibold uppercase tracking-widest text-[#009898]">
              About TallyShelf
            </p>
            <h1 className="font-heading text-[34px] sm:text-[44px] font-bold text-[#002848] leading-[1.12]">
              You run the business. We keep it in order.
            </h1>
            <p className="text-[16px] sm:text-[18px] text-[#475569] leading-relaxed">
              TallyShelf brings inventory, stock tracking, customer management and
              professional invoicing together, so you can spend less time managing
              records and more time running your business.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {VALUES.map((v) => {
              const Icon = v.icon;
              return (
                <div
                  key={v.title}
                  className="bg-[#F6F3EA] rounded-[18px] border border-[#D1C9B6] p-6 shadow-xs space-y-2.5"
                >
                  <div className="w-10 h-10 rounded-[12px] bg-[#E6F7F7] text-[#009898] flex items-center justify-center">
                    <Icon size={20} />
                  </div>
                  <h2 className="font-heading text-[19px] font-bold text-[#002848]">
                    {v.title}
                  </h2>
                  <p className="text-[14px] text-[#475569] leading-relaxed">
                    {v.description}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="rounded-[18px] border border-dashed border-[#C4B9A2] bg-[#F6F3EA] p-6 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#C26700]">
              Placeholder — Owner Review Required
            </p>
            <h2 className="font-heading text-[18px] font-bold text-[#002848]">
              Company Background &amp; Registered Details
            </h2>
            <p className="text-[14px] text-[#64748B] leading-relaxed">
              [Placeholder: Add founder story, legal entity name, registered business location, and team overview after owner approval before public launch.]
            </p>
          </div>

          <div className="rounded-[20px] bg-[#002848] text-white p-7 sm:p-9 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
            <div>
              <h2 className="font-heading text-[22px] font-bold">
                See how TallyShelf fits your workflow
              </h2>
              <p className="text-[14px] text-[#CBD5E1] mt-1">
                Explore the Greenfield Supplies demo or create a workspace.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                to="/demo"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-white/10 hover:bg-white/15 border border-white/20 text-white text-[14px] font-semibold"
              >
                <PlayCircle size={16} className="text-[#00D4D4]" />
                Explore Demo
              </Link>
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[14px] font-semibold"
              >
                Get Started
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
