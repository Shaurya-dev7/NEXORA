import dynamic from "next/dynamic";
import { WorkspaceSkeleton } from "@/components/layout/WorkspaceSkeleton";

const DashboardView = dynamic(() => import("@/components/views/DashboardView"), {
  ssr: false,
  loading: () => <WorkspaceSkeleton />
});

export default function DashboardPage() {
  return <DashboardView />;
}
