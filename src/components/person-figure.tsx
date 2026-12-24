import { useTranslations } from "next-intl";
import { ReliefCrop } from "@/components/kit/map";
import { FigurePhoto, figureProps } from "@/components/kit/photos";
import { reliefText } from "@/components/kit/words";
import type { StoredPhoto } from "@/lib/portfolio-photo";

type Pictured = {
  name: string;
  city: string | null;
  place: { x: number; y: number } | null;
  photo: StoredPhoto | null;
};

/** The shape of the relief that stands in for a missing photo. */
const NO_PHOTO = { src: "", width: 3, height: 2 };

/** Class and shape of a photographer in a wall or strip, for the element around. */
export const personFigureProps = ({ photo }: Pick<Pictured, "photo">) =>
  figureProps(photo ?? NO_PHOTO);

/** Their own work, or, as long as they show none, the country around their town. */
export function PersonPicture({ person, sizes }: { person: Pictured; sizes: string }) {
  const t = useTranslations("kit");
  return person.photo ? (
    <FigurePhoto photo={person.photo} alt={t("photoBy", { name: person.name })} sizes={sizes} />
  ) : (
    <span className="relative block aspect-[3/2]">
      <ReliefCrop
        place={person.place}
        label={person.city ? reliefText(t, person.city) : undefined}
        zoom={1700}
        large
      />
    </span>
  );
}
