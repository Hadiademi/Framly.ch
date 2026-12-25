"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { FigurePhoto, figureProps, photoRatio, PhotoWall } from "@/components/kit/photos";
import { linkClass } from "@/components/kit/text";
import { useConfirm } from "@/components/ui/confirm";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import { useToast } from "@/components/ui/toaster";
import { useRouter } from "@/i18n/navigation";
import {
  addPortfolioImage,
  removePortfolioImage,
  reorderPortfolioImages,
  setPortfolioCaption,
} from "@/lib/actions/photographer";
import { errorKey } from "@/lib/error-messages";
import { downscaleImage } from "@/lib/image-downscale";
import type { StoredPhoto } from "@/lib/portfolio-photo";
import { moveItem } from "@/lib/reorder";
import { PORTFOLIO_CAPTION_MAX } from "@/lib/validation/photographer";
import s from "./profile.module.css";

type EditablePhoto = StoredPhoto & { id: string; caption: string | null };

/** The database refuses the next one. */
const MAX_PHOTOS = 20;

const refused = (): { ok: false; error: string } => ({ ok: false, error: "generic" });

/** The size a photo is shown in, before the server has read it. */
async function sizeOf(image: Blob): Promise<Pick<StoredPhoto, "width" | "height">> {
  try {
    const bitmap = await createImageBitmap(image);
    const { width, height } = bitmap;
    bitmap.close();
    return { width, height };
  } catch {
    return { width: 3, height: 2 };
  }
}

/**
 * The portfolio as clients see it, with what can be done under each photo.
 * Its place can be picked, which works without a mouse; dragging is the shortcut.
 */
export function PhotoEditor({ initial, name }: { initial: EditablePhoto[]; name: string }) {
  const t = useTranslations("profile");
  const tKit = useTranslations("kit");
  const tErr = useTranslations("errors");
  const tConfirm = useTranslations("confirm");
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const router = useRouter();
  const [photos, setPhotos] = useState(initial);
  const [shown, setShown] = useState<number | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [lifted, setLifted] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);

  const problem = (code: string) => toast(tErr(errorKey(code)), { variant: "error" });

  async function order(next: EditablePhoto[]) {
    const before = photos;
    setPhotos(next);
    const result = await reorderPortfolioImages(next.map((p) => p.id)).catch(refused);
    if (result.ok) return;
    setPhotos(before);
    problem(result.error);
  }

  async function remove(id: string) {
    const sure = await confirm({
      title: tConfirm("removeImageTitle"),
      body: tConfirm("removeImageBody"),
      confirmLabel: tConfirm("removeAction"),
      tone: "danger",
    });
    if (!sure) return;
    setRemoving(id);
    const result = await removePortfolioImage(id).catch(refused);
    setRemoving(null);
    if (!result.ok) return problem(result.error);
    setPhotos((before) => before.filter((p) => p.id !== id));
    router.refresh();
  }

  /** False when it could not be saved; the field then goes back. */
  async function saveCaption(id: string, caption: string | null): Promise<boolean> {
    const result = await setPortfolioCaption(id, caption).catch(refused);
    if (!result.ok) {
      problem(result.error);
      return false;
    }
    setPhotos((before) => before.map((p) => (p.id === id ? { ...p, caption } : p)));
    toast(t("prefsSaved"));
    return true;
  }

  const full = photos.length >= MAX_PHOTOS;
  return (
    <div className={s.photos} data-full={full || undefined}>
      <PhotoWall height={340} data-testid="profile-portfolio-grid">
        {photos.map((photo, i) => {
          const figure = figureProps(photo);
          return (
            <div
              key={photo.id}
              style={figure.style}
              className={`${figure.className} ${s.photo}`}
              data-testid="profile-portfolio-item"
              data-lifted={lifted === i || undefined}
              data-target={(target === i && lifted !== null && lifted !== i) || undefined}
              aria-busy={removing === photo.id}
              draggable
              onDragStart={() => setLifted(i)}
              onDragEnd={() => {
                setLifted(null);
                setTarget(null);
              }}
              onDragOver={(e) => {
                if (lifted === null) return;
                e.preventDefault();
                setTarget(i);
              }}
              onDrop={(e) => {
                if (lifted === null) return;
                e.preventDefault();
                if (lifted !== i) void order(moveItem(photos, lifted, i));
              }}
            >
              <button
                type="button"
                className={s.open}
                aria-label={photo.caption ? `${t("viewPhoto")}: ${photo.caption}` : t("viewPhoto")}
                onClick={() => setShown(i)}
              >
                <FigurePhoto
                  photo={photo}
                  alt=""
                  sizes={
                    photoRatio(photo) > 1
                      ? "(max-width: 999px) 94vw, 46vw"
                      : "(max-width: 999px) 60vw, 26vw"
                  }
                  eager={i < 3}
                />
              </button>
              <div className={s.under}>
                {photos.length === 1 ? (
                  <span>{t("photoFirst")}</span>
                ) : (
                  <select
                    className={s.place}
                    aria-label={`${t("photoPlace")}, ${tKit("photoOf", { at: i + 1, of: photos.length })}`}
                    data-testid="profile-portfolio-place"
                    value={i}
                    onChange={(e) => void order(moveItem(photos, i, Number(e.target.value)))}
                  >
                    {photos.map((p, at) => (
                      <option key={p.id} value={at}>
                        {at === 0
                          ? t("photoFirst")
                          : t("photoPlaceOf", { at: at + 1, of: photos.length })}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  className={linkClass}
                  disabled={removing === photo.id}
                  onClick={() => void remove(photo.id)}
                >
                  {tConfirm("removeAction")}
                  <span className="sr-only">: {tKit("photoOf", { at: i + 1, of: photos.length })}</span>
                </button>
              </div>
              <CaptionField
                saved={photo.caption}
                label={`${t("photoCaption")}, ${tKit("photoOf", { at: i + 1, of: photos.length })}`}
                save={(caption) => saveCaption(photo.id, caption)}
              />
            </div>
          );
        })}
        {full ? null : (
          <AddPhotos
            room={MAX_PHOTOS - photos.length}
            alone={photos.length === 0}
            onAdded={(photo) => setPhotos((before) => [...before, photo])}
          />
        )}
      </PhotoWall>
      {full ? (
        <p className="pt-6 text-mute">{t("photosFull", { max: MAX_PHOTOS })}</p>
      ) : null}
      {shown !== null && photos[shown] ? (
        <ImageLightbox
          src={photos[shown].src}
          preview={photos[shown].preview}
          nextSrc={photos[(shown + 1) % photos.length].src}
          alt={photos[shown].caption ?? tKit("photoBy", { name })}
          caption={photos[shown].caption}
          steps={
            photos.length > 1
              ? {
                  at: shown,
                  of: photos.length,
                  go: (by) => setShown((shown + by + photos.length) % photos.length),
                }
              : undefined
          }
          onClose={() => setShown(null)}
        />
      ) : null}
    </div>
  );
}

/** A line under the photo to write on; saved when it is left. */
function CaptionField({
  saved,
  label,
  save,
}: {
  saved: string | null;
  label: string;
  save: (caption: string | null) => Promise<boolean>;
}) {
  const t = useTranslations("profile");
  const [text, setText] = useState(saved ?? "");
  const given = useRef(false);

  async function leave() {
    // Escape gives up what was typed.
    const caption = given.current ? saved : text.trim() || null;
    given.current = false;
    setText(caption ?? "");
    if (caption !== saved && !(await save(caption))) setText(saved ?? "");
  }

  return (
    <input
      type="text"
      className={s.caption}
      aria-label={label}
      placeholder={t("photoCaption")}
      maxLength={PORTFOLIO_CAPTION_MAX}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => void leave()}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== "Escape") return;
        given.current = e.key === "Escape";
        e.currentTarget.blur();
      }}
    />
  );
}

