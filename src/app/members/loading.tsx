import { MembersPageSkeleton } from "@/components/app/Skeletons";

/** Enquanto a página de alunos carrega: a estrutura da lista já aparece, sem tela em branco. */
export default function MembersLoading() {
  return <MembersPageSkeleton />;
}
