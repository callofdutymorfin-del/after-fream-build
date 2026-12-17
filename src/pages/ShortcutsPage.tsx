import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Keyboard, RotateCcw, ShieldAlert } from 'lucide-react';
import { LtrToken, useI18n } from '../i18n';
import type { ShortcutActionId, ShortcutBinding } from '../types/app';
import { createDefaultShortcuts, findShortcutConflicts } from '../utils/appLogic';
import { Button, Card, Dialog, StatusBadge, ToggleSwitch } from '../components/ui';

export interface ShortcutsPageProps {
  shortcuts: ShortcutBinding[];
  onChangeShortcuts: (next: ShortcutBinding[]) => void;
  embedded?: boolean;
  onNotify?: (title: string, description?: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

const ACTION_LABEL_KEYS: Record<
  ShortcutActionId,
  'shortcutToggleRec' | 'shortcutScreenshot' | 'shortcutSaveReplay' | 'shortcutToggleHud' | 'shortcutPauseRec'
> = {
  'toggle-recording': 'shortcutToggleRec',
  screenshot: 'shortcutScreenshot',
  'save-replay': 'shortcutSaveReplay',
  'toggle-hud': 'shortcutToggleHud',
  'pause-recording': 'shortcutPauseRec',
};

function formatKeyboardEventCombo(e: KeyboardEvent): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let keyName = e.key;
  if (keyName === ' ') keyName = 'Space';
  else if (keyName.length === 1) keyName = keyName.toUpperCase();
  parts.push(keyName);
  return parts.join(' + ');
}

export const ShortcutsPage: React.FC<ShortcutsPageProps> = ({
  shortcuts,
  onChangeShortcuts,
  embedded = false,
  onNotify,
}) => {
  const { t } = useI18n();
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string>('');

  const conflicts = useMemo(() => findShortcutConflicts(shortcuts), [shortcuts]);
  const hasAnyConflict = Object.keys(conflicts).length > 0;

  useEffect(() => {
    if (!recordingId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingId(null);
        setCapturedPreview('');
        return;
      }
      const combo = formatKeyboardEventCombo(e);
      if (!combo) return;
      setCapturedPreview(combo);
      onChangeShortcuts(
        shortcuts.map((s) => (s.id === recordingId ? { ...s, keys: combo } : s))
      );
      setRecordingId(null);
      setCapturedPreview('');
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [recordingId, shortcuts, onChangeShortcuts]);

  const handleToggle = (id: ShortcutActionId, enabled: boolean) => {
    onChangeShortcuts(shortcuts.map((s) => (s.id === id ? { ...s, enabled } : s)));
  };

  const handleReset = () => {
    onChangeShortcuts(createDefaultShortcuts());
    onNotify?.(t('shortcutResetDefaults'), undefined, 'success');
  };

  const content = (
    <div className="flex flex-col gap-4">
      {hasAnyConflict && (
        <div
          role="alert"
          className="rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/40 px-4 py-3 flex items-center gap-3 text-xs text-[#FDA4AF]"
        >
          <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0" strokeWidth={1.75} />
          <span>{t('shortcutConflictWarn')}</span>
        </div>
      )}

      <Card tone="default" padding="none" className="divide-y divide-white/[0.06] overflow-hidden">
        {shortcuts.map((binding) => {
          const isConflicted = Boolean(conflicts[binding.id]);
          return (
            <div
              key={binding.id}
              className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-[200px]">
                <div className="w-8 h-8 rounded-xl bg-[#19182D] border border-[#2D274C] flex items-center justify-center shrink-0">
                  <Keyboard className="w-4 h-4 text-[#C4B5FD]" strokeWidth={1.75} />
                </div>
                <div>
                  <p className="text-[13.5px] font-medium text-[#F5F3FF]">
                    {t(ACTION_LABEL_KEYS[binding.id])}
                  </p>
                  {isConflicted && (
                    <p className="text-[11px] text-[#FDA4AF] mt-0.5">{t('shortcutConflictWarn')}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <kbd
                  dir="ltr"
                  className={`min-w-[84px] text-center px-3 py-1.5 rounded-lg font-mono text-xs font-semibold border ${
                    isConflicted
                      ? 'bg-[#F43F5E]/15 border-[#F43F5E]/60 text-[#FDA4AF]'
                      : binding.enabled
                        ? 'bg-[#19182D] border-[#3B3363] text-[#F5F3FF]'
                        : 'bg-[#111022] border-[#241F3A] text-[#77748F]'
                  }`}
                >
                  {binding.keys}
                </kbd>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setCapturedPreview(binding.keys);
                    setRecordingId(binding.id);
                  }}
                >
                  {t('shortcutRecordBtn')}
                </Button>

                <ToggleSwitch
                  checked={binding.enabled}
                  onChange={(val) => handleToggle(binding.id, val)}
                />
              </div>
            </div>
          );
        })}
      </Card>

      {/* Windows Elevated-Game UIPI Honesty Notice */}
      <Card tone="default" padding="md">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" strokeWidth={1.75} />
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-[#F5F3FF]">{t('shortcutUipiTitle')}</p>
              <StatusBadge label="Windows UIPI" tone="warning" />
            </div>
            <p className="text-xs text-[#A5A2BD] mt-1 leading-relaxed">{t('shortcutUipiDesc')}</p>
          </div>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />}
          onClick={handleReset}
        >
          {t('shortcutResetDefaults')}
        </Button>
      </div>

      {/* Interactive Shortcut Recorder Dialog */}
      <Dialog
        open={recordingId !== null}
        onClose={() => setRecordingId(null)}
        title={t('shortcutRecorderTitle')}
        description={t('shortcutRecorderHint')}
        footer={
          <Button variant="ghost" onClick={() => setRecordingId(null)}>
            {t('cancel')}
          </Button>
        }
      >
        <div className="py-5 flex flex-col items-center justify-center">
          <div className="px-6 py-3 rounded-2xl bg-[#19182D] border-2 border-[#9333FF] shadow-[0_0_24px_-6px_rgba(147,51,255,0.65)] font-mono text-base font-semibold text-[#F5F3FF]">
            <LtrToken>{capturedPreview || '…'}</LtrToken>
          </div>
        </div>
      </Dialog>
    </div>
  );

  if (embedded) return content;

  return (
    <section
      aria-label={t('shortcutsTitle')}
      className="relative flex-1 h-full overflow-y-auto px-8 pt-6 pb-8"
    >
      <div className="max-w-3xl flex flex-col gap-5">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#F5F3FF]">
            {t('shortcutsTitle')}
          </h1>
          <p className="text-[13.5px] text-[#A5A2BD] mt-1">{t('shortcutsSubtitle')}</p>
        </div>
        {content}
      </div>
    </section>
  );
};
