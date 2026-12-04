import type { PropsWithChildren } from "react";
import { App, ConfigProvider } from "antd";
import { AuthProvider } from "@/features/auth/context/AuthProvider";
import { LmsAccessProvider } from "@/features/auth/context/LmsAccessProvider";
import { authTheme } from "./theme";

export default function AppProviders({
  children,
}: PropsWithChildren) {
  return (
    <ConfigProvider theme={authTheme}>
      <App>
        <AuthProvider>
          <LmsAccessProvider>
            {children}
          </LmsAccessProvider>
        </AuthProvider>
      </App>
    </ConfigProvider>
  );
}
