import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import {
  AuthProvider,
  LoginPage,
  RedirectIfAuthenticated,
  RegisterPage,
  RequireAuth,
} from "@/features/auth";
import { UploadPage } from "@/features/uploads";

const router = createBrowserRouter([
  {
    element: <RequireAuth />,
    children: [{ path: "/", element: <UploadPage /> }],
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
