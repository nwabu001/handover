import { Link } from "react-router-dom";
import { Footer, Header, useTitle } from "../components/Layout.tsx";

export function NotFound() {
  useTitle("Page not found");
  return (
    <>
      <Header />
      <main id="main" className="center-state">
        <div>
          <p className="eyebrow">404</p>
          <h1>This page is out of office</h1>
          <p>We couldn't find what you were looking for.</p>
          <div className="hero-cta" style={{ justifyContent: "center" }}>
            <Link to="/" className="btn btn-primary">Go home</Link>
            <Link to="/h/demo" className="btn">See the sample</Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
