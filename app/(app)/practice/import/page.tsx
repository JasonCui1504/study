import type { Metadata } from "next";
import ImportClient from "./ImportClient";
import { gate } from "../../../../lib/gate";

export const metadata: Metadata = { title: "Import questions" };

export default async function ImportPage() {
  await gate("qbank");
  return <ImportClient />;
}
