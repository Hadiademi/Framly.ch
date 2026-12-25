import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { MessagesLive } from "@/components/messages-live";
import { NavLinks } from "@/components/nav-links";
import { NotificationBell } from "@/components/notification-bell";
import { SignupTracker } from "@/components/signup-tracker";
import { ThemeToggle } from "@/components/theme-toggle";
import { getUnreadConversationCount } from "@/lib/actions/messages";
import { getUnreadNotificationCount } from "@/lib/actions/notifications";
import { initials } from "@/lib/name";
import { isPublicImage } from "@/lib/public-image";
import s from "./shell.module.css";

/** Header of the signed-in app, and the tab bar at the bottom of a phone. */
export async function AppNav({
  role,
  displayName,
  userId,
  avatarUrl,
  isAdmin,
}: {
  role: "client" | "photographer";
  displayName: string;
  userId: string;
  avatarUrl: string | null;
  isAdmin: boolean;
}) {
  const [t, unread, messagesUnread] = await Promise.all([
    getTranslations("nav"),
    getUnreadNotificationCount(),
    getUnreadConversationCount(),
  ]);
  const action =
    role === "client"
      ? { href: "/shoots/new", label: t("createShoot") }
      : { href: "/shoots", label: t("findShoots") };

  return (
    <>
      {/* Invisible: keeps the inbox list + unread count live on every page. */}
      <MessagesLive userId={userId} />
      {/* Invisible: fires the Plausible `signup` event once for OAuth signups. */}
      <SignupTracker />

      <header className={`app-head ${s.head}`}>
        <div className={s.bar}>
          <Link href="/home" className={s.brand}>
            Framly<span>.</span>
          </Link>
          <NavLinks
            variant="header"
            role={role}
            messagesUnread={messagesUnread}
            isAdmin={isAdmin}
          />
          <div className={s.end}>
            <ThemeToggle />
            <NotificationBell userId={userId} initialUnread={unread} />
            <Link href={action.href} className={s.action}>
              {action.label}
            </Link>
            <Link
              href="/profile"
              aria-label={role === "client" ? t("account") : t("ownProfile")}
              className={s.me}
              data-testid="nav-profile"
            >
              {avatarUrl ? (
                <Image
                  src={avatarUrl}
                  alt=""
                  width={40}
                  height={40}
                  loading="eager"
                  unoptimized={!isPublicImage(avatarUrl)}
                />
              ) : (
                initials(displayName)
              )}
            </Link>
          </div>
        </div>
      </header>

      <NavLinks variant="tabs" role={role} messagesUnread={messagesUnread} />
    </>
  );
}
