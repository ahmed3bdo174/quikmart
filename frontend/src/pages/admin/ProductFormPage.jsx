// Admin product form: create/edit product details, plus (edit mode only)
// image management (upload, set primary, delete) and variant CRUD.
// Variants are staged locally and diffed on "Save variants".
import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Plus, Trash2, Upload, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import PageLoader from "@/components/common/PageLoader";
import {
  useAdminProduct,
  useCreateProduct,
  useUpdateProduct,
  useAddVariant,
  useUpdateVariant,
  useRemoveVariant,
  useUploadProductImages,
  useSetPrimaryImage,
  useRemoveProductImage,
} from "@/features/admin/products/useAdminProducts";
import { useCategories } from "@/features/catalog/useCatalog";
import { pickList } from "@/lib/utils";
import { assetUrl } from "@/api/client";
import { LIMITS } from "@/utils/constants";

// Blank variant row for newly added variants
const emptyVariant = { name: "", sku: "", price: "", stock: "", isActive: true };

// "" / null -> undefined so empty optional numbers aren't sent as 0
const toNumber = (v) => (v === "" || v == null ? undefined : Number(v));

// Seeds the details form from an existing product (or blanks for create)
const initialForm = (product) => ({
  name: product?.name ?? "",
  slug: product?.slug ?? "",
  sku: product?.sku ?? "",
  stock: product?.stock ?? "",
  description: product?.description ?? "",
  shortDescription: product?.shortDescription ?? "",
  price: product?.price ?? "",
  comparePrice: product?.comparePrice ?? "",
  categoryId: product?.categoryId ?? product?.category?.id ?? "",
  isActive: product ? product.isActive !== false : true,
});

// Seeds the editable variant list from the product's saved variants
const initialVariants = (product) =>
  pickList(product?.variants, "variants").map((v) => ({
    id: v.id,
    name: v.name ?? "",
    sku: v.sku ?? "",
    price: v.price ?? "",
    stock: v.stock ?? "",
    isActive: v.isActive !== false,
  }));

