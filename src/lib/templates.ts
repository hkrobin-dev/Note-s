import { todayISO, uid, type Block, type BlockType } from "./client";

const b = (type: BlockType, text = "", checked?: boolean): Block => ({ id: uid(), type, text, ...(type === "todo" ? { checked: !!checked } : {}) });

export type Template = { key: string; name: string; icon: string; hint: string; make: () => { title: string; icon: string; blocks: Block[] } };

export const TEMPLATES: Template[] = [
  { key: "blank", name: "Blank page", icon: "📄", hint: "Start from scratch", make: () => ({ title: "", icon: "📄", blocks: [b("p")] }) },
  {
    key: "journal",
    name: "Daily journal",
    icon: "📔",
    hint: "Gratitude, wins, plans",
    make: () => ({
      title: `Journal · ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`,
      icon: "📔",
      blocks: [
        b("h2", "🙏 Grateful for"),
        b("bullet"),
        b("h2", "🏆 Today's wins"),
        b("bullet"),
        b("h2", "🎯 Tomorrow"),
        b("todo"),
        b("callout", "How do I feel right now?"),
      ],
    }),
  },
  {
    key: "plan",
    name: "Project plan",
    icon: "🗺️",
    hint: "Goal, scope, milestones, risks",
    make: () => ({
      title: "Project plan",
      icon: "🗺️",
      blocks: [
        b("callout", "🎯 Goal: what does success look like?"),
        b("h2", "Why"),
        b("p"),
        b("h2", "Scope"),
        b("bullet", "In: "),
        b("bullet", "Out: "),
        b("h2", "Milestones"),
        b("todo", "Milestone 1 — "),
        b("todo", "Milestone 2 — "),
        b("todo", "Launch — "),
        b("h2", "Risks & ideas"),
        b("bullet"),
        b("divider"),
        b("h3", "Notes"),
        b("p"),
      ],
    }),
  },
  {
    key: "meeting",
    name: "Meeting notes",
    icon: "🤝",
    hint: "Agenda, notes, action items",
    make: () => ({
      title: `Meeting · ${todayISO()}`,
      icon: "🤝",
      blocks: [b("h3", "Attendees"), b("p"), b("h3", "Agenda"), b("number"), b("h3", "Notes"), b("bullet"), b("h3", "Action items"), b("todo")],
    }),
  },
  {
    key: "reading",
    name: "Reading list",
    icon: "📚",
    hint: "Books & articles to read",
    make: () => ({
      title: "Reading list",
      icon: "📚",
      blocks: [b("h2", "To read"), b("todo"), b("h2", "Finished"), b("todo", "", true), b("quote", "Favourite quote…")],
    }),
  },
];
