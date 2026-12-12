import dynamic from "next/dynamic";
import { WorkspaceSkeleton } from "@/components/layout/WorkspaceSkeleton";

const NewEscrowView = dynamic(() => import("@/components/views/NewEscrowView"), {
  ssr: false,
  loading: () => <WorkspaceSkeleton />
});

export default function NewEscrowPage() {
  return <NewEscrowView />;
}