// The actual form. Used for both create (/admin/products/new) and edit
// (/admin/products/:slug) — images/variants only appear in edit mode since
// they require a persisted product id.
function ProductForm({ product, isEdit }) {
  const navigate = useNavigate();
  const categories = useCategories();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const addVariant = useAddVariant();
  const updateVariant = useUpdateVariant();
  const removeVariant = useRemoveVariant();
  const uploadImages = useUploadProductImages();
  const setPrimaryImage = useSetPrimaryImage();
  const removeImage = useRemoveProductImage();
  const fileInputRef = useRef(null);

  // Form state seeds once from the loaded product; `key` on <ProductForm>
  // remounts it when switching between products
  const [form, setForm] = useState(() => initialForm(product));
  // Variants are edited locally then synced via saveVariants() diff
  const [variants, setVariants] = useState(() => initialVariants(product));

  const categoryList = pickList(categories.data, "categories");
  const images = pickList(product?.images, "images");
  const productVariants = pickList(product?.variants, "variants");
  // Variant products manage SKU/stock per variant — the product-level
  // fields are hidden and must not be sent (backend rejects stock > 0)
  const hasVariants = productVariants.length > 0;

  const update = (field) => (e) =>
    // isActive is a checkbox (checked); other fields use e.target.value
    setForm((f) => ({
      ...f,
      [field]: field === "isActive" ? e.target.checked : e.target.value,
    }));

  // Builds the API payload: coerces numbers, drops empty/undefined fields
  const buildPayload = () =>
    Object.fromEntries(
      Object.entries({
        name: form.name,
        slug: form.slug || undefined,
        sku: form.sku || undefined,
        // Product-level stock only applies to non-variant products
        stock: hasVariants ? undefined : toNumber(form.stock),
        description: form.description || undefined,
        shortDescription: form.shortDescription || undefined,
        price: toNumber(form.price),
        comparePrice: toNumber(form.comparePrice),
        categoryId: form.categoryId
          ? Number(form.categoryId) || form.categoryId
          : undefined,
        isActive: form.isActive,
      }).filter(([, v]) => v !== undefined && v !== "")
    );

  // Create navigates to the new product's edit page (enables images/variants
  // immediately); update returns to the list
  const submit = (e) => {
    e.preventDefault();
    const payload = buildPayload();
    if (isEdit) {
      updateProduct.mutate(
        { id: product.id, payload },
        { onSuccess: () => navigate("/admin/products") }
      );
    } else {
      createProduct.mutate(payload, {
        onSuccess: (created) => {
          if (created?.id) {
            navigate(`/admin/products/${created.slug ?? created.id}`, {
              replace: true,
            });
          } else {
            navigate("/admin/products");
          }
        },
      });
    }
  };

  const updateVariantField = (index, field, value) =>
    setVariants((vs) =>
      vs.map((v, i) => (i === index ? { ...v, [field]: value } : v))
    );

  // Diffs the local variant list against the server's:
  // - rows with id -> update, rows without -> create
  // - server variants missing locally -> delete
  const saveVariants = () => {
    if (!product?.id) return;
    const localIds = new Set(variants.filter((v) => v.id).map((v) => v.id));

    variants.forEach((variant) => {
      const payload = {
        name: variant.name || undefined,
        sku: variant.sku || undefined,
        price: toNumber(variant.price),
        stock: toNumber(variant.stock),
        isActive: variant.isActive,
      };
      if (variant.id) {
        updateVariant.mutate({ productId: product.id, variantId: variant.id, payload });
      } else {
        addVariant.mutate({ productId: product.id, payload });
      }
    });

    productVariants
      .filter((v) => !localIds.has(v.id))
      .forEach((v) => removeVariant.mutate({ productId: product.id, variantId: v.id }));
  };

  // File input handler: caps selection at MAX_IMAGES_PER_UPLOAD, uploads the
  // batch, then resets the input so the same files can be re-picked
  const handleFiles = (e) => {
    const files = Array.from(e.target.files ?? []).slice(
      0,
      LIMITS.MAX_IMAGES_PER_UPLOAD
    );
    if (!files.length || !product?.id) return;
    uploadImages.mutate({ productId: product.id, files });
    e.target.value = "";
  };

  const isPending =
    createProduct.isPending ||
    updateProduct.isPending ||
    addVariant.isPending ||
    updateVariant.isPending;

  return (
    <div className="flex flex-col gap-6">
      {/* Details form — submit button lives inside so Enter works */}
      <form onSubmit={submit}>
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label className="text-sm font-medium" htmlFor="name">
                Name *
              </label>
              <Input id="name" value={form.name} onChange={update("name")} required />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="slug">
                Slug
              </label>
              <Input
                id="slug"
                value={form.slug}
                onChange={update("slug")}
                placeholder="auto-generated if empty"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="category">
                Category *
              </label>
              <Select
                id="category"
                value={form.categoryId}
                onChange={update("categoryId")}
                required
              >
                <option value="" disabled>
                  Select a category
                </option>
                {categoryList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="price">
                Price *
              </label>
              <Input
                id="price"
                type="number"
                step="0.01"
                min="0"
                value={form.price}
                onChange={update("price")}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="comparePrice">
                Compare-at price
              </label>
              <Input
                id="comparePrice"
                type="number"
                step="0.01"
                min="0"
                value={form.comparePrice}
                onChange={update("comparePrice")}
              />
            </div>
            {/* SKU + stock are product-level fields — only for products
                without variants (variant stock lives on each variant row) */}
            {!hasVariants && (
              <>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium" htmlFor="sku">
                    SKU {!isEdit && "*"}
                  </label>
                  <Input
                    id="sku"
                    value={form.sku}
                    onChange={update("sku")}
                    placeholder="e.g. TSHIRT-BLK-M"
                    required={!hasVariants && !isEdit}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium" htmlFor="stock">
                    Stock {!isEdit && "*"}
                  </label>
                  <Input
                    id="stock"
                    type="number"
                    min="0"
                    step="1"
                    value={form.stock}
                    onChange={update("stock")}
                    required={!hasVariants && !isEdit}
                  />
                </div>
              </>
            )}
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label className="text-sm font-medium" htmlFor="shortDescription">
                Short description
              </label>
              <Input
                id="shortDescription"
                value={form.shortDescription}
                onChange={update("shortDescription")}
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label className="text-sm font-medium" htmlFor="description">
                Description
              </label>
              <Textarea
                id="description"
                value={form.description}
                onChange={update("description")}
              />
            </div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={update("isActive")}
              />
              Active (visible in store)
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={isPending}>
                {isPending ? "Saving…" : isEdit ? "Save changes" : "Create product"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      {/* Edit-only sections: images + variants need a persisted product */}
      {isEdit && product && (
        <>
          {/* Image manager: hidden file input + thumbnail grid with
              hover actions (make primary / remove) */}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Images</CardTitle>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={LIMITS.ALLOWED_IMAGE_TYPES.join(",")}
                  multiple
                  className="hidden"
                  onChange={handleFiles}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadImages.isPending}
                >
                  <Upload className="size-4" /> Upload images
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {images.length === 0 ? (
                <p className="text-sm text-muted-foreground">No images yet.</p>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {images.map((image) => {
                    const url = assetUrl(
                      image.url ??
                        image.path ??
                        (typeof image === "string" ? image : null)
                    );
                    const isPrimary = image.isPrimary || image.primary;
                    return (
                      <div
                        key={image.id}
                        className="group relative size-24 overflow-hidden rounded-lg border bg-muted"
                      >
                        {url && (
                          <img src={url} alt="" className="size-full object-cover" />
                        )}
                        {isPrimary && (
                          <Badge className="absolute left-1 top-1 gap-1 px-1.5 py-0.5 text-[10px]">
                            <Star className="size-3 fill-current" /> Primary
                          </Badge>
                        )}
                        <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-black/60 p-1 opacity-0 transition-opacity group-hover:opacity-100">
                          {!isPrimary && (
                            <button
                              type="button"
                              className="text-xs text-white underline"
                              onClick={() =>
                                setPrimaryImage.mutate({
                                  productId: product.id,
                                  imageId: image.id,
                                })
                              }
                            >
                              Make primary
                            </button>
                          )}
                          <button
                            type="button"
                            className="text-xs text-red-300 underline"
                            onClick={() =>
                              removeImage.mutate({
                                productId: product.id,
                                imageId: image.id,
                              })
                            }
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Variant editor: staged rows + explicit "Save variants" that
              diffs against the server */}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Variants</CardTitle>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setVariants((vs) => [...vs, { ...emptyVariant }])
                }
              >
                <Plus className="size-4" /> Add variant
              </Button>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {variants.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No variants — the product sells at the base price.
                </p>
              )}
              {variants.map((variant, index) => (
                <div
                  key={variant.id ?? `new-${index}`}
                  className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_1fr_1fr_auto] sm:items-end"
                >
                  <Input
                    placeholder="Name"
                    value={variant.name}
                    onChange={(e) =>
                      updateVariantField(index, "name", e.target.value)
                    }
                  />
                  <Input
                    placeholder="SKU"
                    value={variant.sku}
                    onChange={(e) =>
                      updateVariantField(index, "sku", e.target.value)
                    }
                  />
                  <Input
                    placeholder="Price"
                    type="number"
                    step="0.01"
                    value={variant.price}
                    onChange={(e) =>
                      updateVariantField(index, "price", e.target.value)
                    }
                  />
                  <Input
                    placeholder="Stock"
                    type="number"
                    value={variant.stock}
                    onChange={(e) =>
                      updateVariantField(index, "stock", e.target.value)
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove variant"
                    onClick={() =>
                      setVariants((vs) => vs.filter((_, i) => i !== index))
                    }
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
              {variants.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={saveVariants}
                  disabled={
                    addVariant.isPending ||
                    updateVariant.isPending ||
                    removeVariant.isPending
                  }
                >
                  Save variants
                </Button>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {!isEdit && (
        <p className="text-sm text-muted-foreground">
          Create the product first, then add images and variants on the edit
          page.
        </p>
      )}
    </div>
  );
}

// Page wrapper: resolves create vs edit mode from the :slug param, loads
// the product for edit, and renders loading/error/not-found states before
// mounting the form.
export default function ProductFormPage() {
  const { slug } = useParams();
  const isEdit = Boolean(slug);
  const product = useAdminProduct(slug, { enabled: isEdit });

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>{isEdit ? "Edit product" : "New product"} | Admin</title>
      </Helmet>

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">
          {isEdit ? "Edit product" : "New product"}
        </h1>
        <Button variant="ghost" asChild>
          <Link to="/admin/products">← Back to products</Link>
        </Button>
      </div>

      {isEdit && product.isLoading ? (
        <PageLoader />
      ) : isEdit && product.isError ? (
        <p className="text-destructive">
          {product.error?.message ?? "Failed to load product"}
        </p>
      ) : isEdit && !product.data ? (
        <p className="text-muted-foreground">Product not found.</p>
      ) : (
        <ProductForm
          // key forces a remount (fresh form state) when the product changes
          key={isEdit ? product.data.id : "new"}
          product={product.data ?? null}
          isEdit={isEdit}
        />
      )}
    </div>
  );
}
