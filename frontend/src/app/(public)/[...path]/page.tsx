import { missing } from "@/lib/seo";

/** Every address without a page of its own ends here, so the panel can list broken links. */
export default async function MissingPage({ params }: PageProps<"/[...path]">) {
  return missing(`/${(await params).path.join("/")}`);
}
