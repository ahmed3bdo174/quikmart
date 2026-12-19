// Reusable <head> manager built on react-helmet-async. Sets the document
// title plus meta description, canonical URL, Open Graph and Twitter Card
// tags. Pass `noindex` for private/thin pages (cart, checkout, account,
// admin) so search engines drop them from results. `jsonLd` accepts an
// object (or array) rendered as a JSON-LD script for structured data.
import { Helmet } from "react-helmet-async";
import {
  SITE_NAME,
  DEFAULT_DESCRIPTION,
  absoluteUrl,
} from "@/utils/seo";

export default function Seo({
  title,
  description = DEFAULT_DESCRIPTION,
  // Site-relative path used for canonical + og:url; defaults to current URL
  path,
  // "product" switches og:type for product detail pages
  type = "website",
  image,
  noindex = false,
  jsonLd,
}) {
  const url = path ? absoluteUrl(path) : undefined;
  // Append the site name unless the title already mentions it
  const fullTitle = title
    ? title.includes(SITE_NAME)
      ? title
      : `${title} | ${SITE_NAME}`
    : SITE_NAME;
  const schemas = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}
      {url && <link rel="canonical" href={url} />}

      {/* Open Graph */}
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content={type} />
      {url && <meta property="og:url" content={url} />}
      {image && <meta property="og:image" content={image} />}

      {/* Twitter Card */}
      <meta name="twitter:card" content={image ? "summary_large_image" : "summary"} />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      {image && <meta name="twitter:image" content={image} />}

      {/* Structured data (Product, Organization, …) */}
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(schema)}
        </script>
      ))}
    </Helmet>
  );
}
