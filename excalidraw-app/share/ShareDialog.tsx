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

export type ShareDialogProps = {
  onCreateShareLink: () => Promise<void>;
};

const ShareDialogInner = ({
  handleClose,
  onCreateShareLink,
}: {
  handleClose: () => void;
  onCreateShareLink: () => Promise<void>;
}) => {
  const { t } = useI18n();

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
          <FilledButton
            size="large"
            label={t("exportDialog.link_button")}
            icon={LinkIcon}
            onClick={async () => {
              await onCreateShareLink();
              handleClose();
            }}
          />
        </div>
      </div>
    </Dialog>
  );
};

export const ShareDialog = ({ onCreateShareLink }: ShareDialogProps) => {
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
    />
  );
};
