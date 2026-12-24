import { SiteFooter } from "@/components/site-footer";
import { FeedbackProvider } from "@/components/ui/feedback-provider";

/**
 * Sign in, register, password. They have the map where other pages have a
 * header, and the same footer: Impressum, AGB and Datenschutz must be within
 * reach from every page (Swiss law).
 */
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <FeedbackProvider hasTabBar={false}>
      <div className="app-shell flex min-h-dvh flex-col text-[17px] leading-[1.45]">
        {children}
        <div>
          <SiteFooter />
        </div>
      </div>
    </FeedbackProvider>
  );
}
