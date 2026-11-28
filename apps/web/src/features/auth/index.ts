// The auth feature's public surface. Code outside the feature imports from here.
export { AuthProvider, useAuth } from "@/features/auth/context/AuthProvider";
export { RedirectIfAuthenticated, RequireAuth } from "@/features/auth/components/RouteGuards";
export { AccountMenu } from "@/features/auth/components/AccountMenu";
export { LoginPage } from "@/features/auth/pages/LoginPage";
export { RegisterPage } from "@/features/auth/pages/RegisterPage";
export type { Account } from "@/features/auth/api/auth";
