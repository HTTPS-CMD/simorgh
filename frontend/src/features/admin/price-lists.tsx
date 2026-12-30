"use client";
import { useQuery } from "@tanstack/react-query";
import { FileUp, ListPlus, ListX } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type Column, DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { ErrorState, Ltr, PageHeader, PageSkeleton, Status } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { formatDate, formatNumber, toFa } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { updatedAt } from "../price-lists";
import { SOURCES, SUPPLY, YES_NO } from "./sources";

type Brand = Schema["Brand"];
type Product = Omit<Schema["Product"], "prices"> & { prices: Record<"base" | "credit" | "cash", string | null> | null };

function useMenuSwitch() {
  return useAction((b: Brand) => api(`admin/brands/${b.id}/`, { method: "PATCH", body: { in_price_menu: !b.in_price_menu } }), { success: "منوی لیست قیمت به‌روز شد." });
}
function MenuSwitch({ brand: b, small }: { brand: Brand; small?: boolean }) {
  const { can } = useSession(), flip = useMenuSwitch();
  if (!can("catalog.manage")) return null;
  return <Button size={small ? "sm" : undefined} variant="outline" loading={flip.isPending} onClick={() => flip.mutate(b)}>{!flip.isPending && (b.in_price_menu ? <ListX /> : <ListPlus />)}{b.in_price_menu ? "برداشتن از منو" : "افزودن به منو"}</Button>;
}

export function PriceLists() {
  const { can } = useSession();
  const columns: Column<Brand>[] = [
    { key: "name", header: "لیست قیمت", primary: true, sort: "name", cell: (b) => `لیست قیمت ${b.name}` }, { key: "count", header: "کالا", sort: "product_count", cell: (b) => formatNumber(b.product_count) },
    { key: "at", header: "آخرین به‌روزرسانی", sort: "price_list_at", cell: (b) => (b.price_list_at ? formatDate(b.price_list_at) : "-") }, { key: "menu", header: "در منو", cell: (b) => <Status value={b.in_price_menu ? "active" : "off"} label={b.in_price_menu ? "بله" : "خیر"} /> },
  ];
  return (
    <>
      <PageHeader title="لیست قیمت برندها" description="هر برند یک لیست قیمت است. لیست‌هایی که «در منو» باشند، در منوی پنل مدیر و پنل مشتری جدا نشان داده می‌شوند.">{can("products.import") && <Button asChild><Link href="/admin/products/import"><FileUp />ورود لیست از اکسل</Link></Button>}</PageHeader>
      <DataTable<Brand> endpoint="admin/brands/" columns={columns} params={{ is_active: true }} ordering="sort_order" search="نام برند" href={(b) => `/admin/price-lists/${b.id}`} filters={[{ name: "in_price_menu", label: "در منو", type: "select", options: YES_NO }]} actions={(b) => <MenuSwitch brand={b} small />} />
    </>
  );
}

export function PriceList() {
  const { id } = useParams<{ id: string }>(), { can } = useSession(), { money } = useMoney();
  const { data: brand, error, refetch } = useQuery({ queryKey: ["brand", id], queryFn: () => api<Brand>(`admin/brands/${id}/`) });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!brand) return <PageSkeleton />;
  const price = (key: "base" | "credit" | "cash", header: string): Column<Product> => ({ key, header, end: true, cell: (p) => (p.prices?.[key] ? money(p.prices[key]) : "-") });
  const columns: Column<Product>[] = [
    { key: "name", header: "کالا", primary: true, sort: "name", cell: (p) => p.name }, { key: "sku", header: "کد", sort: "sku", cell: (p) => <Ltr>{p.sku}</Ltr> }, { key: "tech", header: "مشخصهٔ فنی", cell: (p) => (p.technical_code ? <Ltr>{p.technical_code}</Ltr> : "-"), hideOnMobile: true },
    { key: "pack", header: "در بسته", cell: (p) => (p.pack_info ? toFa(p.pack_info) : "-"), hideOnMobile: true }, { key: "supply", header: "موجودی", cell: (p) => <Supply product={p} /> },
    ...(can("prices.view") ? [price("base", "قیمت لیست"), price("credit", "اعتباری"), price("cash", "نقدی")] : []),
  ];
  return (
    <>
      <PageHeader title={`لیست قیمت ${brand.name}`} crumbs={[{ label: "لیست قیمت برندها", href: "/admin/price-lists" }, { label: brand.name }]} description={[`${toFa(brand.product_count)} کالا`, updatedAt(brand.price_list_at)].filter(Boolean).join("، ")}>
        <MenuSwitch brand={brand} />{can("products.import") && <Button asChild><Link href={`/admin/products/import?brand=${brand.id}`}><FileUp />به‌روزرسانی از اکسل</Link></Button>}
      </PageHeader>
      <DataTable<Product> key={id} endpoint="admin/products/" params={{ brand: id }} columns={columns} ordering="name" pageSize={50} search="نام، کد یا مشخصهٔ فنی" href={(p) => `/admin/products/${p.id}`} empty="این لیست هنوز کالایی ندارد" emptyHint="لیست این برند را از اکسل وارد کنید."
        filters={[{ name: "category", label: "دسته", type: "remote", source: SOURCES.category }, { name: "supply", label: "موجودی", type: "select", options: SUPPLY }]} />
    </>
  );
}

/** A number when the warehouse counts the product, a word when the supplier's list decides. */
export function Supply({ product: p }: { product: Pick<Product, "supply" | "available_quantity"> }) {
  if (p.supply === "available") return <span className="text-ok">موجود</span>;
  if (p.supply === "unavailable") return <span className="text-bad">ناموجود</span>;
  return <span className={(p.available_quantity ?? 0) <= 0 ? "text-bad" : ""}>{formatNumber(p.available_quantity)}</span>;
}
