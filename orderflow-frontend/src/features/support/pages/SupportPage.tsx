import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LifeBuoy, MessageSquare, Plus, Send, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient, extractApiError } from "@/lib/apiClient";
import type { PaginatedResponse } from "@/types/api";

interface TicketMsg {
  id: string;
  sender_name: string;
  body: string;
  is_admin_reply: boolean;
  created_at: string;
}

interface SupportTicket {
  id: string;
  ticket_number: string;
  business_name: string;
  subject: string;
  category: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  description: string;
  messages: TicketMsg[];
  created_at: string;
}

export function SupportPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [replyText, setReplyText] = useState("");
  const [form, setForm] = useState({
    subject: "",
    category: "GENERAL",
    priority: "MEDIUM",
    description: "",
  });

  const ticketsQuery = useQuery({
    queryKey: ["support-tickets"],
    queryFn: async () => {
      const { data } = await apiClient.get<
        PaginatedResponse<SupportTicket> | SupportTicket[]
      >("/support-tickets/");
      return Array.isArray(data) ? data : data.results;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<SupportTicket>("/support-tickets/", form);
      return data;
    },
    onSuccess: (created) => {
      toast.success(`Support ticket ${created.ticket_number} submitted!`);
      setCreateOpen(false);
      setForm({ subject: "", category: "GENERAL", priority: "MEDIUM", description: "" });
      queryClient.invalidateQueries({ queryKey: ["support-tickets"] });
      setSelected(created);
    },
    onError: (err) => toast.error(extractApiError(err, "Could not submit ticket.")),
  });

  const replyMutation = useMutation({
    mutationFn: async () => {
      if (!selected) return;
      await apiClient.post(`/support-tickets/${selected.id}/reply/`, { body: replyText.trim() });
    },
    onSuccess: async () => {
      setReplyText("");
      toast.success("Reply sent.");
      const list = await queryClient.fetchQuery({
        queryKey: ["support-tickets"],
        queryFn: async () => {
          const { data } = await apiClient.get<
            PaginatedResponse<SupportTicket> | SupportTicket[]
          >("/support-tickets/");
          return Array.isArray(data) ? data : data.results;
        },
      });
      const updated = list.find((t) => t.id === selected?.id);
      if (updated) setSelected(updated);
    },
    onError: (err) => toast.error(extractApiError(err, "Could not send reply.")),
  });

  const tickets = ticketsQuery.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Customer Support</h1>
          <p className="text-sm text-slate-500">
            Reach the OrderFlow NG team for billing, Paystack, WhatsApp API, or technical help.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New Support Ticket
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-3">
          {tickets.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-xs text-slate-400">
                <LifeBuoy className="h-8 w-8 text-violet-500 mx-auto mb-2" />
                No support tickets yet.
              </CardContent>
            </Card>
          ) : (
            tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelected(t)}
                className={`w-full text-left rounded-2xl border p-4 transition cursor-pointer ${
                  selected?.id === t.id
                    ? "border-violet-600 bg-violet-50/40 dark:bg-violet-950/20"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-violet-600">
                    {t.ticket_number}
                  </span>
                  <Badge
                    variant={
                      t.status === "RESOLVED" || t.status === "CLOSED"
                        ? "success"
                        : t.status === "IN_PROGRESS"
                        ? "default"
                        : "warning"
                    }
                  >
                    {t.status}
                  </Badge>
                </div>
                <p className="font-bold text-sm mt-1 truncate">{t.subject}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {t.priority} · {new Date(t.created_at).toLocaleDateString()}
                </p>
              </button>
            ))
          )}
        </div>

        <Card className="lg:col-span-2">
          <CardContent className="p-6">
            {!selected ? (
              <div className="py-12 text-center text-xs text-slate-400">
                <MessageSquare className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                Select a ticket on the left to view responses or send a reply.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-violet-600">
                      {selected.ticket_number}
                    </span>
                    <Badge variant="default">{selected.status}</Badge>
                  </div>
                  <h2 className="text-lg font-extrabold mt-1">{selected.subject}</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    {selected.description}
                  </p>
                </div>

                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {selected.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl p-3 text-xs ${
                        m.is_admin_reply
                          ? "bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800"
                          : "bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <p className="font-bold">
                        {m.sender_name}{" "}
                        {m.is_admin_reply && (
                          <span className="text-violet-600">(OrderFlow Support)</span>
                        )}
                      </p>
                      <p className="mt-1">{m.body}</p>
                      <p className="text-[10px] text-slate-400 mt-1">
                        {new Date(m.created_at).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply..."
                  />
                  <Button
                    disabled={replyMutation.isPending || !replyText.trim()}
                    onClick={() => replyMutation.mutate()}
                  >
                    <Send className="h-4 w-4" />
                    Send
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">Open Support Ticket</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="cursor-pointer">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div>
              <Label>Subject *</Label>
              <Input
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                className="mt-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Category</Label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="GENERAL">General</option>
                  <option value="PAYMENTS">Payments / Paystack</option>
                  <option value="WHATSAPP">WhatsApp API</option>
                  <option value="BILLING">Subscription Billing</option>
                  <option value="TECHNICAL">Technical Issue</option>
                </select>
              </div>
              <div>
                <Label>Priority</Label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
            </div>
            <div>
              <Label>Description *</Label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={createMutation.isPending || !form.subject || !form.description}
                onClick={() => createMutation.mutate()}
              >
                Submit Ticket
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
