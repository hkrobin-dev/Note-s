"use client";

import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not log in");
      location.replace("/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="glass page" onSubmit={submit}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="logo" src="/icon-192.png" alt="" />
        <h1 style={{ margin: "0 0 6px", fontSize: 26, letterSpacing: "-0.03em" }}>Welcome back</h1>
        <p className="muted" style={{ margin: "0 0 22px" }}>
          Your notes, money &amp; tasks.
        </p>
        <div style={{ position: "relative" }}>
          <input
            className="input"
            type={show ? "text" : "password"}
            placeholder="Password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ paddingRight: 50 }}
          />
          <button
            type="button"
            onClick={() => setShow(!show)}
            aria-label={show ? "Hide password" : "Show password"}
            style={{ position: "absolute", right: 6, top: 6, width: 40, height: 40, border: 0, background: "none", color: "var(--faint)" }}
          >
            {show ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </div>
        {error && (
          <p className="red" style={{ margin: "12px 0 0", fontSize: 14 }}>
            {error}
          </p>
        )}
        <button className="btn primary block" style={{ marginTop: 16 }} disabled={busy || !password}>
          {busy ? <Loader2 size={18} className="spin" /> : <>Unlock <ArrowRight size={18} /></>}
        </button>
      </form>
    </main>
  );
}
