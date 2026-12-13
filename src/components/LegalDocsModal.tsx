import React, { useState } from 'react';
import { Check, FileText, ShieldCheck, X } from 'lucide-react';
import { LEGAL_DOCS, LegalTabId } from '@/src/data/legalDocs';
import { soundEngine } from '@/src/audio/soundEngine';

interface LegalDocsModalProps {
  open: boolean;
  mode: 'gate' | 'view';
  initialTab?: LegalTabId;
  onAccept?: () => void;
  onClose: () => void;
}

export const LegalDocsModal: React.FC<LegalDocsModalProps> = ({
  open,
  mode,
  initialTab = 'toc',
  onAccept,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<LegalTabId>(initialTab);
  const [checkedAgree, setCheckedAgree] = useState(true);

  if (!open) return null;

  const currentDoc = LEGAL_DOCS[activeTab];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Terms of Use, EULA, and Online Room Guidelines"
      className="fixed inset-0 z-50 bg-[#2B2825]/50 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl max-h-[88dvh] bg-[#FAF7F2] border-2 border-[#2B2825] rounded-3xl shadow-xl flex flex-col overflow-hidden animate-pico-pop">
        {/* Header */}
        <div className="px-6 py-4 bg-[#F9F6EE] border-b border-[#2B2825]/15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E5F7EE] border border-[#2B2825] flex items-center justify-center shrink-0">
              {mode === 'gate' ? (
                <ShieldCheck className="w-5 h-5 text-[#1E5E42]" />
              ) : (
                <FileText className="w-5 h-5 text-[#1E5E42]" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-lg sm:text-xl leading-tight truncate">
                {mode === 'gate'
                  ? 'Before Entering Online Rooms'
                  : 'Pico Terms, EULA & Privacy'}
              </h2>
              <p className="text-xs text-[#6E685F]">
                Terms of Use · End User License Agreement · Updated {currentDoc.updatedAt}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onClose();
            }}
            aria-label={mode === 'gate' ? 'Return to Dashboard' : 'Close documentation'}
            className="w-9 h-9 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 pb-2 bg-[#FAF7F2] border-b border-[#2B2825]/10 flex items-center gap-1.5 overflow-x-auto">
          {(['toc', 'eula', 'privacy'] as LegalTabId[]).map((tabId) => {
            const doc = LEGAL_DOCS[tabId];
            const isActive = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  setActiveTab(tabId);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                  isActive
                    ? 'bg-[#2B2825] text-[#FAF7F2]'
                    : 'bg-[#F1ECE3] text-[#6E685F] hover:text-[#2B2825]'
                }`}
              >
                {doc.title}
              </button>
            );
          })}
        </div>

        {/* Scrollable Document Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-4">
          <p className="text-xs sm:text-sm text-[#2B2825] leading-relaxed bg-[#F9F6EE] border border-[#2B2825]/15 rounded-2xl p-3.5">
            {currentDoc.intro}
          </p>

          <div className="flex flex-col gap-3">
            {currentDoc.sections.map((section) => (
              <div key={section.heading} className="flex flex-col gap-1">
                <h3 className="font-display font-bold text-sm text-[#2B2825]">
                  {section.heading}
                </h3>
                <p className="text-xs sm:text-sm text-[#6E685F] leading-relaxed">
                  {section.body}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#F9F6EE] border-t border-[#2B2825]/15 flex flex-col gap-3">
          {mode === 'gate' ? (
            <>
              <label className="flex items-start gap-2.5 text-xs font-semibold text-[#2B2825] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={checkedAgree}
                  onChange={(e) => setCheckedAgree(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#6CC49E] shrink-0"
                />
                <span>
                  I agree to Pico&apos;s Terms of Use (TOC), EULA, and Privacy &amp; Fair Play guidelines for online multiplayer rooms.
                </span>
              </label>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onClose();
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] text-xs font-bold text-[#2B2825] cursor-pointer whitespace-nowrap"
                >
                  Back to Dashboard
                </button>
                <button
                  type="button"
                  disabled={!checkedAgree}
                  onClick={() => {
                    soundEngine.play('pop');
                    onAccept?.();
                  }}
                  className={`min-h-[44px] px-6 py-2.5 rounded-xl border-2 border-[#2B2825] font-display font-bold text-sm flex items-center justify-center gap-2 transition whitespace-nowrap ${
                    checkedAgree
                      ? 'bg-[#6CC49E] text-[#2B2825] hover:brightness-95 cursor-pointer'
                      : 'bg-[#EFE9DD] text-[#6E685F] opacity-60 cursor-not-allowed'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>Accept &amp; Enter Online Room</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onClose();
                }}
                className="min-h-[42px] px-6 py-2 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-sm cursor-pointer"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
