import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { FilledButton } from "@excalidraw/excalidraw/components/FilledButton";
import { LinkIcon, TrashIcon } from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import { useEffect, useMemo, useState } from "react";

import { atom, useAtom } from "../app-jotai";
import type { Share } from "../data/cloudApi";

import "./ShareDialog.scss";

export const shareDialogStateAtom = atom<{ isOpen: boolean }>({
  isOpen: false,
});

export type ShareTarget = {
  type: "drawing" | "project";
  id: string;
  label: string;
  subtitle?: string;
};

export type ShareDialogProps = {
  targets: ShareTarget[];
  onCreateShareLink: (
    target: ShareTarget,
    expiresAt?: string | null,
  ) => Promise<string>;
  onListShares: (target: ShareTarget) => Promise<Share[]>;
  onUpdateShare: (shareId: string, expiresAt: string | null) => Promise<Share>;
  onDeleteShare: (shareId: string) => Promise<void>;
};

const toDateTimeLocal = (iso?: string | null) => {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const fromDateTimeLocal = (value: string): string | null => {
  if (!value.trim()) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
};

const buildShareUrl = (shareId: string) => {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set("share", shareId);
  return url.toString();
};

const copyToClipboard = async (value: string) => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const input = document.createElement("textarea");
  input.value = value;
  input.setAttribute("readonly", "");
  input.style.position = "absolute";
  input.style.left = "-9999px";
  document.body.appendChild(input);
  input.select();
  document.execCommand("copy");
  document.body.removeChild(input);
};

