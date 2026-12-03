import type { Metadata } from "next";
import { all } from "../../../../lib/db";
import { today } from "../../../../lib/queries";
import CarsClient, { type Passage } from "./CarsClient";
import { gate } from "../../../../lib/gate";

export const metadata: Metadata = { title: "CARS log" };
export const dynamic = "force-dynamic";

export default async function CarsPage() {
  const settings = await gate("cars");
  const passages = await all<Passage>("SELECT * FROM cars_passages ORDER BY date DESC, id DESC");
  return <CarsClient passages={passages} today={today(settings)} />;
}
