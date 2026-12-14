"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { Empty, ErrorBox, Skeleton, TxRow } from "@/components/rows";
import { categoryOf, dayLabel, money, monthLabel, shiftMonth, thisMonth, useData, type Tx } from "@/lib/client";

type Filter = "all" | "expense" | "income";

export default function MoneyPage() {
  const { currency, openTx } = useApp();
  const [month, setMonth] = useState(thisMonth());
  const [filter, setFilter] = useState<Filter>("all");
  const { data, error, reload, loading } = useData<Tx[]>(`/api/transactions?month=${month}`);

  const stats = useMemo(() => {
    const list = data ?? [];
    let income = 0;
    let expense = 0;
    const cats = new Map<string, number>();
    for (const t of list) {
      if (t.type === "income") income += t.amount;
      else {
        expense += t.amount;
        cats.set(t.category, (cats.get(t.category) ?? 0) + t.amount);
      }
    }
    const byCat = [...cats.entries()].sort((a, b) => b[1] - a[1]);
    return { income, expense, byCat };
  }, [data]);

  const groups = useMemo(() => {
    const list = (data ?? []).filter((t) => filter === "all" || t.type === filter);
    const map = new Map<string, Tx[]>();
    for (const t of list) map.set(t.date, [...(map.get(t.date) ?? []), t]);
    return [...map.entries()];
  }, [data, filter]);

  const isCurrent = month === thisMonth();

  return (
    <>
      <header className="header">
        <div>
          <h1>Money</h1>
          <div className="sub">Track what comes in and goes out</div>
        </div>
      </header>

      <div className="glass month-switch">
        <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
          <ChevronLeft size={20} />
        </button>
        <strong>{monthLabel(month)}</strong>
        <button
          className="icon-btn"
          onClick={() => setMonth(shiftMonth(month, 1))}
          aria-label="Next month"
          disabled={isCurrent}
          style={{ opacity: isCurrent ? 0.35 : 1 }}
        >
          <ChevronRight size={20} />
        </button>
      </div>

      {error && !data ? (
        <ErrorBox message={error} retry={reload} />
      ) : !data || (loading && !data) ? (
        <div className="stack">
          <Skeleton h={110} />
          <Skeleton h={240} />
        </div>
      ) : (
        <>
          <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
            <Stat label="Income" value={money(stats.income, currency)} cls="green" />
            <Stat label="Spent" value={money(stats.expense, currency)} cls="red" />
            <Stat
              label="Left"
              value={money(stats.income - stats.expense, currency)}
              cls={stats.income - stats.expense < 0 ? "red" : ""}
            />
          </div>

          {stats.byCat.length > 0 && (
            <>
              <div className="section-title">Spending by category</div>
              <div className="glass card">
                {stats.byCat.map(([name, total]) => {
                  const c = categoryOf("expense", name);
                  const pct = stats.expense ? (total / stats.expense) * 100 : 0;
                  return (
                    <div className="cat-row" key={name}>
                      <span style={{ fontSize: 20 }}>{c.emoji}</span>
                      <div>
                        <div className="row" style={{ justifyContent: "space-between", fontSize: 14, fontWeight: 600 }}>
                          <span>{name}</span>
                          <span className="faint" style={{ fontSize: 12, fontWeight: 600 }}>
                            {Math.round(pct)}%
                          </span>
                        </div>
                        <div className="bar">
                          <i style={{ width: `${pct}%`, background: c.color }} />
                        </div>
                      </div>
                      <span className="amount" style={{ fontSize: 14 }}>
                        {money(total, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          <div className="section-title">History</div>
          <div className="seg" style={{ marginBottom: 10 }}>
            {(["all", "expense", "income"] as const).map((f) => (
              <button
                key={f}
                className={filter === f ? `on ${f === "expense" ? "exp" : f === "income" ? "inc" : ""}` : ""}
                onClick={() => setFilter(f)}
              >
                {f === "all" ? "All" : f === "expense" ? "Expenses" : "Income"}
              </button>
            ))}
          </div>

          {groups.length === 0 ? (
            <div className="glass">
              <Empty emoji="🧾" title="Nothing here yet" hint="Tap + to add an entry" />
              <div style={{ padding: "0 16px 18px" }}>
                <button className="btn primary block" onClick={() => openTx({ type: filter === "income" ? "income" : "expense" })}>
                  Add {filter === "income" ? "income" : "expense"}
                </button>
              </div>
            </div>
          ) : (
            <div className="stack">
              {groups.map(([date, items]) => {
                const net = items.reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0);
                return (
                  <div className="glass list" key={date}>
                    <div className="day-head">
                      <span>{dayLabel(date)}</span>
                      <span className={net > 0 ? "green" : ""}>{money(net, currency, { sign: true })}</span>
                    </div>
                    {items.map((t) => (
                      <TxRow key={t.id} tx={t} />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}

function Stat({ label, value, cls }: { label: string; value: string; cls?: string }) {
  return (
    <div className="glass card" style={{ padding: "12px 12px" }}>
      <div className="muted" style={{ fontSize: 12 }}>
        {label}
      </div>
      <div className={`amount ${cls ?? ""}`} style={{ fontSize: 16, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis" }}>
        {value}
      </div>
    </div>
  );
}
