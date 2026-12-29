"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Empty, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/display";
import { findMaker, findVehicle, makerPath } from "@/lib/catalog";
import { ProductBrowser } from "../catalog/browser";
import { Crumbs } from "../catalog/crumbs";
import { MakerGrid } from "../catalog/makers";
import { PartStep } from "../catalog/parts";
import { useTaxonomy } from "../catalog/taxonomy";
import { VehicleStep } from "../catalog/vehicles";

const ROOT = { label: "کاتالوگ قطعات", href: "/portal/catalog" };
const Title = ({ children }: { children: string }) => <title>{`${children} | ایرانیان پارت سیمرغ`}</title>;

/** The public catalogue, step by step, with the customer's own prices, stock and cart. */
export function PortalCatalog() {
  const { maker: makerSlug, vehicle: vehicleSlug } = useParams<{ maker?: string; vehicle?: string }>();
  const { taxonomy, error, refetch } = useTaxonomy();
  if (!taxonomy) return error ? <ErrorState error={error} retry={refetch} /> : <PageSkeleton />;
  if (!makerSlug) return <><PageHeader title="انتخاب خودروساز" description="برای مشاهده قطعات یدکی، ابتدا برند خودروی موردنظر خود را انتخاب کنید."><Button asChild variant="outline"><Link href="/portal/products">همهٔ قطعات</Link></Button></PageHeader><MakerGrid taxonomy={taxonomy} /></>;
  const maker = findMaker(taxonomy, makerSlug), vehicle = maker && vehicleSlug ? findVehicle(taxonomy, maker, vehicleSlug) : undefined;
  if (!maker || (vehicleSlug && !vehicle)) return <div className="surface"><Empty title="این خودرو در کاتالوگ نیست"><Button asChild className="mt-3"><Link href="/portal/catalog">انتخاب خودروساز</Link></Button></Empty></div>;
  if (!vehicle) return <><Title>{`خودروهای ${maker.name}`}</Title><Crumbs className="mb-4" items={[ROOT, { label: maker.name }]} /><VehicleStep taxonomy={taxonomy} maker={maker} /></>;
  return <><Title>{`قطعات یدکی ${vehicle.name}`}</Title><Crumbs className="mb-4" items={[ROOT, { label: maker.name, href: makerPath("/portal", maker) }, { label: vehicle.name }]} /><PartStep portal taxonomy={taxonomy} maker={maker} vehicle={vehicle} /></>;
}

export function PortalProducts() {
  const { taxonomy, error, refetch } = useTaxonomy();
  return <><PageHeader title="همهٔ قطعات" description="جستجو در کل کاتالوگ با نام، کد، دسته و خودرو."><Button asChild variant="outline"><Link href="/portal/catalog">انتخاب از روی خودرو</Link></Button></PageHeader>{taxonomy ? <ProductBrowser taxonomy={taxonomy} portal /> : error ? <ErrorState error={error} retry={refetch} /> : <PageSkeleton />}</>;
}
