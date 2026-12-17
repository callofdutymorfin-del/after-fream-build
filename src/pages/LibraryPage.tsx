import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Film,
  Folder,
  FolderOpen,
  Grid2X2,
  Image as ImageIcon,
  Layers,
  List,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { LtrToken, useI18n } from '../i18n';
import type { MediaCategory, MediaItem, MediaSortBy, RuntimeEnvironment } from '../types/app';
import {
  computeLibraryCounts,
  filterAndSortMedia,
  formatBytes,
  formatDurationShort,
} from '../utils/appLogic';
import { Button, Dialog, Dropdown, Input, StatusBadge } from '../components/ui';

export interface LibraryPageProps {
  environment: RuntimeEnvironment;
  items: MediaItem[];
  outputFolder: string;
  onImportFiles: (files: FileList) => void;
  onToggleFavorite: (id: string) => void;
  onRenameItem: (id: string, nextName: string) => void;
  onDeleteItem: (id: string) => void;
  onSendToCompressor: (item: MediaItem) => void;
  onStartRecording: () => void;
  onNotify: (title: string, description?: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

const PAGE_SIZE = 6;

export const LibraryPage: React.FC<LibraryPageProps> = ({
  environment,
  items,
  outputFolder,
  onImportFiles,
  onToggleFavorite,
  onRenameItem,
  onDeleteItem,
  onSendToCompressor,
  onStartRecording,
  onNotify,
}) => {
  const { t, isRtl } = useI18n();
  const [category, setCategory] = useState<MediaCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<MediaSortBy>('date-desc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);

  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);
  const [renameTarget, setRenameTarget] = useState<MediaItem | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => computeLibraryCounts(items), [items]);
  const filtered = useMemo(
    () => filterAndSortMedia(items, category, searchQuery, sortBy),
    [items, category, searchQuery, sortBy]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const startIdx = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(filtered.length, safePage * PAGE_SIZE);

  const categories: Array<{
    id: MediaCategory;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    { id: 'all', label: t('libAllMedia'), icon: Folder },
    { id: 'recordings', label: t('libRecordings'), icon: Film },
    { id: 'replays', label: t('libInstantReplay'), icon: RotateCcw },
    { id: 'screenshots', label: t('libScreenshots'), icon: Camera },
    { id: 'compressed', label: t('libCompressed'), icon: Layers },
    { id: 'favorites', label: t('libFavorites'), icon: Star },
  ];

  const handleOpenFolder = () => {
    onNotify(
      t('libOpenFolder'),
      environment === 'web-preview'
        ? `Folder path: ${outputFolder} (opens Explorer on Windows desktop build).`
        : `Opened ${outputFolder}`,
      'info'
    );
  };

  const handleCopyPath = async (item: MediaItem) => {
    try {
      await navigator.clipboard.writeText(item.filePath);
      onNotify(t('libCopyPath'), item.filePath, 'success');
    } catch {
      onNotify(t('libCopyPath'), item.filePath, 'info');
    }
  };

  const handleCopyScreenshot = async (item: MediaItem) => {
    if (!item.objectUrl || typeof ClipboardItem === 'undefined') {
      onNotify(t('libCopyImage'), 'Direct image clipboard copy requires HTTPS or Windows desktop build.', 'info');
      return;
    }
    try {
      const resp = await fetch(item.objectUrl);
      const blob = await resp.blob();
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      onNotify(t('libCopyImage'), item.name, 'success');
    } catch {
      onNotify(t('libCopyImage'), 'Could not copy image to clipboard in this browser context.', 'warning');
    }
  };

  const PrevIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextIcon = isRtl ? ChevronLeft : ChevronRight;

  return (
    <section aria-label={t('navLibrary')} className="flex flex-1 h-full min-h-0 overflow-hidden">
      {/* Left Filter Sidebar matching middle-center reference panel */}
      <aside
        aria-label="Library categories"
        className="w-[196px] shrink-0 h-full border-e border-white/[0.06] bg-[#0B0A19]/65 px-3 py-5 flex flex-col gap-1.5"
      >
        {categories.map((cat) => {
          const Icon = cat.icon;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.id);
                setPage(1);
              }}
              aria-pressed={active}
              className={[
                'w-full h-10 px-3 rounded-xl flex items-center justify-between gap-2 text-[13px] transition-colors cursor-pointer',
                active
                  ? 'af-nav-active text-white font-semibold'
                  : 'text-[#A5A2BD] hover:text-[#F5F3FF] hover:bg-white/[0.045]',
              ].join(' ')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{cat.label}</span>
              </span>
              <span
                className={`text-xs font-mono tabular-nums ${
                  active ? 'text-[#EDE9FE]' : 'text-[#77748F]'
                }`}
              >
                {counts[cat.id]}
              </span>
            </button>
          );
        })}
      </aside>

