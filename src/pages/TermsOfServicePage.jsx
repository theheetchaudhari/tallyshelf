import PublicLayout from '../components/public/PublicLayout';

export default function TermsOfServicePage() {
  return (
    <PublicLayout>
      <section className="py-14 sm:py-20">
        <div className="max-w-[820px] mx-auto px-4 sm:px-6">
          <div className="bg-[#F6F3EA] rounded-[22px] border border-[#D1C9B6] p-7 sm:p-10 shadow-xs space-y-8">
            <div className="border-b border-[#E5E7EB] pb-6">
              <p className="text-[12px] font-semibold uppercase tracking-widest text-[#009898]">
                Legal
              </p>
              <h1 className="mt-2 font-heading text-[30px] sm:text-[36px] font-bold text-[#002848]">
                Terms of Service
              </h1>
              <p className="mt-2 text-[13px] text-[#64748B]">
                Effective Date: [Placeholder — Owner to set effective date before public launch]
              </p>
            </div>

            <div className="rounded-[14px] border border-dashed border-[#FED7AA] bg-[#FFF4E5]/60 p-4 text-[13px] text-[#9A4D00]">
              <strong>Owner Review Notice:</strong> Legal entity details, billing/subscription terms, liability limits, and governing jurisdiction marked in brackets require owner and legal approval prior to public launch.
            </div>

            <div className="space-y-6 text-[14px] sm:text-[15px] text-[#334155] leading-relaxed">
              <section className="space-y-2">
                <h2 className="font-heading text-[18px] font-bold text-[#002848]">
                  1. Overview of Service
                </h2>
                <p>
                  TallyShelf provides software tools for managing product catalogs, inventory balances, stock history, customer directories, and invoice generation. These Terms govern access to the website, public demo, and authenticated application operated by [Placeholder: Legal Entity Name].
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-heading text-[18px] font-bold text-[#002848]">
                  2. Accounts &amp; Workspace Responsibility
                </h2>
                <p>
                  You are responsible for maintaining the confidentiality of your account credentials and for all activity performed within your business workspaces, including role permissions assigned to workspace members.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-heading text-[18px] font-bold text-[#002848]">
                  3. Business Records &amp; Tax Compliance
                </h2>
                <p>
                  You retain ownership of the business records, customer details, and invoices you create in your workspace. You are solely responsible for verifying tax rates, invoice numbering, and statutory compliance requirements applicable to your business.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-heading text-[18px] font-bold text-[#002848]">
                  4. Acceptable Use
                </h2>
                <p>
                  You agree not to misuse the service, attempt unauthorized access to other workspaces, interfere with platform security, or upload unlawful content.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-heading text-[18px] font-bold text-[#002848]">
                  5. Commercial Terms &amp; Governing Law
                </h2>
                <p>
                  [Placeholder: Insert subscription/pricing terms, service availability terms, limitation of liability, governing law/jurisdiction, and legal notice email before public launch.]
                </p>
              </section>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
