// Storefront shell wrapping every public/customer page: sticky header with
// nav + search + account/cart buttons, animated cart drawer, mobile menu,
// footer, and the routed <Outlet />. Page transitions are driven by
// keying <main> on location.pathname.
import { useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
} from "react-router-dom";
import { Menu, Search, ShoppingCart, User, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageLoader from "@/components/common/PageLoader";
import ProductSearch from "@/components/common/ProductSearch";
import LazyAuthModal from "@/components/common/LazyAuthModal";
import VariantSelector from "@/components/common/VariantSelector";
import { useAuth } from "@/features/auth/useAuth";
import {
  useCart,
  useUpdateCartItem,
  useRemoveCartItem,
  useAddToCart,
} from "@/features/cart/useCart";
import { useUiStore } from "@/stores/ui.store";
import { pickList } from "@/lib/utils";
import { formatPrice } from "@/utils/formatPrice";
import { LIMITS } from "@/utils/constants";

// Slide-in cart summary drawer. Stays mounted permanently; visibility is a
// CSS transition driven by isCartDrawerOpen, with `inert` keeping the closed
// drawer out of the tab order / accessibility tree.
function CartDrawer() {
  const { isCartDrawerOpen, closeCartDrawer, openCartDrawer, openAuthModal } =
    useUiStore();
  const { user } = useAuth();
  // Cart API requires auth — skip the fetch for guests (avoids a 401 on
  // every drawer open) and show a login prompt instead of an empty cart
  const { data: cart, isLoading } = useCart({
    enabled: isCartDrawerOpen && Boolean(user),
  });
  const items = pickList(cart?.items ?? cart, "items", "lines");
  const total = cart?.total ?? cart?.subtotal ?? null;
  const updateItem = useUpdateCartItem();
  const removeItem = useRemoveCartItem();
  const addToCart = useAddToCart();

  const handleAddVariant = (productId, variantId) => {
    addToCart.mutate({ productId, variantId, quantity: 1 });
  };

  // Drawer stays mounted; CSS transitions handle enter/exit animations
  return (
    <div className="fixed inset-0 z-50" inert={!isCartDrawerOpen}>
      <div
        className={`absolute inset-0 bg-black/50 transition-opacity duration-200 ${
          isCartDrawerOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={closeCartDrawer}
        aria-hidden="true"
      />
      <aside
        className={`absolute right-0 top-0 flex h-full w-full max-w-sm flex-col border-l bg-background shadow-xl transition-transform duration-300 ease-out ${
          isCartDrawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b p-4">
          <h2 className="text-lg font-semibold">Your cart</h2>
          <Button variant="ghost" size="icon" onClick={closeCartDrawer} aria-label="Close cart">
            <X className="size-5" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {isLoading ? (
            <PageLoader />
          ) : !user ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm text-muted-foreground">
                Log in to view your cart.
              </p>
              <Button
                size="sm"
                onClick={() => {
                  closeCartDrawer();
                  // After login, reopen the drawer so the cart is visible
                  openAuthModal(() => openCartDrawer());
                }}
              >
                Log in
              </Button>
            </div>
          ) : items.length === 0 ? (
            // Empty cart message
            <p className="py-10 text-center text-sm text-muted-foreground">
              Your cart is empty.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((item) => {
                const key = item.id ?? item.itemId;
                const name = item.title ?? item.name ?? "Item";
                const image = item.imageUrl ?? item.image ?? item.product?.images?.[0];
                const price = item.unitPrice ?? item.price ?? item.product?.price;
                const lineTotal = item.lineTotal ?? item.total;
                const variantName = item.variantName ?? item.variant?.name;
                const stock = item.stock ?? item.product?.stock;
                const available = item.available ?? true;
                const hasVariants = item.variantId !== null && item.variantId !== undefined;
                
                return (
                  <li key={key} className={`flex items-start gap-3 text-sm ${!available ? "opacity-60" : ""}`}>
                    <Link
                      to={`/products/${item.slug ?? item.product?.slug ?? item.productId ?? ""}`}
                      className="size-12 shrink-0 overflow-hidden rounded-md bg-muted"
                      onClick={closeCartDrawer}
                    >
                      {typeof image === "string" ? (
                        <img src={image} alt={name} className="size-full object-cover" />
                      ) : image?.url ? (
                        <img src={image.url} alt={name} className="size-full object-cover" />
                      ) : (
                        <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
                          No image
                        </div>
                      )}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/products/${item.slug ?? item.product?.slug ?? item.productId ?? ""}`}
                        className="font-medium hover:underline"
                        onClick={closeCartDrawer}
                      >
                        {name}
                      </Link>
                      {variantName && (
                        <p className="text-xs text-muted-foreground">Variant: {variantName}</p>
                      )}
                      {stock != null && (
                        <p className="text-xs text-muted-foreground">
                          {stock} in stock
                        </p>
                      )}
                      {!available && (
                        <p className="text-xs text-destructive font-medium">
                          Unavailable
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {price != null && `${formatPrice(price)} each`}
                      </p>
                      {/* Quantity controls */}
                      <div className="mt-1 flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-6 w-6 p-0 text-xs"
                          onClick={() => {
                            const newQty = Math.max(1, item.quantity - 1);
                            if (newQty !== item.quantity) {
                              updateItem.mutate({ itemId: key, quantity: newQty });
                            }
                          }}
                          disabled={updateItem.isPending || item.quantity <= 1}
                        >
                          −
                        </Button>
                        <span className="w-6 text-center text-xs font-medium">
                          {item.quantity}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-6 w-6 p-0 text-xs"
                          onClick={() => {
                            const newQty = Math.min(LIMITS.MAX_QUANTITY_PER_ITEM, item.quantity + 1);
                            if (newQty !== item.quantity) {
                              updateItem.mutate({ itemId: key, quantity: newQty });
                            }
                          }}
                          disabled={updateItem.isPending || item.quantity >= LIMITS.MAX_QUANTITY_PER_ITEM}
                        >
                          +
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          onClick={() => removeItem.mutate(key)}
                          disabled={removeItem.isPending}
                        >
                          Remove
                        </Button>
                      </div>
                      {/* Variant selector for products with variants */}
                      {hasVariants && item.slug && (
                        <VariantSelector
                          productId={item.productId}
                          productSlug={item.slug}
                          currentVariantId={item.variantId}
                          onAddVariant={handleAddVariant}
                          compact
                        />
                      )}
                    </div>
                    <span className="font-medium">
                      {lineTotal != null ? formatPrice(lineTotal) : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="border-t p-4">
          {total != null && (
            <div className="mb-3 flex justify-between text-sm font-semibold">
              <span>Total</span>
              <span>{formatPrice(total)}</span>
            </div>
          )}
          <Button asChild className="w-full">
            <Link to="/cart" onClick={closeCartDrawer}>
              View cart
            </Link>
          </Button>
        </div>
      </aside>
    </div>
  );
}

export default function StoreLayout() {
  const { user, logout } = useAuth();
  const { data: cart } = useCart({ enabled: Boolean(user) });
  const {
    isMobileMenuOpen,
    setMobileMenuOpen,
    openCartDrawer,
    openAuthModal,
  } = useUiStore();
  const location = useLocation();
  // Mobile search bar: toggled by the header search icon; closes on
  // navigation via render-phase state adjustment (react-hooks lint rule
  // forbids setState inside effects)
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(location.pathname);
  if (location.pathname !== prevPathname) {
    setPrevPathname(location.pathname);
    setIsSearchOpen(false);
  }

  // Total unit count across all cart lines, for the header badge
  const itemCount = pickList(cart?.items ?? cart, "items", "lines").reduce(
    (sum, item) => sum + (item.quantity ?? 0),
    0
  );

  // NavLink class callback: bold/foreground when active, muted otherwise
  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${
      isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
    }`;

  // Language state — English only
  const language = "en";
  const direction = "ltr";

  return (
    <div dir={direction} lang={language} className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b bg-muted/90 backdrop-blur">
        <div className="flex h-18 w-full items-center gap-2 px-2 sm:gap-6 sm:px-4">
          {/* Mobile menu toggle */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileMenuOpen(!isMobileMenuOpen)}
            aria-label="Toggle menu"
          >
            {isMobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
          <Link to="/" className="text-2xl font-bold tracking-tight">
            QuikMart
          </Link>
          {/* Desktop search with live image-results dropdown */}
          <ProductSearch className="hidden max-w-md flex-1 md:block" />
          <div className="ms-auto flex items-center gap-1 sm:gap-6">
            {/* My list and Orders for logged-in users */}
            {user && (
              <>
                <NavLink
                  to="/wishlist"
                  className={navLinkClass}
                  aria-label="My list"
                >
                  My list
                </NavLink>
                <NavLink
                  to="/orders"
                  className={navLinkClass}
                  aria-label="Orders"
                >
                  Orders
                </NavLink>
              </>
            )}
            {/* Language selector removed - English only */}
            {/* Mobile search toggle */}
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => {
                setIsSearchOpen(!isSearchOpen);
                setMobileMenuOpen(false);
              }}
              aria-label={isSearchOpen ? "Close search" : "Search"}
            >
              {isSearchOpen ? <X className="size-5" /> : <Search className="size-5" />}
            </Button>
            {/* Account icon */}
            {user ? (
              <Button variant="ghost" size="icon" asChild aria-label="Account">
                <Link to="/account">
                  <User className="size-5" />
                </Link>
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => openAuthModal()}
                aria-label="Log in or sign up"
              >
                <User className="size-5" />
              </Button>
            )}
            {/* Cart icon */}
            <Button
              variant="ghost"
              size="icon"
              onClick={openCartDrawer}
              aria-label={`Cart, ${itemCount} items`}
            >
              <span className="relative">
                <ShoppingCart className="size-5" />
                {itemCount > 0 && (
                  <span
                    key={itemCount}
                    className="absolute -right-2 -top-2 flex size-4 animate-in items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground zoom-in-50 fade-in duration-200"
                  >
                    {itemCount > 9 ? "9+" : itemCount}
                  </span>
                )}
              </span>
            </Button>
          </div>
        </div>
        {/* Mobile search bar — full-width live search, auto-focused on open */}
        {isSearchOpen && (
          <div className="border-t px-4 py-3 md:hidden">
            <ProductSearch autoFocus />
          </div>
        )}
        {/* Mobile-only nav; authenticated users also get Orders/Wishlist/logout */}
        {isMobileMenuOpen && (
          <nav className="animate-in fade-in slide-in-from-top-1 border-t px-4 py-3 duration-200 md:hidden">
            <div className="flex flex-col gap-3">
              {user ? (
                <>
                  <NavLink to="/wishlist" onClick={() => setMobileMenuOpen(false)} className={navLinkClass}>
                    My list
                  </NavLink>
                  <NavLink to="/orders" onClick={() => setMobileMenuOpen(false)} className={navLinkClass}>
                    Orders
                  </NavLink>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logout.mutate();
                    }}
                    className="text-start text-sm font-medium text-muted-foreground hover:text-foreground"
                  >
                    Log out
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openAuthModal(null, "login");
                    }}
                    className={navLinkClass({ isActive: false })}
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openAuthModal(null, "register");
                    }}
                    className={navLinkClass({ isActive: false })}
                  >
                    Register
                  </button>
                </>
              )}
            </div>
          </nav>
        )}
      </header>

      {/* key on pathname re-mounts <main> so animate-page-enter replays
          on every route change */}
      <main
        className="animate-page-enter mx-auto w-full max-w-7xl flex-1 px-4 py-8"
        key={location.pathname}
      >
        <Outlet />
      </main>

      <footer className="border-t bg-muted py-8">
        <div className="flex w-full flex-col items-start gap-2 px-4 text-start text-sm text-muted-foreground">
          <p className="text-xl font-bold text-foreground">QuikMart</p>
          <Link to="/support" className="underline underline-offset-4 hover:text-foreground">
            Customer service
          </Link>
          <p>
            Phone support:{" "}
            <a
              href="tel:01234343355"
              dir="ltr"
              className="underline underline-offset-4 hover:text-foreground"
            >
              01234343355
            </a>
          </p>
          <p>
            Email support:{" "}
            <a
              href="mailto:owner@quikmart.com"
              dir="ltr"
              className="underline underline-offset-4 hover:text-foreground"
            >
              owner@quikmart.com
            </a>
          </p>
          <p>© {new Date().getFullYear()} QuikMart. All rights reserved.</p>
        </div>
      </footer>

      <LazyAuthModal />
      <CartDrawer />
    </div>
  );
}
