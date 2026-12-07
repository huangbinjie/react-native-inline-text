/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Host-controlled presentation of editor errors.
 */
import React, { createContext, useContext } from 'react';
import { Alert } from 'react-native';

export interface RteErrorMessage {
  title: string;
  description?: string;
}

type ShowError = (message: RteErrorMessage) => void;

const ErrorContext = createContext<ShowError>(({ title, description }) =>
  Alert.alert(title, description),
);

/** Override error presentation in this editor scope. By default, errors use a native alert. */
export function RteErrorProvider({
  children,
  showError,
}: React.PropsWithChildren<{ showError: ShowError }>) {
  return (
    <ErrorContext.Provider value={showError}>{children}</ErrorContext.Provider>
  );
}

export function useRteError() {
  return useContext(ErrorContext);
}