const ShareDialogInner = ({
  handleClose,
  onCreateShareLink,
  onListShares,
  onUpdateShare,
  onDeleteShare,
  targets,
}: {
  handleClose: () => void;
  onCreateShareLink: (
    target: ShareTarget,
    expiresAt?: string | null,
  ) => Promise<string>;
  onListShares: (target: ShareTarget) => Promise<Share[]>;
  onUpdateShare: (shareId: string, expiresAt: string | null) => Promise<Share>;
  onDeleteShare: (shareId: string) => Promise<void>;
  targets: ShareTarget[];
}) => {
  const { t } = useI18n();
  const [selectedTargetKey, setSelectedTargetKey] = useState<string | null>(
    targets[0] ? `${targets[0].type}:${targets[0].id}` : null,
  );
  const [createExpiresAt, setCreateExpiresAt] = useState("");
  const [shares, setShares] = useState<Share[]>([]);
  const [isLoadingShares, setIsLoadingShares] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [updatingShareId, setUpdatingShareId] = useState<string | null>(null);
  const [deletingShareId, setDeletingShareId] = useState<string | null>(null);
  const [expiryDrafts, setExpiryDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const selectedTarget = useMemo(
    () =>
      targets.find(
        (target) => `${target.type}:${target.id}` === selectedTargetKey,
      ) || null,
    [targets, selectedTargetKey],
  );

  useEffect(() => {
    if (!targets.length) {
      setSelectedTargetKey(null);
      return;
    }
    if (
      !selectedTargetKey ||
      !targets.some(
        (target) => `${target.type}:${target.id}` === selectedTargetKey,
      )
    ) {
      setSelectedTargetKey(`${targets[0].type}:${targets[0].id}`);
    }
  }, [targets, selectedTargetKey]);

  useEffect(() => {
    if (!selectedTarget) {
      setShares([]);
      return;
    }
    let cancelled = false;
    setIsLoadingShares(true);
    onListShares(selectedTarget)
      .then((result) => {
        if (!cancelled) {
          setShares(result);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setShares([]);
          setMessage("Failed to load existing links.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingShares(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTarget, onListShares]);

  const hasTargets = targets.length > 0;

  const refreshShares = async () => {
    if (!selectedTarget) {
      return;
    }
    const result = await onListShares(selectedTarget);
    setShares(result);
  };

  return (
    <Dialog size="small" onCloseRequest={handleClose} title={false}>
      <div className="ShareDialog">
        <div className="ShareDialog__picker__header">{t("exportDialog.link_title")}</div>
        <div className="ShareDialog__picker__description">Manage links for your CloudCanvas workspace.</div>

        {!hasTargets && (
          <div className="ShareDialog__picker__empty">No share targets available yet.</div>
        )}

        {hasTargets && selectedTarget && (
          <>
            <div className="ShareDialog__target-tabs">
              {targets.map((target) => (
                <button
                  key={`${target.type}-${target.id}`}
                  type="button"
                  className={`ShareDialog__target-tab ${
                    selectedTarget.id === target.id &&
                    selectedTarget.type === target.type
                      ? "is-active"
                      : ""
                  }`}
                  onClick={() =>
                    setSelectedTargetKey(`${target.type}:${target.id}`)
                  }
                >
                  <span>{target.label}</span>
                  {target.subtitle && <small>{target.subtitle}</small>}
                </button>
              ))}
            </div>

            <div className="ShareDialog__create">
              <div className="ShareDialog__create-label">Create new link</div>
              <div className="ShareDialog__row">
                <input
                  type="datetime-local"
                  className="ShareDialog__input"
                  value={createExpiresAt}
                  onChange={(event) => setCreateExpiresAt(event.target.value)}
                />
                <FilledButton
                  size="medium"
                  label="Create link"
                  icon={LinkIcon}
                  disabled={isCreating}
                  onClick={async () => {
                    setIsCreating(true);
                    setMessage(null);
                    try {
                      const url = await onCreateShareLink(
                        selectedTarget,
                        fromDateTimeLocal(createExpiresAt),
                      );
                      await copyToClipboard(url);
                      await refreshShares();
                      setCreateExpiresAt("");
                      setMessage("Link created and copied.");
                    } catch {
                      setMessage("Failed to create link.");
                    } finally {
                      setIsCreating(false);
                    }
                  }}
                />
              </div>
            </div>

            <div className="ShareDialog__existing">
              <div className="ShareDialog__create-label">Existing links</div>
              {isLoadingShares && <div className="ShareDialog__picker__empty">Loading links...</div>}
              {!isLoadingShares && shares.length === 0 && (
                <div className="ShareDialog__picker__empty">No links created for this target yet.</div>
              )}
              {!isLoadingShares && shares.length > 0 && (
                <div className="ShareDialog__links">
                  {shares.map((share) => {
                    const draftValue =
                      expiryDrafts[share.id] ?? toDateTimeLocal(share.expiresAt);
                    return (
                      <div key={share.id} className="ShareDialog__link-row">
                        <div className="ShareDialog__link-meta">
                          <div className="ShareDialog__link-id">{share.id}</div>
                          <div className="ShareDialog__link-created">
                            Created {new Date(share.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="ShareDialog__link-actions">
                          <button
                            type="button"
                            className="ShareDialog__text-button"
                            onClick={async () => {
                              setMessage(null);
                              try {
                                await copyToClipboard(buildShareUrl(share.id));
                                setMessage("Link copied.");
                              } catch {
                                setMessage("Failed to copy link.");
                              }
                            }}
                          >
                            Copy
                          </button>
                          <input
                            type="datetime-local"
                            className="ShareDialog__input ShareDialog__input--small"
                            value={draftValue}
                            onChange={(event) =>
                              setExpiryDrafts((prev) => ({
                                ...prev,
                                [share.id]: event.target.value,
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="ShareDialog__text-button"
                            disabled={updatingShareId === share.id}
                            onClick={async () => {
                              setUpdatingShareId(share.id);
                              setMessage(null);
                              try {
                                const updated = await onUpdateShare(
                                  share.id,
                                  fromDateTimeLocal(draftValue),
                                );
                                setShares((prev) =>
                                  prev.map((item) =>
                                    item.id === share.id ? updated : item,
                                  ),
                                );
                                setMessage("Expiration updated.");
                              } catch {
                                setMessage("Failed to update expiration.");
                              } finally {
                                setUpdatingShareId(null);
                              }
                            }}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="ShareDialog__text-button"
                            disabled={updatingShareId === share.id}
                            onClick={async () => {
                              setUpdatingShareId(share.id);
                              setMessage(null);
                              try {
                                const updated = await onUpdateShare(share.id, null);
                                setExpiryDrafts((prev) => ({
                                  ...prev,
                                  [share.id]: "",
                                }));
                                setShares((prev) =>
                                  prev.map((item) =>
                                    item.id === share.id ? updated : item,
                                  ),
                                );
                                setMessage("Expiration removed.");
                              } catch {
                                setMessage("Failed to remove expiration.");
                              } finally {
                                setUpdatingShareId(null);
                              }
                            }}
                          >
                            Clear
                          </button>
                          <button
                            type="button"
                            className="ShareDialog__icon-button"
                            aria-label="Revoke link"
                            disabled={deletingShareId === share.id}
                            onClick={async () => {
                              setDeletingShareId(share.id);
                              setMessage(null);
                              try {
                                await onDeleteShare(share.id);
                                setShares((prev) =>
                                  prev.filter((item) => item.id !== share.id),
                                );
                                setMessage("Link revoked.");
                              } catch {
                                setMessage("Failed to revoke link.");
                              } finally {
                                setDeletingShareId(null);
                              }
                            }}
                          >
                            {TrashIcon}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {message && <div className="ShareDialog__message">{message}</div>}
      </div>
    </Dialog>
  );
};

export const ShareDialog = ({
  onCreateShareLink,
  onListShares,
  onUpdateShare,
  onDeleteShare,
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
      onListShares={onListShares}
      onUpdateShare={onUpdateShare}
      onDeleteShare={onDeleteShare}
      targets={targets}
    />
  );
};
