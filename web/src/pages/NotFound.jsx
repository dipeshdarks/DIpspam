import { Link } from "react-router-dom";
import useSeo from "../lib/seo.js";
import { PageHeader } from "../components/Ui.jsx";

export default function NotFound() {
  useSeo({
    title: "Page not found",
    path: "/404",
    noindex: true,
    jsonLd: null,
  });

  return (
    <div>
      <PageHeader
        eyebrow="404"
        title="That page doesn't exist"
        description="The link may be outdated, or the page moved. Try the dashboard or run a classification."
      />
      <div className="surface panel-pad flex flex-wrap gap-3">
        <Link to="/" className="btn btn-primary">
          Back to home
        </Link>
        <Link to="/classifier" className="btn btn-ghost">
          Open classifier
        </Link>
        <Link to="/documentation" className="btn btn-ghost">
          Documentation
        </Link>
      </div>
    </div>
  );
}
