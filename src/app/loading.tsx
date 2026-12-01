import { PlainPageSkeleton } from "@/components/app/Skeletons";

/** Mostrado pelo Next enquanto qualquer página sem loading próprio é carregada. */
export default function Loading() {
  return <PlainPageSkeleton />;
}
