import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Database,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  BankQuestionItem,
  QuizDomainOption,
  QuizTrackOption,
} from "../types/portal";

interface QuestionBankExplorerCardProps {
  questionBank: BankQuestionItem[];
  onAddQuestion?: (item: Omit<BankQuestionItem, "id">) => void;
  onUpdateQuestion: (item: BankQuestionItem) => void;
  onDeleteQuestion: (id: string) => void;
  onDownloadCsv: (domainFilter: string, trackFilter: string) => void;
  title?: string;
  subtitle?: string;
  showCreateButton?: boolean;
  /** Hide add, edit and delete controls (examiners can browse but not change questions). */
  readOnly?: boolean;
}

const POOL_TABS: Array<{
  key: string;
  label: string;
  domain: string;
  track: string;
}> = [
  { key: "ALL", label: "All 4 Banks", domain: "ALL", track: "ALL" },
  { key: "DS_INT", label: "DS • Internship", domain: "DATA_SCIENCE", track: "INTERNSHIP" },
  { key: "DS_FT", label: "DS • Full-Time", domain: "DATA_SCIENCE", track: "SOFTWARE_DEVELOPMENT" },
  { key: "SD_INT", label: "SD • Internship", domain: "SOFTWARE_DEVELOPMENT", track: "INTERNSHIP" },
  { key: "SD_FT", label: "SD • Full-Time", domain: "SOFTWARE_DEVELOPMENT", track: "SOFTWARE_DEVELOPMENT" },
];

