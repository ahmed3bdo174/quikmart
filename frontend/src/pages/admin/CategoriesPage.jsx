// Admin categories page: create/edit form (with parent-category select) plus
// a table of all categories with edit/delete actions.
import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import EmptyState from "@/components/common/EmptyState";
import {
  useAdminCategories,
  useCreateCategory,
  useUpdateCategory,
  useDeleteCategory,
} from "@/features/admin/categories/useAdminCategories";
import { useCategories } from "@/features/catalog/useCatalog";
import { pickList } from "@/lib/utils";

// Blank form template; editingId != null switches the form to update mode
const emptyForm = { name: "", slug: "", description: "", parentId: "", image: "" };

export default function CategoriesPage() {
  const categories = useAdminCategories();
  const allCategories = useCategories();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  const categoryList = pickList(categories.data, "categories", "items");
  // Public category list feeds the parent-category dropdown
  const parentOptions = pickList(allCategories.data, "categories");

  const update = (field) => (e) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    // Build the payload: drop empties, coerce parentId, strip parentId when
    // empty so the backend doesn't try to set a null/invalid parent
    const payload = Object.fromEntries(
      Object.entries(form)
        .filter(([key, v]) => key !== "parentId" || v !== "")
        .map(([key, v]) => [
          key,
          key === "parentId" && v !== "" ? Number(v) || v : v || undefined,
        ])
        .filter(([, v]) => v !== undefined && v !== "")
    );
    if (editingId) {
      updateCategory.mutate(
        { id: editingId, payload },
        { onSuccess: () => reset() }
      );
    } else {
      createCategory.mutate(payload, { onSuccess: () => reset() });
    }
  };

  const reset = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  // Loads a category into the form for editing
  const startEdit = (category) => {
    setEditingId(category.id);
    setForm({
      name: category.name ?? "",
      slug: category.slug ?? "",
      description: category.description ?? "",
      parentId: category.parentId ?? category.parent?.id ?? "",
      image: category.image ?? "",
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>Categories | Admin</title>
      </Helmet>
      <h1 className="text-2xl font-bold">Categories</h1>

      {/* Create/edit form — same card serves both modes */}
      <Card>
        <CardHeader>
          <CardTitle>{editingId ? "Edit category" : "New category"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <Input placeholder="Name *" value={form.name} onChange={update("name")} required />
            <Input placeholder="Slug" value={form.slug} onChange={update("slug")} />
            <Textarea
              placeholder="Description"
              value={form.description}
              onChange={update("description")}
              className="sm:col-span-2"
            />
            <Select value={form.parentId} onChange={update("parentId")} aria-label="Parent category">
              <option value="">No parent</option>
              {/* Parent select excludes the category being edited to prevent
                  self-parenting */}
              {parentOptions
                .filter((c) => c.id !== editingId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
            <Input
              placeholder="Image URL"
              value={form.image}
              onChange={update("image")}
            />
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" size="sm" disabled={createCategory.isPending || updateCategory.isPending}>
                {editingId ? "Save changes" : "Create category"}
              </Button>
              {editingId && (
                <Button type="button" size="sm" variant="ghost" onClick={reset}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {categories.isLoading ? (
        <PageLoader />
      ) : categoryList.length === 0 ? (
        <EmptyState title="No categories" />
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Slug</th>
                <th className="px-4 py-3 font-medium">Parent</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {categoryList.map((category) => (
                <tr key={category.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium">{category.name}</td>
                  <td className="px-4 py-3 text-muted-foreground">{category.slug}</td>
                  <td className="px-4 py-3">{category.parent?.name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => startEdit(category)}>
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        onClick={() => {
                          if (window.confirm(`Delete "${category.name}"?`)) {
                            deleteCategory.mutate(category.id);
                          }
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
