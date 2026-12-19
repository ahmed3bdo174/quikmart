import { useQuery } from "@tanstack/react-query";
import { siteImagesApi } from "@/api/siteImages.api";

export const siteImagesQueryKey = ["site-images"];

export function useSiteImages(options = {}) {
  return useQuery({
    queryKey: siteImagesQueryKey,
    queryFn: ({ signal }) => siteImagesApi.list({ signal }),
    ...options,
  });
}
