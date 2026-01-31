import {
  GithubIcon,
  eyeIcon,
  loginIcon,
  usersIcon,
} from "@excalidraw/excalidraw/components/icons";
import { MainMenu } from "@excalidraw/excalidraw/index";
import React from "react";

import { isDevEnv } from "@excalidraw/common";

import type { Theme } from "@excalidraw/element/types";

import { LanguageList } from "../app-language/LanguageList";
import { GITHUB_REPO_URL } from "../app_constants";
import type { AuthUser } from "../auth/auth";

import { saveDebugState } from "./DebugCanvas";

export const AppMainMenu: React.FC<{
  onCollabDialogOpen: () => any;
  isCollaborating: boolean;
  isCollabEnabled: boolean;
  theme: Theme | "system";
  setTheme: (theme: Theme | "system") => void;
  refresh: () => void;
  authUser?: AuthUser | null;
  onLogout?: () => void;
}> = React.memo((props) => {
  const UsersIcon = usersIcon;
  return (
    <MainMenu>
      <MainMenu.DefaultItems.LoadScene />
      <MainMenu.DefaultItems.SaveToActiveFile />
      <MainMenu.DefaultItems.Export />
      <MainMenu.DefaultItems.SaveAsImage />
      {props.isCollabEnabled && (
        <MainMenu.DefaultItems.LiveCollaborationTrigger
          isCollaborating={props.isCollaborating}
          onSelect={() => props.onCollabDialogOpen()}
        />
      )}
      <MainMenu.DefaultItems.CommandPalette className="highlighted" />
      <MainMenu.DefaultItems.SearchMenu />
      <MainMenu.DefaultItems.Help />
      <MainMenu.DefaultItems.ClearCanvas />
      <MainMenu.Separator />
      <MainMenu.ItemLink icon={GithubIcon} href={GITHUB_REPO_URL}>
        GitHub
      </MainMenu.ItemLink>
      {props.authUser && (
        <MainMenu.ItemCustom>
          <div className="cloudcanvas-user">
            <span className="cloudcanvas-user__icon">
              <UsersIcon />
            </span>
            <div className="cloudcanvas-user__meta">
              <span className="cloudcanvas-user__name">
                {props.authUser.name || props.authUser.email || "Signed in"}
              </span>
              {props.authUser.email && (
                <span className="cloudcanvas-user__email">
                  {props.authUser.email}
                </span>
              )}
            </div>
          </div>
        </MainMenu.ItemCustom>
      )}
      {props.authUser && props.onLogout && (
        <MainMenu.Item
          icon={loginIcon}
          onClick={() => props.onLogout?.()}
        >
          Log out
        </MainMenu.Item>
      )}
      {isDevEnv() && (
        <MainMenu.Item
          icon={eyeIcon}
          onClick={() => {
            if (window.visualDebug) {
              delete window.visualDebug;
              saveDebugState({ enabled: false });
            } else {
              window.visualDebug = { data: [] };
              saveDebugState({ enabled: true });
            }
            props?.refresh();
          }}
        >
          Visual Debug
        </MainMenu.Item>
      )}
      <MainMenu.Separator />
      <MainMenu.DefaultItems.ToggleTheme
        allowSystemTheme
        theme={props.theme}
        onSelect={props.setTheme}
      />
      <MainMenu.ItemCustom>
        <LanguageList style={{ width: "100%" }} />
      </MainMenu.ItemCustom>
      <MainMenu.DefaultItems.ChangeCanvasBackground />
    </MainMenu>
  );
});
