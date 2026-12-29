import { permanentRedirect } from "next/navigation";

/** The vehicle list became the first step of the catalogue. Old links keep working. */
export default function VehiclesPage() {
  permanentRedirect("/catalog");
}
