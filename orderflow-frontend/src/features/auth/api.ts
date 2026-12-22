import { apiClient, STORAGE_KEYS } from "@/lib/apiClient";
import type { AuthResponse, User } from "@/types/api";
import type { LoginFormValues, RegisterFormValues } from "./schemas";

export async function loginRequest(values: LoginFormValues): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>("/auth/login/", values);
  return data;
}

export async function registerRequest(values: RegisterFormValues): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>("/auth/register/", {
    ...values,
    role: "BUSINESS_OWNER",
  });
  return data;
}

export async function fetchCurrentUser(): Promise<User> {
  const { data } = await apiClient.get<User>("/auth/me/");
  return data;
}

export async function logoutRequest(): Promise<void> {
  const refresh = localStorage.getItem(STORAGE_KEYS.REFRESH);
  try {
    await apiClient.post("/auth/logout/", { refresh });
  } catch {
    // Even if token already expired, clear local credentials
  }
}
