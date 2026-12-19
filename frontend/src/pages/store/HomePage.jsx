// Storefront home page: seeded site-image sections, categories, and the newest
// products. Each section handles its own loading/error/empty state.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Seo from "@/components/common/Seo";
import { SITE_NAME, SITE_URL } from "@/utils/seo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { assetUrl } from "@/api/client";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import ProductCard from "@/features/catalog/components/ProductCard";
import { useCategories, useProducts, defaultProductParams } from "@/features/catalog/useCatalog";
import { useSiteImages } from "@/features/site/useSiteImages";
import { usePublicOffers } from "@/features/site/usePublicOffers";
import { pickList } from "@/lib/utils";
import { formatPrice } from "@/utils/formatPrice";
import { responsiveImageProps } from "@/utils/responsiveImage";

const siteImagePath = (path) =>
  typeof path === "string" && path.startsWith("/") && !path.startsWith("//")
    ? path
    : "/products";

const offerText = (offer) => {
  const discount =
    offer.discountType === "percentage"
      ? `${offer.discountValue}% off${
          offer.maxDiscount != null
            ? `, up to ${formatPrice(offer.maxDiscount)}`
            : ""
        }`
      : `${formatPrice(offer.discountValue)} off`;
  const minimum =
    Number(offer.minOrderAmount) > 0
      ? ` on orders over ${formatPrice(offer.minOrderAmount)}`
      : "";
  return `Use code ${offer.code} for ${discount}${minimum}`;
};

