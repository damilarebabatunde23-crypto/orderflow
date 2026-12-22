import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Shield, Trash2, UserCheck, UserPlus, UserX } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import { ROLE_LABELS } from "@/lib/permissions";
import type { WorkspaceRole } from "@/types/api";
import {
  fetchEmployees,
  inviteEmployeeRequest,
  removeEmployeeRequest,
  updateEmployeeRequest,
} from "../api";
import { inviteEmployeeSchema, type InviteEmployeeFormValues } from "../schemas";

const ROLE_DESCRIPTIONS: { role: WorkspaceRole; title: string; summary: string }[] = [
  {
    role: "MANAGER",
    title: "Business Manager",
    summary: "Manages products, stock, orders, payments, deliveries & authorized reports.",
  },
  {
    role: "SALES",
    title: "Sales Staff",
    summary: "Creates customer orders, manages CRM records, and views orders.",
  },
  {
    role: "INVENTORY",
    title: "Inventory Staff",
    summary: "Creates/edits products, updates stock quantities, and monitors low stock.",
  },
  {
    role: "DELIVERY",
    title: "Delivery Personnel",
    summary: "Views assigned deliveries, updates delivery status, and uploads proof.",
  },
];

export function EmployeesPage() {
  const queryClient = useQueryClient();

  const employeesQuery = useQuery({
    queryKey: ["workspace-employees"],
    queryFn: fetchEmployees,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteEmployeeFormValues>({
    resolver: zodResolver(inviteEmployeeSchema),
    defaultValues: {
      first_name: "",
      last_name: "",
      email: "",
      phone: "",
      role: "SALES",
      password: "StaffPass123!",
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { role?: WorkspaceRole; is_active?: boolean };
    }) => updateEmployeeRequest(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace-employees"] });
      toast.success("Employee access updated.");
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => removeEmployeeRequest(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace-employees"] });
      toast.success("Employee removed from workspace.");
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const onInvite = async (values: InviteEmployeeFormValues) => {
    try {
      await inviteEmployeeRequest(values);
      reset();
      await queryClient.invalidateQueries({ queryKey: ["workspace-employees"] });
      toast.success("Employee added to your workspace!");
    } catch (err) {
      toast.error(extractApiError(err, "Could not invite employee."));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Employees &amp; Role Permissions</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Add managers, sales reps, inventory staff, and dispatch riders with strict role-based
          access.
        </p>
      </div>

      {/* Role Guide Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {ROLE_DESCRIPTIONS.map((item) => (
          <Card key={item.role} className="p-4 space-y-1.5">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-violet-600" />
              <span className="text-xs font-bold">{item.title}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {item.summary}
            </p>
          </Card>
        ))}
      </div>

      {/* Invite Employee Form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Workspace Employee</CardTitle>
          <CardDescription>
            Creates or links the staff account and assigns their workspace role immediately.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onInvite)} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="emp_first">First Name *</Label>
                <Input id="emp_first" placeholder="Chidi" {...register("first_name")} />
                {errors.first_name && (
                  <p className="text-xs text-rose-600">{errors.first_name.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="emp_last">Last Name *</Label>
                <Input id="emp_last" placeholder="Okafor" {...register("last_name")} />
                {errors.last_name && (
                  <p className="text-xs text-rose-600">{errors.last_name.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="emp_phone">Phone Number</Label>
                <Input id="emp_phone" placeholder="+2348055566677" {...register("phone")} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="emp_email">Email Address *</Label>
                <Input
                  id="emp_email"
                  type="email"
                  placeholder="chidi@yourstore.ng"
                  {...register("email")}
                />
                {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
              </div>
              <div className="space-y-1">
                <Label htmlFor="emp_role">Assigned Role *</Label>
                <select
                  id="emp_role"
                  {...register("role")}
                  className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                >
                  <option value="MANAGER">Business Manager</option>
                  <option value="SALES">Sales Staff</option>
                  <option value="INVENTORY">Inventory Staff</option>
                  <option value="DELIVERY">Delivery Personnel</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="emp_pass">Initial Password *</Label>
                <Input id="emp_pass" type="text" {...register("password")} />
                {errors.password && (
                  <p className="text-xs text-rose-600">{errors.password.message}</p>
                )}
              </div>
            </div>

            <Button type="submit" disabled={isSubmitting}>
              <UserPlus className="h-4 w-4" />
              {isSubmitting ? "Adding Employee..." : "Add Employee"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Employees Table */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-slate-100 dark:border-slate-800">
          <CardTitle className="text-base">Active Team Roster</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-semibold">Member</th>
                <th className="px-5 py-3 font-semibold">Role</th>
                <th className="px-5 py-3 font-semibold">Capabilities</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {employeesQuery.isLoading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-xs text-slate-500">
                    Loading employees...
                  </td>
                </tr>
              ) : (
                (employeesQuery.data || []).map((member) => {
                  const isOwner = member.role === "OWNER";
                  return (
                    <tr key={member.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold">{member.user_name}</p>
                        <p className="text-xs text-slate-500">{member.user_email}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        {isOwner ? (
                          <Badge variant="navy">{ROLE_LABELS.OWNER}</Badge>
                        ) : (
                          <select
                            value={member.role}
                            onChange={(e) =>
                              updateMutation.mutate({
                                id: member.id,
                                payload: { role: e.target.value as WorkspaceRole },
                              })
                            }
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-semibold"
                          >
                            <option value="MANAGER">Business Manager</option>
                            <option value="SALES">Sales Staff</option>
                            <option value="INVENTORY">Inventory Staff</option>
                            <option value="DELIVERY">Delivery Personnel</option>
                          </select>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        {member.permissions.length} permissions granted
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge variant={member.is_active ? "success" : "danger"}>
                          {member.is_active ? "Active" : "Suspended"}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {!isOwner && (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                updateMutation.mutate({
                                  id: member.id,
                                  payload: { is_active: !member.is_active },
                                })
                              }
                            >
                              {member.is_active ? (
                                <>
                                  <UserX className="h-3.5 w-3.5" /> Suspend
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5" /> Reactivate
                                </>
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeMutation.mutate(member.id)}
                              title="Remove employee"
                            >
                              <Trash2 className="h-4 w-4 text-rose-600" />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
