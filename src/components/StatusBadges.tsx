import { stockStatus, type ProductRow } from "@/lib/queries";
import { Badge } from "./ui";

export function StatusBadges({ p }: { p: ProductRow }) {
  const st = stockStatus(p);
  return (
    <span className="flex flex-wrap gap-1">
      {st === "out" ? <Badge tone="red">Out of stock</Badge> : st === "low" ? <Badge tone="amber">Low stock</Badge> : <Badge tone="green">In stock</Badge>}
      {Number(p.expiredQty) > 0 ? <Badge tone="red">Expired stock</Badge> : null}
      {Number(p.nearQty) > 0 ? <Badge tone="amber">Near expiry</Badge> : null}
      {p.isSupply ? <Badge tone="blue">Supply</Badge> : null}
    </span>
  );
}
