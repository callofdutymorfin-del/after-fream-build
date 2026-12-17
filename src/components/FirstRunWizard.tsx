import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Folder,
  Globe,
  Keyboard,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { Button, Input, StatusBadge } from './ui';
import { LtrToken, useI18n } from '../i18n';
import type { AppConfig, LanguageCode, QualityPresetId, RuntimeEnvironment } from '../types/app';
import { applyPresetToVideoSettings } from '../utils/appLogic';

export interface FirstRunWizardProps {
  open: boolean;
  environment: RuntimeEnvironment;
  config: AppConfig;
  onUpdateConfig: (updater: (prev: AppConfig) => AppConfig) => void;
  onComplete: () => void;
  onSkip: () => void;
}

const TOTAL_STEPS = 6;

export const FirstRunWizard: React.FC<FirstRunWizardProps> = ({
  open,
  environment,
  config,
  onUpdateConfig,
  onComplete,
  onSkip,
}) => {
  const { t, isRtl, setLanguage } = useI18n();
  const [step, setStep] = useState(1);
  const [probing, setProbing] = useState(false);
  const [probed, setProbed] = useState(false);

  if (!open) return null;

  const PrevIcon = isRtl ? ArrowRight : ArrowLeft;
  const NextIcon = isRtl ? ArrowLeft : ArrowRight;

  const handleProbeGpu = () => {
    setProbing(true);
    window.setTimeout(() => {
      setProbing(false);
      setProbed(true);
    }, 450);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('wizardTitle')}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04040B]/82 backdrop-blur-md"
    >
      <div className="w-full max-w-xl rounded-[22px] af-window-shell overflow-hidden flex flex-col">
        {/* Top Banner */}
        <div className="px-6 pt-5 pb-4 border-b border-white/[0.06] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo size={32} glow />
            <div>
              <h2 className="text-base font-bold text-[#F5F3FF]">{t('wizardTitle')}</h2>
              <p className="text-[11px] text-[#A5A2BD]">
                {t('wizardStepOf', { current: step, total: TOTAL_STEPS })}
              </p>
            </div>
          </div>

          <Button variant="ghost" size="sm" onClick={onSkip}>
            {t('skip')}
          </Button>
        </div>

        {/* Step Progress Dots */}
        <div className="px-6 pt-4 flex items-center gap-1.5">
          {Array.from({ length: TOTAL_STEPS }, (_, idx) => {
            const n = idx + 1;
            return (
              <div
                key={n}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  n <= step
                    ? 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7]'
                    : 'bg-[#1D1B34]'
                }`}
              />
            );
          })}
        </div>

        {/* Step Body */}
        <div className="px-6 py-6 min-h-[250px] flex flex-col justify-center gap-4">
          {step === 1 && (
            <>
              <div>
                <h3 className="text-lg font-bold text-[#F5F3FF]">{t('wizardStep1Title')}</h3>
                <p className="text-xs text-[#A5A2BD] mt-1">{t('wizardStep1Desc')}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-1">
                {(
                  [
                    { code: 'en' as LanguageCode, title: 'English', sub: 'LTR · Inter' },
                    { code: 'fa' as LanguageCode, title: 'فارسی', sub: 'RTL · Vazirmatn' },
                  ] as const
                ).map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setLanguage(lang.code)}
                    aria-pressed={config.language === lang.code}
                    className={`rounded-2xl p-4 text-start flex items-center justify-between border transition-all cursor-pointer ${
                      config.language === lang.code
                        ? 'bg-[#261B4E] border-2 border-[#9333FF]'
                        : 'bg-[#121225] border-[#29243F] hover:border-[#5D46A8]'
                    }`}
                  >
                    <div>
                      <p className="text-base font-bold text-[#F5F3FF]">{lang.title}</p>
                      <p className="text-[11px] text-[#A5A2BD] mt-0.5">{lang.sub}</p>
                    </div>
                    <Globe className="w-5 h-5 text-[#C084FC]" strokeWidth={1.75} />
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <h3 className="text-lg font-bold text-[#F5F3FF]">{t('wizardStep2Title')}</h3>
                <p className="text-xs text-[#A5A2BD] mt-1">{t('wizardStep2Desc')}</p>
              </div>
              <Input
                label={t('setOutputFolder')}
                value={config.storage.outputFolder}
                onChange={(e) =>
                  onUpdateConfig((c) => ({
                    ...c,
                    storage: { ...c.storage, outputFolder: e.target.value },
                  }))
                }
                leftIcon={<Folder className="w-4 h-4" strokeWidth={1.75} />}
              />
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <h3 className="text-lg font-bold text-[#F5F3FF]">{t('wizardStep3Title')}</h3>
                <p className="text-xs text-[#A5A2BD] mt-1">{t('wizardStep3Desc')}</p>
              </div>
              <div className="rounded-2xl bg-[#111024] border border-[#2C264A] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Cpu className="w-5 h-5 text-[#A855F7]" strokeWidth={1.75} />
                    <span className="text-sm font-medium text-[#F5F3FF]">
                      <LtrToken>NVENC / QSV / AMF</LtrToken>
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={probing}
                    onClick={handleProbeGpu}
                  >
                    {t('wizardProbeBtn')}
                  </Button>
                </div>
                {probed && (
                  <p className="text-xs text-[#C4B5FD] leading-relaxed pt-2 border-t border-white/[0.06]">
                    {environment === 'windows-native'
                      ? t('wizardProbeResultNative')
                      : t('wizardProbeResultWeb')}
                  </p>
                )}
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <div>
                <h3 className="text-lg font-bold text-[#F5F3FF]">{t('wizardStep4Title')}</h3>
                <p className="text-xs text-[#A5A2BD] mt-1">{t('wizardStep4Desc')}</p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    { id: 'eco' as QualityPresetId, label: t('presetEco'), spec: '720p · 30 FPS' },
                    {
                      id: 'balanced' as QualityPresetId,
                      label: t('presetBalanced'),
                      spec: '1080p · 60 FPS',
                    },
                    { id: 'ultra' as QualityPresetId, label: t('presetUltra'), spec: '4K · 60 FPS' },
                  ] as const
                ).map((p) => {
                  const selected = config.video.preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        onUpdateConfig((c) => ({
                          ...c,
                          video: applyPresetToVideoSettings(c.video, p.id),
                        }))
                      }
                      className={`rounded-2xl p-3.5 text-center border transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#281C54] border-2 border-[#9333FF]'
                          : 'bg-[#121225] border-[#29243F]'
                      }`}
                    >
                      <p className="text-sm font-semibold text-[#F5F3FF]">{p.label}</p>
                      <p className="text-[11px] font-mono text-[#A5A2BD] mt-1">
                        <LtrToken>{p.spec}</LtrToken>
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 5 && (
            <>
              <div>
                <h3 className="text-lg font-bold text-[#F5F3FF]">{t('wizardStep5Title')}</h3>
                <p className="text-xs text-[#A5A2BD] mt-1">{t('wizardStep5Desc')}</p>
              </div>
              <div className="rounded-2xl bg-[#111024] border border-[#2C264A] divide-y divide-white/[0.06]">
                {config.shortcuts.map((s) => (
                  <div key={s.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-[#C4C1D9]">
                      <Keyboard className="w-3.5 h-3.5 text-[#A855F7]" />
                      {s.id === 'toggle-recording'
                        ? t('shortcutToggleRec')
                        : s.id === 'screenshot'
                          ? t('shortcutScreenshot')
                          : s.id === 'save-replay'
                            ? t('shortcutSaveReplay')
                            : s.id === 'toggle-hud'
                              ? t('shortcutToggleHud')
                              : t('shortcutPauseRec')}
                    </span>
                    <kbd
                      dir="ltr"
                      className="px-2.5 py-0.5 rounded bg-[#19182D] border border-[#352E5B] font-mono text-[#F5F3FF]"
                    >
                      {s.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </>
          )}

          {step === 6 && (
            <div className="flex flex-col items-center text-center gap-3 py-3">
              <div className="w-14 h-14 rounded-2xl bg-[#22C55E]/15 border border-[#22C55E]/40 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-[#22C55E]" strokeWidth={1.75} />
              </div>
              <h3 className="text-xl font-bold text-[#F5F3FF]">{t('wizardStep6Title')}</h3>
              <p className="text-xs text-[#A5A2BD] max-w-sm leading-relaxed">
                {t('wizardStep6Desc')}
              </p>
              <StatusBadge
                label={t('strictIsolationLabel')}
                tone="purple"
                icon={<Sparkles className="w-3 h-3" />}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/[0.06] bg-[#0D0C1D]/70 flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            disabled={step === 1}
            leftIcon={<PrevIcon className="w-4 h-4" />}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
          >
            {t('back')}
          </Button>

          {step < TOTAL_STEPS ? (
            <Button
              variant="primary"
              size="sm"
              className="px-5 rounded-full"
              rightIcon={<NextIcon className="w-4 h-4" />}
              onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
            >
              {t('next')}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              className="px-6 rounded-full"
              onClick={onComplete}
            >
              {t('finish')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
