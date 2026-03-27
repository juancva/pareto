export default function ProtectedPage() {
  return (
    <div className="flex-1 w-full flex flex-col gap-8 items-center justify-center p-8">
      <div className="text-center flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">
          You are authenticated. This is where your app content goes.
        </p>
      </div>
    </div>
  );
}
