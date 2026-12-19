// 404 catch-all page for unmatched storefront routes.
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Seo from "@/components/common/Seo";

export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
      <Seo title="Page not found" noindex />
      <h1 className="text-4xl font-bold">404</h1>
      <p className="text-muted-foreground">The page you're looking for doesn't exist.</p>
      <Button asChild>
        <Link to="/">Back to home</Link>
      </Button>
    </div>
  );
}
