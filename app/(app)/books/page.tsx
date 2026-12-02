import type { Metadata } from "next";
import { getBooks } from "../../../lib/books";
import BooksClient from "./BooksClient";
import { gate } from "../../../lib/gate";

export const metadata: Metadata = { title: "Books" };
export const dynamic = "force-dynamic";

export default async function BooksPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  await gate("books");
  const { book } = await searchParams;
  return <BooksClient books={await getBooks()} initialBook={Number(book) || null} />;
}
