import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Footer } from "./Footer";
import { PublicNavbar } from "./PublicNavbar";

export function WorkspaceSkeleton() {
  return (
    <div className="bg-tech-grid flex min-h-screen flex-col">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Card className="space-y-3">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-24 w-full" />
        </Card>
      </main>
      <Footer />
    </div>
  );
}
