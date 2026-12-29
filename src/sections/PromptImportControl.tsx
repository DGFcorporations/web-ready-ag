import { useRef, useState } from "react";
import { trpc } from "@/providers/trpc";
import { AlertTriangle, CheckCircle2, ClipboardPaste, Upload } from "lucide-react";

type PromptImportFormat = "auto" | "csv" | "json";

interface PromptBatchPreview {
  format: "csv" | "json";
  benchmark: {
    totalRuns: number;
    uniquePromptsCount: number;
    enginesCovered: string[];
    referenceRatePct: number;
    shareOfModelPct: number;
    passes25PromptMinimum: boolean;
    passes5EngineMinimum: boolean;
    passesSentimentTarget: boolean;
  };
}

function issuesFromError(err: unknown): string[] {
  const message = err instanceof Error ? err.message : String(err);
  const lines = message
    .split("\n")
    .map((line) => line.replace(/^-\s*/, "").trim())
    .filter((line) => line.length > 0 && line !== "Buyer-prompt import failed:");
  return lines.length > 0 ? lines : [message];
}

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the selected file."));
    reader.readAsText(file);
  });
}

function metLabel(met: boolean): string {
  return met ? "met" : "not met";
}

export default function PromptImportControl() {
  const previewMutation = trpc.enterprise.previewPromptBatch.useMutation();
  const importMutation = trpc.enterprise.importPromptBatch.useMutation();
  const [domain, setDomain] = useState("");
  const [format, setFormat] = useState<PromptImportFormat>("auto");
  const [content, setContent] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<PromptBatchPreview | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [result, setResult] = useState<{ inserted: number } | null>(null);
  const [busy, setBusy] = useState<"check" | "save" | null>(null);
  const fileReadId = useRef(0);

  const clearCheck = () => {
    setPreview(null);
    setIssues([]);
    setResult(null);
  };

  const handleFileChange = async (file: File | undefined) => {
    clearCheck();
    const readId = fileReadId.current + 1;
    fileReadId.current = readId;
    if (!file) {
      setFileName(null);
      return;
    }
    setFileName(file.name);
    try {
      const text = await readFileText(file);
      if (fileReadId.current !== readId) return;
      setContent(text);
    } catch (err) {
      if (fileReadId.current !== readId) return;
      setContent("");
      setIssues(issuesFromError(err));
    }
  };

  const handleCheck = async () => {
    if (busy || !content.trim()) return;
    setBusy("check");
    setIssues([]);
    setResult(null);
    try {
      const data = await previewMutation.mutateAsync({ content, format });
      setPreview(data);
    } catch (err) {
      setPreview(null);
      setIssues(issuesFromError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    if (busy || !preview || !domain.trim()) return;
    setBusy("save");
    setIssues([]);
    try {
      const data = await importMutation.mutateAsync({
        domain: domain.trim(),
        content,
        format,
      });
      setPreview(null);
      setResult({ inserted: data.inserted });
    } catch (err) {
      setIssues(issuesFromError(err));
    } finally {
      setBusy(null);
    }
  };

  const canSave = Boolean(preview) && domain.trim().length > 0 && busy === null;

  return (
    <div className="mt-4 border border-[#2A2A2A] bg-[#0A0A0A] p-4 space-y-3">
      <div className="flex items-center gap-2">
        <ClipboardPaste size={14} className="text-[#C8A45C]" />
        <h3 className="text-white font-semibold text-[14px]">Buyer-Prompt Import</h3>
      </div>
      <p className="text-[#A3A3A3] text-[12px]">
        Paste CSV or JSON, or upload a file. Check rows before you save.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="block text-[12px] font-mono uppercase text-[#8A8A8A]">
          Domain
          <input
            type="text"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="example.com"
            className="mt-1 w-full bg-[#141414] border border-[#2A2A2A] px-3 py-2 text-[13px] text-white placeholder:text-[#5A5A5A]"
          />
        </label>
        <label className="block text-[12px] font-mono uppercase text-[#8A8A8A]">
          Format
          <select
            value={format}
            onChange={(e) => {
              setFormat(e.target.value as PromptImportFormat);
              clearCheck();
            }}
            className="mt-1 w-full bg-[#141414] border border-[#2A2A2A] px-3 py-2 text-[13px] text-white"
          >
            <option value="auto">Auto-detect</option>
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
          </select>
        </label>
        <label className="block text-[12px] font-mono uppercase text-[#8A8A8A]">
          Upload file
          <input
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              void handleFileChange(file);
            }}
            className="mt-1 block w-full text-[12px] text-[#D4D4D4] file:mr-2 file:border-0 file:bg-[#C8A45C] file:px-2 file:py-1 file:text-[12px] file:font-semibold file:text-[#0A0A0A]"
          />
        </label>
      </div>

      {fileName && (
        <p className="text-[11px] font-mono text-[#8A8A8A]">Loaded file: {fileName}</p>
      )}

      <label className="block text-[12px] font-mono uppercase text-[#8A8A8A]">
        CSV or JSON content
        <textarea
          value={content}
          onChange={(e) => {
            fileReadId.current += 1;
            setContent(e.target.value);
            setFileName(null);
            clearCheck();
          }}
          rows={7}
          placeholder={"prompt,stage,engine,citedBrand,provenance,sentiment\nbest clinic in austin,decision,chatgpt,true,owned,favorable"}
          className="mt-1 w-full bg-[#141414] border border-[#2A2A2A] px-3 py-2 text-[12px] font-mono text-white placeholder:text-[#5A5A5A]"
        />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleCheck()}
          disabled={busy !== null || content.trim().length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#C8A45C] text-[#0A0A0A] font-mono text-[12px] font-semibold disabled:opacity-50"
        >
          <Upload size={13} />
          {busy === "check" ? "Checking..." : "Check rows"}
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={!canSave}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#234524] text-white font-mono text-[12px] font-semibold disabled:opacity-40"
        >
          <CheckCircle2 size={13} />
          {busy === "save" ? "Saving..." : "Save import"}
        </button>
        {!preview && (
          <span className="text-[11px] text-[#8A8A8A]">
            Check rows to enable save.
          </span>
        )}
      </div>

      {issues.length > 0 && (
        <div role="alert" className="border border-red-500/40 bg-red-500/10 p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-red-300 font-semibold text-[12px]">
            <AlertTriangle size={13} />
            Import errors. Fix them before saving.
          </div>
          <ul className="list-disc pl-5 text-[12px] text-red-200 font-mono space-y-0.5">
            {issues.map((issue, index) => (
              <li key={`${index}-${issue}`}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {preview && (
        <div
          role="status"
          className="border border-[#C8A45C]/40 bg-[#141414] p-3 space-y-1 text-[12px] text-[#D4D4D4]"
        >
          <div className="text-[#C8A45C] font-semibold">
            Ready to save: {preview.benchmark.totalRuns} rows ·{" "}
            {preview.benchmark.uniquePromptsCount} unique prompts · {preview.format.toUpperCase()}
          </div>
          <div>
            Engines covered: {preview.benchmark.enginesCovered.join(", ") || "none"}
          </div>
          <div className="font-mono">
            Reference rate: {preview.benchmark.referenceRatePct.toFixed(1)}% · Share of
            model: {preview.benchmark.shareOfModelPct.toFixed(1)}%
          </div>
          <div className="font-mono">
            25-prompt minimum: {metLabel(preview.benchmark.passes25PromptMinimum)} ·
            5-engine minimum: {metLabel(preview.benchmark.passes5EngineMinimum)} · 90%
            favorable sentiment: {metLabel(preview.benchmark.passesSentimentTarget)}
          </div>
        </div>
      )}

      {result && (
        <div
          role="status"
          className="border border-green-500/40 bg-green-500/10 p-3 text-[12px] text-green-200"
        >
          Saved {result.inserted} prompt runs.
        </div>
      )}
    </div>
  );
}
