import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  Check,
  Copy,
  Edit3,
  FolderPlus,
  ImagePlus,
  MessageCircle,
  Package,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import type { ProductImageItem, ProductItem } from "@/types/api";
import {
  archiveProductRequest,
  createCategoryRequest,
  createProductRequest,
  deleteCategoryRequest,
  deleteProductImageRequest,
  deleteProductRequest,
  fetchCategories,
  fetchProducts,
  restoreProductRequest,
  setPrimaryProductImageRequest,
  updateProductRequest,
  uploadProductImageRequest,
} from "../api";
import { productFormSchema, type ProductFormValues } from "../schemas";

type StatusTab = "ALL" | "ACTIVE" | "DRAFT" | "ARCHIVED" | "FEATURED";

const DEFAULT_VALUES: ProductFormValues = {
  name: "",
  category: "",
  sku: "",
  description: "",
  base_price: 0,
  cost_price: 0,
  discount_type: "NONE",
  discount_value: 0,
  stock_quantity: 10,
  low_stock_threshold: 5,
  status: "ACTIVE",
  is_featured: false,
  variations: [],
};

export function ProductsPage() {
  const { activeBusiness, can } = useAuth();
  const canManage = can("products.manage");
  const currency = activeBusiness?.currency || "NGN";
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [tab, setTab] = useState<StatusTab>("ALL");
  const [showCategoriesModal, setShowCategoriesModal] = useState(false);
  const [newCatName, setNewCatName] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [existingImages, setExistingImages] = useState<ProductImageItem[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [newPreviews, setNewPreviews] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["categories", activeBusiness?.id],
    queryFn: fetchCategories,
  });

  const productsQuery = useQuery({
    queryKey: ["products", activeBusiness?.id, search, categoryFilter, tab],
    queryFn: () =>
      fetchProducts({
        search: search || undefined,
        category: categoryFilter || undefined,
        status: tab === "ACTIVE" || tab === "DRAFT" || tab === "ARCHIVED" ? tab : undefined,
        is_featured: tab === "FEATURED" ? true : undefined,
      }),
  });

  const {
    register,
    control,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const { fields: variationFields, append, remove } = useFieldArray({
    control,
    name: "variations",
  });

  const watchedPrice = Number(watch("base_price") || 0);
  const watchedCost = Number(watch("cost_price") || 0);
  const watchedDiscType = watch("discount_type");
  const watchedDiscVal = Number(watch("discount_value") || 0);

  const effectivePreviewPrice = (() => {
    if (watchedDiscType === "PERCENTAGE" && watchedDiscVal > 0) {
      return Math.max(0, watchedPrice * (1 - Math.min(100, watchedDiscVal) / 100));
    }
    if (watchedDiscType === "FIXED" && watchedDiscVal > 0) {
      return Math.max(0, watchedPrice - watchedDiscVal);
    }
    return watchedPrice;
  })();
  const unitProfitPreview = effectivePreviewPrice - watchedCost;
  const marginPreviewPct =
    effectivePreviewPrice > 0 ? ((unitProfitPreview / effectivePreviewPrice) * 100).toFixed(1) : "0.0";

  const invalidateCatalog = () => {
    void queryClient.invalidateQueries({ queryKey: ["products"] });
    void queryClient.invalidateQueries({ queryKey: ["categories"] });
    void queryClient.invalidateQueries({ queryKey: ["inventory-summary"] });
    void queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setExistingImages([]);
    setNewFiles([]);
    setNewPreviews([]);
    reset(DEFAULT_VALUES);
    setModalOpen(true);
  };

  const openEditModal = (p: ProductItem) => {
    setEditingProduct(p);
    setExistingImages(p.images || []);
    setNewFiles([]);
    setNewPreviews([]);
    reset({
      name: p.name,
      category: p.category || "",
      sku: p.sku || "",
      description: p.description || "",
      base_price: Number(p.base_price),
      cost_price: Number(p.cost_price || 0),
      discount_type: p.discount_type,
      discount_value: Number(p.discount_value || 0),
      stock_quantity: p.stock_quantity,
      low_stock_threshold: p.low_stock_threshold,
      status: p.status || "ACTIVE",
      is_featured: p.is_featured,
      variations: (p.variations || []).map((v) => ({
        id: v.id,
        name: v.name,
        option_value: v.option_value,
        sku: v.sku || "",
        price_adjustment: Number(v.price_adjustment || 0),
        cost_price:
          v.cost_price === null || v.cost_price === undefined ? "" : Number(v.cost_price),
        stock_quantity: v.stock_quantity,
      })),
    });
    setModalOpen(true);
  };

  const onSaveProduct = async (values: ProductFormValues) => {
    try {
      const saved = editingProduct
        ? await updateProductRequest(editingProduct.id, values)
        : await createProductRequest(values);

      if (newFiles.length > 0) {
        const hasPrimaryAlready = existingImages.some((img) => img.is_primary);
        for (let i = 0; i < newFiles.length; i++) {
          await uploadProductImageRequest(
            saved.id,
            newFiles[i],
            !hasPrimaryAlready && i === 0
          );
        }
      }

      invalidateCatalog();
      setModalOpen(false);
      toast.success(editingProduct ? "Product updated." : "Product created!");
    } catch (err) {
      toast.error(extractApiError(err, "Could not save product."));
    }
  };

  const archiveMutation = useMutation({
    mutationFn: (p: ProductItem) =>
      p.status === "ARCHIVED" ? restoreProductRequest(p.id) : archiveProductRequest(p.id),
    onSuccess: (updated) => {
      invalidateCatalog();
      toast.success(
        updated.status === "ARCHIVED" ? "Product archived." : "Product restored to active."
      );
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteProductRequest(id),
    onSuccess: () => {
      invalidateCatalog();
      toast.success("Product deleted.");
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    try {
      await createCategoryRequest({ name: newCatName.trim() });
      setNewCatName("");
      invalidateCatalog();
      toast.success("Category created.");
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Products &amp; Catalogue</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage products, selling prices, purchase costs (COGS), variations, and multi-photo
            galleries.
          </p>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCategoriesModal(true)}
            >
              <FolderPlus className="h-4 w-4" />
              Categories ({categoriesQuery.data?.length || 0})
            </Button>
            <Button type="button" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Add Product
            </Button>
          </div>
        )}
      </div>

      {/* Search, Category Filter & Status Tabs */}
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1 max-w-2xl">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name, SKU, or description..."
              className="pl-10"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="">All Categories</option>
            {(categoriesQuery.data || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.product_count})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "ACTIVE", "DRAFT", "ARCHIVED", "FEATURED"] as StatusTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                tab === t
                  ? "bg-violet-600 text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-violet-400"
              }`}
            >
              {t.charAt(0) + t.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      {productsQuery.isLoading ? (
        <p className="text-sm text-slate-500">Loading catalogue...</p>
      ) : !productsQuery.data?.length ? (
        <Card className="p-12 text-center space-y-3">
          <Package className="h-10 w-10 text-violet-500 mx-auto" />
          <h3 className="text-base font-bold">No products found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Add your first product with photos, selling price, purchase cost, and stock quantity to
            publish on your online storefront.
          </p>
          {canManage && (
            <Button type="button" onClick={openCreateModal}>
              <Plus className="h-4 w-4" /> Create First Product
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {productsQuery.data.map((product) => (
            <Card
              key={product.id}
              className="overflow-hidden flex flex-col hover:border-violet-400 transition"
            >
              <div className="relative h-48 bg-slate-100 dark:bg-slate-800">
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

                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  {product.status !== "ACTIVE" && (
                    <Badge variant="navy">{product.status}</Badge>
                  )}
                  {product.is_featured && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold">
                      <Star className="h-3 w-3 fill-current" /> Featured
                    </span>
                  )}
                </div>

                <span
                  className={`absolute top-3 right-3 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    product.is_out_of_stock
                      ? "bg-rose-600 text-white"
                      : product.is_low_stock
                      ? "bg-amber-400 text-slate-950"
                      : "bg-slate-900/80 text-white"
                  }`}
                >
                  {product.is_out_of_stock
                    ? "Out of stock"
                    : `${product.stock_quantity} in stock`}
                </span>
              </div>

              <div className="p-4 flex-1 flex flex-col">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                  <span className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-400 font-semibold truncate">
                    <Tag className="h-3 w-3" />
                    {product.category_name || "Uncategorized"}
                  </span>
                  {product.sku && <span className="font-mono text-[11px]">{product.sku}</span>}
                </div>

                <h3 className="font-bold text-sm line-clamp-1">{product.name}</h3>

                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="text-lg font-extrabold">
                    {formatMoney(product.effective_price, currency)}
                  </span>
                  {Number(product.effective_price) < Number(product.base_price) && (
                    <span className="text-xs text-slate-400 line-through">
                      {formatMoney(product.base_price, currency)}
                    </span>
                  )}
                </div>

                {/* COGS & Margin Pill */}
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Cost: {formatMoney(product.cost_price, currency)}</span>
                  <span
                    className={`font-semibold ${
                      Number(product.unit_profit) >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {product.profit_margin_pct}% margin
                  </span>
                </div>

                {product.variations?.length > 0 && (
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    {product.variations.length} variation(s)
                  </p>
                )}

                <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    <a
                      href={product.whatsapp_share_url}
                      target="_blank"
                      rel="noreferrer"
                      title="Share on WhatsApp"
                      className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:opacity-80 transition"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(product.share_url);
                        setCopiedId(product.id);
                        setTimeout(() => setCopiedId(null), 1600);
                      }}
                      title="Copy product storefront link"
                      className="p-2 rounded-lg bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === product.id ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        title="Edit product"
                        className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => archiveMutation.mutate(product)}
                        title={product.status === "ARCHIVED" ? "Restore product" : "Archive product"}
                        className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        {product.status === "ARCHIVED" ? (
                          <ArchiveRestore className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Permanently delete "${product.name}"?`)) {
                            deleteMutation.mutate(product.id);
                          }
                        }}
                        title="Delete product"
                        className="p-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Categories Modal */}
      {showCategoriesModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Product Categories</h2>
              <button type="button" onClick={() => setShowCategoriesModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="flex gap-2">
              <Input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New category name (e.g. Ankara Sets)"
              />
              <Button type="button" onClick={handleAddCategory}>
                Add
              </Button>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {(categoriesQuery.data || []).map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-semibold">{c.name}</span>
                    <span className="ml-2 text-xs text-slate-500">({c.product_count} active)</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCategoryRequest(c.id);
                      invalidateCatalog();
                    }}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Create / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <Card className="w-full max-w-3xl max-h-[92vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-lg font-extrabold">
                {editingProduct ? `Edit ${editingProduct.name}` : "Add New Product"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSubmit(onSaveProduct)} className="space-y-5" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <Label htmlFor="p_name">Product Name *</Label>
                  <Input id="p_name" placeholder="e.g. Silk Bubu Gown" {...register("name")} />
                  {errors.name && <p className="text-xs text-rose-600">{errors.name.message}</p>}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="p_sku">SKU Code</Label>
                  <Input id="p_sku" placeholder="LF-GWN-001" {...register("sku")} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="p_cat">Category</Label>
                  <select
                    id="p_cat"
                    {...register("category")}
                    className="flex h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="">Uncategorized</option>
                    {(categoriesQuery.data || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="p_status">Availability Status</Label>
                  <select
                    id="p_status"
                    {...register("status")}
                    className="flex h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="ACTIVE">Active (Visible on Storefront)</option>
                    <option value="DRAFT">Draft (Hidden)</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      {...register("is_featured")}
                      className="h-4 w-4 rounded accent-violet-600"
                    />
                    Mark as Featured Product
                  </label>
                </div>
              </div>

              {/* Selling Price, Cost Price (COGS), Discount & Live Profit Preview */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="p_price">Selling Price ({currency}) *</Label>
                    <Input
                      id="p_price"
                      type="number"
                      step="0.01"
                      {...register("base_price")}
                    />
                    {errors.base_price && (
                      <p className="text-xs text-rose-600">{errors.base_price.message}</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="p_cost">Purchase Cost ({currency})</Label>
                    <Input
                      id="p_cost"
                      type="number"
                      step="0.01"
                      {...register("cost_price")}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="p_dtype">Discount</Label>
                    <select
                      id="p_dtype"
                      {...register("discount_type")}
                      className="flex h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm"
                    >
                      <option value="NONE">No Discount</option>
                      <option value="PERCENTAGE">% Percentage</option>
                      <option value="FIXED">Fixed Amount</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="p_dval">Discount Value</Label>
                    <Input
                      id="p_dval"
                      type="number"
                      step="0.01"
                      {...register("discount_value")}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between text-xs pt-1">
                  <span className="text-slate-500">
                    Final Selling Price:{" "}
                    <strong className="text-slate-900 dark:text-white">
                      {formatMoney(effectivePreviewPrice, currency)}
                    </strong>
                  </span>
                  <span
                    className={`font-bold ${
                      unitProfitPreview >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    Est. Unit Profit: {formatMoney(unitProfitPreview, currency)} ({marginPreviewPct}
                    % margin)
                  </span>
                </div>
              </div>

              {/* Stock & Low-Stock Threshold */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="p_stock">Stock Quantity</Label>
                  <Input id="p_stock" type="number" min={0} {...register("stock_quantity")} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="p_low">Low-Stock Alert Threshold</Label>
                  <Input id="p_low" type="number" min={0} {...register("low_stock_threshold")} />
                </div>
              </div>

              {/* Multi-Image Device Upload & Existing Gallery */}
              <div className="space-y-2">
                <Label>Product Photos (Upload from Device)</Label>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-violet-300 dark:border-violet-800 rounded-2xl p-4 bg-violet-50/40 dark:bg-violet-950/20 cursor-pointer hover:border-violet-500 transition">
                  <ImagePlus className="h-5 w-5 text-violet-600 mb-1" />
                  <span className="text-xs font-semibold text-violet-800 dark:text-violet-300">
                    Click to select one or multiple photos
                  </span>
                  <span className="text-[11px] text-slate-500">PNG, JPG, WEBP up to 5 MB each</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      setNewFiles(files);
                      setNewPreviews(files.map((f) => URL.createObjectURL(f)));
                    }}
                  />
                </label>

                {(existingImages.length > 0 || newPreviews.length > 0) && (
                  <div className="flex gap-2.5 overflow-x-auto pt-1">
                    {existingImages.map((img) => (
                      <div
                        key={img.id}
                        className="relative h-20 w-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 group"
                      >
                        <img src={img.url} alt="" className="h-full w-full object-cover" />
                        {img.is_primary ? (
                          <span className="absolute bottom-0 inset-x-0 bg-violet-600 text-white text-[9px] font-bold text-center py-0.5">
                            Primary
                          </span>
                        ) : (
                          editingProduct && (
                            <button
                              type="button"
                              onClick={async () => {
                                await setPrimaryProductImageRequest(editingProduct.id, img.id);
                                setExistingImages((prev) =>
                                  prev.map((i) => ({ ...i, is_primary: i.id === img.id }))
                                );
                                invalidateCatalog();
                              }}
                              className="absolute bottom-0 inset-x-0 bg-slate-900/80 text-white text-[9px] text-center py-0.5 opacity-0 group-hover:opacity-100 cursor-pointer"
                            >
                              Set Main
                            </button>
                          )
                        )}
                        {editingProduct && (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteProductImageRequest(editingProduct.id, img.id);
                              setExistingImages((prev) => prev.filter((i) => i.id !== img.id));
                              invalidateCatalog();
                            }}
                            className="absolute top-1 right-1 h-5 w-5 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px] cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    {newPreviews.map((src, idx) => (
                      <div
                        key={src}
                        className="relative h-20 w-20 rounded-xl overflow-hidden border-2 border-emerald-500 shrink-0"
                      >
                        <img src={src} alt="New upload" className="h-full w-full object-cover" />
                        <span className="absolute bottom-0 inset-x-0 bg-emerald-600 text-white text-[9px] font-bold text-center py-0.5">
                          New #{idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <Label htmlFor="p_desc">Product Description</Label>
                <textarea
                  id="p_desc"
                  rows={3}
                  {...register("description")}
                  placeholder="Fabric details, sizing guide, scent notes, or warranty..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm focus:border-violet-600 focus:outline-none"
                />
              </div>

              {/* Product Variations */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <Label>Product Variations (Size, Color, Volume)</Label>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      append({
                        name: "Size",
                        option_value: "",
                        sku: "",
                        price_adjustment: 0,
                        cost_price: "",
                        stock_quantity: 5,
                      })
                    }
                  >
                    + Add Variation
                  </Button>
                </div>

                {variationFields.map((field, index) => (
                  <div
                    key={field.id}
                    className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center"
                  >
                    <Input
                      placeholder="Type (Size)"
                      {...register(`variations.${index}.name`)}
                    />
                    <Input
                      placeholder="Value (XL)"
                      {...register(`variations.${index}.option_value`)}
                    />
                    <Input placeholder="SKU" {...register(`variations.${index}.sku`)} />
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="+/- Price"
                      {...register(`variations.${index}.price_adjustment`)}
                    />
                    <Input
                      type="number"
                      min={0}
                      placeholder="Stock"
                      {...register(`variations.${index}.stock_quantity`)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => remove(index)}
                      className="text-rose-600"
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? "Saving..."
                    : editingProduct
                    ? "Save Product Changes"
                    : "Create Product"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
