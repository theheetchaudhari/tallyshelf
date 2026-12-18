import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Mail, MapPin, Phone, Send } from 'lucide-react';
import PublicLayout from '../components/public/PublicLayout';

export default function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError('Please fill in your name, email address, and message.');
      return;
    }
    setSubmitted(true);
  };

  return (
    <PublicLayout>
      <section className="py-14 sm:py-20">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="max-w-[660px] mb-10"
          >
            <p className="text-[12px] font-semibold uppercase tracking-widest text-[#009898]">
              Contact
            </p>
            <h1 className="mt-2 font-heading text-[34px] sm:text-[42px] font-bold text-[#002848] leading-tight">
              Get in touch with TallyShelf
            </h1>
            <p className="mt-3 text-[16px] text-[#475569] leading-relaxed">
              Questions about setting up your business workspace, inventory workflows, or invoice customization? Reach out below.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Contact Channels / Placeholders */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-[#F6F3EA] rounded-[18px] border border-[#D1C9B6] p-6 shadow-xs space-y-4">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#C26700]">
                  Placeholder — Owner Details Pending
                </p>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-[10px] bg-[#E6F7F7] text-[#009898] flex items-center justify-center shrink-0">
                    <Mail size={17} />
                  </div>
                  <div>
                    <p className="text-[13px] font-bold text-[#002848]">Support Email</p>
                    <p className="text-[13px] text-[#64748B]">
                      [Placeholder: support@example-domain — Owner to provide official email]
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-[10px] bg-[#EBF2F7] text-[#002848] flex items-center justify-center shrink-0">
                    <Phone size={17} />
                  </div>
                  <div>
                    <p className="text-[13px] font-bold text-[#002848]">Phone / Support Hours</p>
                    <p className="text-[13px] text-[#64748B]">
                      [Placeholder: Phone number &amp; business hours — Owner to confirm]
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-[10px] bg-[#F1F5F9] text-[#475569] flex items-center justify-center shrink-0">
                    <MapPin size={17} />
                  </div>
                  <div>
                    <p className="text-[13px] font-bold text-[#002848]">Office Address</p>
                    <p className="text-[13px] text-[#64748B]">
                      [Placeholder: Registered business address — Owner to confirm]
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-[18px] bg-[#002848] text-white p-6 space-y-2.5">
                <p className="text-[14px] font-bold">Want to try the product first?</p>
                <p className="text-[13px] text-[#CBD5E1]">
                  Explore the isolated Greenfield Supplies sample workspace right in your browser.
                </p>
                <Link
                  to="/demo"
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#00D4D4] hover:text-white pt-1"
                >
                  Open Interactive Demo →
                </Link>
              </div>
            </div>

            {/* Inquiry Form */}
            <div className="lg:col-span-7 bg-[#F6F3EA] rounded-[20px] border border-[#D1C9B6] p-6 sm:p-8 shadow-sm">
              {submitted ? (
                <div className="py-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-[14px] bg-[#DCFCE7] border border-[#BBF7D0] text-[#16A34A] flex items-center justify-center mx-auto">
                    <CheckCircle2 size={24} />
                  </div>
                  <h2 className="font-heading text-[20px] font-bold text-[#002848]">
                    Message Preview Recorded
                  </h2>
                  <p className="text-[14px] text-[#475569] max-w-[440px] mx-auto">
                    Thank you, {name}. Note for launch: connect this contact form to your preferred email or support webhook before going live.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setName('');
                      setEmail('');
                      setSubject('');
                      setMessage('');
                    }}
                    className="mt-2 px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-[13px] font-semibold text-[#002848] hover:bg-[#F8FAFC]"
                  >
                    Send Another Note
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  <h2 className="font-heading text-[20px] font-bold text-[#002848]">
                    Send a message
                  </h2>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#DC2626]"
                    >
                      <AlertCircle size={16} className="shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                        Your Name *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Full name"
                        className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                        Email Address *
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-subject" className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                      Subject
                    </label>
                    <input
                      id="contact-subject"
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Workspace setup, onboarding, or general inquiry"
                      className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                    />
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                      Message *
                    </label>
                    <textarea
                      id="contact-message"
                      rows={4}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="How can we help your business?"
                      className="w-full p-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 h-[46px] px-6 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[14px] font-semibold shadow-sm transition-colors"
                  >
                    <Send size={15} />
                    Send Message
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
