import { apiClient } from "@/lib/apiClient";
import type { BusinessMember, WorkspaceRole } from "@/types/api";
import type { InviteEmployeeFormValues } from "./schemas";

export async function fetchEmployees(): Promise<BusinessMember[]> {
  const { data } = await apiClient.get<BusinessMember[]>("/businesses/staff/");
  return data;
}

export async function inviteEmployeeRequest(
  values: InviteEmployeeFormValues
): Promise<BusinessMember> {
  const { data } = await apiClient.post<BusinessMember>("/businesses/invite-staff/", values);
  return data;
}

export async function updateEmployeeRequest(
  membershipId: string,
  payload: { role?: WorkspaceRole; is_active?: boolean }
): Promise<BusinessMember> {
  const { data } = await apiClient.patch<BusinessMember>(
    `/businesses/staff/${membershipId}/`,
    payload
  );
  return data;
}

export async function removeEmployeeRequest(membershipId: string): Promise<void> {
  await apiClient.delete(`/businesses/staff/${membershipId}/`);
}
