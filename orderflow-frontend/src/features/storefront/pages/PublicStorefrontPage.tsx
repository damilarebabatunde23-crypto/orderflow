import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  History,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NIGERIAN_STATES } from "@/features/onboarding/constants";
import { extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import type {
  CartLineItem,
  CompletedCheckoutOrder,
  PublicProductItem,
  PublicTrackedOrder,
} from "@/types/api";
import {
  fetchPublicStore,
  initPublicPaystackRequest,
  lookupCustomerOrdersRequest,
  submitGuestCheckoutRequest,
  validatePromoCodeRequest,
} from "../api";
import { guestCheckoutSchema, type GuestCheckoutFormValues } from "../schemas";

function loadPersistedCart(slug: string): CartLineItem[] {
  try {
    const raw = localStorage.getItem(`orderflow_ng_cart_${slug}`);
    return raw ? (JSON.parse(raw) as CartLineItem[]) : [];
  } catch {
    return [];
  }
}

export function PublicStorefrontPage() {
  const { slug = "", productSlug } = useParams<{ slug: string; productSlug?: string }>();

  const [search, setSearch] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [sortBy, setSortBy] = useState("featured");
  const [inStockOnly, setInStockOnly] = useState(false);

  const [cart, setCart] = useState<CartLineItem[]>(() => loadPersistedCart(slug));
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedVariations, setSelectedVariations] = useState<Record<string, string>>({});

  // Product detail modal
  const [detailProduct, setDetailProduct] = useState<PublicProductItem | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  // Promo code state
  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discount_amount: number;
  } | null>(null);

  // Guest order history lookup drawer
  const [myOrdersOpen, setMyOrdersOpen] = useState(false);
  const [lookupContact, setLookupContact] = useState("");
  const [foundOrders, setFoundOrders] = useState<PublicTrackedOrder[] | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Completed order state
  const [completedOrder, setCompletedOrder] = useState<CompletedCheckoutOrder | null>(null);
  const [paystackBusy, setPaystackBusy] = useState(false);

  useEffect(() => {
    setCart(loadPersistedCart(slug));
  }, [slug]);

  useEffect(() => {
    if (slug) {
      localStorage.setItem(`orderflow_ng_cart_${slug}`, JSON.stringify(cart));
    }
  }, [slug, cart]);

  const storeQuery = useQuery({
    queryKey: ["public-store", slug, search, categorySlug, sortBy, inStockOnly],
    queryFn: () =>
      fetchPublicStore(slug, {
        search: search || undefined,
        category: categorySlug || undefined,
        sort: sortBy,
        in_stock: inStockOnly,
      }),
    enabled: Boolean(slug),
  });

  useEffect(() => {
    if (productSlug && storeQuery.data?.products?.length) {
      const matched = storeQuery.data.products.find((p) => p.slug === productSlug);
      if (matched) {
        setDetailProduct(matched);
        setActiveImageIdx(0);
      }
    }
  }, [productSlug, storeQuery.data?.products]);

  const storefront = storeQuery.data?.storefront;
  const categories = storeQuery.data?.categories || [];
  const products = storeQuery.data?.products || [];
  const currency = storefront?.currency || "NGN";
  const accent = storefront?.accent_color || "#5B21B6";

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<GuestCheckoutFormValues>({
    resolver: zodResolver(guestCheckoutSchema),
    defaultValues: {
      customer_name: "",
      customer_phone: "",
      customer_email: "",
      fulfillment_type: "DELIVERY",
      delivery_state: "Lagos",
      delivery_city: "",
      delivery_address: "",
      notes: "",
    },
  });

  useEffect(() => {
    if (storefront?.business_state) {
      setValue("delivery_state", storefront.business_state);
    }
  }, [storefront?.business_state, setValue]);

  const fulfillmentType = watch("fulfillment_type");
  const deliveryState = watch("delivery_state");

  const addToCart = (product: PublicProductItem) => {
    const varId = selectedVariations[product.id] || product.variations[0]?.id || null;
    const variation = product.variations.find((v) => v.id === varId) || null;
    const unitPrice = variation ? Number(variation.final_price) : Number(product.effective_price);
    const maxStock = variation ? variation.stock_quantity : product.stock_quantity;
    if (maxStock <= 0) {
      toast.error("This item is currently out of stock.");
      return;
    }

    const key = `${product.id}_${varId || "base"}`;
    setCart((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        const nextQty = Math.min(maxStock, existing.quantity + 1);
        return prev.map((i) => (i.key === key ? { ...i, quantity: nextQty } : i));
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          variationId: varId,
          name: product.name,
          variationLabel: variation ? `${variation.name}: ${variation.option_value}` : "",
          unitPrice,
          maxStock,
          imageUrl: product.primary_image_url,
          quantity: 1,
        },
      ];
    });
    setDetailProduct(null);
    setCompletedOrder(null);
    toast.success(`${product.name} added to cart.`);
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.key === key
            ? { ...item, quantity: Math.min(item.maxStock, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const deliveryFeeEstimate = useMemo(() => {
    if (!storefront || cart.length === 0) return 0;
    const prefs = storefront.delivery_preferences;
    if (fulfillmentType === "PICKUP" && prefs.offers_pickup) return 0;
    if (prefs.free_delivery_threshold > 0 && subtotal >= prefs.free_delivery_threshold) {
      return 0;
    }
    const bizState = (storefront.business_state || "").trim().toLowerCase();
    const destState = (deliveryState || "").trim().toLowerCase();
    if (bizState && destState && bizState !== destState) {
      return prefs.default_interstate_fee;
    }
    return prefs.default_within_city_fee;
  }, [storefront, cart.length, fulfillmentType, deliveryState, subtotal]);

  const promoDiscount = appliedPromo?.discount_amount || 0;
  const taxRate = Number(storefront?.tax_rate || 0);
  const taxableAmount = Math.max(0, subtotal - promoDiscount);
  const estimatedTax = (taxableAmount * taxRate) / 100;
  const estimatedTotal = Math.max(0, taxableAmount + estimatedTax + deliveryFeeEstimate);
  const totalItemsCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  const handleApplyPromo = async () => {
    if (!promoCodeInput.trim()) return;
    try {
      const res = await validatePromoCodeRequest({
        business_slug: slug,
        code: promoCodeInput.trim().toUpperCase(),
        subtotal: subtotal.toFixed(2),
      });
      setAppliedPromo({
        code: res.code,
        discount_amount: Number(res.discount_amount),
      });
      toast.success(`Promo ${res.code} applied!`);
    } catch (err) {
      setAppliedPromo(null);
      toast.error(extractApiError(err, "Promo code is not valid for this cart."));
    }
  };

  const onCheckoutSubmit = async (values: GuestCheckoutFormValues) => {
    if (!cart.length) return;
    try {
      const order = await submitGuestCheckoutRequest(
        slug,
        values,
        cart.map((i) => ({
          product: i.productId,
          variation: i.variationId,
          quantity: i.quantity,
        })),
        appliedPromo?.code
      );
      setCompletedOrder(order);
      setCart([]);
      setAppliedPromo(null);
      setPromoCodeInput("");
      toast.success(`Order ${order.order_number} placed!`);
    } catch (err) {
      toast.error(extractApiError(err, "Checkout failed. Please review your details."));
    }
  };

  const handlePayWithPaystack = async (orderNumber: string) => {
    setPaystackBusy(true);
    try {
      const res = await initPublicPaystackRequest(orderNumber);
      if (res.is_live && res.checkout_url) {
        window.location.href = res.checkout_url;
      } else {
        toast.info(res.message);
      }
    } catch (err) {
      toast.error(extractApiError(err, "Could not start Paystack payment."));
    } finally {
      setPaystackBusy(false);
    }
  };

  const handleShareStore = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: storefront?.business_name || "OrderFlow NG Store",
          text: storefront?.tagline,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(shareUrl);
    toast.success("Storefront link copied to clipboard!");
  };

  const handleLookupOrders = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupContact.trim()) return;
    setLookupLoading(true);
    try {
      const list = await lookupCustomerOrdersRequest(slug, lookupContact.trim());
      setFoundOrders(list);
    } catch (err) {
      toast.error(extractApiError(err, "Could not look up orders."));
    } finally {
      setLookupLoading(false);
    }
  };

  const buildGallery = (p: PublicProductItem): string[] => {
    const list: string[] = [];
    if (p.primary_image_url) list.push(p.primary_image_url);
    for (const img of p.images || []) {
      if (img.url && !list.includes(img.url)) list.push(img.url);
    }
    return list;
  };

  if (storeQuery.isLoading && !storefront) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="space-y-3 text-center">
          <div className="h-10 w-10 rounded-2xl bg-violet-600/20 animate-pulse mx-auto" />
          <p className="text-xs font-medium text-slate-500">Loading online shop...</p>
        </div>
      </div>
    );
  }

  if (storeQuery.isError || !storefront) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-3">
        <Package className="h-10 w-10 text-slate-400" />
        <h1 className="text-xl font-extrabold text-slate-900">Storefront unavailable</h1>
        <p className="text-sm text-slate-500 max-w-sm">
          This store link does not exist or has been temporarily unpublished by the vendor.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col pb-20 sm:pb-0">
      {/* Sticky Mobile-First Store Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <Link to={`/store/${slug}`} className="flex items-center gap-2.5 min-w-0">
            {storefront.business_logo_url ? (
              <img
                src={storefront.business_logo_url}
                alt={storefront.business_name}
                className="h-10 w-10 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div
                style={{ backgroundColor: accent }}
                className="h-10 w-10 rounded-xl text-white font-extrabold text-sm flex items-center justify-center shrink-0"
              >
                {storefront.business_name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <span className="font-extrabold text-sm sm:text-base text-slate-900 truncate block leading-tight">
                {storefront.business_name}
              </span>
              <span className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                {(storefront.business_city || storefront.business_state) && (
                  <>
                    <MapPin className="h-3 w-3 shrink-0" />
                    {[storefront.business_city, storefront.business_state]
                      .filter(Boolean)
                      .join(", ")}
                  </>
                )}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleShareStore}
              title="Share store link"
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
            >
              <Share2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMyOrdersOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">My Orders</span>
            </button>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              style={{ backgroundColor: accent }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs sm:text-sm font-bold shadow-xs hover:opacity-95 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Cart</span>
              {totalItemsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white text-slate-900 text-[11px] font-extrabold">
                  {totalItemsCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Storefront Hero Banner */}
      <section
        style={
          storefront.banner_image_url
            ? {
                backgroundImage: `linear-gradient(to right, rgba(11,19,43,0.86), rgba(11,19,43,0.55)), url(${storefront.banner_image_url})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }
            : { background: `linear-gradient(135deg, #0B132B 0%, ${accent} 100%)` }
        }
        className="text-white"
      >
        <div className="max-w-6xl mx-auto px-4 py-8 sm:py-12 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-white/80 uppercase tracking-wider">
            <span>{storefront.business_category || "Verified Store"}</span>
            {storefront.delivery_preferences?.estimated_delivery_window && (
              <>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <Truck className="h-3.5 w-3.5" />
                  {storefront.delivery_preferences.estimated_delivery_window}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
            {storefront.tagline || storefront.business_name}
          </h1>
          {(storefront.welcome_message || storefront.business_description) && (
            <p className="text-xs sm:text-sm text-white/85 max-w-2xl leading-relaxed">
              {storefront.welcome_message || storefront.business_description}
            </p>
          )}
          {storefront.delivery_preferences?.free_delivery_threshold > 0 && (
            <div className="pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold">
                Free delivery on orders from{" "}
                {formatMoney(storefront.delivery_preferences.free_delivery_threshold, currency)}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Catalogue Filters & Product Grid */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-5">
        <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items in this shop..."
              className="pl-10 bg-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="rounded accent-violet-600"
              />
              In Stock
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold"
            >
              <option value="featured">Featured First</option>
              <option value="newest">Newest Arrivals</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Category Pills */}
        {categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCategorySlug("")}
              style={categorySlug === "" ? { backgroundColor: accent, color: "#fff" } : {}}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                categorySlug === "" ? "" : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              All Products
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategorySlug(cat.slug)}
                style={categorySlug === cat.slug ? { backgroundColor: accent, color: "#fff" } : {}}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  categorySlug === cat.slug
                    ? ""
                    : "bg-white border border-slate-200 text-slate-700"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {/* Low-Bandwidth Mobile-First 2-Col / 3-Col Product Grid */}
        {products.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
            <Package className="h-9 w-9 text-slate-400 mx-auto" />
            <p className="font-bold text-sm">No matching items found</p>
            <p className="text-xs text-slate-500">Try clearing your search or category filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {products.map((product) => {
              const activeVarId =
                selectedVariations[product.id] || product.variations[0]?.id || "";
              const activeVar = product.variations.find((v) => v.id === activeVarId);
              const price = activeVar ? activeVar.final_price : product.effective_price;

              return (
                <div
                  key={product.id}
                  className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col"
                >
                  <div
                    onClick={() => {
                      setDetailProduct(product);
                      setActiveImageIdx(0);
                    }}
                    className="aspect-square bg-slate-100 relative cursor-pointer overflow-hidden"
                  >
                    {product.primary_image_url ? (
                      <img
                        src={product.primary_image_url}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Package className="h-8 w-8" />
                      </div>
                    )}
                    {product.discount_type !== "NONE" && Number(product.discount_value) > 0 && (
                      <span
                        style={{ backgroundColor: accent }}
                        className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-white text-[10px] font-extrabold"
                      >
                        SALE
                      </span>
                    )}
                    {product.is_out_of_stock && (
                      <span className="absolute inset-x-0 bottom-0 bg-slate-900/80 text-white text-[11px] font-bold text-center py-1">
                        Sold Out
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col">
                    <button
                      type="button"
                      onClick={() => {
                        setDetailProduct(product);
                        setActiveImageIdx(0);
                      }}
                      className="text-left font-bold text-xs sm:text-sm text-slate-900 line-clamp-2 hover:underline cursor-pointer"
                    >
                      {product.name}
                    </button>

                    {product.variations.length > 0 && (
                      <select
                        value={activeVarId}
                        onChange={(e) =>
                          setSelectedVariations({
                            ...selectedVariations,
                            [product.id]: e.target.value,
                          })
                        }
                        className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]"
                      >
                        {product.variations.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}: {v.option_value}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="mt-auto pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <span className="text-sm sm:text-base font-extrabold text-slate-900 block leading-tight">
                          {formatMoney(price, currency)}
                        </span>
                        {Number(product.effective_price) < Number(product.base_price) && (
                          <span className="text-[11px] text-slate-400 line-through">
                            {formatMoney(product.base_price, currency)}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={product.is_out_of_stock}
                        onClick={() => addToCart(product)}
                        style={product.is_out_of_stock ? {} : { backgroundColor: accent }}
                        className="px-3 py-1.5 rounded-xl text-white text-xs font-bold disabled:bg-slate-200 disabled:text-slate-400 hover:opacity-95 transition cursor-pointer"
                      >
                        {product.is_out_of_stock ? "Out" : "+ Add"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Mobile Sticky Floating Cart Bar */}
      {totalItemsCount > 0 && !cartOpen && (
        <div className="fixed bottom-3 inset-x-3 z-30 sm:hidden">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            style={{ backgroundColor: accent }}
            className="w-full py-3.5 px-5 rounded-2xl text-white font-bold text-sm shadow-xl flex items-center justify-between"
          >
            <span>View Cart ({totalItemsCount} items)</span>
            <span>{formatMoney(subtotal, currency)} →</span>
          </button>
        </div>
      )}

      <footer className="border-t border-slate-200/80 bg-white py-6 text-center text-xs text-slate-500">
        Powered by <strong className="text-slate-800">OrderFlow NG</strong> •{" "}
        <Link to="/track" className="text-violet-700 font-semibold hover:underline">
          Track an Order
        </Link>
      </footer>

      {/* Product Detail Modal */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl grid grid-cols-1 md:grid-cols-2">
            <div className="bg-slate-100 p-4 space-y-2.5">
              {(() => {
                const gallery = buildGallery(detailProduct);
                const activeUrl = gallery[activeImageIdx] || gallery[0];
                return (
                  <>
                    <div className="aspect-square rounded-xl overflow-hidden bg-white">
                      {activeUrl ? (
                        <img
                          src={activeUrl}
                          alt={detailProduct.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <Package className="h-12 w-12" />
                        </div>
                      )}
                    </div>
                    {gallery.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto">
                        {gallery.map((url, idx) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() => setActiveImageIdx(idx)}
                            className={`h-14 w-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                              idx === activeImageIdx ? "border-violet-600" : "border-transparent"
                            }`}
                          >
                            <img src={url} alt="" className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <div className="p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p style={{ color: accent }} className="text-xs font-bold uppercase">
                      {detailProduct.category_name || "Catalogue"}
                    </p>
                    <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">
                      {detailProduct.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailProduct(null)}
                    className="p-1 text-slate-400 hover:text-slate-800"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="text-2xl font-extrabold text-slate-900">
                  {formatMoney(
                    detailProduct.variations.find(
                      (v) =>
                        v.id ===
                        (selectedVariations[detailProduct.id] || detailProduct.variations[0]?.id)
                    )?.final_price || detailProduct.effective_price,
                    currency
                  )}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                  {detailProduct.description || "Available for immediate order."}
                </p>

                <Badge variant={detailProduct.is_out_of_stock ? "danger" : "success"}>
                  {detailProduct.is_out_of_stock
                    ? "Out of stock"
                    : `${detailProduct.stock_quantity} available`}
                </Badge>

                {detailProduct.variations.length > 0 && (
                  <div className="space-y-1">
                    <Label>Choose Option</Label>
                    <select
                      value={
                        selectedVariations[detailProduct.id] || detailProduct.variations[0].id
                      }
                      onChange={(e) =>
                        setSelectedVariations({
                          ...selectedVariations,
                          [detailProduct.id]: e.target.value,
                        })
                      }
                      className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                    >
                      {detailProduct.variations.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}: {v.option_value} ({formatMoney(v.final_price, currency)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={detailProduct.is_out_of_stock}
                  onClick={() => addToCart(detailProduct)}
                  style={{ backgroundColor: accent }}
                  className="w-full py-3 rounded-xl text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
                >
                  Add to Cart
                </button>
                {storefront.enable_whatsapp_checkout && (
                  <a
                    href={detailProduct.whatsapp_share_url}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Ask / Order on WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Guest "My Orders" Lookup Drawer */}
      {myOrdersOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-md h-full flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-extrabold">My Orders with {storefront.business_name}</h2>
              <button type="button" onClick={() => setMyOrdersOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="p-5 flex-1 overflow-y-auto space-y-4">
              <form onSubmit={handleLookupOrders} className="space-y-2">
                <p className="text-xs text-slate-500">
                  No account required — enter the phone number or email you used at checkout.
                </p>
                <div className="flex gap-2">
                  <Input
                    value={lookupContact}
                    onChange={(e) => setLookupContact(e.target.value)}
                    placeholder="+2348012345678 or email"
                  />
                  <Button type="submit" disabled={lookupLoading}>
                    {lookupLoading ? "..." : "Find"}
                  </Button>
                </div>
              </form>

              {foundOrders && foundOrders.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-8">
                  No orders found for that contact.
                </p>
              )}

              {foundOrders && foundOrders.length > 0 && (
                <div className="space-y-2.5">
                  {foundOrders.map((o) => (
                    <div
                      key={o.order_number}
                      className="p-3.5 rounded-xl border border-slate-200 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs">{o.order_number}</span>
                        <Badge variant="default">{o.status}</Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        {new Date(o.created_at).toLocaleDateString()} •{" "}
                        <strong className="text-slate-900">
                          {formatMoney(o.total_amount, o.currency)}
                        </strong>
                      </p>
                      <Link
                        to={`/track/${o.order_number}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 hover:underline"
                      >
                        Track Delivery &amp; Receipt <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Shopping Cart & Guest Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-md h-full flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-extrabold">Shopping Cart &amp; Checkout</h2>
              <button type="button" onClick={() => setCartOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {completedOrder ? (
                <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
                  <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
                  <h3 className="text-lg font-extrabold text-emerald-950">Order Confirmed!</h3>
                  <p className="text-xs text-emerald-900">
                    Order <strong>{completedOrder.order_number}</strong> has been sent to{" "}
                    <strong>{storefront.business_name}</strong>.
                  </p>
                  <p className="text-base font-extrabold text-slate-900">
                    Total: {formatMoney(completedOrder.total_amount, currency)}
                  </p>

                  <button
                    type="button"
                    disabled={paystackBusy}
                    onClick={() => handlePayWithPaystack(completedOrder.order_number)}
                    className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="h-4 w-4" />
                    {paystackBusy ? "Connecting to Paystack..." : "Pay Online Now with Paystack"}
                  </button>

                  <Link
                    to={`/track/${completedOrder.order_number}`}
                    className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    Track Order &amp; Download PDF Receipt
                  </Link>

                  {storefront.enable_whatsapp_checkout &&
                    completedOrder.whatsapp_confirmation_link && (
                      <a
                        href={completedOrder.whatsapp_confirmation_link}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Send Order Summary on WhatsApp
                      </a>
                    )}
                </div>
              ) : cart.length === 0 ? (
                <div className="py-14 text-center space-y-2">
                  <ShoppingBag className="h-9 w-9 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">Your cart is empty</p>
                  <p className="text-xs text-slate-500">Tap any item in the shop to add it.</p>
                </div>
              ) : (
                <>
                  {/* Line Items */}
                  <div className="space-y-2.5">
                    {cart.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center gap-3 p-3 rounded-xl border border-slate-200"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{item.name}</p>
                          {item.variationLabel && (
                            <p className="text-[11px] text-slate-500">{item.variationLabel}</p>
                          )}
                          <p style={{ color: accent }} className="text-xs font-extrabold mt-0.5">
                            {formatMoney(item.unitPrice, currency)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.key, -1)}
                            className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.key, 1)}
                            className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.key, -item.quantity)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Promo Code */}
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        value={promoCodeInput}
                        onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                        placeholder="Promo code"
                        className="pl-8 h-9 text-xs font-mono uppercase"
                      />
                    </div>
                    <Button type="button" variant="navy" size="sm" onClick={handleApplyPromo}>
                      Apply
                    </Button>
                  </div>

                  {/* Guest Checkout Form */}
                  <form onSubmit={handleSubmit(onCheckoutSubmit)} className="space-y-3" noValidate>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Delivery &amp; Contact Details
                    </p>

                    {/* Fulfillment Toggle */}
                    {storefront.delivery_preferences?.offers_pickup && (
                      <div className="grid grid-cols-2 gap-2">
                        {(["DELIVERY", "PICKUP"] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() =>
                              setValue("fulfillment_type", mode, { shouldValidate: true })
                            }
                            className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                              fulfillmentType === mode
                                ? "border-violet-600 bg-violet-50 text-violet-900"
                                : "border-slate-200 text-slate-600"
                            }`}
                          >
                            {mode === "DELIVERY" ? "Doorstep Delivery" : "Store Pickup (Free)"}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="space-y-1">
                      <Label htmlFor="chk_name">Full Name *</Label>
                      <Input
                        id="chk_name"
                        placeholder="Chioma Nwosu"
                        {...register("customer_name")}
                      />
                      {errors.customer_name && (
                        <p className="text-xs text-rose-600">{errors.customer_name.message}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label htmlFor="chk_phone">Phone / WhatsApp *</Label>
                        <Input
                          id="chk_phone"
                          placeholder="+2348012345678"
                          {...register("customer_phone")}
                        />
                        {errors.customer_phone && (
                          <p className="text-xs text-rose-600">{errors.customer_phone.message}</p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="chk_email">Email (For Receipt)</Label>
                        <Input
                          id="chk_email"
                          type="email"
                          placeholder="chioma@email.com"
                          {...register("customer_email")}
                        />
                      </div>
                    </div>

                    {fulfillmentType === "PICKUP" ? (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                        <strong>Pickup Location:</strong>{" "}
                        {storefront.delivery_preferences.pickup_address ||
                          storefront.business_address ||
                          "Contact seller after placing order"}
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <Label htmlFor="chk_state">State *</Label>
                            <select
                              id="chk_state"
                              {...register("delivery_state")}
                              className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs"
                            >
                              {NIGERIAN_STATES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                            {errors.delivery_state && (
                              <p className="text-xs text-rose-600">
                                {errors.delivery_state.message}
                              </p>
                            )}
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="chk_city">City / Area</Label>
                            <Input
                              id="chk_city"
                              placeholder="Lekki / Ikeja"
                              {...register("delivery_city")}
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label htmlFor="chk_addr">Delivery Street Address &amp; Landmark *</Label>
                          <textarea
                            id="chk_addr"
                            rows={2}
                            placeholder="House 12, Admiralty Way, near Zenith Bank"
                            {...register("delivery_address")}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-violet-600 focus:outline-none"
                          />
                          {errors.delivery_address && (
                            <p className="text-xs text-rose-600">
                              {errors.delivery_address.message}
                            </p>
                          )}
                        </div>
                      </>
                    )}

                    <div className="space-y-1">
                      <Label htmlFor="chk_notes">Order Note (Optional)</Label>
                      <Input
                        id="chk_notes"
                        placeholder="Preferred delivery time or gift note"
                        {...register("notes")}
                      />
                    </div>

                    {/* Order Summary Box */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Subtotal</span>
                        <span>{formatMoney(subtotal, currency)}</span>
                      </div>
                      {appliedPromo && (
                        <div className="flex justify-between text-emerald-700 font-semibold">
                          <span>Promo ({appliedPromo.code})</span>
                          <span>-{formatMoney(appliedPromo.discount_amount, currency)}</span>
                        </div>
                      )}
                      {estimatedTax > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>VAT / Tax ({taxRate}%)</span>
                          <span>{formatMoney(estimatedTax, currency)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-slate-600">
                        <span>
                          {fulfillmentType === "PICKUP"
                            ? "Store Pickup"
                            : `Delivery (${deliveryState || "Standard"})`}
                        </span>
                        <span>
                          {deliveryFeeEstimate === 0
                            ? "FREE"
                            : formatMoney(deliveryFeeEstimate, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1.5 border-t border-slate-200">
                        <span>Total</span>
                        <span>{formatMoney(estimatedTotal, currency)}</span>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting || !storefront.enable_online_checkout}
                      style={{ backgroundColor: accent }}
                      className="w-full py-3.5 rounded-xl text-white font-bold text-sm shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmitting
                        ? "Placing Order..."
                        : `Place Order (${formatMoney(estimatedTotal, currency)})`}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
