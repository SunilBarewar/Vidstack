import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import {
  AuthProvider,
  LoginPage,
  RedirectIfAuthenticated,
  RegisterPage,
  RequireAuth,
} from "@/features/auth";
import { UploadPage } from "@/features/uploads";
import { SettingsPage } from "@/features/settings";
import { EmbedPage, VideosPage, WatchPage } from "@/features/videos";
import { AppLayout } from "@/layouts/AppLayout";

const router = createBrowserRouter([
  // The player other websites put in a frame. Public, so it sits outside the sign-in guard.
  { path: "/embed/:id", element: <EmbedPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: "/", element: <VideosPage /> },
          { path: "/upload", element: <UploadPage /> },
          { path: "/videos/:id", element: <WatchPage /> },
          { path: "/settings", element: <SettingsPage /> },
        ],
      },
    ],
  },
  {
    element: <RedirectIfAuthenticated />,
    children: [
      { path: "/login", element: <LoginPage /> },
      { path: "/register", element: <RegisterPage /> },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);

export function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
