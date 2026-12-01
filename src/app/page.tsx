"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PlainPageSkeleton } from "@/components/app/Skeletons";

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/app");
  }, [router]);

  return <PlainPageSkeleton />;
}
