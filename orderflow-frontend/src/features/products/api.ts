import { apiClient } from "@/lib/apiClient";
import type {
  CategoryItem,
  InventorySummary,
  PaginatedResponse,
  ProductImageItem,
  ProductItem,
  StockMovementItem,
} from "@/types/api";
import type { CategoryFormValues, ProductFormValues } from "./schemas";

function unwrapList<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results;
}

export async function fetchCategories(): Promise<CategoryItem[]> {
  const { data } = await apiClient.get<PaginatedResponse<CategoryItem> | CategoryItem[]>(
    "/categories/"
  );
  return unwrapList(data);
}

export async function createCategoryRequest(values: CategoryFormValues): Promise<CategoryItem> {
  const { data } = await apiClient.post<CategoryItem>("/categories/", values);
  return data;
}

export async function deleteCategoryRequest(id: string): Promise<void> {
  await apiClient.delete(`/categories/${id}/`);
}

export interface ProductQueryParams {
  search?: string;
  category?: string;
  status?: string;
  is_featured?: boolean;
}

export async function fetchProducts(params: ProductQueryParams = {}): Promise<ProductItem[]> {
  const clean: Record<string, string | boolean> = {};
  if (params.search) clean.search = params.search;
  if (params.category) clean.category = params.category;
  if (params.status) clean.status = params.status;
  if (params.is_featured !== undefined) clean.is_featured = params.is_featured;

  const { data } = await apiClient.get<PaginatedResponse<ProductItem> | ProductItem[]>(
    "/products/",
    { params: clean }
  );
  return unwrapList(data);
}

function normalizeProductPayload(values: ProductFormValues) {
  return {
    name: values.name,
    category: values.category || null,
    sku: values.sku || "",
    description: values.description || "",
    base_price: values.base_price,
    cost_price: values.cost_price,
    discount_type: values.discount_type,
    discount_value: values.discount_value,
    stock_quantity: values.stock_quantity,
    low_stock_threshold: values.low_stock_threshold,
    status: values.status,
    is_featured: values.is_featured,
    variations: (values.variations || []).map((v) => ({
      ...(v.id ? { id: v.id } : {}),
      name: v.name,
      option_value: v.option_value,
      sku: v.sku || "",
      price_adjustment: Number(v.price_adjustment || 0),
      cost_price:
        v.cost_price === "" || v.cost_price === undefined || v.cost_price === null
          ? null
          : Number(v.cost_price),
      stock_quantity: Number(v.stock_quantity || 0),
    })),
  };
}

export async function createProductRequest(values: ProductFormValues): Promise<ProductItem> {
  const { data } = await apiClient.post<ProductItem>(
    "/products/",
    normalizeProductPayload(values)
  );
  return data;
}

export async function updateProductRequest(
  id: string,
  values: ProductFormValues
): Promise<ProductItem> {
  const { data } = await apiClient.patch<ProductItem>(
    `/products/${id}/`,
    normalizeProductPayload(values)
  );
  return data;
}

export async function deleteProductRequest(id: string): Promise<void> {
  await apiClient.delete(`/products/${id}/`);
}

export async function archiveProductRequest(id: string): Promise<ProductItem> {
  const { data } = await apiClient.post<ProductItem>(`/products/${id}/archive/`);
  return data;
}

export async function restoreProductRequest(id: string): Promise<ProductItem> {
  const { data } = await apiClient.post<ProductItem>(`/products/${id}/restore/`);
  return data;
}

export async function uploadProductImageRequest(
  productId: string,
  file: File,
  isPrimary: boolean
): Promise<ProductImageItem> {
  const fd = new FormData();
  fd.append("image", file);
  fd.append("is_primary", isPrimary ? "true" : "false");
  const { data } = await apiClient.post<ProductImageItem>(
    `/products/${productId}/upload-image/`,
    fd,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return data;
}

export async function setPrimaryProductImageRequest(
  productId: string,
  imageId: string
): Promise<ProductImageItem> {
  const { data } = await apiClient.patch<ProductImageItem>(
    `/products/${productId}/images/${imageId}/`
  );
  return data;
}

export async function deleteProductImageRequest(
  productId: string,
  imageId: string
): Promise<void> {
  await apiClient.delete(`/products/${productId}/images/${imageId}/`);
}

export async function fetchInventorySummary(): Promise<InventorySummary> {
  const { data } = await apiClient.get<InventorySummary>("/products/inventory-summary/");
  return data;
}

export async function fetchLowStockProducts(): Promise<ProductItem[]> {
  const { data } = await apiClient.get<ProductItem[]>("/products/low-stock/");
  return data;
}

export async function adjustStockRequest(
  productId: string,
  payload: {
    variation?: string;
    delta?: number;
    stock_quantity?: number;
    reason: string;
    reference?: string;
    note?: string;
  }
): Promise<ProductItem> {
  const { data } = await apiClient.patch<ProductItem>(
    `/products/${productId}/adjust-stock/`,
    payload
  );
  return data;
}

export async function fetchStockMovements(params?: {
  product?: string;
  reason?: string;
  search?: string;
}): Promise<StockMovementItem[]> {
  const { data } = await apiClient.get<
    PaginatedResponse<StockMovementItem> | StockMovementItem[]
  >("/stock-movements/", { params });
  return unwrapList(data);
}
