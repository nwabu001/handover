import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { useEffect } from "react";
import "@fontsource-variable/inter";
import "./styles.css";
import { ToastProvider } from "./components/Toast.tsx";
import { Landing } from "./pages/Landing.tsx";
import { Create } from "./pages/Create.tsx";
import { View } from "./pages/View.tsx";
import { Manage } from "./pages/Manage.tsx";
import { Privacy } from "./pages/Privacy.tsx";
import { NotFound } from "./pages/NotFound.tsx";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <a href="#main" className="skip-link">Skip to content</a>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/new" element={<Create />} />
          <Route path="/h/:slug" element={<View />} />
          <Route path="/h/:slug/manage" element={<Manage />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
