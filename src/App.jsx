import { useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "miaowu-note-records";

const categories = [
  { id: "media", label: "自媒体", accent: "bg-[#ff7f9b]" },
  { id: "coding", label: "Vibe Coding", accent: "bg-[#6fcdd9]" },
  { id: "life", label: "生活观察", accent: "bg-[#ffc65f]" },
  { id: "todo", label: "待执行", accent: "bg-[#86d9b6]" }
];

const moods = ["灵感", "脚本", "产品", "复盘"];

const promptPool = [
  "这个想法最适合发在哪个平台？",
  "如果只花 30 分钟验证它，第一步是什么？",
  "它能不能拆成一个系列？",
  "这个点子背后真正想解决的问题是什么？",
  "有没有一句话可以把它讲清楚？"
];

const formatDate = (dateValue) =>
  new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(dateValue));

const getSnippetTitle = (content) => {
  const firstLine = content.split("\n").find(Boolean) || "未命名灵感";
  return firstLine.length > 24 ? `${firstLine.slice(0, 24)}...` : firstLine;
};

const extractTags = (content) => {
  const matches = content.match(/#[\p{L}\p{N}_-]+/gu) || [];
  return [...new Set(matches.map((tag) => tag.slice(1)))];
};

const normalizeNote = (note) => {
  const createdAt =
    note.createdAt || note.date || note.dateLabel || new Date().toISOString();
  const content = note.content || "";

  return {
    id: note.id || crypto.randomUUID(),
    title: note.title || getSnippetTitle(content),
    content,
    category: note.category || "media",
    mood: note.mood || "灵感",
    tags: Array.isArray(note.tags) ? note.tags : extractTags(content),
    pinned: Boolean(note.pinned),
    done: Boolean(note.done),
    createdAt,
    updatedAt: note.updatedAt || createdAt
  };
};

function App() {
  const [draft, setDraft] = useState("");
  const [category, setCategory] = useState("media");
  const [mood, setMood] = useState("灵感");
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [showDone, setShowDone] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editingValue, setEditingValue] = useState("");
  const [notes, setNotes] = useState(() => {
    if (typeof window === "undefined") return [];
    const savedNotes = window.localStorage.getItem(STORAGE_KEY);
    if (!savedNotes) return [];

    try {
      const parsed = JSON.parse(savedNotes);
      return Array.isArray(parsed) ? parsed.map(normalizeNote) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  }, [notes]);

  const currentPrompt = useMemo(
    () => promptPool[Math.floor(Math.random() * promptPool.length)],
    [notes.length]
  );

  const stats = useMemo(() => {
    const active = notes.filter((note) => !note.done).length;
    const pinned = notes.filter((note) => note.pinned).length;
    const tagCount = new Set(notes.flatMap((note) => note.tags)).size;
    return [
      { label: "灵感", value: notes.length },
      { label: "进行中", value: active },
      { label: "收藏", value: pinned },
      { label: "标签", value: tagCount }
    ];
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const keyword = query.trim().toLowerCase();

    return notes
      .filter((note) => showDone || !note.done)
      .filter((note) => activeCategory === "all" || note.category === activeCategory)
      .filter((note) => {
        if (!keyword) return true;
        const haystack = [
          note.title,
          note.content,
          note.mood,
          categories.find((item) => item.id === note.category)?.label,
          ...note.tags
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(keyword);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }, [activeCategory, notes, query, showDone]);

  const submitNote = () => {
    const content = draft.trim();
    if (!content) return;

    const now = new Date().toISOString();
    const nextNote = {
      id: crypto.randomUUID(),
      title: getSnippetTitle(content),
      content,
      category,
      mood,
      tags: extractTags(content),
      pinned: false,
      done: false,
      createdAt: now,
      updatedAt: now
    };

    setNotes((prev) => [nextNote, ...prev]);
    setDraft("");
  };

  const startEdit = (note) => {
    setEditingId(note.id);
    setEditingValue(note.content);
  };

  const saveEdit = (id) => {
    const content = editingValue.trim();
    if (!content) return;
    setNotes((prev) =>
      prev.map((note) =>
        note.id === id
          ? {
              ...note,
              title: getSnippetTitle(content),
              content,
              tags: extractTags(content),
              updatedAt: new Date().toISOString()
            }
          : note
      )
    );
    setEditingId(null);
    setEditingValue("");
  };

  const updateNote = (id, patch) => {
    setNotes((prev) =>
      prev.map((note) =>
        note.id === id
          ? { ...note, ...patch, updatedAt: new Date().toISOString() }
          : note
      )
    );
  };

  const deleteNote = (id) => {
    setNotes((prev) => prev.filter((note) => note.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setEditingValue("");
    }
  };

  const exportMarkdown = () => {
    const body = notes
      .map((note) => {
        const categoryLabel =
          categories.find((item) => item.id === note.category)?.label || "未分类";
        const tags = note.tags.length ? `\n标签：${note.tags.join(", ")}` : "";
        return `## ${note.title}\n\n${note.content}\n\n分类：${categoryLabel} / ${note.mood}${tags}\n时间：${formatDate(note.createdAt)}`;
      })
      .join("\n\n---\n\n");

    const blob = new Blob([body || "# 喵呜灵感库\n\n还没有记录。"], {
      type: "text/markdown;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "miaowu-notes.md";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="min-h-screen bg-[#fffaf1] text-[#60483b]">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_18%_10%,rgba(255,210,221,0.48),transparent_28%),radial-gradient(circle_at_82%_18%,rgba(184,235,224,0.5),transparent_24%),linear-gradient(180deg,#fffaf1,#fff6e9)]" />

      <div className="relative mx-auto grid min-h-screen w-full max-w-7xl grid-cols-1 lg:grid-cols-[360px_1fr]">
        <aside className="relative overflow-hidden border-b border-[#f2dcc9] bg-[#fff3df] px-5 py-6 lg:min-h-screen lg:border-b-0 lg:border-r lg:px-6">
          <div
            className="absolute inset-0 opacity-60"
            style={{
              backgroundImage: `linear-gradient(180deg, rgba(255,250,241,0.04), rgba(255,248,235,0.78)), url("${import.meta.env.BASE_URL}bg.jpeg")`,
              backgroundPosition: "center 42%",
              backgroundSize: "cover"
            }}
          />
          <div className="paw-dots absolute inset-0 opacity-35" />

          <div className="relative z-10 flex h-full flex-col gap-6">
            <header>
              <p className="text-sm font-semibold text-[#d87586]">
                Miaowu Note · 喵呜灵感本
              </p>
              <h1 className="mt-2 text-4xl font-semibold leading-tight tracking-normal text-[#60483b]">
                把灵感晒成暖暖的小鱼干。
              </h1>
            </header>

            <section className="grid grid-cols-2 gap-2">
              {stats.map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border border-white/80 bg-white/75 px-4 py-3 shadow-[0_10px_24px_rgba(184,130,96,0.12)] backdrop-blur"
                >
                  <div className="text-2xl font-semibold text-[#60483b]">
                    {item.value}
                  </div>
                  <div className="mt-1 text-xs text-[#9f7b68]">小猫{item.label}</div>
                </div>
              ))}
            </section>

            <section className="rounded-lg border border-[#f4d1c1] bg-white/78 p-4 shadow-[0_12px_26px_rgba(184,130,96,0.12)] backdrop-blur">
              <div className="cat-face mx-auto mb-3" aria-hidden="true" />
              <p className="text-xs font-semibold uppercase text-[#d87586]">
                今日猫猫追问
              </p>
              <p className="mt-2 text-sm leading-6 text-[#705448]">
                {currentPrompt}
              </p>
            </section>
          </div>
        </aside>

        <section className="px-4 py-5 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-5xl flex-col gap-5">
            <section className="rounded-lg border border-[#f2dcc9] bg-white/90 p-4 shadow-[0_14px_34px_rgba(184,130,96,0.11)]">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                <div className="flex-1">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <label
                      htmlFor="idea-input"
                      className="text-sm font-semibold text-[#60483b]"
                    >
                      猫爪速记
                    </label>
                    <button
                      type="button"
                      onClick={exportMarkdown}
                      className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#f2dcc9] bg-[#fff8ee] px-3 text-sm font-medium text-[#846759] transition hover:border-[#ecb8a7] hover:bg-[#fff1e4]"
                    >
                      <span aria-hidden="true">↓</span>
                      导出
                    </button>
                  </div>
                  <textarea
                    id="idea-input"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                        submitNote();
                      }
                    }}
                    placeholder="写下一个选题、一个产品点子、一个刚冒出来的念头... 可以顺手加 #标签"
                    rows={7}
                    className="min-h-[180px] w-full resize-none rounded-lg border border-[#f2dcc9] bg-[#fffaf4] px-4 py-3 text-base leading-7 text-[#60483b] outline-none transition placeholder:text-[#c2a391] focus:border-[#f2a7b8] focus:bg-white focus:ring-4 focus:ring-[#ffe3ea]"
                  />
                </div>

                <div className="w-full space-y-4 lg:w-56">
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase text-[#a98270]">
                      场景
                    </p>
                    <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
                      {categories.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setCategory(item.id)}
                          className={`flex h-10 items-center gap-2 rounded-lg border px-3 text-left text-sm font-medium transition ${
                            category === item.id
                              ? "border-[#f2a7b8] bg-[#fff0f4] text-[#9f4f62] shadow-[0_8px_18px_rgba(244,166,181,0.18)]"
                              : "border-[#f2dcc9] bg-white text-[#846759] hover:bg-[#fff8ee]"
                          }`}
                        >
                          <span className={`h-2.5 w-2.5 rounded-full ${item.accent}`} />
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase text-[#a98270]">
                      类型
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {moods.map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setMood(item)}
                          className={`h-9 rounded-lg border px-2 text-sm font-medium transition ${
                            mood === item
                              ? "border-[#9bd8ce] bg-[#edfffb] text-[#42786f]"
                              : "border-[#f2dcc9] bg-white text-[#846759] hover:bg-[#fff8ee]"
                          }`}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={submitNote}
                    className="h-11 w-full rounded-lg bg-[#f2a7b8] px-4 text-sm font-semibold text-white shadow-[0_10px_22px_rgba(215,105,128,0.24)] transition hover:bg-[#ec8fa4] active:translate-y-px"
                  >
                    收进猫猫灵感盒
                  </button>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-3 rounded-lg border border-[#f2dcc9] bg-white/85 p-3 shadow-[0_10px_24px_rgba(184,130,96,0.08)] md:flex-row md:items-center">
              <div className="relative flex-1">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#d6a08e]"
                >
                  ⌕
                </span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索内容、标签、分类..."
                  className="h-10 w-full rounded-lg border border-[#f2dcc9] bg-[#fffaf4] pl-9 pr-3 text-sm outline-none transition placeholder:text-[#c2a391] focus:border-[#9bd8ce] focus:bg-white focus:ring-4 focus:ring-[#dcfbf5]"
                />
              </div>

              <div className="flex gap-2 overflow-x-auto">
                {[{ id: "all", label: "全部" }, ...categories].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveCategory(item.id)}
                    className={`h-10 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition ${
                      activeCategory === item.id
                        ? "border-[#f2a7b8] bg-[#fff0f4] text-[#9f4f62]"
                        : "border-[#f2dcc9] bg-white text-[#846759] hover:bg-[#fff8ee]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <label className="flex h-10 shrink-0 items-center gap-2 rounded-lg border border-[#f2dcc9] bg-white px-3 text-sm font-medium text-[#846759]">
                <input
                  type="checkbox"
                  checked={showDone}
                  onChange={(event) => setShowDone(event.target.checked)}
                  className="h-4 w-4 accent-[#f2a7b8]"
                />
                显示已完成
              </label>
            </section>

            {filteredNotes.length === 0 ? (
              <section className="rounded-lg border border-dashed border-[#ecb8a7] bg-white/82 px-5 py-12 text-center shadow-[0_10px_24px_rgba(184,130,96,0.08)]">
                <div className="cat-face mx-auto mb-4" aria-hidden="true" />
                <h2 className="text-lg font-semibold text-[#60483b]">
                  猫窝里还很安静
                </h2>
                <p className="mt-2 text-sm text-[#9f7b68]">
                  先写一条，哪怕只是半句话。小念头也值得被认真收好。
                </p>
              </section>
            ) : (
              <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredNotes.map((note) => {
                  const categoryInfo =
                    categories.find((item) => item.id === note.category) || categories[0];

                  return (
                    <article
                      key={note.id}
                      className={`relative flex min-h-[250px] flex-col rounded-lg border bg-white/92 p-4 shadow-[0_10px_26px_rgba(184,130,96,0.1)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(184,130,96,0.16)] ${
                        note.done ? "border-[#f2dcc9] opacity-70" : "border-[#f2dcc9]"
                      }`}
                    >
                      <span
                        className="absolute right-4 top-3 text-lg text-[#ffd2dd]"
                        aria-hidden="true"
                      >
                        ฅ
                      </span>
                      <div className="mb-4 flex items-start justify-between gap-3 pr-8">
                        <div className="min-w-0">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${categoryInfo.accent}`}
                            />
                            <span className="text-xs font-semibold text-[#a98270]">
                              {categoryInfo.label}
                            </span>
                            <span className="rounded-md bg-[#fff0f4] px-2 py-1 text-xs font-medium text-[#9f4f62]">
                              {note.mood}
                            </span>
                          </div>
                          <h2 className="break-words text-lg font-semibold leading-6 text-[#60483b]">
                            {note.title}
                          </h2>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateNote(note.id, { pinned: !note.pinned })}
                            title={note.pinned ? "取消收藏" : "收藏"}
                            className={`h-8 w-8 rounded-lg border text-sm transition ${
                              note.pinned
                                ? "border-[#ffd083] bg-[#fff7d8] text-[#b97919]"
                                : "border-[#f2dcc9] bg-white text-[#b18876] hover:bg-[#fff8ee]"
                            }`}
                          >
                            ★
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(note)}
                            title="编辑"
                            className="h-8 w-8 rounded-lg border border-[#f2dcc9] bg-white text-sm text-[#b18876] transition hover:bg-[#fff8ee]"
                          >
                            ✎
                          </button>
                        </div>
                      </div>

                      {editingId === note.id ? (
                        <div className="flex flex-1 flex-col">
                          <textarea
                            value={editingValue}
                            onChange={(event) => setEditingValue(event.target.value)}
                            rows={7}
                            className="min-h-[150px] w-full flex-1 resize-none rounded-lg border border-[#f2dcc9] bg-[#fffaf4] px-3 py-2 text-sm leading-6 outline-none transition focus:border-[#9bd8ce] focus:bg-white focus:ring-4 focus:ring-[#dcfbf5]"
                          />
                          <div className="mt-3 flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => saveEdit(note.id)}
                              className="h-9 rounded-lg bg-[#f2a7b8] px-3 text-sm font-semibold text-white"
                            >
                              保存
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditingValue("");
                              }}
                              className="h-9 rounded-lg border border-[#f2dcc9] bg-white px-3 text-sm font-medium text-[#846759]"
                            >
                              取消
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="line-clamp-6 flex-1 whitespace-pre-wrap break-words text-sm leading-6 text-[#846759]">
                          {note.content}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap gap-2">
                        {note.tags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setQuery(tag)}
                            className="rounded-md bg-[#edfffb] px-2 py-1 text-xs font-medium text-[#42786f]"
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>

                      <footer className="mt-4 flex items-center justify-between gap-3 border-t border-[#f8eadf] pt-3">
                        <span className="text-xs text-[#b89786]">
                          {formatDate(note.createdAt)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateNote(note.id, { done: !note.done })}
                            className={`h-8 rounded-lg border px-2 text-xs font-semibold transition ${
                              note.done
                                ? "border-[#b9eadf] bg-[#edfffb] text-[#42786f]"
                                : "border-[#f2dcc9] bg-white text-[#846759] hover:bg-[#fff8ee]"
                            }`}
                          >
                            {note.done ? "已完成" : "待推进"}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteNote(note.id)}
                            className="h-8 rounded-lg border border-[#f2dcc9] bg-white px-2 text-xs font-semibold text-[#b18876] transition hover:border-[#f2a7b8] hover:bg-[#fff0f4] hover:text-[#9f4f62]"
                          >
                            删除
                          </button>
                        </div>
                      </footer>
                    </article>
                  );
                })}
              </section>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

export default App;
