// Route tree for the whole app. Store pages live under StoreLayout at "/";
// admin pages live under /admin behind AdminRoute guards. Every page is
// lazy-loaded via `page()` so each becomes its own chunk.
import { createBrowserRouter } from "react-router-dom";
import StoreLayout from "@/components/layout/StoreLayout";
import ProtectedRoute from "@/routes/ProtectedRoute";
import AdminRoute from "@/routes/AdminRoute";
import { PageLoader, RouteError } from "./routeFallbacks";
// Converts a dynamic import() into a React Router lazy route module:
// the loader returns { Component } which Router renders after the chunk loads
const page = (loader) => async () => {
  const module = await loader();
  return { Component: module.default };
};
export const router = createBrowserRouter([
  {
    // Storefront shell: header, footer, cart drawer, mobile menu
    path: "/",
    element: <StoreLayout />,
    HydrateFallback: PageLoader,
    errorElement: <RouteError />,
    children: [
      { index: true, lazy: page(() => import("@/pages/store/HomePage")) },
      {
        path: "products",
        lazy: page(() => import("@/pages/store/ProductListPage")),
      },
      {
        path: "categories/:slug",
        lazy: page(() => import("@/pages/store/ProductListPage")),
      },
      {
        path: "products/:slug",
        lazy: page(() => import("@/pages/store/ProductDetailsPage")),
      },
      { path: "cart", lazy: page(() => import("@/pages/store/CartPage")) },
      {
        path: "support",
        lazy: page(() => import("@/pages/store/SupportPage")),
      },
      { path: "login", lazy: page(() => import("@/pages/store/LoginPage")) },
      {
        path: "forgot-password",
        lazy: page(() => import("@/pages/store/ForgotPasswordPage")),
      },
      {
        path: "register",
        lazy: page(() => import("@/pages/store/RegisterPage")),
      },
      {
        // Customer-only pages: checkout, orders, wishlist, account
        element: <ProtectedRoute />,
        children: [
          {
            path: "checkout",
            lazy: page(() => import("@/pages/store/CheckoutPage")),
          },
          {
            path: "orders",
            lazy: page(() => import("@/pages/store/OrdersPage")),
          },
          {
            path: "orders/:id",
            lazy: page(() => import("@/pages/store/OrderDetailsPage")),
          },
          {
            path: "wishlist",
            lazy: page(() => import("@/pages/store/WishlistPage")),
          },
          {
            path: "account",
            lazy: page(() => import("@/pages/store/AccountPage")),
          },
        ],
      },
      { path: "*", lazy: page(() => import("@/pages/store/NotFoundPage")) },
    ],
  },
  {
    // Admin area: AdminRoute checks auth + admin role; nested AdminRoute
    // wrappers gate each section by permission (products/orders/coupons/users)
    path: "/admin",
    element: <AdminRoute />,
    HydrateFallback: PageLoader,
    errorElement: <RouteError />,
    children: [
      {
        lazy: page(() => import("@/components/layout/AdminLayout")),
        children: [
          {
            index: true,
            lazy: page(() => import("@/pages/admin/DashboardPage")),
          },
          {
            element: <AdminRoute permission="products.manage" />,
            children: [
              {
                path: "products",
                lazy: page(() => import("@/pages/admin/ProductsPage")),
              },
              {
                path: "products/new",
                lazy: page(() => import("@/pages/admin/ProductFormPage")),
              },
              {
                path: "products/:slug",
                lazy: page(() => import("@/pages/admin/ProductFormPage")),
              },
              {
                path: "categories",
                lazy: page(() => import("@/pages/admin/CategoriesPage")),
              },
            ],
          },
          {
            element: <AdminRoute permission="orders.manage" />,
            children: [
              {
                path: "orders",
                lazy: page(() => import("@/pages/admin/OrdersPage")),
              },
              {
                path: "orders/:id",
                lazy: page(() => import("@/pages/admin/OrderDetailsPage")),
              },
              {
                path: "shipments",
                lazy: page(() => import("@/pages/admin/ShipmentsPage")),
              },
            ],
          },
          {
            element: <AdminRoute permission="coupons.manage" />,
            children: [
              {
                path: "coupons",
                lazy: page(() => import("@/pages/admin/CouponsPage")),
              },
            ],
          },
          {
            element: <AdminRoute permission="users.manage" />,
            children: [
              {
                path: "users",
                lazy: page(() => import("@/pages/admin/UsersPage")),
              },
              {
                path: "users/:id",
                lazy: page(() => import("@/pages/admin/UserDetailsPage")),
              },
            ],
          },
          {
            path: "permissions",
            lazy: page(() => import("@/pages/admin/PermissionsPage")),
          },
          {
            path: "settings",
            lazy: page(() => import("@/pages/admin/SettingsPage")),
          },
          {
            path: "*",
            lazy: page(() => import("@/pages/store/NotFoundPage")),
          },
        ],
      },
    ],
  },
]);