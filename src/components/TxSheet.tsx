"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { api, EXPENSE_CATEGORIES, INCOME_CATEGORIES, todayISO, type Tx, type TxType } from "@/lib/client";
import { Sheet } from "./Sheet";
import { useApp } from "./AppShell";
import { useConfirm } from "./useConfirm";

export function TxSheet({ tx, type: initialType, onClose }: { tx?: Tx; type?: TxType; onClose: () => void }) {
  const { toast, currency } = useApp();
  const [type, setType] = useState<TxType>(tx?.type ?? initialType ?? "expense");
  const [amount, setAmount] = useState(tx ? String(tx.amount) : "");
  const [category, setCategory] = useState(tx?.category ?? "");
  const [date, setDate] = useState(tx?.date ?? todayISO());
  const [note, setNote] = useState(tx?.note ?? "");
  const [busy, setBusy] = useState(false);
  const del = useConfirm();

  const cats = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const chosen = cats.some((c) => c.name === category) ? category : "";

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    const n = Number(amount.replace(/,/g, ""));
    if (!(n > 0)) return toast("Enter an amount", "error");
    setBusy(true);
    try {
      const body = { type, amount: n, category: chosen || "Other", date, note: note.trim() };
      if (tx) await api(`/api/transactions/${tx.id}`, { method: "PATCH", body });
      else await api(`/api/transactions`, { method: "POST", body });
      toast(tx ? "Saved" : type === "income" ? "Income added 💰" : "Expense added");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  async function remove() {
    if (!tx || !del.tap()) return;
    setBusy(true);
    try {
      await api(`/api/transactions/${tx.id}`, { method: "DELETE" });
      toast("Deleted");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  return (
    <Sheet title={tx ? "Edit entry" : type === "income" ? "New income" : "New expense"} onClose={onClose}>
      <form onSubmit={save}>
        <div className="seg">
          <button type="button" className={type === "expense" ? "on exp" : ""} onClick={() => setType("expense")}>
            Expense
          </button>
          <button type="button" className={type === "income" ? "on inc" : ""} onClick={() => setType("income")}>
            Income
          </button>
        </div>

        <div className="row" style={{ justifyContent: "center", gap: 4, marginTop: 14 }}>
          <span className="faint" style={{ fontSize: 30, fontWeight: 700 }}>
            {currency}
          </span>
          <input
            className={`amount-input ${type === "income" ? "green" : ""}`}
            style={{ width: `${Math.max(2, amount.length + 1)}ch`, maxWidth: "80%" }}
            inputMode="decimal"
            placeholder="0"
            autoFocus={!tx}
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
          />
        </div>

        <label className="field-label">Category</label>
        <div className="chips">
          {cats.map((c) => (
            <button
              type="button"
              key={c.name}
              className={`chip ${chosen === c.name ? "on" : ""}`}
              onClick={() => setCategory(c.name)}
            >
              <span>{c.emoji}</span>
              {c.name}
            </button>
          ))}
        </div>

        <div className="grid2" style={{ marginTop: 4 }}>
          <div>
            <label className="field-label">Date</label>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div>
            <label className="field-label">Note</label>
            <input className="input" placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </div>
        </div>

        <div className="row" style={{ marginTop: 20 }}>
          {tx && (
            <button type="button" className="btn danger" onClick={remove} disabled={busy}>
              <Trash2 size={18} />
              {del.armed ? "Sure?" : ""}
            </button>
          )}
          <button className="btn primary grow" disabled={busy}>
            {busy ? <Loader2 size={18} className="spin" /> : tx ? "Save changes" : "Add"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
