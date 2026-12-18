import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CheckCircle2,
  ExternalLink,
  History,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { api, formatCurrency } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

export function StorefrontPage() {
  const { slug, productSlug } = useParams();
  const [storefront, setStorefront] = useState(null);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [activeCategory, setActiveCategory] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedVariations, setSelectedVariations] = useState({});

  // Product Detail Modal & Gallery
  const [detailProduct, setDetailProduct] = useState(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  // Promo code state
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [promoError, setPromoError] = useState("");

  // Customer Order History Lookup ("My Orders")
  const [myOrdersOpen, setMyOrdersOpen] = useState(false);
  const [lookupContact, setLookupContact] = useState("");
  const [customerOrders, setCustomerOrders] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  const [checkoutForm, setCheckoutForm] = useState({
    customer_name: "",
    customer_phone: "",
    customer_email: "",
    delivery_address: "",
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [paystackNote, setPaystackNote] = useState("");
  const [payingOnline, setPayingOnline] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/storefronts/${slug}/`, {
        params: {
          ...(search ? { search } : {}),
          ...(activeCategory ? { category: activeCategory } : {}),
        },
      })
      .then((res) => {
        setStorefront(res.data.storefront);
        setCategories(res.data.categories);
        setProducts(res.data.products);
        if (productSlug) {
          const found = res.data.products.find((p) => p.slug === productSlug);
          if (found) {
            setDetailProduct(found);
            setActiveImageIdx(0);
          }
        }
        setError("");
      })
      .catch(() => setError("Storefront not found or currently unpublished."))
      .finally(() => setLoading(false));
  }, [slug, search, activeCategory, productSlug]);

  const addToCart = (product) => {
    const varId = selectedVariations[product.id] || product.variations?.[0]?.id || null;
    const variation = product.variations?.find((v) => v.id === varId) || null;
    const price = variation ? Number(variation.final_price) : Number(product.effective_price);
    const key = `${product.id}_${varId || "base"}`;

    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          key,
          product: product.id,
          variation: varId,
          name: product.name,
          variationLabel: variation ? `${variation.name}: ${variation.option_value}` : "",
          price,
          image: product.primary_image_url,
          quantity: 1,
        },
      ];
    });
    setDetailProduct(null);
    setCartOpen(true);
  };

  const updateQty = (key, delta) => {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const promoDiscount = appliedPromo ? Number(appliedPromo.discount_amount || 0) : 0;
  const freeThreshold = Number(storefront?.free_delivery_threshold || 0);
  const deliveryFee =
    cart.length === 0
      ? 0
      : freeThreshold > 0 && subtotal >= freeThreshold
      ? 0
      : Number(storefront?.delivery_fee_flat || 0);
  const grandTotal = Math.max(0, subtotal - promoDiscount + deliveryFee);
  const currency = storefront?.currency || "USD";
  const accent = storefront?.accent_color || "#5B21B6";

  const handleApplyPromo = async () => {
    if (!promoInput.trim()) return;
    setPromoError("");
    try {
      const { data } = await api.post("/promo-codes/validate/", {
        business_slug: slug,
        code: promoInput.trim().toUpperCase(),
        subtotal: subtotal.toFixed(2),
      });
      setAppliedPromo(data);
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(err.response?.data?.detail || "Invalid promo code.");
    }
  };

  const handlePayWithPaystack = async (orderNumber) => {
    setPayingOnline(true);
    setPaystackNote("");
    try {
      const { data } = await api.post("/payments/public-paystack-init/", {
        order_number: orderNumber,
      });
      if (data.is_live && data.checkout_url) {
        window.location.href = data.checkout_url;
      } else {
        setPaystackNote(data.message || "Add PAYSTACK_SECRET_KEY in backend .env to enable live Paystack redirect.");
      }
    } catch (err) {
      setPaystackNote(err.response?.data?.detail || "Could not initialize Paystack payment.");
    } finally {
      setPayingOnline(false);
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!cart.length) return;
    setSubmitting(true);
    try {
      const { data } = await api.post(`/storefronts/${slug}/checkout/`, {
        ...checkoutForm,
        promo_code: appliedPromo?.code || "",
        items: cart.map((item) => ({
          product: item.product,
          variation: item.variation,
          quantity: item.quantity,
        })),
      });
      setCompletedOrder(data);
      setCart([]);
      setAppliedPromo(null);
      setPromoInput("");
    } catch (err) {
      alert(
        err.response?.data?.promo_code ||
          err.response?.data?.detail ||
          "Could not complete checkout."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookupOrders = async (e) => {
    e.preventDefault();
    if (!lookupContact.trim()) return;
    setLookupLoading(true);
    try {
      const { data } = await api.post(`/storefronts/${slug}/my-orders/`, {
        contact: lookupContact.trim(),
      });
      setCustomerOrders(data);
    } catch {
      setCustomerOrders([]);
    } finally {
      setLookupLoading(false);
    }
  };

  const getProductGallery = (p) => {
    const urls = [];
    if (p.primary_image_url) urls.push(p.primary_image_url);
    for (const img of p.images || []) {
      if (img.url && !urls.includes(img.url)) urls.push(img.url);
    }
    return urls;
  };

  if (loading && !storefront) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center text-slate-500">
        Loading storefront...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold text-slate-900">{error}</h1>
        <Link to="/login" className="mt-4 text-sm font-semibold text-purple-700 hover:underline">
          Return to OrderFlow
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white flex flex-col">
      {/* Sticky Storefront Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {storefront.business_logo_url ? (
              <img
                src={storefront.business_logo_url}
                alt={storefront.business_name}
                className="h-9 w-9 rounded-xl object-cover shrink-0 border border-slate-200"
              />
            ) : (
              <div
                style={{ backgroundColor: accent }}
                className="h-9 w-9 rounded-xl text-white font-bold flex items-center justify-center shrink-0"
              >
                {storefront.business_name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <Link to={`/store/${slug}`} className="font-bold text-slate-900 truncate block">
                {storefront.business_name}
              </Link>
              <p className="text-xs text-slate-500 truncate">{storefront.tagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setMyOrdersOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition"
            >
              <History className="h-4 w-4" />
              <span className="hidden sm:inline">My Orders</span>
            </button>
            <button
              onClick={() => setCartOpen(true)}
              style={{ backgroundColor: accent }}
              className="relative inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-semibold shadow-sm hover:opacity-95 transition"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Cart</span>
              {cart.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white text-slate-900 text-xs font-bold">
                  {cart.reduce((a, b) => a + b.quantity, 0)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Banner (supports custom banner image & accent color) */}
      <section
        style={
          storefront.banner_image_url
            ? {
                backgroundImage: `linear-gradient(to right, rgba(15,23,42,0.82), rgba(15,23,42,0.5)), url(${storefront.banner_image_url})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }
            : { background: `linear-gradient(135deg, ${accent}, #312e81)` }
        }
        className="text-white"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/80">
            Official Online Catalogue
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold mt-2">{storefront.business_name}</h1>
          <p className="text-white/90 mt-2 max-w-2xl text-sm sm:text-base">
            {storefront.welcome_message || storefront.business_description}
          </p>
          {freeThreshold > 0 && (
            <div className="mt-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-medium">
              Free delivery on orders over {formatCurrency(freeThreshold, currency)}
            </div>
          )}
        </div>
      </section>

      {/* Search & Categories */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-purple-600 outline-none"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setActiveCategory("")}
              style={activeCategory === "" ? { backgroundColor: accent, color: "#fff" } : {}}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                activeCategory === "" ? "" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              All Items
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.slug)}
                style={activeCategory === cat.slug ? { backgroundColor: accent, color: "#fff" } : {}}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                  activeCategory === cat.slug ? "" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {products.map((product) => {
            const activeVarId = selectedVariations[product.id] || product.variations?.[0]?.id || "";
            const activeVar = product.variations?.find((v) => v.id === activeVarId);
            const displayPrice = activeVar ? activeVar.final_price : product.effective_price;
            const outOfStock = product.stock_quantity <= 0;

            return (
              <div
                key={product.id}
                className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs hover:shadow-lg transition flex flex-col"
              >
                <div
                  onClick={() => {
                    setDetailProduct(product);
                    setActiveImageIdx(0);
                  }}
                  className="h-56 bg-slate-100 relative cursor-pointer group"
                >
                  {product.primary_image_url ? (
                    <img
                      src={product.primary_image_url}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <Package className="h-10 w-10" />
                    </div>
                  )}
                  {product.discount_type !== "NONE" && Number(product.discount_value) > 0 && (
                    <span
                      style={{ backgroundColor: accent }}
                      className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-white text-xs font-bold"
                    >
                      SALE
                    </span>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <p style={{ color: accent }} className="text-xs font-semibold">
                    {product.category_name || "Featured"}
                  </p>
                  <button
                    onClick={() => {
                      setDetailProduct(product);
                      setActiveImageIdx(0);
                    }}
                    className="text-left text-base font-bold text-slate-900 mt-0.5 hover:underline"
                  >
                    {product.name}
                  </button>
                  <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 flex-1">
                    {product.description}
                  </p>

                  {product.variations?.length > 0 && (
                    <div className="mt-3">
                      <select
                        value={activeVarId}
                        onChange={(e) =>
                          setSelectedVariations({ ...selectedVariations, [product.id]: e.target.value })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50"
                      >
                        {product.variations.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}: {v.option_value} ({formatCurrency(v.final_price, currency)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-lg font-bold text-slate-900">
                        {formatCurrency(displayPrice, currency)}
                      </span>
                      {Number(product.effective_price) < Number(product.base_price) && (
                        <span className="ml-2 text-xs text-slate-400 line-through">
                          {formatCurrency(product.base_price, currency)}
                        </span>
                      )}
                    </div>
                    <button
                      disabled={outOfStock}
                      onClick={() => addToCart(product)}
                      style={outOfStock ? {} : { backgroundColor: accent }}
                      className="px-4 py-2 rounded-xl disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold hover:opacity-95 transition"
                    >
                      {outOfStock ? "Out of Stock" : "Add to Cart"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <footer className="border-t border-slate-100 py-6 text-center text-xs text-slate-400">
        Powered by <span className="font-semibold text-purple-700">OrderFlow</span> •{" "}
        <Link to="/track" className="hover:underline">
          Track an Order
        </Link>{" "}
        •{" "}
        <Link to="/login" className="hover:underline">
          Seller Login
        </Link>
      </footer>

      {/* Product Detail + Multi-Image Gallery Modal */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl grid grid-cols-1 md:grid-cols-2">
            <div className="bg-slate-100 p-4 flex flex-col gap-3">
              {(() => {
                const gallery = getProductGallery(detailProduct);
                const mainImg = gallery[activeImageIdx] || gallery[0];
                return (
                  <>
                    <div className="aspect-square rounded-xl overflow-hidden bg-white">
                      {mainImg ? (
                        <img src={mainImg} alt={detailProduct.name} className="w-full h-full object-cover" />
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
                            onClick={() => setActiveImageIdx(idx)}
                            className={`h-14 w-14 rounded-lg overflow-hidden border-2 shrink-0 ${
                              idx === activeImageIdx ? "border-purple-700" : "border-transparent"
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

            <div className="p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p style={{ color: accent }} className="text-xs font-semibold uppercase">
                      {detailProduct.category_name || "Featured"}
                    </p>
                    <h2 className="text-xl font-bold text-slate-900 mt-0.5">{detailProduct.name}</h2>
                  </div>
                  <button onClick={() => setDetailProduct(null)} className="p-1 text-slate-400 hover:text-slate-700">
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-slate-900">
                    {formatCurrency(detailProduct.effective_price, currency)}
                  </span>
                  {Number(detailProduct.effective_price) < Number(detailProduct.base_price) && (
                    <span className="text-sm text-slate-400 line-through">
                      {formatCurrency(detailProduct.base_price, currency)}
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">
                  {detailProduct.description || "No description provided."}
                </p>

                <p className="text-xs font-medium text-slate-500">
                  Availability:{" "}
                  <span className={detailProduct.stock_quantity > 0 ? "text-emerald-700" : "text-rose-600"}>
                    {detailProduct.stock_quantity > 0
                      ? `${detailProduct.stock_quantity} in stock`
                      : "Out of stock"}
                  </span>
                </p>

                {detailProduct.variations?.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Select Option
                    </label>
                    <select
                      value={selectedVariations[detailProduct.id] || detailProduct.variations[0].id}
                      onChange={(e) =>
                        setSelectedVariations({
                          ...selectedVariations,
                          [detailProduct.id]: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-slate-50"
                    >
                      {detailProduct.variations.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}: {v.option_value} ({formatCurrency(v.final_price, currency)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100">
                <button
                  disabled={detailProduct.stock_quantity <= 0}
                  onClick={() => addToCart(detailProduct)}
                  style={{ backgroundColor: accent }}
                  className="w-full py-3 rounded-xl text-white text-sm font-semibold hover:opacity-95 disabled:opacity-50"
                >
                  Add to Cart
                </button>
                {storefront.enable_whatsapp_checkout && storefront.whatsapp_number && (
                  <a
                    href={`https://wa.me/${storefront.whatsapp_number.replace(/\D/g, "")}?text=${encodeURIComponent(
                      `Hi ${storefront.business_name}! I'd like to buy *${detailProduct.name}* (${formatCurrency(
                        detailProduct.effective_price,
                        currency
                      )}). Is it available?`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Buy Now via WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer "My Orders" Lookup Drawer */}
      {myOrdersOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-md h-full flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">My Order History</h2>
              <button onClick={() => setMyOrdersOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="p-6 flex-1 overflow-y-auto space-y-5">
              <form onSubmit={handleLookupOrders} className="space-y-2">
                <p className="text-xs text-slate-500">
                  Enter the phone number or email you used at checkout to see your orders with{" "}
                  <strong>{storefront.business_name}</strong>.
                </p>
                <div className="flex gap-2">
                  <input
                    required
                    value={lookupContact}
                    onChange={(e) => setLookupContact(e.target.value)}
                    placeholder="Phone or email..."
                    className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                  <button
                    type="submit"
                    style={{ backgroundColor: accent }}
                    className="px-4 py-2 rounded-xl text-white text-xs font-semibold"
                  >
                    {lookupLoading ? "..." : "Find"}
                  </button>
                </div>
              </form>

              {customerOrders && customerOrders.length === 0 && (
                <p className="text-sm text-slate-500 text-center py-8">
                  No orders found for that phone or email.
                </p>
              )}

              {customerOrders && customerOrders.length > 0 && (
                <div className="space-y-3">
                  {customerOrders.map((o) => (
                    <div key={o.order_number} className="p-4 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 text-sm">{o.order_number}</span>
                        <StatusBadge value={o.status} />
                      </div>
                      <p className="text-xs text-slate-500">
                        {new Date(o.created_at).toLocaleDateString()} • {o.items?.length} item(s) •{" "}
                        <strong className="text-slate-800">
                          {formatCurrency(o.total_amount, o.currency)}
                        </strong>
                      </p>
                      <Link
                        to={`/track/${o.order_number}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700 hover:underline"
                      >
                        Track & Download Receipt <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-md h-full flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Your Shopping Cart</h2>
              <button onClick={() => setCartOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {completedOrder ? (
                <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
                  <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
                  <h3 className="text-lg font-bold text-emerald-900">Order Placed!</h3>
                  <p className="text-sm text-emerald-800">
                    Order <strong>{completedOrder.order_number}</strong> has been received by{" "}
                    {storefront.business_name}.
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    Total: {formatCurrency(completedOrder.total_amount, currency)}
                  </p>
                  <button
                    type="button"
                    disabled={payingOnline}
                    onClick={() => handlePayWithPaystack(completedOrder.order_number)}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold shadow-xs transition"
                  >
                    {payingOnline ? "Opening Paystack..." : "Pay Online with Paystack"}
                  </button>
                  {paystackNote && (
                    <p className="text-xs text-sky-900 bg-sky-50 border border-sky-200 rounded-xl p-2.5">
                      {paystackNote}
                    </p>
                  )}
                  <Link
                    to={`/track/${completedOrder.order_number}`}
                    className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
                  >
                    Track Order & Download Receipt
                  </Link>
                  {storefront.enable_whatsapp_checkout && completedOrder.whatsapp_confirmation_link && (
                    <a
                      href={completedOrder.whatsapp_confirmation_link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Send Order Summary on WhatsApp
                    </a>
                  )}
                  <button
                    onClick={() => {
                      setCompletedOrder(null);
                      setCartOpen(false);
                    }}
                    className="text-xs font-semibold text-purple-700 hover:underline"
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-12">Your cart is empty.</p>
              ) : (
                <>
                  <div className="space-y-3">
                    {cart.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center gap-3 p-3 rounded-xl border border-slate-200"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                          {item.variationLabel && (
                            <p className="text-xs text-slate-500">{item.variationLabel}</p>
                          )}
                          <p style={{ color: accent }} className="text-xs font-semibold mt-0.5">
                            {formatCurrency(item.price, currency)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => updateQty(item.key, -1)}
                            className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold">{item.quantity}</span>
                          <button
                            onClick={() => updateQty(item.key, 1)}
                            className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => updateQty(item.key, -item.quantity)}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Promo Code Input */}
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                          placeholder="Promo code (e.g. IG10)"
                          className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-mono uppercase"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                      >
                        Apply
                      </button>
                    </div>
                    {promoError && <p className="text-xs text-rose-600">{promoError}</p>}
                    {appliedPromo && (
                      <p className="text-xs text-emerald-700 font-medium">
                        Code <strong>{appliedPromo.code}</strong> applied (-
                        {formatCurrency(appliedPromo.discount_amount, currency)})
                      </p>
                    )}
                  </div>

                  {/* Totals */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5 text-sm">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal</span>
                      <span>{formatCurrency(subtotal, currency)}</span>
                    </div>
                    {promoDiscount > 0 && (
                      <div className="flex justify-between text-emerald-700 font-medium">
                        <span>Promo ({appliedPromo.code})</span>
                        <span>-{formatCurrency(promoDiscount, currency)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-600">
                      <span>Delivery</span>
                      <span>{deliveryFee === 0 ? "FREE" : formatCurrency(deliveryFee, currency)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
                      <span>Total</span>
                      <span>{formatCurrency(grandTotal, currency)}</span>
                    </div>
                  </div>

                  {/* Checkout Form */}
                  <form onSubmit={handleCheckout} className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-700 uppercase">Customer Checkout</h3>
                    <input
                      required
                      placeholder="Full Name *"
                      value={checkoutForm.customer_name}
                      onChange={(e) =>
                        setCheckoutForm({ ...checkoutForm, customer_name: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                    <input
                      required
                      placeholder="Phone / WhatsApp Number *"
                      value={checkoutForm.customer_phone}
                      onChange={(e) =>
                        setCheckoutForm({ ...checkoutForm, customer_phone: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                    <input
                      type="email"
                      placeholder="Email (Optional)"
                      value={checkoutForm.customer_email}
                      onChange={(e) =>
                        setCheckoutForm({ ...checkoutForm, customer_email: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                    <textarea
                      required
                      rows={2}
                      placeholder="Delivery Address *"
                      value={checkoutForm.delivery_address}
                      onChange={(e) =>
                        setCheckoutForm({ ...checkoutForm, delivery_address: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      style={{ backgroundColor: accent }}
                      className="w-full py-3 rounded-xl text-white font-semibold text-sm shadow-sm hover:opacity-95 transition"
                    >
                      {submitting
                        ? "Placing Order..."
                        : `Place Order (${formatCurrency(grandTotal, currency)})`}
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
