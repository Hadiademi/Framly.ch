import { linkClass } from "@/components/kit/text";
import { linkDisplay, platformName, type ProfileLink } from "@/lib/links";

/**
 * A photographer's public links as they read on a profile:
 *
 *   Sport     Instagram @myren.sports
 *   Sport     myrensport.com
 *   Hochzeit  myren-weddings.ch
 *
 * The visible host or handle lets a reader see where a link goes before
 * tapping it, and the optional name tells two presences of the same
 * photographer apart.
 *
 * rel="nofollow ugc": these are user-supplied links on a public page, so they
 * pass no ranking credit, which keeps them worthless to link spammers.
 *
 * No hooks, so it renders in both the server profile page and the client
 * settings editor.
 */
export function ProfileLinkList({ links }: { links: ProfileLink[] }) {
  if (links.length === 0) return null;
  // Names stand in a column of their own, or the links would not line up.
  const named = links.some((link) => link.label);

  return (
    <ul className={named ? "grid grid-cols-[fit-content(9rem)_minmax(0,1fr)] gap-x-5" : ""}>
      {links.map((link, index) => {
        const { kind, text, label } = linkDisplay(link);
        const platform = platformName(kind);
        return (
          <li
            key={`${index}-${link.url}`}
            className={named ? "col-span-2 grid grid-cols-subgrid items-baseline" : undefined}
          >
            {named ? <span className="break-words text-mute">{label}</span> : null}
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              className={`${linkClass} justify-self-start [overflow-wrap:anywhere]`}
            >
              {platform ? `${platform} ${text}` : text}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
