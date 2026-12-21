import React, { useEffect, useState } from "react";
import {
  Copy,
  Edit3,
  ImagePlus,
  MessageCircle,
  Package,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { api, formatCurrency } from "../lib/api";

const EMPTY_FORM = {
  name: "",
  category: "",
  sku: "",
  description: "",
  base_price: "",
  discount_type: "NONE",
  discount_value: "0",
  stock_quantity: "10",
  low_stock_threshold: "5",
  primary_image_url: "",
  is_active: true,
  is_featured: false,
  variations: [],
};

export function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFiles, setImageFiles] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [copiedId, setCopiedId] = useState(null);

  const loadData = async () => {
    const [pRes, cRes] = await Promise.all([
      api.get("/products/", { params: search ? { search } : {} }),
      api.get("/categories/"),
    ]);
    setProducts(pRes.data.results || pRes.data);
    setCategories(cRes.data.results || cRes.data);
  };

  useEffect(() => {
    loadData();
  }, [search]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setImageFiles([]);
    setImagePreviews([]);
    setShowModal(true);
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      category: p.category || "",
      sku: p.sku || "",
      description: p.description || "",
      base_price: String(p.base_price),
      discount_type: p.discount_type || "NONE",
      discount_value: String(p.discount_value || "0"),
      stock_quantity: String(p.stock_quantity),
      low_stock_threshold: String(p.low_stock_threshold),
      primary_image_url: p.primary_image_url || "",
      is_active: p.is_active,
      is_featured: p.is_featured,
      variations: p.variations || [],
    });
    setImageFiles([]);
    setImagePreviews(p.primary_image_url ? [p.primary_image_url] : []);
    setShowModal(true);
  };

  const handleSelectImages = (e) => {
    const files = Array.from(e.target.files || []);
    setImageFiles(files);
    setImagePreviews(files.map((f) => URL.createObjectURL(f)));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const { primary_image_url, ...restForm } = form;
    const payload = {
      ...restForm,
      category: form.category || null,
      base_price: Number(form.base_price),
      discount_value: Number(form.discount_value || 0),
      stock_quantity: Number(form.stock_quantity || 0),
      low_stock_threshold: Number(form.low_stock_threshold || 5),
      variations: form.variations
        .filter((v) => v.name && v.option_value)
        .map((v) => ({
          name: v.name,
          option_value: v.option_value,
          price_adjustment: Number(v.price_adjustment || 0),
          stock_quantity: Number(v.stock_quantity || 0),
        })),
    };

    let saved;
    if (editingId) {
      const { data } = await api.patch(`/products/${editingId}/`, payload);
      saved = data;
    } else {
      const { data } = await api.post("/products/", payload);
      saved = data;
    }

    if (imageFiles.length > 0 && saved?.id) {
      for (let i = 0; i < imageFiles.length; i++) {
        const fd = new FormData();
        fd.append("image", imageFiles[i]);
        fd.append("is_primary", i === 0 ? "true" : "false");
        await api.post(`/products/${saved.id}/upload-image/`, fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }
    }

    setShowModal(false);
    loadData();
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this product?")) return;
    await api.delete(`/products/${id}/`);
    loadData();
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    await api.post("/categories/", { name: newCategoryName.trim() });
    setNewCategoryName("");
    loadData();
  };

  const copyLink = (p) => {
    navigator.clipboard.writeText(p.share_url);
    setCopiedId(p.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products & Inventory</h1>
          <p className="text-sm text-slate-500">
            Manage catalogue items, variations, discounts, stock, and shareable social links.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold shadow-sm shadow-purple-200 transition"
        >
          <Plus className="h-4 w-4" />
          Add Product
        </button>
      </div>

      {/* Search & Quick Category Creator */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name, SKU, or description..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:border-purple-600 outline-none"
          />
        </div>
        <div className="flex gap-2">
          <input
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="New category..."
            className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:border-purple-600 outline-none"
          />
          <button
            onClick={handleAddCategory}
            className="px-3.5 py-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-800 text-sm font-semibold border border-purple-200/70 transition"
          >
            + Category
          </button>
        </div>
      </div>

      {/* Attractive Product Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {products.map((product) => (
          <div
            key={product.id}
            className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs hover:shadow-md hover:border-purple-200 transition flex flex-col"
          >
            <div className="relative h-48 bg-slate-100">
              {product.primary_image_url ? (
                <img
                  src={product.primary_image_url}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400">
                  <Package className="h-10 w-10" />
                </div>
              )}
              {product.discount_type !== "NONE" && Number(product.discount_value) > 0 && (
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-purple-700 text-white text-xs font-semibold shadow-xs">
                  {product.discount_type === "PERCENTAGE"
                    ? `${product.discount_value}% OFF`
                    : `-${formatCurrency(product.discount_value)}`}
                </span>
              )}
              <span
                className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-xs font-semibold ${
                  product.stock_quantity === 0
                    ? "bg-rose-100 text-rose-700"
                    : product.is_low_stock
                    ? "bg-amber-100 text-amber-800"
                    : "bg-white/90 text-slate-700"
                }`}
              >
                {product.stock_quantity} in stock
              </span>
            </div>

            <div className="p-4 flex-1 flex flex-col">
              <div className="flex items-center gap-1.5 text-xs text-purple-700 font-medium mb-1">
                <Tag className="h-3 w-3" />
                <span>{product.category_name || "Uncategorized"}</span>
              </div>
              <h3 className="font-semibold text-slate-900 line-clamp-1">{product.name}</h3>
              <p className="text-xs text-slate-500 mt-1 line-clamp-2 flex-1">
                {product.description || "No description provided."}
              </p>

              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-lg font-bold text-slate-900">
                  {formatCurrency(product.effective_price)}
                </span>
                {Number(product.effective_price) < Number(product.base_price) && (
                  <span className="text-xs text-slate-400 line-through">
                    {formatCurrency(product.base_price)}
                  </span>
                )}
              </div>

              {product.variations?.length > 0 && (
                <p className="text-[11px] text-slate-500 mt-1">
                  {product.variations.length} variation(s) available
                </p>
              )}

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <a
                    href={product.whatsapp_share_url}
                    target="_blank"
                    rel="noreferrer"
                    title="Share to WhatsApp"
                    className="p-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                  <button
                    onClick={() => copyLink(product)}
                    title="Copy Product Link"
                    className="p-2 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 transition text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedId === product.id && <span>Copied</span>}
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEdit(product)}
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(product.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Product Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? "Edit Product" : "Create New Product"}
              </h2>
              <button onClick={() => setShowModal(false)} className="p-1.5 text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Product Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Price *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.base_price}
                    onChange={(e) => setForm({ ...form, base_price: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Discount Type</label>
                  <select
                    value={form.discount_type}
                    onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="NONE">None</option>
                    <option value="PERCENTAGE">% Off</option>
                    <option value="FIXED">Fixed Off</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Discount Value</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.discount_value}
                    onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Stock Qty</label>
                  <input
                    type="number"
                    value={form.stock_quantity}
                    onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Product Photos (Upload from Device)
                </label>
                <label className="flex flex-col items-center justify-center w-full border-2 border-dashed border-purple-200 hover:border-purple-400 rounded-2xl p-4 bg-purple-50/40 cursor-pointer transition">
                  <ImagePlus className="h-6 w-6 text-purple-600 mb-1" />
                  <span className="text-xs font-semibold text-purple-800">
                    Click to upload product photos
                  </span>
                  <span className="text-[11px] text-slate-500 mt-0.5">
                    PNG, JPG, WEBP — select one or multiple images
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleSelectImages}
                    className="hidden"
                  />
                </label>
                {imagePreviews.length > 0 && (
                  <div className="flex gap-2.5 mt-3 overflow-x-auto pb-1">
                    {imagePreviews.map((src, idx) => (
                      <div key={idx} className="relative h-16 w-16 rounded-xl overflow-hidden border border-slate-200 shrink-0">
                        <img src={src} alt="Preview" className="h-full w-full object-cover" />
                        {idx === 0 && (
                          <span className="absolute bottom-0 inset-x-0 bg-purple-700/90 text-white text-[9px] text-center py-0.5 font-semibold">
                            Main
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {/* Variations */}
              <div className="border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 uppercase">Product Variations</span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        variations: [
                          ...form.variations,
                          { name: "Size", option_value: "", price_adjustment: 0, stock_quantity: 5 },
                        ],
                      })
                    }
                    className="text-xs font-semibold text-purple-700 hover:underline"
                  >
                    + Add Variation
                  </button>
                </div>
                <div className="space-y-2">
                  {form.variations.map((v, idx) => (
                    <div key={idx} className="grid grid-cols-4 gap-2">
                      <input
                        placeholder="Type (e.g. Color)"
                        value={v.name}
                        onChange={(e) => {
                          const next = [...form.variations];
                          next[idx].name = e.target.value;
                          setForm({ ...form, variations: next });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                      <input
                        placeholder="Option (e.g. Plum)"
                        value={v.option_value}
                        onChange={(e) => {
                          const next = [...form.variations];
                          next[idx].option_value = e.target.value;
                          setForm({ ...form, variations: next });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="+/- Price"
                        value={v.price_adjustment}
                        onChange={(e) => {
                          const next = [...form.variations];
                          next[idx].price_adjustment = e.target.value;
                          setForm({ ...form, variations: next });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                      <input
                        type="number"
                        placeholder="Stock"
                        value={v.stock_quantity}
                        onChange={(e) => {
                          const next = [...form.variations];
                          next[idx].stock_quantity = e.target.value;
                          setForm({ ...form, variations: next });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold"
                >
                  {editingId ? "Save Changes" : "Create Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
