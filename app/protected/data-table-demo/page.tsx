import { DemoClient } from "@/app/protected/data-table-demo/demo-client";

export default function DataTableDemoPage() {
  return (
    <div className="container mx-auto py-10">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">DataTable Demo</h1>
      <DemoClient />
    </div>
  );
}
