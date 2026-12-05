import { createContext, useContext } from "react";

export const WorkspaceRefreshContext = createContext({ revision: 0, refreshing: false });

export function useWorkspaceRefresh() {
  return useContext(WorkspaceRefreshContext);
}
