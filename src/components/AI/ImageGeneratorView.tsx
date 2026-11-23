import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Wand2,
  Download,
  FileCode2,
  Copy,
  Check,
  RefreshCw,
  Trash2,
  Maximize2,
  X,
  AlertCircle,
  Loader2,
  Square,
  Bot,
  Image as ImageIcon,
  Palette,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  AiGeneratedImage,
  AiImageAspectRatio,
  AiImageStyle,
} from '../../types';
import {
  AI_IMAGE_RATIOS,
  AI_IMAGE_STARTER_PROMPTS,
  AI_IMAGE_STYLES,
  clearAiImageGallery,
  deleteAiImageFromGallery,
  downloadGeneratedImageAsPng,
  downloadGeneratedImageAsSvg,
  enhanceAiImagePrompt,
  generateAiImage,
  loadSavedAiImages,
  saveAiImageToGallery,
} from '../../services/aiImageService';

interface ImageGeneratorViewProps {
  onOpenAiChat?: () => void;
}

export const ImageGeneratorView: React.FC<ImageGeneratorViewProps> = ({
  onOpenAiChat,
}) => {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || 'guest';

  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<AiImageStyle>('nepali_heritage');
  const [aspectRatio, setAspectRatio] = useState<AiImageAspectRatio>('16:9');
  const [gallery, setGallery] = useState<AiGeneratedImage[]>([]);
  const [activeImage, setActiveImage] = useState<AiGeneratedImage | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [downloadingPngId, setDownloadingPngId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<AiGeneratedImage | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const saved = loadSavedAiImages(uid);
    setGallery(saved);
    setActiveImage((prev) => prev || saved[0] || null);
  }, [uid]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleEnhancePrompt = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || isEnhancing || isGenerating) return;
    setIsEnhancing(true);
    setErrorBanner(null);
    try {
      const enhanced = await enhanceAiImagePrompt(trimmed, style);
      setPrompt(enhanced);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Could not enhance prompt right now.'
      );
    } finally {
      setIsEnhancing(false);
    }
  };

  const runGeneration = async (opts?: {
    overridePrompt?: string;
    overrideStyle?: AiImageStyle;
    overrideRatio?: AiImageAspectRatio;
    variationNote?: string;
  }) => {
    const targetPrompt = (opts?.overridePrompt ?? prompt).trim();
    const targetStyle = opts?.overrideStyle ?? style;
    const targetRatio = opts?.overrideRatio ?? aspectRatio;

    if (!targetPrompt || isGenerating) return;

    if (opts?.overridePrompt !== undefined) setPrompt(opts.overridePrompt);
    if (opts?.overrideStyle !== undefined) setStyle(opts.overrideStyle);
    if (opts?.overrideRatio !== undefined) setAspectRatio(opts.overrideRatio);

    setErrorBanner(null);
    setIsGenerating(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const created = await generateAiImage({
        prompt: targetPrompt,
        style: targetStyle,
        aspectRatio: targetRatio,
        variationNote: opts?.variationNote,
        signal: controller.signal,
      });

      const updatedGallery = saveAiImageToGallery(uid, created);
      setGallery(updatedGallery);
      setActiveImage(created);
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (!isAbort) {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : 'Could not generate image right now. Please try again.'
        );
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsGenerating(false);
  };

  const handleDownloadPng = async (item: AiGeneratedImage) => {
    setDownloadingPngId(item.id);
    setErrorBanner(null);
    try {
      await downloadGeneratedImageAsPng(item, 2);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'PNG download failed. Try SVG download instead.'
      );
    } finally {
      setDownloadingPngId(null);
    }
  };

  const handleCopyPrompt = (item: AiGeneratedImage) => {
    navigator.clipboard?.writeText(item.prompt).catch(() => {});
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDeleteImage = (imageId: string) => {
    const remaining = deleteAiImageFromGallery(uid, imageId);
    setGallery(remaining);
    if (activeImage?.id === imageId) {
      setActiveImage(remaining[0] || null);
    }
    if (lightboxImage?.id === imageId) {
      setLightboxImage(null);
    }
  };

  const handleClearGallery = () => {
    clearAiImageGallery(uid);
    setGallery([]);
    setActiveImage(null);
    setConfirmClearAll(false);
  };

  const getStyleLabel = (styleId: AiImageStyle) =>
    AI_IMAGE_STYLES.find((s) => s.id === styleId)?.label || styleId;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F7F8FC] dark:bg-[#090D16] px-4 sm:px-6 py-5 pb-20 lg:pb-8">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Studio Header */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0E1320] px-5 py-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#003893] to-[#DC143C] text-white flex items-center justify-center shadow-md shadow-[#003893]/20 shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                AI Image Studio
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Connect Nepal AI · Generate custom illustrations, posters, logos &amp; Nepali art
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenAiChat && (
              <button
                type="button"
                onClick={onOpenAiChat}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#151C2E] hover:border-[#003893]/60 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Bot className="w-3.5 h-3.5 text-[#003893] dark:text-blue-400" />
                <span>Open AI Chat</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Error */}
        {errorBanner && (
          <div className="px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="break-words">{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer shrink-0"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Controls Panel */}
          <div className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0E1320] p-4 sm:p-5 space-y-4 shadow-xs">
            {/* Prompt Input */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="ai-image-prompt-input"
                  className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Describe Your Image
                </label>
                <button
                  type="button"
                  disabled={!prompt.trim() || isEnhancing || isGenerating}
                  onClick={handleEnhancePrompt}
                  className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-[#003893] dark:text-blue-300 text-[11px] font-bold flex items-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
                  title="Expand your short idea into a rich visual prompt"
                >
                  {isEnhancing ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>{isEnhancing ? 'Enhancing...' : 'Enhance'}</span>
                </button>
              </div>
              <textarea
                id="ai-image-prompt-input"
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    runGeneration();
                  }
                }}
                placeholder="नेपाली वा अंग्रेजीमा वर्णन लेख्नुहोस् — e.g. Golden sunrise over Machhapuchhre reflected on Fewa Lake with prayer flags..."
                disabled={isGenerating}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#151C2E] border border-slate-200 dark:border-slate-700/90 focus:border-[#003893] dark:focus:border-blue-500 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none resize-none leading-relaxed"
              />
            </div>

            {/* Aspect Ratio Selector */}
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Aspect Ratio
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {AI_IMAGE_RATIOS.map((r) => {
                  const active = aspectRatio === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setAspectRatio(r.id)}
                      className={`py-2 px-1 rounded-xl border text-center transition-all cursor-pointer ${
                        active
                          ? 'bg-[#003893] border-[#003893] text-white shadow-sm'
                          : 'bg-slate-50 dark:bg-[#151C2E] border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:border-[#003893]/50'
                      }`}
                    >
                      <div className="text-xs font-extrabold leading-none">{r.label}</div>
                      <div
                        className={`text-[10px] mt-1 ${
                          active ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {r.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Artistic Style Picker */}
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Art Style
              </p>
              <div className="grid grid-cols-2 gap-2">
                {AI_IMAGE_STYLES.map((s) => {
                  const active = style === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setStyle(s.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#DC143C] bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-[#DC143C]/40'
                          : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#151C2E] hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-3 h-3 rounded-full bg-gradient-to-br ${s.swatch} shrink-0`}
                        />
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {s.label}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                        {s.shortDesc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Generate CTA */}
            <div className="pt-1">
              {isGenerating ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="w-full min-h-[46px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>Stop Generating</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!prompt.trim()}
                  onClick={() => runGeneration()}
                  className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#003893] to-[#DC143C] hover:opacity-95 disabled:opacity-40 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md shadow-[#003893]/20 transition-opacity cursor-pointer"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>Generate Image</span>
                </button>
              )}
              <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center mt-2">
                Tip: Press Ctrl + Enter to generate · Exports in HD PNG &amp; crisp SVG
              </p>
            </div>
          </div>

          {/* Right Preview Stage & Inspiration */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5">
            {/* Live Canvas Card */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0E1320] overflow-hidden shadow-xs">
              {isGenerating ? (
                <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center min-h-[380px] bg-gradient-to-br from-slate-900 via-[#0F172A] to-[#1A1026] text-white">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#003893] to-[#DC143C] flex items-center justify-center shadow-xl shadow-[#003893]/30 mb-4">
                    <Loader2 className="w-8 h-8 animate-spin" />
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                    Crafting your artwork...
                  </h2>
                  <p className="text-xs text-slate-300 mt-1.5 max-w-md line-clamp-2">
                    “{prompt}”
                  </p>
                  <div className="mt-4 flex items-center gap-2 text-[11px] font-bold text-slate-300">
                    <span className="px-2.5 py-1 rounded-lg bg-white/10">
                      {getStyleLabel(style)}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-white/10">
                      {aspectRatio}
                    </span>
                  </div>
                </div>
              ) : activeImage ? (
                <div>
                  <div className="relative bg-slate-950/95 flex items-center justify-center p-3 sm:p-5 min-h-[340px]">
                    <img
                      src={activeImage.svgDataUrl}
                      alt={activeImage.title}
                      referrerPolicy="no-referrer"
                      onClick={() => setLightboxImage(activeImage)}
                      className="max-h-[480px] w-auto max-w-full rounded-xl shadow-2xl object-contain cursor-zoom-in"
                    />
                    <button
                      type="button"
                      onClick={() => setLightboxImage(activeImage)}
                      className="absolute top-4 right-4 p-2 rounded-xl bg-slate-900/80 hover:bg-slate-900 text-white border border-white/15 backdrop-blur-xs cursor-pointer"
                      title="Full-screen preview"
                      aria-label="Full-screen preview"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Artwork Details & Action Toolbar */}
                  <div className="p-4 sm:p-5 space-y-3 border-t border-slate-200/80 dark:border-slate-800">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                          {activeImage.title}
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                          {activeImage.caption}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {getStyleLabel(activeImage.style)}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {activeImage.aspectRatio}
                        </span>
                        {typeof activeImage.latencyMs === 'number' && (
                          <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {(activeImage.latencyMs / 1000).toFixed(1)}s
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={downloadingPngId === activeImage.id}
                        onClick={() => handleDownloadPng(activeImage)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#003893] hover:bg-[#002d75] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
                      >
                        {downloadingPngId === activeImage.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>Download PNG (HD)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => downloadGeneratedImageAsSvg(activeImage)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#151C2E] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5" />
                        <span>SVG</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          runGeneration({
                            overridePrompt: activeImage.prompt,
                            overrideStyle: activeImage.style,
                            overrideRatio: activeImage.aspectRatio,
                            variationNote:
                              'Create a fresh alternate composition and lighting variation while keeping the core subject.',
                          })
                        }
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#151C2E] hover:border-[#DC143C]/60 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Remix</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyPrompt(activeImage)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#151C2E] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedId === activeImage.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Copied
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Prompt</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteImage(activeImage.id)}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold flex items-center gap-1 ml-auto cursor-pointer"
                        title="Delete from gallery"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-6 sm:p-8 text-center">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#003893] to-[#DC143C] text-white flex items-center justify-center shadow-lg shadow-[#003893]/20 mb-3">
                    <ImageIcon className="w-7 h-7" />
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Create Your First AI Artwork
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Describe any scene in Nepali or English, choose a style, or tap a starter idea below to generate instantly.
                  </p>
                </div>
              )}
            </div>

            {/* Quick-Start Prompts */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0E1320] p-4 sm:p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Quick-Start Ideas
                </h3>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  Tap any prompt to generate
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {AI_IMAGE_STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    disabled={isGenerating}
                    onClick={() =>
                      runGeneration({
                        overridePrompt: item.prompt,
                        overrideStyle: item.style,
                        overrideRatio: item.aspectRatio,
                      })
                    }
                    className="p-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151C2E] hover:border-[#003893]/60 dark:hover:border-blue-500/60 text-left transition-all group cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <p className="text-xs font-extrabold text-[#003893] dark:text-blue-400 group-hover:text-[#DC143C] dark:group-hover:text-rose-400 truncate">
                        {item.title}
                      </p>
                      <span className="text-[10px] font-bold text-slate-400 shrink-0">
                        {item.aspectRatio}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 line-clamp-2 leading-relaxed">
                      {item.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Personal Creations Gallery */}
            {gallery.length > 0 && (
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0E1320] p-4 sm:p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      My Creations
                    </h3>
                    <span className="text-xs font-bold text-slate-400 tabular-nums">
                      ({gallery.length})
                    </span>
                  </div>

                  {confirmClearAll ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        Clear all?
                      </span>
                      <button
                        type="button"
                        onClick={handleClearGallery}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Yes, Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      className="text-[11px] font-bold text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    >
                      Clear Gallery
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {gallery.map((item) => {
                    const selected = activeImage?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`group rounded-xl overflow-hidden border transition-all bg-slate-950 ${
                          selected
                            ? 'border-[#DC143C] ring-2 ring-[#DC143C]/30'
                            : 'border-slate-200 dark:border-slate-800 hover:border-[#003893]/60'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveImage(item);
                            setPrompt(item.prompt);
                            setStyle(item.style);
                            setAspectRatio(item.aspectRatio);
                          }}
                          className="w-full aspect-square overflow-hidden flex items-center justify-center bg-slate-950 cursor-pointer"
                        >
                          <img
                            src={item.svgDataUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </button>
                        <div className="p-2 bg-white dark:bg-[#111726] flex items-center justify-between gap-1">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                              {item.title}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {item.aspectRatio} · {getStyleLabel(item.style)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDownloadPng(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#003893] dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                            title="Download PNG"
                            aria-label="Download PNG"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-Screen Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-5xl w-full max-h-[92vh] bg-[#0E1320] border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-white truncate">
                  {lightboxImage.title}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {lightboxImage.prompt}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadPng(lightboxImage)}
                  className="px-3 py-1.5 rounded-xl bg-[#003893] hover:bg-[#002d75] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadGeneratedImageAsSvg(lightboxImage)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-950">
              <img
                src={lightboxImage.svgDataUrl}
                alt={lightboxImage.title}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto max-w-full rounded-xl shadow-2xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
