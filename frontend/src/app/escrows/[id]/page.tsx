import dynamic from "next/dynamic";
import { WorkspaceSkeleton } from "@/components/layout/WorkspaceSkeleton";

const EscrowDetailView = dynamic(() => import("@/components/views/EscrowDetailView"), {
  ssr: false,
  loading: () => <WorkspaceSkeleton />
});

export default function EscrowDetailPage({ params }: { params: { id: string } }) {
  return <EscrowDetailView escrowId={params.id} />;
}
