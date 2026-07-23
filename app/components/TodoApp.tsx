"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { supabase, type Todo } from "@/lib/supabase";

type Filter = "all" | "active" | "completed";

const isSupabaseConfigured =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export default function TodoApp() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    supabase
      .from("todos")
      .select("*")
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) setError(error.message);
        else setTodos(data ?? []);
        setLoading(false);
      });

    const channel = supabase
      .channel("todos-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "todos" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            setTodos((prev) => {
              const next = payload.new as Todo;
              if (prev.some((t) => t.id === next.id)) return prev;
              return [...prev, next];
            });
          } else if (payload.eventType === "UPDATE") {
            const next = payload.new as Todo;
            setTodos((prev) => prev.map((t) => (t.id === next.id ? next : t)));
          } else if (payload.eventType === "DELETE") {
            const oldRow = payload.old as Partial<Todo>;
            setTodos((prev) => prev.filter((t) => t.id !== oldRow.id));
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const addTodo = async (e: FormEvent) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    setDraft("");

    const optimistic: Todo = {
      id: `optimistic-${crypto.randomUUID()}`,
      title,
      is_complete: false,
      created_at: new Date().toISOString(),
    };
    setTodos((prev) => [...prev, optimistic]);

    const { data, error } = await supabase
      .from("todos")
      .insert({ title })
      .select()
      .single();

    if (error) {
      setError(error.message);
      setTodos((prev) => prev.filter((t) => t.id !== optimistic.id));
      return;
    }

    setTodos((prev) => prev.map((t) => (t.id === optimistic.id ? data : t)));
  };

  const toggleTodo = async (todo: Todo) => {
    setTodos((prev) =>
      prev.map((t) => (t.id === todo.id ? { ...t, is_complete: !t.is_complete } : t))
    );
    const { error } = await supabase
      .from("todos")
      .update({ is_complete: !todo.is_complete })
      .eq("id", todo.id);
    if (error) setError(error.message);
  };

  const deleteTodo = async (todo: Todo) => {
    setTodos((prev) => prev.filter((t) => t.id !== todo.id));
    const { error } = await supabase.from("todos").delete().eq("id", todo.id);
    if (error) setError(error.message);
  };

  const filtered = useMemo(() => {
    if (filter === "active") return todos.filter((t) => !t.is_complete);
    if (filter === "completed") return todos.filter((t) => t.is_complete);
    return todos;
  }, [todos, filter]);

  const remaining = todos.filter((t) => !t.is_complete).length;

  return (
    <div
      className="w-full max-w-md rounded-2xl overflow-hidden backdrop-blur-2xl border"
      style={{
        background: "var(--window-bg)",
        borderColor: "var(--window-border)",
        boxShadow: "var(--shadow)",
      }}
    >
      {/* Title bar */}
      <div
        className="relative flex items-center px-4 py-3 border-b"
        style={{ background: "var(--titlebar-bg)", borderColor: "var(--divider)" }}
      >
        <div className="flex gap-2">
          <span className="h-3 w-3 rounded-full bg-[#ff5f57] shadow-inner" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e] shadow-inner" />
          <span className="h-3 w-3 rounded-full bg-[#28c840] shadow-inner" />
        </div>
        <span
          className="absolute left-1/2 -translate-x-1/2 text-[13px] font-medium"
          style={{ color: "var(--muted)" }}
        >
          Reminders
        </span>
      </div>

      {!isSupabaseConfigured ? (
        <div className="p-6 text-sm" style={{ color: "var(--muted)" }}>
          <p className="font-medium mb-1" style={{ color: "var(--foreground)" }}>
            Supabase isn&apos;t connected yet
          </p>
          <p>
            Copy <code>.env.local.example</code> to <code>.env.local</code>, fill in your
            project URL and anon key, then restart the dev server.
          </p>
        </div>
      ) : (
        <>
          {/* Add todo */}
          <form onSubmit={addTodo} className="flex items-center gap-2 px-4 py-3">
            <span
              className="h-4 w-4 rounded-full border shrink-0"
              style={{ borderColor: "var(--muted)" }}
            />
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="New Reminder"
              className="flex-1 bg-transparent outline-none text-[15px] placeholder:opacity-60"
              style={{ color: "var(--foreground)" }}
            />
          </form>

          <div className="h-px" style={{ background: "var(--divider)" }} />

          {/* List */}
          <div className="max-h-[360px] overflow-y-auto">
            {loading ? (
              <div className="px-4 py-6 text-sm text-center" style={{ color: "var(--muted)" }}>
                Loading…
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-4 py-10 text-sm text-center" style={{ color: "var(--muted)" }}>
                {filter === "completed" ? "No completed items" : "No reminders — enjoy the calm"}
              </div>
            ) : (
              filtered.map((todo) => (
                <div
                  key={todo.id}
                  className="group flex items-center gap-3 px-4 py-2.5 transition-colors"
                  style={{ borderBottom: "1px solid var(--divider)" }}
                >
                  <button
                    onClick={() => toggleTodo(todo)}
                    aria-label="toggle complete"
                    className="h-[18px] w-[18px] rounded-full border flex items-center justify-center shrink-0 transition-colors"
                    style={{
                      borderColor: todo.is_complete ? "var(--accent)" : "var(--muted)",
                      background: todo.is_complete ? "var(--accent)" : "transparent",
                    }}
                  >
                    {todo.is_complete && (
                      <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none">
                        <path
                          d="M2 6.2 4.8 9 10 3"
                          stroke="white"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                  <span
                    className="flex-1 text-[15px] leading-tight break-words"
                    style={{
                      color: todo.is_complete ? "var(--muted)" : "var(--foreground)",
                      textDecoration: todo.is_complete ? "line-through" : "none",
                    }}
                  >
                    {todo.title}
                  </span>
                  <button
                    onClick={() => deleteTodo(todo)}
                    aria-label="delete"
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-lg leading-none px-1"
                    style={{ color: "var(--muted)" }}
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="h-px" style={{ background: "var(--divider)" }} />

          {/* Footer */}
          <div
            className="flex items-center justify-between px-4 py-2.5 text-[12px]"
            style={{ color: "var(--muted)" }}
          >
            <span>{remaining} left</span>
            <div
              className="flex gap-0.5 p-0.5 rounded-lg"
              style={{ background: "var(--row-hover)" }}
            >
              {(["all", "active", "completed"] as Filter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className="px-2.5 py-1 rounded-md capitalize transition-colors"
                  style={{
                    background: filter === f ? "var(--window-bg)" : "transparent",
                    color: filter === f ? "var(--foreground)" : "var(--muted)",
                    boxShadow: filter === f ? "0 1px 3px rgba(0,0,0,0.15)" : "none",
                  }}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {error && (
        <div
          className="px-4 py-2 text-[12px] border-t"
          style={{ color: "#ff453a", borderColor: "var(--divider)" }}
        >
          {error}
        </div>
      )}
    </div>
  );
}
