const RESPONSIVE_IMAGE_WIDTHS = [320, 480, 640, 800, 960, 1280, 1600];

export function responsiveImageProps(src, sizes) {
  if (typeof src !== "string" || !src.startsWith("https://images.unsplash.com/")) {
    return {};
  }

  const sourceUrl = new URL(src);
  const sourceWidth = Number(sourceUrl.searchParams.get("w"));
  if (!Number.isInteger(sourceWidth) || sourceWidth <= 0) return {};

  const widths = [
    ...new Set([
      ...RESPONSIVE_IMAGE_WIDTHS.filter((width) => width < sourceWidth),
      sourceWidth,
    ]),
  ].sort((a, b) => a - b);

  return {
    srcSet: widths
      .map((width) => {
        const candidateUrl = new URL(sourceUrl);
        candidateUrl.searchParams.set("w", String(width));
        return `${candidateUrl.toString()} ${width}w`;
      })
      .join(", "),
    sizes,
  };
}