export default function QuestionBankExplorerCard({
  questionBank,
  onAddQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
  onDownloadCsv,
  title = "Complete Question Bank Explorer & CRUD Manager",
  subtitle = "Inspect, search, edit, add, delete, and export questions across all 4 assessment banks.",
  showCreateButton = true,
  readOnly = false,
}: QuestionBankExplorerCardProps) {
  const [selectedPoolKey, setSelectedPoolKey] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<BankQuestionItem | null>(null);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [newDomain, setNewDomain] = useState<QuizDomainOption>("DATA_SCIENCE");
  const [newTrack, setNewTrack] = useState<QuizTrackOption>("INTERNSHIP");
  const [newPrompt, setNewPrompt] = useState<string>("");
  const [newOpts, setNewOpts] = useState<[string, string, string, string]>(["", "", "", ""]);
  const [newCorrectIdx, setNewCorrectIdx] = useState<number>(0);

  const activePool = POOL_TABS.find((t) => t.key === selectedPoolKey) || POOL_TABS[0];

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return questionBank.filter((item) => {
      if (activePool.domain !== "ALL" && item.domain !== activePool.domain) return false;
      if (activePool.track !== "ALL" && item.track !== activePool.track) return false;
      if (!q) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.options.some((opt) => opt.toLowerCase().includes(q))
      );
    });
  }, [questionBank, activePool, searchQuery]);

  const startEdit = (item: BankQuestionItem) => {
    setEditingId(item.id);
    setEditDraft({
      ...item,
      options: [...item.options],
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const saveEdit = () => {
    if (!editDraft) return;
    const trimmedPrompt = editDraft.prompt.trim();
    const trimmedOpts = editDraft.options.map((o) => o.trim());
    if (!trimmedPrompt || trimmedOpts.some((o) => !o)) return;
    onUpdateQuestion({
      ...editDraft,
      prompt: trimmedPrompt,
      options: trimmedOpts,
    });
    setEditingId(null);
    setEditDraft(null);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddQuestion) return;
    const trimmedPrompt = newPrompt.trim();
    const trimmedOpts = newOpts.map((o) => o.trim());
    if (!trimmedPrompt || trimmedOpts.some((o) => !o)) return;
    onAddQuestion({
      domain: newDomain,
      track: newTrack,
      prompt: trimmedPrompt,
      options: trimmedOpts,
      correctIndex: newCorrectIdx,
    });
    setNewPrompt("");
    setNewOpts(["", "", "", ""]);
    setNewCorrectIdx(0);
    setIsCreating(false);
  };

  return (
    <div className="bg-surface-2 border border-line rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
        <div>
          <h3 className="text-sm font-bold text-ink flex items-center gap-2">
            <Database className="w-4 h-4 text-maroon-700" />
            {title}
          </h3>
          <p className="text-xs text-muted mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!readOnly && showCreateButton && onAddQuestion && (
            <button
              type="button"
              onClick={() => setIsCreating((v) => !v)}
              className="px-3 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              {isCreating ? "Close Form" : "New Question"}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDownloadCsv(activePool.domain, activePool.track)}
            className="px-3 py-1.5 rounded-lg bg-success-bg hover:bg-success-bg border border-[#bfe0cd] text-success text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Download className="w-3.5 h-3.5" />
            Download {activePool.key === "ALL" ? `All (${questionBank.length})` : `Filtered (${filteredQuestions.length})`} CSV
          </button>
        </div>
      </div>

      {isCreating && onAddQuestion && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-4 rounded-xl bg-white border border-maroon-100 space-y-3 text-xs"
        >
          <div className="font-semibold text-maroon-700">Add new question to bank</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value as QuizDomainOption)}
              className="bg-surface-2 border border-line-strong rounded-lg px-2.5 py-2 text-ink"
            >
              <option value="DATA_SCIENCE">Data Science</option>
              <option value="SOFTWARE_DEVELOPMENT">Software Development</option>
            </select>
            <select
              value={newTrack}
              onChange={(e) => setNewTrack(e.target.value as QuizTrackOption)}
              className="bg-surface-2 border border-line-strong rounded-lg px-2.5 py-2 text-ink"
            >
              <option value="INTERNSHIP">Internship</option>
              <option value="SOFTWARE_DEVELOPMENT">Full-Time placement</option>
            </select>
            <select
              value={newCorrectIdx}
              onChange={(e) => setNewCorrectIdx(Number(e.target.value))}
              className="bg-surface-2 border border-line-strong rounded-lg px-2.5 py-2 text-ink"
            >
              <option value={0}>Correct: Option A</option>
              <option value={1}>Correct: Option B</option>
              <option value={2}>Correct: Option C</option>
              <option value={3}>Correct: Option D</option>
            </select>
          </div>
          <input
            type="text"
            required
            value={newPrompt}
            onChange={(e) => setNewPrompt(e.target.value)}
            placeholder="Enter question prompt..."
            className="w-full bg-surface-2 border border-line-strong rounded-lg px-3 py-2 text-ink"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(["Option A", "Option B", "Option C", "Option D"] as const).map((ph, idx) => (
              <input
                key={ph}
                type="text"
                required
                value={newOpts[idx]}
                onChange={(e) => {
                  const next: [string, string, string, string] = [...newOpts] as [string, string, string, string];
                  next[idx] = e.target.value;
                  setNewOpts(next);
                }}
                placeholder={ph}
                className="bg-surface-2 border border-line-strong rounded-lg px-2.5 py-1.5 text-ink"
              />
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="px-3 py-1.5 rounded-lg bg-[#efecea] text-ink-2 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white font-semibold"
            >
              Save question
            </button>
          </div>
        </form>
      )}

      {/* Pool Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {POOL_TABS.map((tab) => {
            const cnt = questionBank.filter((item) => {
              if (tab.domain !== "ALL" && item.domain !== tab.domain) return false;
              if (tab.track !== "ALL" && item.track !== tab.track) return false;
              return true;
            }).length;
            const active = selectedPoolKey === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedPoolKey(tab.key)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                  active
                    ? "bg-maroon-50 border-maroon-700 text-ink"
                    : "bg-white border-line text-muted hover:text-ink"
                }`}
              >
                {tab.label} ({cnt})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-faint absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions or options..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white border border-line text-xs text-ink placeholder-faint"
          />
        </div>
      </div>

      {/* Scrollable Question List with Inline Edit & Delete */}
      <div className="max-h-[460px] overflow-y-auto space-y-2.5 pr-1">
        {filteredQuestions.length === 0 ? (
          <div className="p-6 text-center text-xs text-faint border border-dashed border-line rounded-xl">
            No questions match the current bank filter or search query.
          </div>
        ) : (
          filteredQuestions.map((q, index) => {
            const isEditing = editingId === q.id && editDraft !== null;
            return (
              <div
                key={q.id}
                className="p-3.5 rounded-xl bg-white border border-line hover:border-line-strong transition space-y-2.5 text-xs"
              >
                {isEditing && editDraft ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-maroon-700">Editing {q.id}</span>
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={editDraft.domain}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, domain: e.target.value as QuizDomainOption })
                          }
                          className="bg-surface-2 border border-line-strong rounded px-2 py-1 text-ink"
                        >
                          <option value="DATA_SCIENCE">Data Science</option>
                          <option value="SOFTWARE_DEVELOPMENT">Software Development</option>
                        </select>
                        <select
                          value={editDraft.track}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, track: e.target.value as QuizTrackOption })
                          }
                          className="bg-surface-2 border border-line-strong rounded px-2 py-1 text-ink"
                        >
                          <option value="INTERNSHIP">Internship</option>
                          <option value="SOFTWARE_DEVELOPMENT">Full-Time placement</option>
                        </select>
                        <select
                          value={editDraft.correctIndex}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, correctIndex: Number(e.target.value) })
                          }
                          className="bg-surface-2 border border-line-strong rounded px-2 py-1 text-success"
                        >
                          <option value={0}>Correct: A</option>
                          <option value={1}>Correct: B</option>
                          <option value={2}>Correct: C</option>
                          <option value={3}>Correct: D</option>
                        </select>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={editDraft.prompt}
                      onChange={(e) => setEditDraft({ ...editDraft, prompt: e.target.value })}
                      className="w-full bg-surface-2 border border-line-strong rounded-lg px-3 py-1.5 text-ink"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {editDraft.options.map((opt, optIdx) => (
                        <input
                          key={optIdx}
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const updatedOpts = [...editDraft.options];
                            updatedOpts[optIdx] = e.target.value;
                            setEditDraft({ ...editDraft, options: updatedOpts });
                          }}
                          className="bg-surface-2 border border-line-strong rounded px-2.5 py-1 text-ink"
                        />
                      ))}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="px-2.5 py-1 rounded bg-[#efecea] text-ink-2 hover:text-ink flex items-center gap-1"
                      >
                        <X className="w-3 h-3" /> Cancel
                      </button>
                      <button
                        type="button"
                        onClick={saveEdit}
                        className="px-3 py-1 rounded bg-success hover:bg-[#17643f] text-white font-semibold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Save Changes
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] text-faint">#{index + 1}</span>
                        <span className="px-2 py-0.5 rounded bg-maroon-50 text-maroon-700 font-semibold text-[11px]">
                          {q.domain === "DATA_SCIENCE" ? "Data Science" : "Software Dev"}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-info-bg text-info font-semibold text-[11px]">
                          {q.track === "INTERNSHIP" ? "Internship" : "Full-Time Placement"}
                        </span>
                        <span className="font-mono text-[10px] text-faint">{q.id}</span>
                      </div>

                      {!readOnly && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(q)}
                          className="px-2 py-1 rounded bg-[#efecea] hover:bg-line-strong text-ink flex items-center gap-1 transition"
                          title="Edit question"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteQuestion(q.id)}
                          className="px-2 py-1 rounded bg-danger-bg hover:bg-danger-bg text-danger border border-[#f2c4bf] flex items-center gap-1 transition"
                          title="Delete question"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </div>
                      )}
                    </div>

                    <div className="font-medium text-ink leading-relaxed">{q.prompt}</div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctIndex;
                        const letter = String.fromCharCode(65 + optIdx);
                        return (
                          <div
                            key={optIdx}
                            className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-2 ${
                              isCorrect
                                ? "bg-success-bg border-[#bfe0cd] text-success font-semibold"
                                : "bg-surface-2 border-line text-muted"
                            }`}
                          >
                            <span className="font-mono text-[11px]">{letter}.</span>
                            <span className="flex-1">{opt}</span>
                            {isCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
