import React, { useState } from "react";
import { Dialog } from "@excalidraw/excalidraw/components/Dialog";

import "./WorkspaceModal.scss";

type WorkspaceModalProps = {
  isOpen: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel?: string;
  defaultValue?: string;
  placeholder?: string;
  tone?: "default" | "danger";
  showInput?: boolean;
  onConfirm: (value: string) => void;
  onClose: () => void;
};

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  defaultValue = "",
  placeholder,
  tone = "default",
  showInput = true,
  onConfirm,
  onClose,
}) => {
  const [value, setValue] = useState(defaultValue);

  if (!isOpen) {
    return null;
  }

  return (
    <Dialog
      size="small"
      onCloseRequest={onClose}
      title={false}
      className="WorkspaceModal"
    >
      <div className="WorkspaceModal__content">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
        {showInput && (
          <input
            className="WorkspaceModal__input"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={placeholder}
          />
        )}
        <div className="WorkspaceModal__actions">
          <button className="WorkspaceModal__button" onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            className={`WorkspaceModal__button WorkspaceModal__button--${tone}`}
            onClick={() => onConfirm(value)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Dialog>
  );
};
