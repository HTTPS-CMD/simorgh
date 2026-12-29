export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="wrap pt-8 sm:pt-12"><h1 className="text-3xl sm:text-5xl sm:leading-snug">{title}</h1>{children && <p className="mt-2 max-w-2xl leading-8 text-muted sm:text-lg">{children}</p>}</div>;
}
export function Unavailable() {
  return <div className="wrap py-24 text-center"><h1 className="text-2xl">کاتالوگ در دسترس نیست</h1><p className="mt-2 text-muted">ارتباط با سرور برقرار نشد. چند دقیقهٔ دیگر صفحه را دوباره باز کنید.</p></div>;
}
