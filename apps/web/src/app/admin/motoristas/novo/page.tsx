import { PageHeader } from "@/components/admin/ui";
import DriverForm from "../DriverForm";

export default function NewDriverPage() {
  return (
    <>
      <PageHeader title="Novo motorista" />
      <DriverForm />
    </>
  );
}
