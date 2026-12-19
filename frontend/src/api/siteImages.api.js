import { api, pick } from "./client";

export const siteImagesApi = {
  list: (options) =>
    api.get("/site-images", options).then(pick("siteImages")),
};