      {/* Right Content Pane */}
      <div className="flex-1 min-w-0 h-full flex flex-col px-6 py-5 overflow-hidden">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 shrink-0">
          <div className="flex-1 min-w-[200px] max-w-md">
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={t('libSearchPlaceholder')}
              aria-label={t('libSearchPlaceholder')}
              leftIcon={<Search className="w-4 h-4" strokeWidth={1.75} />}
            />
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-[152px]">
              <Dropdown
                value={sortBy}
                onChange={(v) => setSortBy(v as MediaSortBy)}
                options={[
                  { value: 'date-desc', label: t('libSortDateDesc') },
                  { value: 'date-asc', label: t('libSortDateAsc') },
                  { value: 'name-asc', label: t('libSortName') },
                  { value: 'size-desc', label: t('libSortSize') },
                  { value: 'duration-desc', label: t('libSortDuration') },
                ]}
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#121225] border border-[#29243F]">
              <button
                type="button"
                aria-label={t('libGridView')}
                aria-pressed={viewMode === 'grid'}
                onClick={() => setViewMode('grid')}
                className={`h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-[#A5A2BD] hover:text-[#F5F3FF]'
                }`}
              >
                <Grid2X2 className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                aria-label={t('libListView')}
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={`h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-[#A5A2BD] hover:text-[#F5F3FF]'
                }`}
              >
                <List className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onImportFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Upload className="w-3.5 h-3.5" strokeWidth={1.75} />}
              onClick={() => fileInputRef.current?.click()}
            >
              {t('libImportLocal')}
            </Button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto pe-1">
          {pageItems.length === 0 ? (
            <div className="h-full min-h-[280px] rounded-2xl border border-dashed border-[#2F2852] bg-[#0D0C1F]/65 flex flex-col items-center justify-center text-center p-8">
              <div className="w-14 h-14 rounded-2xl bg-[#7C3AED]/15 border border-[#9333FF]/30 flex items-center justify-center mb-4">
                <FolderOpen className="w-7 h-7 text-[#C4B5FD]" strokeWidth={1.75} />
              </div>
              <h2 className="text-base font-semibold text-[#F5F3FF]">{t('libEmptyTitle')}</h2>
              <p className="text-xs text-[#A5A2BD] mt-1.5 max-w-md leading-relaxed">
                {t('libEmptyDesc')}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <Button variant="primary" size="sm" onClick={onStartRecording}>
                  {t('startRecording')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<FolderOpen className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  onClick={handleOpenFolder}
                >
                  {t('libOpenFolder')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Upload className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t('libImportLocal')}
                </Button>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {pageItems.map((item) => (
                <div
                  key={item.id}
                  className="group rounded-2xl af-glass-card overflow-hidden flex flex-col"
                >
                  {/* 16:9 Media Preview */}
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="relative aspect-video w-full bg-[#090816] overflow-hidden cursor-pointer flex items-center justify-center"
                  >
                    {item.kind === 'image' && item.objectUrl ? (
                      <img
                        src={item.objectUrl}
                        alt={item.name}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : item.kind === 'video' && item.objectUrl ? (
                      <video
                        src={item.objectUrl}
                        muted
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : item.kind === 'image' ? (
                      <ImageIcon className="w-8 h-8 text-[#77748F]" strokeWidth={1.5} />
                    ) : (
                      <Play className="w-8 h-8 text-[#C4B5FD]" strokeWidth={1.5} />
                    )}

                    {/* Bottom-right duration pill or image format badge */}
                    <span className="absolute bottom-2 end-2 px-2 py-0.5 rounded-md bg-[#080812]/85 border border-white/10 text-[11px] font-mono tabular-nums text-[#F5F3FF]">
                      <LtrToken>
                        {item.kind === 'video'
                          ? formatDurationShort(item.durationSeconds)
                          : item.format.toUpperCase()}
                      </LtrToken>
                    </span>
                  </button>

                  {/* Item Metadata & Actions */}
                  <div className="p-3 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#F5F3FF] truncate">{item.name}</p>
                        <p className="text-[11px] text-[#77748F] font-mono tabular-nums mt-0.5">
                          <LtrToken>{formatBytes(item.sizeBytes)}</LtrToken> ·{' '}
                          <LtrToken>{item.format.toUpperCase()}</LtrToken>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(item.id)}
                        aria-label={`Favorite ${item.name}`}
                        className="p-1 rounded-lg hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            item.favorite ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-[#77748F]'
                          }`}
                          strokeWidth={1.75}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-white/[0.05]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title={t('rename')}
                          aria-label={`${t('rename')} ${item.name}`}
                          onClick={() => {
                            setRenameTarget(item);
                            setRenameDraft(item.name);
                          }}
                          className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-white hover:bg-white/[0.07] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          title={t('libCopyPath')}
                          aria-label={`${t('libCopyPath')} ${item.name}`}
                          onClick={() => handleCopyPath(item)}
                          className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-white hover:bg-white/[0.07] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                        {item.kind === 'video' && (
                          <button
                            type="button"
                            title={t('libSendToCompressor')}
                            aria-label={`${t('libSendToCompressor')} ${item.name}`}
                            onClick={() => onSendToCompressor(item)}
                            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#C4B5FD] hover:text-white hover:bg-[#7C3AED]/30 cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        title={t('delete')}
                        aria-label={`${t('delete')} ${item.name}`}
                        onClick={() => setDeleteTarget(item)}
                        className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-[#F43F5E] hover:bg-[#F43F5E]/15 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl af-glass-card divide-y divide-white/[0.06] overflow-hidden">
              {pageItems.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-white/[0.025]"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-start cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#19182D] border border-[#2D274C] flex items-center justify-center shrink-0">
                      {item.kind === 'video' ? (
                        <Play className="w-4 h-4 text-[#C4B5FD]" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-[#C4B5FD]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F5F3FF] truncate">{item.name}</p>
                      <p className="text-xs text-[#77748F] font-mono tabular-nums">
                        <LtrToken>{formatBytes(item.sizeBytes)}</LtrToken> ·{' '}
                        <LtrToken>{item.format.toUpperCase()}</LtrToken>
                        {item.kind === 'video' && (
                          <>
                            {' · '}
                            <LtrToken>{formatDurationShort(item.durationSeconds)}</LtrToken>
                          </>
                        )}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(item.id)}
                      aria-label={`Favorite ${item.name}`}
                      className="h-8 w-8 rounded-lg inline-flex items-center justify-center hover:bg-white/[0.06] cursor-pointer"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          item.favorite ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-[#77748F]'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenameTarget(item);
                        setRenameDraft(item.name);
                      }}
                      aria-label={`${t('rename')} ${item.name}`}
                      className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {item.kind === 'video' && (
                      <button
                        type="button"
                        onClick={() => onSendToCompressor(item)}
                        aria-label={`${t('libSendToCompressor')} ${item.name}`}
                        className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#C4B5FD] hover:bg-[#7C3AED]/25 cursor-pointer"
                      >
                        <Layers className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`${t('delete')} ${item.name}`}
                      className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#A5A2BD] hover:text-[#F43F5E] hover:bg-[#F43F5E]/15 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Pagination Bar matching middle-center reference */}
        <div className="pt-3.5 mt-2 border-t border-white/[0.06] flex items-center justify-between text-xs text-[#A5A2BD] shrink-0">
          <span className="font-mono tabular-nums">
            {filtered.length === 0
              ? `0 ${t('libOf')} 0`
              : `${startIdx} - ${endIdx} ${t('libOf')} ${filtered.length}`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="h-7 w-7 rounded-lg bg-[#141328] border border-[#2A2447] inline-flex items-center justify-center text-[#C4C1D9] disabled:opacity-35 cursor-pointer"
            >
              <PrevIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="h-7 w-7 rounded-lg bg-[#141328] border border-[#2A2447] inline-flex items-center justify-center text-[#C4C1D9] disabled:opacity-35 cursor-pointer"
            >
              <NextIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Video Player / Screenshot Lightbox Dialog */}
      <Dialog
        open={previewItem !== null}
        onClose={() => setPreviewItem(null)}
        maxWidthClass="max-w-3xl"
        title={previewItem?.name ?? ''}
        footer={
          previewItem && (
            <>
              {previewItem.kind === 'image' && (
                <Button variant="secondary" size="sm" onClick={() => handleCopyScreenshot(previewItem)}>
                  {t('libCopyImage')}
                </Button>
              )}
              {previewItem.kind === 'video' && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onSendToCompressor(previewItem);
                    setPreviewItem(null);
                  }}
                >
                  {t('libSendToCompressor')}
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={() => setPreviewItem(null)}>
                {t('close')}
              </Button>
            </>
          )
        }
      >
        {previewItem && (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl overflow-hidden bg-black aspect-video flex items-center justify-center">
              {previewItem.kind === 'video' && previewItem.objectUrl ? (
                <video src={previewItem.objectUrl} controls className="w-full h-full" />
              ) : previewItem.kind === 'image' && previewItem.objectUrl ? (
                <img
                  src={previewItem.objectUrl}
                  alt={previewItem.name}
                  className="max-h-[420px] w-auto object-contain"
                />
              ) : (
                <p className="text-xs text-[#77748F]">Preview unavailable</p>
              )}
            </div>
            <div className="flex items-center justify-between text-xs text-[#A5A2BD]">
              <StatusBadge label={previewItem.format.toUpperCase()} tone="purple" />
              <span className="font-mono tabular-nums">
                <LtrToken>{formatBytes(previewItem.sizeBytes)}</LtrToken>
              </span>
            </div>
          </div>
        )}
      </Dialog>

      {/* Rename Dialog */}
      <Dialog
        open={renameTarget !== null}
        onClose={() => setRenameTarget(null)}
        title={t('libRenameTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              {t('cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={!renameDraft.trim()}
              onClick={() => {
                if (renameTarget && renameDraft.trim()) {
                  onRenameItem(renameTarget.id, renameDraft.trim());
                  setRenameTarget(null);
                }
              }}
            >
              {t('save')}
            </Button>
          </>
        }
      >
        <Input
          value={renameDraft}
          onChange={(e) => setRenameDraft(e.target.value)}
          autoFocus
        />
      </Dialog>

      {/* Safe Delete Confirmation Dialog */}
      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t('libDeleteConfirmTitle')}
        description={t('libDeleteConfirmDesc')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              {t('cancel')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deleteTarget) {
                  onDeleteItem(deleteTarget.id);
                  setDeleteTarget(null);
                }
              }}
            >
              {t('delete')}
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <p className="text-xs font-medium text-[#F5F3FF] py-1">{deleteTarget.name}</p>
        )}
      </Dialog>
    </section>
  );
};
