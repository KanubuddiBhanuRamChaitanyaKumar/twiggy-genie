import { Suspense } from "react";
import { GroupOrderPageClient } from "@/components/group/GroupOrderPageClient";

interface GroupPageProps {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ code?: string }>;
}

async function GroupOrderLoader({ params, searchParams }: GroupPageProps) {
  const { groupId } = await params;
  const { code } = await searchParams;
  return <GroupOrderPageClient groupId={groupId} shareCode={code ?? ""} />;
}

export default function GroupOrderPage(props: GroupPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-cream px-4 py-12 text-center text-sm text-secondary">
          Loading group order...
        </main>
      }
    >
      <GroupOrderLoader {...props} />
    </Suspense>
  );
}
