import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Mail,
  MessageCircle,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import type { CustomerSegment } from "@/types/api";
import {
  fetchFollowupAudience,
  fetchIntegrations,
  fetchMessageLogs,
  fetchWhatsAppTemplates,
  saveWhatsAppIntegrationRequest,
  sendEmailNotificationRequest,
  sendFollowupRequest,
} from "../api";

export function MarketingPage() {
  const { activeBusiness, can } = useAuth();
  const queryClient = useQueryClient();
  const canManageSettings = can("settings.manage");

  const [tab, setTab] = useState<"WHATSAPP" | "FOLLOWUPS" | "EMAIL" | "LOGS">("FOLLOWUPS");
  const [segmentFilter, setSegmentFilter] = useState<CustomerSegment | "">("");
  const [followupMessage, setFollowupMessage] = useState(
    "Hello! We just restocked our bestsellers. Reply here or visit our online store to order early!"
  );

  const [waForm, setWaForm] = useState({
    is_enabled: false,
    is_authorized: false,
    phone_number_id: "",
    waba_id: "",
    webhook_verify_token: "",
    access_token: "",
  });

  const [emailForm, setEmailForm] = useState({
    email: "",
    subject: "",
    message: "",
  });

  const integrationsQuery = useQuery({
    queryKey: ["integrations", activeBusiness?.id],
    queryFn: fetchIntegrations,
    enabled: Boolean(activeBusiness),
  });

  const waIntegration = (integrationsQuery.data || []).find(
    (i) => i.channel === "WHATSAPP_BUSINESS_API"
  );

  useEffect(() => {
    if (waIntegration) {
      setWaForm({
        is_enabled: waIntegration.is_enabled,
        is_authorized: waIntegration.is_authorized,
        phone_number_id: waIntegration.phone_number_id || "",
        waba_id: waIntegration.waba_id || "",
        webhook_verify_token: waIntegration.webhook_verify_token || "",
        access_token: "",
      });
    }
  }, [waIntegration]);

  const templatesQuery = useQuery({
    queryKey: ["whatsapp-templates"],
    queryFn: fetchWhatsAppTemplates,
  });

  const audienceQuery = useQuery({
    queryKey: ["followup-audience", activeBusiness?.id, segmentFilter],
    queryFn: () => fetchFollowupAudience(segmentFilter),
    enabled: Boolean(activeBusiness) && tab === "FOLLOWUPS",
  });

  const logsQuery = useQuery({
    queryKey: ["message-logs", activeBusiness?.id],
    queryFn: fetchMessageLogs,
    enabled: Boolean(activeBusiness) && tab === "LOGS",
  });

  const saveWaMutation = useMutation({
    mutationFn: () =>
      saveWhatsAppIntegrationRequest({
        ...waForm,
        ...(waForm.access_token.trim() ? { access_token: waForm.access_token.trim() } : {}),
      }),
    onSuccess: () => {
      toast.success("WhatsApp Business integration settings saved securely.");
      setWaForm((f) => ({ ...f, access_token: "" }));
      queryClient.invalidateQueries({ queryKey: ["integrations"] });
    },
    onError: (err) => toast.error(extractApiError(err, "Could not save WhatsApp settings.")),
  });

  const followupMutation = useMutation({
    mutationFn: ({ customerId, message }: { customerId: string; message: string }) =>
      sendFollowupRequest(customerId, message),
    onSuccess: (res) => {
      if (res.sent) {
        toast.success("WhatsApp message dispatched via Meta Cloud API!");
      } else if (res.whatsapp_link) {
        window.open(res.whatsapp_link, "_blank", "noopener,noreferrer");
        toast.info(res.detail || "Opened prepared WhatsApp share link (manual mode).");
      }
      queryClient.invalidateQueries({ queryKey: ["message-logs"] });
    },
    onError: (err) => toast.error(extractApiError(err, "Follow-up blocked or failed.")),
  });

  const emailMutation = useMutation({
    mutationFn: () => sendEmailNotificationRequest(emailForm),
    onSuccess: (res) => {
      toast.success(`Email notification sent to ${res.email}`);
      setEmailForm({ email: "", subject: "", message: "" });
    },
    onError: (err) => toast.error(extractApiError(err, "Could not send email.")),
  });

  const isConnected = waIntegration?.status === "CONNECTED";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            WhatsApp, Marketing &amp; Communications
          </h1>
          <p className="text-sm text-slate-500">
            Reach opted-in customers via authorized Meta WhatsApp Cloud API, manual{" "}
            <span className="font-mono">wa.me</span> links, or email updates.
          </p>
        </div>

        <Badge variant={isConnected ? "success" : "warning"}>
          {isConnected
            ? "Meta Cloud API Connected"
            : "Manual wa.me Fallback Mode (Not Connected)"}
        </Badge>
      </div>

      {/* Transparency Banner */}
      <div className="rounded-2xl bg-[#0B132B] text-slate-100 p-4 flex items-start gap-3 text-xs">
        <ShieldCheck className="h-5 w-5 text-violet-400 shrink-0 mt-0.5" />
        <p className="text-slate-200">
          <strong className="text-white">Policy-Compliant Messaging:</strong> OrderFlow NG encrypts
          Meta access tokens at rest, honors customer{" "}
          <span className="font-semibold text-violet-300">WhatsApp &amp; Marketing Opt-In</span>{" "}
          preferences, and never simulates an official WhatsApp Cloud API connection when
          credentials are not authorized.
        </p>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-1">
        {(
          [
            { id: "FOLLOWUPS", label: "Opt-In Follow-Ups" },
            { id: "WHATSAPP", label: "WhatsApp Cloud API" },
            { id: "EMAIL", label: "Send Email Update" },
            { id: "LOGS", label: "Delivery Logs" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === t.id
                ? "bg-violet-600 text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "FOLLOWUPS" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Campaign Message</CardTitle>
              <CardDescription>
                Sent only to customers who explicitly opted into promotional follow-ups.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label>Filter Segment</Label>
                <select
                  value={segmentFilter}
                  onChange={(e) => setSegmentFilter(e.target.value as CustomerSegment | "")}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="">All Opted-In Segments</option>
                  <option value="VIP">VIP Customers</option>
                  <option value="REGULAR">Regular Buyers</option>
                  <option value="WHOLESALE">Wholesale / Bulk</option>
                  <option value="AT_RISK">Inactive / At Risk</option>
                  <option value="NEW">New Customers</option>
                </select>
              </div>
              <div>
                <Label>Message Body</Label>
                <textarea
                  rows={4}
                  value={followupMessage}
                  onChange={(e) => setFollowupMessage(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4 text-violet-600" />
                Eligible Opted-In Audience ({audienceQuery.data?.length ?? 0})
              </CardTitle>
              <CardDescription>
                Customers with marketing_opt_in=True. Opted-out buyers are automatically excluded.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(audienceQuery.data || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No customers have opted into promotional follow-ups in this segment yet. Enable
                  opt-in on customer profiles inside CRM.
                </p>
              ) : (
                (audienceQuery.data || []).map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-sm">{c.full_name}</p>
                      <p className="text-slate-500">
                        {c.whatsapp_number} · <span className="font-semibold">{c.segment}</span>
                      </p>
                    </div>
                    <Button
                      size="sm"
                      disabled={followupMutation.isPending}
                      onClick={() =>
                        followupMutation.mutate({
                          customerId: c.id,
                          message: followupMessage,
                        })
                      }
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      {isConnected ? "Send via Cloud API" : "Open wa.me Share"}
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "WHATSAPP" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Meta WhatsApp Business Cloud API</CardTitle>
              <CardDescription>
                Access tokens are Fernet-encrypted at rest and never exposed after saving.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-5 text-xs font-semibold">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waForm.is_enabled}
                    onChange={(e) => setWaForm((f) => ({ ...f, is_enabled: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300 text-violet-600"
                  />
                  Enable Integration
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waForm.is_authorized}
                    onChange={(e) =>
                      setWaForm((f) => ({ ...f, is_authorized: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-violet-600"
                  />
                  Meta App Approved &amp; Authorized
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Phone Number ID</Label>
                  <Input
                    value={waForm.phone_number_id}
                    onChange={(e) =>
                      setWaForm((f) => ({ ...f, phone_number_id: e.target.value }))
                    }
                    placeholder="e.g. 1029384756"
                    className="mt-1 font-mono text-xs"
                  />
                </div>
                <div>
                  <Label>WhatsApp Business Account (WABA) ID</Label>
                  <Input
                    value={waForm.waba_id}
                    onChange={(e) => setWaForm((f) => ({ ...f, waba_id: e.target.value }))}
                    placeholder="e.g. 99887766"
                    className="mt-1 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <Label>Webhook Verify Token</Label>
                <Input
                  value={waForm.webhook_verify_token}
                  onChange={(e) =>
                    setWaForm((f) => ({ ...f, webhook_verify_token: e.target.value }))
                  }
                  placeholder="Custom secret token for /api/v1/webhooks/whatsapp/"
                  className="mt-1 font-mono text-xs"
                />
              </div>

              <div>
                <Label>
                  Permanent Access Token{" "}
                  {waIntegration?.has_access_token && (
                    <span className="text-emerald-600">(Token encrypted &amp; saved)</span>
                  )}
                </Label>
                <Input
                  type="password"
                  value={waForm.access_token}
                  onChange={(e) => setWaForm((f) => ({ ...f, access_token: e.target.value }))}
                  placeholder={
                    waIntegration?.has_access_token
                      ? "Leave blank to keep existing encrypted token"
                      : "Paste Meta EAAG... access token"
                  }
                  className="mt-1 font-mono text-xs"
                />
              </div>

              {canManageSettings && (
                <Button
                  disabled={saveWaMutation.isPending}
                  onClick={() => saveWaMutation.mutate()}
                >
                  {saveWaMutation.isPending ? "Saving..." : "Save Credentials Securely"}
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Supported Message Templates</CardTitle>
              <CardDescription>
                Register matching templates inside your Meta Business Manager.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(templatesQuery.data || []).map((tpl) => (
                <div
                  key={tpl.name}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{tpl.label}</span>
                    <Badge variant="default">{tpl.category}</Badge>
                  </div>
                  <p className="font-mono text-[11px] text-violet-600">{tpl.name}</p>
                  <p className="text-slate-500">{tpl.description}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "EMAIL" && (
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Mail className="h-4 w-4 text-violet-600" />
              Send Email Notification
            </CardTitle>
            <CardDescription>
              Sends via your configured SMTP / Brevo / Resend provider (console output in local dev).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Recipient Email *</Label>
              <Input
                type="email"
                value={emailForm.email}
                onChange={(e) => setEmailForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="customer@email.com"
                className="mt-1"
              />
            </div>
            <div>
              <Label>Subject *</Label>
              <Input
                value={emailForm.subject}
                onChange={(e) => setEmailForm((f) => ({ ...f, subject: e.target.value }))}
                placeholder="Your OrderFlow NG update"
                className="mt-1"
              />
            </div>
            <div>
              <Label>Message Body *</Label>
              <textarea
                rows={5}
                value={emailForm.message}
                onChange={(e) => setEmailForm((f) => ({ ...f, message: e.target.value }))}
                placeholder="Write your customer update..."
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <Button
              disabled={emailMutation.isPending || !emailForm.email || !emailForm.message}
              onClick={() => emailMutation.mutate()}
            >
              <Send className="h-4 w-4" />
              {emailMutation.isPending ? "Sending..." : "Send Email"}
            </Button>
          </CardContent>
        </Card>
      )}

      {tab === "LOGS" && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Recipient</th>
                  <th className="px-4 py-3 font-semibold">Template / Mode</th>
                  <th className="px-4 py-3 font-semibold">Message Preview</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                {(logsQuery.data || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No WhatsApp messages logged yet.
                    </td>
                  </tr>
                ) : (
                  (logsQuery.data || []).map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold">{log.recipient_phone}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{log.template_name || "custom"}</p>
                        <p className="text-[11px] text-slate-400">{log.delivery_mode}</p>
                      </td>
                      <td className="px-4 py-3 max-w-xs truncate">{log.message_body}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            log.status === "DELIVERED" || log.status === "READ" || log.status === "SENT"
                              ? "success"
                              : log.status === "FAILED"
                              ? "danger"
                              : "warning"
                          }
                        >
                          {log.status}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
