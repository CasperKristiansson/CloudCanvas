import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { FilledButton } from "@excalidraw/excalidraw/components/FilledButton";
import { LinkIcon } from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import { useEffect } from "react";

import { atom, useAtom } from "../app-jotai";

import "./ShareDialog.scss";

export const shareDialogStateAtom = atom<{ isOpen: boolean }>({
  isOpen: false,
});

export type ShareTarget = {
  type: "drawing" | "folder" | "project";
  id: string;
  label: string;
  subtitle?: string;
};

export type ShareDialogProps = {
  targets: ShareTarget[];
  onCreateShareLink: (target: ShareTarget) => Promise<void>;
};

const ShareDialogInner = ({
  handleClose,
  onCreateShareLink,
  targets,
}: {
  handleClose: () => void;
  onCreateShareLink: (target: ShareTarget) => Promise<void>;
  targets: ShareTarget[];
}) => {
  const { t } = useI18n();
  const hasTargets = targets.length > 0;

  return (
    <Dialog size="small" onCloseRequest={handleClose} title={false}>
      <div className="ShareDialog">
        <div className="ShareDialog__picker__header">
          {t("exportDialog.link_title")}
        </div>
        <div className="ShareDialog__picker__description">
          {t("exportDialog.link_details")}
        </div>
        <div className="ShareDialog__picker__button">
          {hasTargets ? (
            <div className="ShareDialog__picker__targets">
              {targets.map((target) => (
                <FilledButton
                  key={`${target.type}-${target.id}`}
                  size="large"
                  label={target.label}
                  icon={LinkIcon}
                  fullWidth
                  variant={
                    target.type === "drawing" ? "filled" : "outlined"
                  }
                  className="ShareDialog__target-button"
                  onClick={async () => {
                    await onCreateShareLink(target);
                    handleClose();
                  }}
                >
                  <div className="ShareDialog__target-content">
                    <span className="ShareDialog__target-title">
                      {target.label}
                    </span>
                    {target.subtitle && (
                      <span className="ShareDialog__target-meta">
                        {target.subtitle}
                      </span>
                    )}
                  </div>
                </FilledButton>
              ))}
            </div>
          ) : (
            <div className="ShareDialog__picker__empty">
              No drawings available to share yet.
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
};

export const ShareDialog = ({
  onCreateShareLink,
  targets,
}: ShareDialogProps) => {
  const [shareDialogState, setShareDialogState] = useAtom(shareDialogStateAtom);
  const { openDialog } = useUIAppState();

  useEffect(() => {
    if (openDialog) {
      setShareDialogState({ isOpen: false });
    }
  }, [openDialog, setShareDialogState]);

  if (!shareDialogState.isOpen) {
    return null;
  }

  return (
    <ShareDialogInner
      handleClose={() => setShareDialogState({ isOpen: false })}
      onCreateShareLink={onCreateShareLink}
      targets={targets}
    />
  );
};
