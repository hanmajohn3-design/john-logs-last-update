import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trophy, Quote, ImageIcon, Upload, Lock, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { WorkoutCalendar } from "./WorkoutCalendar";

const PERSONAL_BESTS_ORDER = [
  { key: "leg_press", label: "LEG PRESS" },
  { key: "free_bar_squat", label: "FREE BAR SQUATS" },
  { key: "smith_squat", label: "SMITH MACHINE SQUATS" },
  { key: "bench_press", label: "BENCH PRESS" },
  { key: "deadlift", label: "DEAD LIFT" },
  { key: "arm_curl", label: "1 ARM CURL" },
];

function ImageUploadModal({ type, onClose }: { type: "before" | "now"; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async () => {
    if (!file || !pw) { setError("Password and image required."); return; }
    setLoading(true); setError("");
    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const data = (e.target?.result as string).split(",")[1];
        const mimeType = file.type || "image/jpeg";
        const res = await fetch("/api/profile-images", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: pw, type, data, mimeType }),
        });
        const json = await res.json();
        if (!res.ok) { setError(json.message || "Upload failed."); setLoading(false); return; }
        qc.invalidateQueries({ queryKey: ["/api/profile-images"] });
        onClose();
      };
      reader.readAsDataURL(file);
    } catch {
      setError("Upload failed. Try again."); setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="glass-panel p-5 rounded-2xl w-full max-w-sm border border-[#7c5cff]/30"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 mb-4">
          <Lock size={16} className="text-[#7c5cff]" />
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            Upload {type === "before" ? "BEFORE" : "NOW"} Photo
          </h3>
        </div>
        <div className="space-y-3">
          <div
            className="border-2 border-dashed border-white/10 rounded-xl p-5 text-center cursor-pointer hover:border-[#7c5cff]/40 transition-all"
            onClick={() => inputRef.current?.click()}
          >
            {file ? (
              <p className="text-sm text-white/70">{file.name}</p>
            ) : (
              <>
                <Upload size={24} className="mx-auto mb-2 text-white/30" />
                <p className="text-xs text-white/40">Click to select image (JPG, PNG)</p>
              </>
            )}
            <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={e => setFile(e.target.files?.[0] || null)} />
          </div>
          <input
            type="password"
            placeholder="Password"
            value={pw}
            onChange={e => setPw(e.target.value)}
            className="w-full bg-white/[0.05] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/30 outline-none focus:border-[#7c5cff]/50"
            data-testid="input-upload-password"
          />
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button onClick={onClose} className="flex-1 py-2 rounded-xl border border-white/10 text-xs text-white/50 hover:text-white hover:bg-white/5 transition-all">Cancel</button>
            <button
              onClick={handleUpload}
              disabled={loading}
              className="flex-1 py-2 rounded-xl bg-[#7c5cff]/80 hover:bg-[#7c5cff] text-xs text-white font-medium transition-all disabled:opacity-50"
              data-testid="button-upload-image"
            >
              {loading ? "Uploading..." : "Upload"}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function ProfilePanel() {
  const [uploadModal, setUploadModal] = useState<"before" | "now" | null>(null);
  const [showImages, setShowImages] = useState(true);

  const { data: bests = [] } = useQuery<any[]>({
    queryKey: ["/api/personal-bests"],
    staleTime: 30000,
  });

  const { data: quoteData } = useQuery<{ content: string }>({
    queryKey: ["/api/quote"],
    staleTime: 30000,
  });

  const { data: images } = useQuery<{ before: string | null; now: string | null; beforeMime: string | null; nowMime: string | null }>({
    queryKey: ["/api/profile-images"],
    staleTime: 60000,
  });

  const bestMap: Record<string, string> = {};
  if (Array.isArray(bests)) {
    for (const b of bests) bestMap[b.key] = b.value || "";
  }

  const quote = quoteData?.content || "Push yourself. No one else is going to do it for you.";

  return (
    <div className="space-y-3 mb-5">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="glass-panel p-4"
        data-testid="personal-bests-panel"
      >
        <h3 className="text-sm font-bold text-white/90 flex items-center gap-2 uppercase tracking-wider mb-3">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#f59e0b]/20 to-[#f59e0b]/5 flex items-center justify-center">
            <Trophy size={13} className="text-[#f59e0b]" />
          </div>
          Personal Bests
          <span className="text-[10px] font-normal normal-case tracking-normal text-white/30 ml-auto">PRs</span>
        </h3>

        <div className="space-y-2">
          {PERSONAL_BESTS_ORDER.map((pr, i) => (
            <motion.div
              key={pr.key}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04, duration: 0.3 }}
              className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.05] transition-all"
              data-testid={`pr-${pr.key}`}
            >
              <span className="text-[11px] font-semibold text-white/60 uppercase tracking-wider">{pr.label}</span>
              <span className="text-[13px] font-bold text-white font-mono">
                {bestMap[pr.key] ? (
                  <span className="text-[#f59e0b]">{bestMap[pr.key]}</span>
                ) : (
                  <span className="text-white/20 text-[11px]">not set</span>
                )}
              </span>
            </motion.div>
          ))}
        </div>

        <div className="mt-2 pt-2 border-t border-white/[0.06]">
          <p className="text-[10px] text-white/20 text-center">Set values via AI chat — e.g. "set my deadlift to 200 lbs"</p>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.05 }}
        className="glass-panel p-4"
        data-testid="progress-photos-panel"
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-white/90 flex items-center gap-2 uppercase tracking-wider">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#38bdf8]/20 to-[#38bdf8]/5 flex items-center justify-center">
              <ImageIcon size={13} className="text-[#38bdf8]" />
            </div>
            Progress Photos
          </h3>
          <button
            onClick={() => setShowImages(p => !p)}
            className="p-1 rounded-lg hover:bg-white/5 transition-all text-white/30 hover:text-white/60"
          >
            {showImages ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

        <AnimatePresence>
          {showImages && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="grid grid-cols-2 gap-3">
                {(["before", "now"] as const).map(type => (
                  <div key={type} className="space-y-2">
                    <div
                      className="relative aspect-[3/4] rounded-xl overflow-hidden border border-white/[0.08] bg-white/[0.03] cursor-pointer group"
                      onClick={() => setUploadModal(type)}
                      data-testid={`photo-${type}`}
                    >
                      {images?.[type] ? (
                        <>
                          <img
                            src={`data:${images[type === "before" ? "beforeMime" : "nowMime"] || "image/jpeg"};base64,${images[type]}`}
                            alt={type}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all flex items-center justify-center">
                            <Upload size={20} className="text-white opacity-0 group-hover:opacity-100 transition-all" />
                          </div>
                        </>
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/20 group-hover:text-white/40 transition-all">
                          <Upload size={22} />
                          <span className="text-[10px] uppercase tracking-wider">Upload</span>
                        </div>
                      )}
                    </div>
                    <p className="text-center text-[10px] font-bold uppercase tracking-wider text-white/40">
                      {type === "before" ? "BEFORE" : "NOW"}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-white/20 text-center mt-2">Password required to upload</p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        className="glass-panel p-4"
        data-testid="quote-panel"
      >
        <div className="flex items-start gap-3">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#7c5cff]/20 to-[#7c5cff]/5 flex items-center justify-center flex-shrink-0 mt-0.5">
            <Quote size={12} className="text-[#7c5cff]" />
          </div>
          <div>
            <p className="text-[13px] italic text-white/70 leading-relaxed" data-testid="text-quote">"{quote}"</p>
            <p className="text-[10px] text-white/20 mt-1.5">Update via AI — e.g. "change quote to ..."</p>
          </div>
        </div>
      </motion.div>

      <WorkoutCalendar />

      <AnimatePresence>
        {uploadModal && (
          <ImageUploadModal type={uploadModal} onClose={() => setUploadModal(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}
