import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import {
  Layout,
  LayoutContent,
  LayoutFooter,
} from '@astryxdesign/core/Layout';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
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
    <Dialog
      isOpen={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          soundEngine.play('click');
          onClose();
        }
      }}
      width={620}
      maxHeight="88dvh"
    >
      <Layout
        header={
          <DialogHeader
            title={
              mode === 'gate'
                ? 'Before Entering Online Rooms'
                : 'Pico Terms, EULA & Privacy'
            }
            subtitle={`Terms of Use · End User License Agreement · Updated ${currentDoc.updatedAt}`}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                soundEngine.play('click');
                onClose();
              }
            }}
            hasDivider
          />
        }
        content={
          <LayoutContent>
            <div className="flex flex-col gap-4 py-1">
              <SegmentedControl
                label="Legal documentation sections"
                size="sm"
                layout="fill"
                value={activeTab}
                onChange={(val) => {
                  soundEngine.play('click');
                  setActiveTab(val as LegalTabId);
                }}
              >
                <SegmentedControlItem
                  value="toc"
                  label={LEGAL_DOCS.toc.title}
                />
                <SegmentedControlItem
                  value="eula"
                  label={LEGAL_DOCS.eula.title}
                />
                <SegmentedControlItem
                  value="privacy"
                  label={LEGAL_DOCS.privacy.title}
                />
              </SegmentedControl>

              <p className="text-xs sm:text-sm text-[#14171A] leading-relaxed bg-[#F7F8FA] border border-[#E4E7EC] rounded-2xl p-4">
                {currentDoc.intro}
              </p>

              <div className="flex flex-col gap-3.5">
                {currentDoc.sections.map((section) => (
                  <div key={section.heading} className="flex flex-col gap-1">
                    <h3 className="font-display font-bold text-sm text-[#14171A]">
                      {section.heading}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#5C6570] leading-relaxed">
                      {section.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            {mode === 'gate' ? (
              <div className="w-full flex flex-col gap-3">
                <label className="flex items-start gap-2.5 text-xs font-medium text-[#14171A] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={checkedAgree}
                    onChange={(e) => setCheckedAgree(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#29B377] shrink-0"
                  />
                  <span>
                    I agree to Pico&apos;s Terms of Use (TOC), EULA, and Privacy &amp; Fair Play guidelines for online multiplayer rooms.
                  </span>
                </label>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                  <Button
                    label="Back to Home"
                    variant="secondary"
                    onClick={() => {
                      soundEngine.play('click');
                      onClose();
                    }}
                  />
                  <button
                    type="button"
                    disabled={!checkedAgree}
                    onClick={() => {
                      soundEngine.play('pop');
                      onAccept?.();
                    }}
                    className={`console-btn h-10 px-5 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap ${
                      checkedAgree
                        ? 'console-btn-emerald cursor-pointer'
                        : 'bg-[#E5E7EB] text-[#9CA3AF] border border-[#D1D5DB] cursor-not-allowed shadow-none'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>Accept &amp; Enter Online Room</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full flex justify-end">
                <Button
                  label="Done"
                  variant="primary"
                  onClick={() => {
                    soundEngine.play('click');
                    onClose();
                  }}
                />
              </div>
            )}
          </LayoutFooter>
        }
      />
    </Dialog>
  );
};