export default function HomePage() {
  const categories = useCategories();
  const siteImages = useSiteImages();
  const offers = usePublicOffers();
  // Featured = newest 8 products via the shared catalog hook
  const products = useProducts(defaultProductParams({ limit: 8 }));

  const categoryList = pickList(categories.data, "categories");
  const productList = pickList(products.data, "products", "items");
  const siteImageList = pickList(siteImages.data, "siteImages");
  const offerList = pickList(offers.data, "offers");
  const categoryIcons = new Map(
    siteImageList
      .filter((image) => image.imageType === "category_icon")
      .map((image) => [image.categoryId, image])
  );
  const heroBanners = siteImageList.filter((image) => image.imageType === "hero_banner");
  const featureIcons = siteImageList.filter((image) => image.imageType === "feature_icon");
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);
  const [loadedHeroImage, setLoadedHeroImage] = useState(null);
  const selectedHeroIndex = heroBanners.length
    ? activeHeroIndex % heroBanners.length
    : 0;
  const activeHero = heroBanners[selectedHeroIndex] ?? null;
  const activeHeroImage = activeHero ? assetUrl(activeHero.imageUrl) : null;

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (heroBanners.length < 2 || prefersReducedMotion) return;

    const intervalId = window.setInterval(() => {
      setActiveHeroIndex((index) => (index + 1) % heroBanners.length);
    }, 6500);
    return () => window.clearInterval(intervalId);
  }, [heroBanners.length]);

  return (
    <div className="flex flex-col gap-12">
      {/* Organization + WebSite structured data for search engines */}
      <Seo
        title="QuikMart — Online store"
        path="/"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: SITE_NAME,
            url: SITE_URL,
          },
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: SITE_NAME,
            url: SITE_URL,
          },
        ]}
      />

      <section
        className="relative isolate flex min-h-[26rem] overflow-hidden rounded-3xl bg-muted text-white shadow-sm sm:min-h-[30rem]"
        role="region"
        aria-roledescription="carousel"
        aria-label="QuikMart featured offers"
      >
        {activeHeroImage && (
          <img
            key={activeHero.id}
            src={activeHeroImage}
            {...responsiveImageProps(
              activeHeroImage,
              "(min-width: 1312px) 1280px, 100vw"
            )}
            alt=""
            aria-hidden="true"
            fetchPriority="high"
            decoding="async"
            onLoad={() => setLoadedHeroImage(activeHeroImage)}
            className={`home-hero-background absolute inset-0 size-full object-cover ${
              loadedHeroImage === activeHeroImage ? "opacity-100" : "opacity-0"
            }`}
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/20"
          aria-hidden="true"
        />
        <div className="relative z-10 mx-auto flex min-h-[26rem] w-full max-w-7xl flex-col items-start justify-center gap-6 px-6 py-12 sm:px-12 md:min-h-[30rem]">
          <h1 className="rounded-2xl border border-white/70 bg-white/95 px-5 py-3 text-4xl font-black tracking-tight text-slate-950 shadow-lg sm:text-5xl">
            QuikMart
          </h1>
          <div className="max-w-2xl space-y-2">
            {activeHero?.subtitle && (
              <p className="text-sm font-medium text-white/85 sm:text-base">
                {activeHero.subtitle}
              </p>
            )}
            <h2 className="text-3xl font-bold tracking-tight sm:text-5xl">
              {activeHero?.title ?? "Everything you need, all in one place."}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Button asChild size="lg">
              <Link to={siteImagePath(activeHero?.linkUrl)}>Shop now</Link>
            </Button>
            {heroBanners.length > 1 && (
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2" role="group" aria-label="Select offer">
                  {heroBanners.map((banner, index) => (
                    <button
                      key={banner.id}
                      type="button"
                      aria-label={`Show offer ${banner.title ?? index + 1}`}
                      aria-pressed={index === selectedHeroIndex}
                      onClick={() => setActiveHeroIndex(index)}
                      className={`size-2.5 rounded-full border border-white transition-colors ${
                        index === selectedHeroIndex ? "bg-white" : "bg-white/30"
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {offers.isError && !offers.data ? (
        <ErrorState
          title="Couldn't load current offers"
          description="Current offers are temporarily unavailable."
          onRetry={() => offers.refetch()}
        />
      ) : (
        offerList.length > 0 && (
          <section className="offer-ribbon" aria-label="Current offers">
            <div className="offer-ribbon-viewport">
              <div className="offer-ribbon-track">
                {Array.from({ length: 8 }, (_, copyIndex) => (
                  <div
                    key={copyIndex}
                    className="offer-ribbon-copy"
                    aria-hidden={copyIndex > 0}
                  >
                    {offerList.map((offer) => (
                      <span key={offer.code} className="offer-ribbon-item">
                        <span className="offer-ribbon-marker" aria-hidden="true" />
                        {offerText(offer)}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )
      )}

      {siteImages.isError && (
        <ErrorState
          title="Couldn't load homepage content"
          description="Homepage banners and features are temporarily unavailable."
          onRetry={() => siteImages.refetch()}
        />
      )}

      {featureIcons.length > 0 && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" aria-label="Shopping benefits">
          {featureIcons.map((feature) => (
            <Card key={feature.id}>
              <CardContent className="flex items-center gap-3 p-4">
                {assetUrl(feature.imageUrl) && (
                  <img
                    src={assetUrl(feature.imageUrl)}
                    alt=""
                    className="size-8 shrink-0"
                    loading="lazy"
                  />
                )}
                <div>
                  <p className="text-sm font-semibold">{feature.title}</p>
                  {feature.subtitle && (
                    <p className="text-xs text-muted-foreground">{feature.subtitle}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      )}

      {/* Category tiles link to the filtered product listing */}
      <section>
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl font-bold">Shop by category</h2>
        </div>
        {categories.isLoading ? (
          <PageLoader />
        ) : categories.isError ? (
          <ErrorState onRetry={() => categories.refetch()} />
        ) : categoryList.length === 0 ? (
          <p className="text-sm text-muted-foreground">No categories yet.</p>
        ) : (
          <div className="stagger-children grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {categoryList.map((category) => (
              <Link key={category.id} to={`/categories/${category.slug}`}>
                <Card className="h-full transition-shadow hover:shadow-md">
                  <CardContent className="flex h-full min-h-28 flex-col items-center justify-center gap-3 p-4 text-center text-sm font-medium">
                    {assetUrl(categoryIcons.get(category.id)?.imageUrl) && (
                      <img
                        src={assetUrl(categoryIcons.get(category.id)?.imageUrl)}
                        alt=""
                        className="size-8"
                        loading="lazy"
                      />
                    )}
                    {category.name}
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Featured products grid */}
      <section>
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl font-bold">Featured products</h2>
          <Button variant="ghost" asChild>
            <Link to="/products">View all</Link>
          </Button>
        </div>
        {products.isLoading ? (
          <PageLoader />
        ) : products.isError ? (
          <ErrorState onRetry={() => products.refetch()} />
        ) : productList.length === 0 ? (
          <p className="text-sm text-muted-foreground">No products yet.</p>
        ) : (
          <div className="stagger-children grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {productList.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
