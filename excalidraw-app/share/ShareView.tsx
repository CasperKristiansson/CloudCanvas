import { useMemo } from "react";

import type { Drawing } from "../data/cloudApi";

import "./ShareView.scss";

export type ShareViewProps = {
  targetType: "drawing" | "folder" | "project";
  drawings?: Drawing[];
  activeDrawingId?: string | null;
  onSelectDrawing?: (drawingId: string) => void;
};

export const ShareView = ({
  targetType,
  drawings = [],
  activeDrawingId,
  onSelectDrawing,
}: ShareViewProps) => {
  const heading = useMemo(() => {
    if (targetType === "folder") {
      return "Shared folder";
    }
    if (targetType === "project") {
      return "Shared project";
    }
    return "Shared drawing";
  }, [targetType]);

  const hasList = targetType !== "drawing";

  return (
    <div className="ShareView" data-testid="share-view">
      <div className="ShareView__badge">Read-only</div>
      {hasList && (
        <div className="ShareView__panel">
          <div className="ShareView__panel__header">{heading}</div>
          <div className="ShareView__panel__list">
            {drawings.length === 0 && (
              <div className="ShareView__panel__empty">No drawings yet.</div>
            )}
            {drawings.map((drawing) => (
              <button
                key={drawing.id}
                className={
                  drawing.id === activeDrawingId
                    ? "ShareView__panel__item ShareView__panel__item--active"
                    : "ShareView__panel__item"
                }
                onClick={() => onSelectDrawing?.(drawing.id)}
                type="button"
              >
                <span className="ShareView__panel__title">
                  {drawing.title || "Untitled"}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
