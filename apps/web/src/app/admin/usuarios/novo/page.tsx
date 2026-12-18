import { PageHeader } from "@/components/admin/ui";
import { CreateUserForm } from "../UserForms";

export default function NewUserPage() {
  return (
    <>
      <PageHeader title="Novo usuário" />
      <CreateUserForm />
    </>
  );
}
