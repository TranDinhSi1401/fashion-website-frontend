import { isCurrentOffer } from '../../utils/productOffers';
import { ProductOffer } from '../../types/product';
import { formatCurrencyVND } from '../../utils/format';

export default function ProductPrice({ price, offer }: { price: number; offer?: ProductOffer | null }) {
  const original = Number(offer?.originalPrice ?? price);
  const discounted = isCurrentOffer(offer) && Number(offer.discountedPrice) < original;
  const discountPercent =
    discounted && original > 0
      ? Math.round(((original - Number(offer.discountedPrice)) / original) * 100)
      : 0;

  return <span>
    <span className={discounted ? "font-bold text-accent-red" : "font-bold"}>{formatCurrencyVND(discounted ? offer.discountedPrice : price)}</span>
    {discounted && <>
      {' '}<del className="text-sm font-normal text-content-muted">{formatCurrencyVND(original)}</del>
      {discountPercent > 0 && (
        <span className="ml-2 inline-flex items-center rounded-sm bg-accent-red/10 px-1.5 py-0.5 text-xs font-bold text-accent-red">
          -{discountPercent}%
        </span>
      )}
    </>}
  </span>;
}
