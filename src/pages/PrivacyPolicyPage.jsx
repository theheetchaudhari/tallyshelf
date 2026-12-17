import PublicLayout from '../components/public/PublicLayout';

export default function PrivacyPolicyPage() {
  return (
    <PublicLayout>
      <section className="py-14 sm:py-20">
        <div className="max-w-[820px] mx-auto px-4 sm:px-6">
          <div className="bg-white rounded-[22px] border border-[#E2E8F0] p-7 sm:p-10 shadow-xs space-y-8">
            <div className="border-b border-[#E5E7EB] pb-6">
              <p className="text-[12px] font-semibold uppercase tracking-widest text-[#009898]">
                Legal
              </p>
              <h1 className="mt-2 font-heading text-[30px] sm:text-[36px] font-bold text-[#002848]">
                Privacy Policy
              </h1>
              <p className="mt-2 text-[13px] text-[#64748B]">
                Effective Date: [Placeholder — Owner to set effective date before public launch]
              </p>
            </div>

            <div className="rounded-[14px] border border-dashed border-[#FED7AA] bg-[#FFF4E5]/60 p-4 text-[13px] text-[#9A4D00]">
              <strong>Owner Review Notice:</strong> This policy template reflects how the Talley Shelf application operates technically. Legal entity details, contact email, retention periods, and regional compliance notices marked in brackets must be reviewed and completed by the owner before launch.
            </div>

            <div className="space-y-6 text-[14px] sm:text-[15px] text-[#334155] leading-relaxed">
              <section className="space-y-2">
                <h2 className="font-heading text-[18px] font-bold text-[#002848]">
                  1. Data Controller Information
                </h2>
                <p>
                  Talley Shelf is operated by [Placeholder: Legal Entity / Business Name], located at [Placeholder: Registered Address]. For privacy inquiries, contact [Placeholder: Privacy Contact Email].
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-heading text-[18px] font-bold text-[#002848]">
                  2. Information Processed in Authenticated Workspaces
                </h2>
                <p>
                  When you register for an account and create a workspace, Talley Shelf stores the information you submit to operate your business workspace, including account profile details (name, email), business settings, product catalogs, stock movement records, customer directory entries, invoice records, and uploaded invoice design assets.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-heading text-[18px] font-bold text-[#002848]">
                  3. Interactive Demo Isolation
                </h2>
                <p>
                  The public interactive demo (Greenfield Supplies) runs locally in your browser using isolated sample data. Actions taken inside the public demo do not create an account and are not written to the production database.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-heading text-[18px] font-bold text-[#002848]">
                  4. Infrastructure &amp; Access Controls
                </h2>
                <p>
                  Authenticated workspace data is managed using Supabase authentication and database services with workspace-scoped access controls. [Placeholder: Add data hosting region, third-party sub-processor list, and data retention/deletion timelines approved by the owner.]
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-heading text-[18px] font-bold text-[#002848]">
                  5. Your Rights &amp; Requests
                </h2>
                <p>
                  [Placeholder: Specify applicable user rights (access, correction, export, account deletion) and the contact procedure for submitting requests.]
                </p>
              </section>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
