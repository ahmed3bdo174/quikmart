import { api, unwrap } from "./client";

export const supportApi = {
  submit: (payload) => api.post("/support", payload).then(unwrap),
};