/** The tile at the end of the wall: a tap picks photos, or they are dropped on it. */
function AddPhotos({
  room,
  alone,
  onAdded,
}: {
  /** How many more there may be. */
  room: number;
  /** There is no photo yet. */
  alone: boolean;
  onAdded: (photo: EditablePhoto) => void;
}) {
  const t = useTranslations("profile");
  const tOnboarding = useTranslations("onboarding");
  const tErr = useTranslations("errors");
  const { toast } = useToast();
  const router = useRouter();
  const [progress, setProgress] = useState<{ at: number; of: number } | null>(null);
  const [over, setOver] = useState(false);

  async function add(picked: File[]) {
    const files = picked.slice(0, room);
    if (files.length === 0 || progress) return;
    // One after the other: they stay in the order they were picked in.
    for (const [i, file] of files.entries()) {
      setProgress({ at: i + 1, of: files.length });
      const image = await downscaleImage(file);
      const form = new FormData();
      form.append("file", image, "photo.jpg");
      const result = await addPortfolioImage(form).catch(refused);
      if (result.ok) {
        onAdded({ id: result.id, src: result.url, caption: null, ...(await sizeOf(image)) });
      } else {
        toast(tErr(errorKey(result.error)), { variant: "error" });
      }
    }
    setProgress(null);
    if (picked.length > room) {
      toast(t("photosFull", { max: MAX_PHOTOS }), { variant: "error" });
    }
    // What the profile still lacks, further down, depends on the photos.
    router.refresh();
  }

  const holdsFiles = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");

  return (
    <label
      className={s.add}
      data-alone={alone || undefined}
      data-target={over || undefined}
      aria-busy={progress !== null}
      onDragOver={(e) => {
        if (!holdsFiles(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (!holdsFiles(e)) return;
        e.preventDefault();
        setOver(false);
        void add([...e.dataTransfer.files].filter((file) => file.type.startsWith("image/")));
      }}
    >
      <input
        type="file"
        accept="image/*"
        multiple
        data-testid="profile-portfolio-input"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // The same photos may be picked again.
          e.target.value = "";
          void add(files);
        }}
      />
      <span role="status" className={s.addTitle}>
        {progress ? t("photoUploading", progress) : tOnboarding("addPhotos")}
      </span>
      <span className="text-mute">{t("photosHint")}</span>
    </label>
  );
}
