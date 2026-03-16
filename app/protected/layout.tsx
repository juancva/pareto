export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex-1 flex flex-col items-center w-full">
      <div className="flex-1 flex flex-col gap-20 max-w-5xl p-5">
        {children}
      </div>
    </main>
  );
}
