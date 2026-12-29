export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="border-b bg-page"><div className="wrap py-10 sm:py-14"><h1 className="text-3xl sm:text-4xl">{title}</h1>{children && <p className="mt-3 max-w-2xl leading-8 text-muted">{children}</p>}</div></div>;
}
export function Unavailable() {
  return <div className="wrap py-20 text-center"><h1 className="text-2xl">کاتالوگ در دسترس نیست</h1><p className="mt-2 text-muted">ارتباط با سرور برقرار نشد. چند دقیقهٔ دیگر صفحه را دوباره باز کنید.</p></div>;
}
