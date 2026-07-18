import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import AppDetail from "./app-detail";
import { AuthProvider } from "./auth";
import Home from "./home";
import Layout from "./layout";
import Moderation from "./moderation";
import NotFound from "./not-found";
import "./styles.css";

const router = createBrowserRouter([{
  element: <Layout />,
  children: [
    { path: "/", element: <Home /> },
    { path: "/apps/:slug", element: <AppDetail /> },
    { path: "/admin/moderation", element: <Moderation /> },
    { path: "*", element: <NotFound /> },
  ],
}]);

createRoot(document.getElementById("root")!).render(
  <StrictMode><AuthProvider><RouterProvider router={router} /></AuthProvider></StrictMode>,
);
