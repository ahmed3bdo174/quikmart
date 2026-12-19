// Variant selector for adding a different variant of a product to cart.
// Fetches product variants on mount and shows only in-stock options.
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { productsApi } from "@/api/products.api";

export default function VariantSelector({
  productId,
  productSlug,
  currentVariantId,
  onAddVariant,
  compact = false,
}) {
  const [variants, setVariants] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState("");

  // Fetch variants on mount
  useEffect(() => {
    const fetchVariants = async () => {
      setLoading(true);
      try {
        const product = await productsApi.getBySlug(productSlug);
        setVariants(product.variants || []);
      } catch {
        // Silently fail - dropdown will be empty
      } finally {
        setLoading(false);
      }
    };
    fetchVariants();
  }, [productSlug]);

  const handleAddVariant = () => {
    if (!selectedVariant) return;
    onAddVariant(productId, selectedVariant);
    setSelectedVariant("");
  };

  const sizeClass = compact ? "h-6 w-32 text-xs" : "h-8 w-40 text-xs";
  const buttonClass = compact ? "h-6 px-2 text-xs" : "h-8 text-xs";

  return (
    <div className={`flex items-center gap-2 ${compact ? "mt-1" : "mt-2"}`}>
      <Select
        value={selectedVariant}
        onChange={(e) => setSelectedVariant(e.target.value)}
        className={sizeClass}
      >
        <option value="">{loading ? "Loading..." : "Add variant"}</option>
        {variants?.filter(v => v.id !== currentVariantId && (v.stock ?? 0) > 0).map((v) => (
          <option key={v.id} value={v.id}>
            {v.name} ({v.stock} left)
          </option>
        ))}
      </Select>
      <Button
        size="sm"
        variant="outline"
        className={buttonClass}
        onClick={handleAddVariant}
        disabled={!selectedVariant}
      >
        Add
      </Button>
    </div>
  );
}
