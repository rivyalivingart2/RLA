import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-14 sm:px-8">
      <h1 className="text-5xl">Page not found</h1>
      <p className="mt-3">
        <Link href="/" className="underline">
          Go to the home page
        </Link>
      </p>
    </main>
  );
}
