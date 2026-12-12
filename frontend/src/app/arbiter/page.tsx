import dynamic from "next/dynamic";
import { WorkspaceSkeleton } from "@/components/layout/WorkspaceSkeleton";

const ArbiterView = dynamic(() => import("@/components/views/ArbiterView"), {
  ssr: false,
  loading: () => <WorkspaceSkeleton />
});

export default function ArbiterPage() {
  return <ArbiterView />;
}
