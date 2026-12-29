/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";

import PageHeader from "@/components/PageHeader";
import StampDisc from "@/components/StampDisc";
import { getBooks, getSite, piecesSold } from "@/lib/data";
import { formatMoney, formatPieces } from "@/lib/format";
import { sizedImage } from "@/lib/media";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "المنتجات" };

export default async function ProductsPage() {
  const [{ products }, { state }] = await Promise.all([getSite(), getBooks()]);

  return (
    <>
      <PageHeader
        title="المنتجات"
        intro="تُصنع بأيدي العائلات المستفيدة، وريعها بالكامل يعود لتشغيلهم ودعم مشاريعهم. الأسعار بالليرة السورية الجديدة."
      />
      <main className="mx-auto max-w-6xl px-5 py-12 md:px-6">
        {products.length === 0 ? (
          <p className="rounded-2xl bg-brand-ivory p-6">ستظهر المنتجات هنا قريباً.</p>
        ) : (
          <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <li key={product.id} className="flex flex-col">
                <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-brand-dark">
                  {product.image_url && product.image_url !== "/place.png" ? (
                    <img
                      src={sizedImage(product.image_url, 700)}
                      alt={product.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <StampDisc className="mx-auto mt-[8%] w-[88%]" />
                  )}
                </div>
                <h2 className="mt-4 text-xl font-bold leading-snug">{product.name}</h2>
                <dl className="mt-3 flex flex-wrap gap-2">
                  <div className="rounded-xl bg-brand-lime px-4 py-1.5">
                    <dt className="text-sm">القطعة</dt>
                    <dd className="text-lg font-bold leading-tight tabular-nums">{formatMoney(product.price)}</dd>
                  </div>
                  {product.pack_size > 0 && product.pack_price > 0 ? (
                    <div className="rounded-xl bg-brand-ivory px-4 py-1.5">
                      <dt className="text-sm">كيس {formatPieces(product.pack_size)}</dt>
                      <dd className="text-lg font-bold leading-tight tabular-nums">{formatMoney(product.pack_price)}</dd>
                    </div>
                  ) : null}
                </dl>
                <p className="mt-2 text-brand-ink/75">{product.description}</p>
                {piecesSold(product, state) > 0 ? (
                  <p className="mt-2 text-[15px] text-brand-ink/75">
                    بيع منه {formatPieces(piecesSold(product, state))}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <Link
          href="/partners"
          className="mt-12 inline-flex min-h-12 items-center rounded-full bg-brand-dark px-6 font-bold text-white"
        >
          أين أجدها؟ نقاط البيع
        </Link>
      </main>
    </>
  );
}
