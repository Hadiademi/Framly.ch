import { getTranslations } from "next-intl/server";
import { Fact } from "@/components/kit/rows";
import { createClient } from "@/lib/supabase/server";

/**
 * The other side's email address, as a line of a list of facts. Only the two
 * people of a booking get it from the database; for everybody else there is
 * no line at all.
 */
export async function ContactReveal({ shootId }: { shootId: string }) {
  const supabase = await createClient();
  const [{ data, error }, t] = await Promise.all([
    supabase.rpc("get_counterparty_email", { p_shoot_id: shootId }),
    getTranslations("shootDetail"),
  ]);
  // A call that failed is not the same as "not yours to see": the contact is
  // what a booking is about, so say that it exists.
  if (!error && !data) return null;

  return (
    <Fact label={t("email")} data-testid="contact-reveal">
      {data ? (
        <a
          href={`mailto:${data}`}
          data-testid="contact-email"
          className="hover:text-accent hover:underline"
        >
          {data}
        </a>
      ) : (
        <span className="text-accent">{t("contactError")}</span>
      )}
    </Fact>
  );
}
