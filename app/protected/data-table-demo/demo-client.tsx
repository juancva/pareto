"use client";

import { useState } from "react";

import { DataTable } from "@/components/data-table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { columns, type User } from "@/app/protected/data-table-demo/columns";

const mockUsers: User[] = Array.from({ length: 25 }, (_, i) => ({
  id: `user-${i + 1}`,
  name: `User ${i + 1}`,
  email: `user${i + 1}@example.com`,
  status: (["active", "inactive", "pending"] as const)[i % 3],
}));

type DemoState = "data" | "loading" | "empty";

export function DemoClient() {
  const [demoState, setDemoState] = useState<DemoState>("data");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <label htmlFor="demo-state" className="text-sm font-medium">
          Demo state
        </label>
        <Select value={demoState} onValueChange={(v) => setDemoState(v as DemoState)}>
          <SelectTrigger id="demo-state" className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="data">With data</SelectItem>
            <SelectItem value="loading">Loading</SelectItem>
            <SelectItem value="empty">Empty</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={demoState === "data" ? mockUsers : []}
        isLoading={demoState === "loading"}
        enableRowSelection
        enableColumnVisibility
        enableGlobalFilter
      />
    </div>
  );
}
