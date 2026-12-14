"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellRing, ChevronLeft, Copy, Download, Loader2, LogOut, Sparkles } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { ErrorBox, Skeleton } from "@/components/rows";
import { api, useData, type Settings } from "@/lib/client";

const CURRENCIES = ["৳", "$", "€", "£", "₹", "¥", "₨"];
type Status = { subscriptions: number; cronUrl: string; ai: { configured: boolean; model: string } };

function b64ToBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export default function SettingsPage() {
  const { toast, setCurrency } = useApp();
  const { data, error, reload } = useData<Settings>("/api/settings");
  const { data: status, reload: reloadStatus } = useData<Status>("/api/status");
  const [form, setForm] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [phoneOn, setPhoneOn] = useState<boolean | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const phoneTz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "";
  const pushSupported = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;

  useEffect(() => {
    if (data && !form) setForm(data);
  }, [data, form]);

  useEffect(() => {
    if (!pushSupported) return setPhoneOn(false);
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((s) => setPhoneOn(Boolean(s) && Notification.permission === "granted"))
      .catch(() => setPhoneOn(false));
  }, [pushSupported]);

  async function saveSettings(patch?: Partial<Settings>) {
    const body = { ...form!, ...patch };
    setBusy(true);
    try {
      const saved = await api<Settings>("/api/settings", { method: "PUT", body });
      setForm(saved);
      setCurrency(saved.currency);
      toast("Settings saved");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function enablePush() {
    if (!pushSupported) return toast("This browser can't receive push notifications", "error");
    setPushBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") throw new Error("Notifications are blocked. Allow them in Chrome → Site settings.");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { publicKey } = await api<{ publicKey: string }>("/api/push/key");
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
      await api("/api/push/subscribe", { method: "POST", body: { subscription: sub.toJSON() } });
      if (form && form.timezone !== phoneTz && phoneTz) await saveSettings({ timezone: phoneTz });
      setPhoneOn(true);
      reloadStatus();
      toast("Notifications on 🔔");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setPushBusy(false);
    }
  }

  async function disablePush() {
    setPushBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api("/api/push/subscribe", { method: "DELETE", body: { endpoint: sub.endpoint } });
        await sub.unsubscribe();
      }
      setPhoneOn(false);
      reloadStatus();
      toast("Notifications off on this phone");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setPushBusy(false);
    }
  }

  async function testPush() {
    try {
      await api("/api/push/test", { method: "POST" });
      toast("Test sent — check your notifications");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    location.replace("/login");
  }

  const toggle = (key: keyof Settings) => form && saveSettings({ [key]: form[key] === "1" ? "0" : "1" });

  return (
    <>
      <header className="header">
        <div className="row">
          <Link href="/space" className="icon-btn" aria-label="Back">
            <ChevronLeft size={20} />
          </Link>
          <h1>Settings</h1>
        </div>
      </header>

      {error && !data ? (
        <ErrorBox message={error} retry={reload} />
      ) : !form ? (
        <Skeleton h={300} />
      ) : (
        <>
          <form
            className="glass card"
            onSubmit={(e) => {
              e.preventDefault();
              saveSettings();
            }}
          >
            <label className="field-label" style={{ marginTop: 0 }}>
              Your name
            </label>
            <input className="input" placeholder="Shown on the home screen" value={form.name} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} />

            <label className="field-label">Currency</label>
            <div className="chips">
              {CURRENCIES.map((c) => (
                <button type="button" key={c} className={`chip ${form.currency === c ? "on" : ""}`} style={{ minWidth: 46, justifyContent: "center" }} onClick={() => setForm({ ...form, currency: c })}>
                  {c}
                </button>
              ))}
              <input
                className="input"
                style={{ width: 90, height: 38, padding: "0 12px", borderRadius: 99 }}
                placeholder="Other"
                maxLength={5}
                value={CURRENCIES.includes(form.currency) ? "" : form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
              />
            </div>

            <label className="field-label">Monthly spending budget</label>
            <input
              className="input"
              inputMode="decimal"
              placeholder="0 = no budget"
              value={form.monthlyBudget === "0" ? "" : form.monthlyBudget}
              onChange={(e) => setForm({ ...form, monthlyBudget: e.target.value.replace(/[^\d.]/g, "") || "0" })}
            />

            <button className="btn primary block" style={{ marginTop: 20 }} disabled={busy}>
              {busy ? <Loader2 size={18} className="spin" /> : "Save"}
            </button>
          </form>

          <div className="section-title">Notifications</div>
          <div className="glass card">
            <div className="row">
              <span className="emoji" style={{ background: phoneOn ? "rgba(52,211,153,.2)" : undefined }}>
                {phoneOn ? <BellRing size={19} color="var(--green)" /> : <Bell size={19} />}
              </span>
              <div className="grow">
                <div style={{ fontWeight: 650 }}>{phoneOn ? "On for this phone" : "Off on this phone"}</div>
                <div className="meta muted" style={{ fontSize: 12.5 }}>
                  {status ? `${status.subscriptions} device${status.subscriptions === 1 ? "" : "s"} subscribed` : "…"} · {form.timezone}
                </div>
              </div>
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              {phoneOn ? (
                <>
                  <button className="btn grow" onClick={testPush}>
                    Send test
                  </button>
                  <button className="btn" onClick={disablePush} disabled={pushBusy}>
                    Turn off
                  </button>
                </>
              ) : (
                <button className="btn primary block" onClick={enablePush} disabled={pushBusy || phoneOn === null}>
                  {pushBusy ? <Loader2 size={18} className="spin" /> : "Turn on notifications"}
                </button>
              )}
            </div>
            {phoneTz && form.timezone !== phoneTz && (
              <button className="chip" style={{ marginTop: 12 }} onClick={() => saveSettings({ timezone: phoneTz })}>
                Use phone timezone ({phoneTz})
              </button>
            )}

            <div className="toggles">
              <Toggle label="Habit reminders" hint="At each habit's reminder time" on={form.notifyHabits === "1"} onClick={() => toggle("notifyHabits")} />
              <Toggle label="Tasks due" hint="Morning list of due & overdue tasks" on={form.notifyTasks === "1"} onClick={() => toggle("notifyTasks")}>
                <input type="time" className="input time" value={form.morningTime} onChange={(e) => e.target.value && saveSettings({ morningTime: e.target.value })} />
              </Toggle>
              <Toggle label="Daily summary" hint="Spending, habits & a note nudge" on={form.notifySummary === "1"} onClick={() => toggle("notifySummary")}>
                <input type="time" className="input time" value={form.summaryTime} onChange={(e) => e.target.value && saveSettings({ summaryTime: e.target.value })} />
              </Toggle>
              <Toggle label="Budget warning" hint="At 80% and 100% of monthly budget" on={form.notifyBudget === "1"} onClick={() => toggle("notifyBudget")} />
            </div>

            {status && (
              <details className="sources" style={{ marginTop: 14 }}>
                <summary>Reminder timer setup (one time)</summary>
                <p className="muted" style={{ fontSize: 13, margin: "8px 0" }}>
                  Timed reminders need a free “ping” every 5 minutes. Create a job at <b>cron-job.org</b> with this URL, schedule
                  “every 5 minutes”. Keep this URL private.
                </p>
                <div className="row">
                  <code className="cron-url grow">{status.cronUrl}</code>
                  <button
                    className="icon-btn"
                    aria-label="Copy URL"
                    onClick={() => navigator.clipboard.writeText(status.cronUrl).then(() => toast("Copied"))}
                  >
                    <Copy size={17} />
                  </button>
                </div>
              </details>
            )}
          </div>

          <div className="section-title">AI assistant</div>
          <div className="glass card row">
            <span className="emoji" style={{ background: "rgba(250,204,21,.18)" }}>
              <Sparkles size={19} color="#facc15" />
            </span>
            <div className="grow">
              <div style={{ fontWeight: 650 }}>{status?.ai.configured ? "NVIDIA NIM connected" : "Not set up"}</div>
              <div className="muted" style={{ fontSize: 12.5, wordBreak: "break-all" }}>
                {status?.ai.configured ? status.ai.model : "Add NVIDIA_API_KEY in Vercel → Environment Variables"}
              </div>
            </div>
          </div>
        </>
      )}

      <div className="section-title">Data</div>
      <div className="glass list">
        <a className="item" href="/api/export" download>
          <span className="emoji">
            <Download size={19} />
          </span>
          <span className="grow">
            <span className="title" style={{ display: "block" }}>
              Download backup
            </span>
            <span className="meta">Everything as a JSON file</span>
          </span>
        </a>
        <button className="item" onClick={logout}>
          <span className="emoji">
            <LogOut size={19} />
          </span>
          <span className="grow">
            <span className="title red" style={{ display: "block" }}>
              Log out
            </span>
            <span className="meta">You will need the password again</span>
          </span>
        </button>
      </div>
      <p className="center faint" style={{ fontSize: 12, marginTop: 24 }}>
        My Daily Notes · made just for you
      </p>
    </>
  );
}

function Toggle({ label, hint, on, onClick, children }: { label: string; hint: string; on: boolean; onClick: () => void; children?: React.ReactNode }) {
  return (
    <div className="toggle-row">
      <div className="grow">
        <div style={{ fontWeight: 600, fontSize: 14.5 }}>{label}</div>
        <div className="muted" style={{ fontSize: 12 }}>
          {hint}
        </div>
      </div>
      {on && children}
      <button className={`switch ${on ? "on" : ""}`} onClick={onClick} role="switch" aria-checked={on} aria-label={label}>
        <i />
      </button>
    </div>
  );
}
