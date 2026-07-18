"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CameraStudio } from "@/components/create/CameraStudio";

function CameraRoute() {
  const params = useSearchParams();
  const mode = params.get("mode") === "photo" ? "photo" : "video";
  return <CameraStudio initialMode={mode} />;
}

export default function CameraPage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-[100] bg-black" />}>
      <CameraRoute />
    </Suspense>
  );
}
